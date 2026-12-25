"""python -m uvicorn app.main:app --port 8000   (settings: see app/core/config.py)"""
import logging
from dataclasses import replace

from fastapi import APIRouter, FastAPI
from fastapi.exceptions import RequestValidationError
from fastapi.routing import iter_route_contexts
from starlette.exceptions import HTTPException
from starlette.middleware.gzip import GZipMiddleware
from starlette.staticfiles import StaticFiles

from app.core.config import Settings
from app.core.database import DEMO_PORTAL_SECRET, Database
from app.core.errors import handle_http, handle_validation
from app.core.middleware import HideQueryStrings, SafetyMiddleware
from app.core.security import Guard, RateLimiter
from app.modules.admin.router import router as admin
from app.modules.auth.router import router as auth
from app.modules.billing.router import router as billing
from app.modules.catalog.router import router as catalog
from app.modules.clinic.router import router as clinic
from app.modules.clinical.router import router as clinical
from app.modules.control.router import router as control
from app.modules.followups.router import router as followups
from app.modules.patients.router import router as patients
from app.modules.portal.router import router as portal
from app.modules.scheduling.router import router as scheduling
from app.modules.signup.router import router as signup

health = APIRouter()


@health.get("/health")
def check_health():
    return {"ok": True}


class WebApp(StaticFiles):
    """The built frontend. Any page address that is not a file gets index.html, and the app shows the page."""

    async def get_response(self, path, scope):
        try:
            return await super().get_response(path, scope)
        except HTTPException as error:
            if error.status_code != 404 or scope["path"].startswith("/api"):
                raise
            return await super().get_response("index.html", scope)


OPEN_ROUTES = {"/api/v1/auth/login", "/api/v1/signup", "/api/v1/portal/session", "/api/v1/control/login", "/api/v1/health",
               "/api/docs", "/api/openapi.json"}


def refuse_unguarded_routes(app: FastAPI) -> None:
    """Deny by default: the server does not start if somebody forgets allow(...) on a route."""
    for route in iter_route_contexts(app.routes):
        dependant = getattr(route, "dependant", None)
        guarded = dependant and any(isinstance(d.call, Guard) for d in dependant.dependencies)
        if not guarded and route.path not in OPEN_ROUTES:
            raise RuntimeError(f"no permission declared for {route.methods} {route.path}")


def _demo_secret(settings: Settings, database: Database) -> Settings:
    """Sample databases open their portal links without setup; the published demo secret works nowhere else."""
    if database.is_demo():
        return replace(settings, portal_secret=settings.portal_secret or DEMO_PORTAL_SECRET)
    if settings.portal_secret == DEMO_PORTAL_SECRET:
        raise RuntimeError("DENTAL_PORTAL_SECRET is the public demo secret. Set your own random one.")
    return settings


def create_app(settings: Settings) -> FastAPI:
    docs = "/api/docs" if settings.dev else None
    app = FastAPI(title="Dental clinic", docs_url=docs, swagger_ui_oauth2_redirect_url=None, redoc_url=None,
                  openapi_url="/api/openapi.json" if docs else None)
    app.state.database = Database(settings.db_path)
    app.state.database.create_if_missing()
    app.state.settings = _demo_secret(settings, app.state.database)
    app.state.limiter = RateLimiter(settings.logins_per_minute)
    app.state.signup_limiter = RateLimiter(settings.signups_per_hour, 3600, "Too many tries. Please try again in an hour.")
    app.state.portal_limiter = RateLimiter(settings.portal_opens_per_minute)

    app.add_middleware(SafetyMiddleware, https=settings.secure_cookie, docs_path=docs)
    app.add_exception_handler(HTTPException, handle_http)
    app.add_exception_handler(RequestValidationError, handle_validation)
    for router in (health, auth, signup, clinic, patients, catalog, clinical, scheduling, billing, followups, portal, admin, control):
        app.include_router(router, prefix="/api/v1")
    refuse_unguarded_routes(app)
    if settings.web_dir.is_dir():
        # Only the public web files are compressed, never API answers with private data (BREACH).
        app.mount("/", GZipMiddleware(WebApp(directory=settings.web_dir, html=True)))
    return app


logging.getLogger("uvicorn.access").addFilter(HideQueryStrings())


def __getattr__(name: str):
    """Builds the real app only when a server asks for app.main:app, so importing this file touches no database."""
    if name == "app":
        globals()["app"] = create_app(Settings.from_env())
        return globals()["app"]
    raise AttributeError(name)
