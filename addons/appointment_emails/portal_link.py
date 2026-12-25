"""Makes the patient's private portal link. Same format as docs/api-contract.md, "Patient portal"."""
import base64
import hashlib
import hmac
from datetime import datetime, timezone

DAYS = 60


def portal_link(site, secret, patient_id, version, now=None):
    if len(secret) < 32:
        raise ValueError("the portal secret must be at least 32 characters")
    expires = int((now or datetime.now(timezone.utc)).timestamp()) + DAYS * 86400
    body = f"{patient_id}.{version}.{expires}"
    mac = hmac.new(secret.encode(), f"portal:{body}".encode(), hashlib.sha256).digest()
    return f"{site.rstrip('/')}/my#{body}.{base64.urlsafe_b64encode(mac).decode().rstrip('=')}"
