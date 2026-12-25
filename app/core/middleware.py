"""Runs around every request: CSRF header, body size, security headers, and a safe answer when code fails."""
import logging
import traceback

from starlette.datastructures import Headers, MutableHeaders

from app.core.errors import AppError, error_response, invalid
from fastapi.responses import JSONResponse

log = logging.getLogger("uvicorn.error")

MAX_JSON = 1024 * 1024
MAX_UPLOAD = 11 * 1024 * 1024  # a 10 MB file plus the form around it

SECURITY_HEADERS = {
    "Content-Security-Policy": (
        "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data:; "
        "font-src 'self' data:; connect-src 'self'; object-src 'none'; base-uri 'none'; form-action 'self'; "
        "frame-ancestors 'none'"),
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "DENY",
    "Referrer-Policy": "no-referrer",
}


class SafetyMiddleware:
    def __init__(self, app, https: bool, docs_path: str | None):
        self.app, self.https, self.docs_path = app, https, docs_path

    async def __call__(self, scope, receive, send):
        if scope["type"] != "http":
            return await self.app(scope, receive, send)
        path, headers = scope["path"], Headers(scope=scope)
        started = False

        async def safe_send(message):
            nonlocal started
            if message["type"] == "http.response.start":
                started = True
                out = MutableHeaders(scope=message)
                for name, value in SECURITY_HEADERS.items():
                    if not (name == "Content-Security-Policy" and path == self.docs_path):  # dev docs load a CDN script
                        out[name] = value
                if self.https:
                    out["Strict-Transport-Security"] = "max-age=31536000"
                if path.startswith("/api"):
                    out["Cache-Control"] = "no-store"
                elif path.startswith("/assets/") and "text/html" not in out.get("content-type", ""):
                    out["Cache-Control"] = "public, max-age=31536000, immutable"  # the name changes with the content
                else:
                    out["Cache-Control"] = "no-cache"
            await send(message)

        too_big = invalid("file" if path.endswith("/files") else "body", "That is too large.")
        limit = MAX_UPLOAD if path.endswith("/files") else MAX_JSON
        size = 0

        async def limited_receive():
            nonlocal size
            message = await receive()
            size += len(message.get("body", b""))
            if size > limit:
                raise too_big
            return message

        try:
            if scope["method"] not in ("GET", "HEAD", "OPTIONS") and headers.get("x-requested-with") != "dental":
                raise AppError("csrf")
            length = headers.get("content-length", "0")
            if not length.isdigit() or int(length) > limit:
                raise too_big
            await self.app(scope, limited_receive, safe_send)
        except AppError as error:
            await error_response(error)(scope, receive, safe_send)
        except Exception as error:
            # The message could hold patient data, so only the kind of error and the code lines are logged.
            log.error("Unhandled %s\n%s", type(error).__name__, "".join(traceback.format_tb(error.__traceback__)))
            if started:
                raise ConnectionError("response interrupted") from None
            body = {"error": {"code": "server_error", "message": "Something went wrong on our side. Please try again."}}
            await JSONResponse(body, 500)(scope, receive, safe_send)


class HideQueryStrings(logging.Filter):
    """The access log would otherwise keep names and phone numbers typed into the search box."""

    def filter(self, record: logging.LogRecord) -> bool:
        if isinstance(record.args, tuple) and len(record.args) == 5:
            client, method, path, version, status = record.args
            record.args = (client, method, str(path).split("?")[0], version, status)
        return True
