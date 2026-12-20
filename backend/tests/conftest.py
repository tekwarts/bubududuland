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

# The live shop seeds a new database with the real catalog; tests use a fixed mock one.
import app.catalog  # noqa: E402
from mock_catalog import MOCK_PRODUCTS  # noqa: E402

app.catalog.SEED_PRODUCTS = MOCK_PRODUCTS
