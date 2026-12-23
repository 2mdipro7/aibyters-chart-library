"""Fail-closed verification of site-bound, signed entitlement tokens."""
import base64
import json
import math
import re
import time

FREE_KINDS = (
    "metric", "line", "bar", "column", "pie", "donut", "table",
    "delta", "target", "progress", "sparkline", "area", "stacked_area",
    "scatter", "bubble", "combo", "ranked_bar", "lollipop", "funnel",
    "gauge", "treemap", "heatmap", "histogram", "risk_matrix", "waterfall",
    "box_plot", "violin", "control",
)


def _decode(value):
    if not isinstance(value, str) or not value or not re.fullmatch(r"[A-Za-z0-9_-]+", value):
        raise ValueError("Invalid base64url")
    return base64.urlsafe_b64decode(value + "=" * (-len(value) % 4))


def license_state(public_key, token, site, now=None):
    """Return a non-sensitive status; every failure falls back to free."""
    if not token:
        return "free", "missing"
    try:
        from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PublicKey
        from cryptography.hazmat.primitives.serialization import load_pem_public_key
        if not isinstance(token, str) or len(token) > 8192 or not isinstance(public_key, str) or len(public_key) > 4096:
            raise ValueError("Invalid size")
        encoded, signed = token.split(".")
        payload, signature = _decode(encoded), _decode(signed)
        if len(payload) > 4096 or len(signature) != 64:
            raise ValueError("Invalid size")
        key = load_pem_public_key(public_key.encode()) if public_key.startswith("-----BEGIN") else Ed25519PublicKey.from_public_bytes(_decode(public_key))
        if not isinstance(key, Ed25519PublicKey):
            raise ValueError("Wrong key type")
        key.verify(signature, payload)
        claims = json.loads(payload)
        expiry = claims.get("expires_at")
        if claims.get("site") != site or claims.get("plan") != "premium" or isinstance(expiry, bool) or not isinstance(expiry, (int, float)) or not math.isfinite(expiry):
            raise ValueError("Invalid claims")
        if expiry <= (time.time() if now is None else now):
            return "free", "expired"
        return "premium", "valid"
    except Exception:
        return "free", "invalid"
