"""Temporary signed entitlement for the disposable browser-test site only."""
import base64
import json
import os
from pathlib import Path
import sys
import time
import frappe

os.chdir(os.environ.get('FRAPPE_TEST_SITES', '/home/frappe/bench/sites'))
frappe.init(site='charts.localhost')
if not frappe.conf.allow_tests:
    raise RuntimeError('Browser entitlement fixtures require allow_tests')
config_path = Path('charts.localhost/site_config.json')
config = json.loads(config_path.read_text())
marker = '_aibyters_browser_test_entitlement'
keys = ('aibyters_license_public_key', 'aibyters_license_token')
action = sys.argv[1] if len(sys.argv) == 2 else ''
if action == 'enable':
    if any(config.get(key) for key in keys) or marker in config:
        raise RuntimeError('Refusing to replace an existing entitlement or active fixture')
    from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PrivateKey
    from cryptography.hazmat.primitives.serialization import Encoding, PublicFormat
    key = Ed25519PrivateKey.generate()
    encode = lambda value: base64.urlsafe_b64encode(value).rstrip(b'=').decode()
    payload = json.dumps({'site': 'charts.localhost', 'plan': 'premium', 'expires_at': int(time.time()) + 3600}).encode()
    config[marker] = {key: config[key] for key in keys if key in config}
    config[keys[0]] = encode(key.public_key().public_bytes(Encoding.Raw, PublicFormat.Raw))
    config[keys[1]] = encode(payload) + '.' + encode(key.sign(payload))
elif action == 'restore':
    if marker not in config:
        raise RuntimeError('No browser-test entitlement to restore')
    previous = config.pop(marker)
    for key in keys:
        config.pop(key, None)
    config.update(previous)
else:
    raise RuntimeError('Use enable or restore')
config_path.write_text(json.dumps(config, indent=2) + '\n')
frappe.connect()
frappe.clear_cache()
frappe.destroy()
print('Disposable browser entitlement: ' + action)
