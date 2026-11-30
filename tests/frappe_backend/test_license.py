import base64
import json
import unittest
from cryptography.hazmat.primitives import serialization
from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PrivateKey
from aibyters_charts.license import license_state


def b64(value):
    return base64.urlsafe_b64encode(value).rstrip(b"=").decode()


class LicensePolicyTest(unittest.TestCase):
    def setUp(self):
        self.private = Ed25519PrivateKey.generate()
        self.public = b64(self.private.public_key().public_bytes(serialization.Encoding.Raw, serialization.PublicFormat.Raw))

    def token(self, **changes):
        claims = {"site": "https://example.test", "plan": "premium", "expires_at": 2000}
        claims.update(changes)
        payload = json.dumps(claims, separators=(",", ":")).encode()
        return b64(payload) + "." + b64(self.private.sign(payload))

    def check(self, token):
        return license_state(self.public, token, "https://example.test", now=1000)

    def test_valid_and_expired(self):
        self.assertEqual(self.check(self.token()), ("premium", "valid"))
        self.assertEqual(self.check(self.token(expires_at=1000)), ("free", "expired"))

    def test_invalid_site_signature_claims_and_lengths_fail_closed(self):
        self.assertEqual(self.check(None)[0], "free")
        self.assertEqual(self.check(self.token(site="https://other.test"))[0], "free")
        self.assertEqual(self.check(self.token(plan="free"))[0], "free")
        self.assertEqual(self.check(self.token(expires_at=True))[0], "free")
        token = self.token()
        self.assertEqual(self.check(token[:-4] + "AAAA")[0], "free")
        self.assertEqual(self.check("x" * 9000)[0], "free")
        self.assertEqual(license_state("bad", token, "https://example.test", 1000)[0], "free")


if __name__ == "__main__":
    unittest.main()
