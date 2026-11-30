"""Offline operator tool. Keep private keys outside the repository and customer sites."""
import argparse
import base64
import json
from pathlib import Path
from cryptography.hazmat.primitives.serialization import load_pem_private_key


def encode(value):
    return base64.urlsafe_b64encode(value).rstrip(b"=").decode()


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--private-key", required=True, help="Publisher Ed25519 PEM file")
    parser.add_argument("--site", required=True, help="Exact Bench site ID, not a request Host header")
    parser.add_argument("--expires-at", required=True, type=int, help="UTC Unix epoch seconds")
    args = parser.parse_args()
    key = load_pem_private_key(Path(args.private_key).read_bytes(), password=None)
    payload = json.dumps({"site": args.site, "plan": "premium", "expires_at": args.expires_at}, separators=(",", ":")).encode()
    print(encode(payload) + "." + encode(key.sign(payload)))
