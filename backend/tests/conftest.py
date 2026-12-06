import os
import tempfile

# Isolate tests from the real catalog/uploads and from the network.
_tmp = tempfile.mkdtemp(prefix="bubududu-tests-")
os.environ["DATA_DIR"] = os.path.join(_tmp, "data")
os.environ["UPLOAD_DIR"] = os.path.join(_tmp, "uploads")
os.environ["ADMIN_PASSWORD"] = "test-pass"
os.environ["GEOIP_LOOKUP_ENABLED"] = "false"
os.environ["EXCHANGE_RATES_LIVE"] = "false"
os.environ.setdefault("STRIPE_SECRET_KEY", "")
