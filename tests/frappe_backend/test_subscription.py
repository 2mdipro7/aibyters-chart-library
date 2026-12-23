"""Marketplace subscription and trusted-key policy without a running Frappe site."""
import types
import unittest
from unittest.mock import patch

from test_validation import frappe, PermissionError

from aibyters_charts import subscription


class Cache:
    def __init__(self):
        self.values = {}

    def get_value(self, key):
        return self.values.get(key)

    def set_value(self, key, value, expires_in_sec=None):
        self.values[key] = value

    def delete_value(self, key):
        self.values.pop(key, None)


class SubscriptionTests(unittest.TestCase):
    def setUp(self):
        self.cache = Cache()
        self.conf = {}
        for name, value in (("conf", self.conf), ("cache", lambda: self.cache), ("local", types.SimpleNamespace(site="site.test"))):
            patcher = patch.object(frappe, name, value, create=True)
            patcher.start()
            self.addCleanup(patcher.stop)

    def test_plan_mapping_is_fail_closed(self):
        self.assertEqual(subscription.plan_from_info({"enabled": 1, "plan": "Pro"}), "premium")
        for info in (None, [], {}, {"enabled": 0, "plan": "Pro"}, {"enabled": 1}, {"enabled": 1, "plan": ""},
                     {"enabled": 1, "plan": "Free"}, {"enabled": 1, "plan": 7}):
            self.assertEqual(subscription.plan_from_info(info), "free")

    def test_no_secret_means_no_cloud_state_and_no_network(self):
        def fetch(secret):
            raise AssertionError("must not call Frappe Cloud without a subscription key")
        self.assertIsNone(subscription.cloud_state(fetch))

    def test_paid_subscription_is_cached(self):
        self.conf[subscription.SECRET_KEY] = "secret"
        calls = []
        def fetch(secret):
            calls.append(secret)
            return {"enabled": 1, "plan": "Premium"}
        self.assertEqual(subscription.cloud_state(fetch), ("premium", "subscription"))
        self.assertEqual(subscription.cloud_state(fetch), ("premium", "subscription"))
        self.assertEqual(calls, ["secret"])

    def test_outage_never_grants_premium_and_backs_off(self):
        self.conf[subscription.SECRET_KEY] = "secret"
        calls = []
        def fetch(secret):
            calls.append(secret)
            raise OSError("unreachable")
        self.assertIsNone(subscription.cloud_state(fetch))
        self.assertIsNone(subscription.cloud_state(fetch))
        self.assertEqual(len(calls), 1)
        with patch.object(subscription, "_fetch", fetch):
            self.assertEqual(subscription.current_plan()[0], "free")

    def test_disabled_subscription_is_free_but_valid_token_still_counts(self):
        self.conf[subscription.SECRET_KEY] = "secret"
        self.cache.values[subscription.CACHE_KEY] = "free"
        self.assertEqual(subscription.current_plan(), ("free", "subscription"))
        with patch.object(subscription, "license_state", return_value=("premium", "valid")):
            self.assertEqual(subscription.current_plan(), ("premium", "valid"))

    def test_embedded_key_cannot_be_replaced_from_site_config(self):
        self.conf["aibyters_license_public_key"] = "site-key"
        self.assertEqual(subscription.trusted_public_key(), "site-key")
        with patch.object(subscription, "PUBLISHER_PUBLIC_KEY", "publisher-key"):
            self.assertEqual(subscription.trusted_public_key(), "publisher-key")
            self.conf["allow_tests"] = True
            self.assertEqual(subscription.trusted_public_key(), "site-key")

    def test_refresh_requires_system_manager(self):
        with self.assertRaises(PermissionError):
            subscription.refresh()
        with patch.object(frappe, "get_roles", return_value=["System Manager"]):
            self.assertEqual(subscription.refresh(), {"plan": "free", "license_status": "missing"})


if __name__ == "__main__":
    unittest.main()
