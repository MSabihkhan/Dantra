"""The signed token in a patient's link. The format is in docs/api-contract.md, "Patient portal"; the separate
email program makes the same links, so change neither alone."""
import base64
import hmac
import re

LINK_DAYS = 60


def _signature(secret: str, body: str) -> str:
    mac = hmac.digest(secret.encode(), f"portal:{body}".encode(), "sha256")
    return base64.urlsafe_b64encode(mac).decode().rstrip("=")


def make_token(secret: str, patient_id: int, version: int, expires: int) -> str:
    body = f"{patient_id}.{version}.{expires}"
    return f"{body}.{_signature(secret, body)}"


def read_token(secret: str, token: str, now: float) -> tuple[int, int] | None:
    """(patient_id, version), or None if the token was not made by us or is too old."""
    body, _, signature = token.rpartition(".")
    if not hmac.compare_digest(_signature(secret, body).encode(), signature.encode()):
        return None
    patient_id, version, expires = map(int, re.fullmatch(r"([0-9]+)\.([0-9]+)\.([0-9]+)", body).groups())
    return (patient_id, version) if now < expires else None
