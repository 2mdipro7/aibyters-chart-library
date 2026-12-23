"""Entitlement sources: Frappe Cloud Marketplace subscription, then a signed token.

Frappe Cloud writes ``sk_aibyters_charts`` into site config when the app is installed from
the Marketplace. The plan itself is not stored on the site; the key is exchanged for
``{plan, enabled, site}`` at Frappe Cloud's developer endpoint. The answer is cached, and
every failure falls back to the signed-token check, so an outage never unlocks Premium and
never breaks a Free chart.
"""
import json

import frappe

from .license import license_state

# Ed25519 public key of the licence issuer: PEM or unpadded base64url raw key.
# Set this before a release. When set, the site-config key is ignored outside test sites,
# so a site administrator cannot substitute a key and sign their own token.
PUBLISHER_PUBLIC_KEY = ""

SECRET_KEY = "sk_aibyters_charts"
ENDPOINT = "https://frappecloud.com/api/method/press.api.developer.marketplace.get_subscription_info"
CACHE_KEY = "aibyters_charts:subscription"
CACHE_SECONDS = 3600
FAILURE_CACHE_SECONDS = 300
TIMEOUT_SECONDS = 5


def plan_from_info(info):
    """Map Frappe Cloud's subscription answer to a plan. Unknown shapes are free."""
    if not isinstance(info, dict) or info.get("enabled") in (0, False, None):
        return "free"
    plan = info.get("plan")
    if not isinstance(plan, str) or not plan.strip() or "free" in plan.lower():
        return "free"
    return "premium"


def _fetch(secret):
    import requests

    response = requests.post(ENDPOINT, json={"secret_key": secret}, timeout=TIMEOUT_SECONDS)
    if response.status_code != 200:
        raise ValueError("Subscription lookup refused")
    body = response.json()
    return body.get("message") if isinstance(body, dict) else None


def cloud_state(fetch=None):
    """Return ("premium"|"free", "subscription") for a Marketplace install, else None."""
    secret = frappe.conf.get(SECRET_KEY)
    if not isinstance(secret, str) or not secret or len(secret) > 256:
        return None
    cache = frappe.cache()
    cached = cache.get_value(CACHE_KEY)
    if cached in ("premium", "free", "unknown"):
        return None if cached == "unknown" else (cached, "subscription")
    try:
        plan = plan_from_info((fetch or _fetch)(secret))
    except Exception:
        # Do not retry on every request while Frappe Cloud is unreachable.
        cache.set_value(CACHE_KEY, "unknown", expires_in_sec=FAILURE_CACHE_SECONDS)
        return None
    cache.set_value(CACHE_KEY, plan, expires_in_sec=CACHE_SECONDS)
    return plan, "subscription"


def trusted_public_key():
    configured = frappe.conf.get("aibyters_license_public_key")
    if not PUBLISHER_PUBLIC_KEY:
        return configured
    # Disposable test sites sign fixtures with a throwaway key.
    if frappe.conf.get("allow_tests") and configured:
        return configured
    return PUBLISHER_PUBLIC_KEY


def current_plan():
    """A paid Marketplace subscription or a valid signed token grants Premium."""
    cloud = cloud_state()
    if cloud and cloud[0] == "premium":
        return cloud
    token = license_state(trusted_public_key(), frappe.conf.get("aibyters_license_token"), frappe.local.site)
    if token[0] == "premium" or not cloud:
        return token
    return cloud


@frappe.whitelist(methods=["POST"])
def refresh():
    """Re-check the plan now, e.g. right after a plan change. System Managers only."""
    if "System Manager" not in frappe.get_roles(frappe.session.user):
        frappe.throw(frappe._("System Manager access required"), frappe.PermissionError)
    frappe.cache().delete_value(CACHE_KEY)
    plan, status = current_plan()
    return {"plan": plan, "license_status": status}
