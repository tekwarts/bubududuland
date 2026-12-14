"""Cloud Run hosting: serving the built frontend, and the Firestore KV backend.

The Firestore test talks to a real database and only runs when
FIRESTORE_TEST_PROJECT is set (e.g. against the "staging" database).
"""

import os
import uuid

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from app.main import _mount_frontend


@pytest.fixture
def spa_client(tmp_path):
    (tmp_path / "assets").mkdir()
    (tmp_path / "assets" / "app.js").write_text("console.log(1)")
    (tmp_path / "index.html").write_text("<html>shop</html>")
    (tmp_path / "images").mkdir()
    (tmp_path / "images" / "bubu.png").write_bytes(b"\x89PNG")
    (tmp_path.parent / "secret.txt").write_text("nope")
    app = FastAPI()

    @app.get("/api/health")
    def health():
        return {"ok": True}

    _mount_frontend(app, tmp_path)
    return TestClient(app)


def test_spa_serves_routes_assets_and_files(spa_client):
    assert spa_client.get("/api/health").json() == {"ok": True}
    assert spa_client.get("/").text == "<html>shop</html>"
    admin = spa_client.get("/admin")
    assert admin.text == "<html>shop</html>" and admin.headers["cache-control"] == "no-cache"
    assert spa_client.get("/assets/app.js").text == "console.log(1)"
    assert spa_client.get("/images/bubu.png").content == b"\x89PNG"
    assert spa_client.get("/api/nope").status_code == 404


def test_spa_does_not_escape_dist(spa_client):
    res = spa_client.get("/../secret.txt")
    assert "nope" not in res.text
    res = spa_client.get("/%2e%2e/secret.txt")
    assert "nope" not in res.text


@pytest.mark.skipif(not os.environ.get("FIRESTORE_TEST_PROJECT"), reason="needs a real Firestore")
def test_firestore_kv_round_trip():
    from app.firestore_kv import FirestoreKV

    kv = FirestoreKV(project=os.environ["FIRESTORE_TEST_PROJECT"], database=os.environ.get("FIRESTORE_TEST_DATABASE", "staging"))
    k = f"test:{uuid.uuid4().hex}"
    try:
        assert kv.get(k) is None
        assert kv.set(k, {"a": [1, "ü"]}, nx=True) is True
        assert kv.set(k, {"b": 2}, nx=True) is False
        assert kv.get(k) == {"a": [1, "ü"]}
        assert kv.mget([k, k + "x"]) == [{"a": [1, "ü"]}, None]
        kv.push_front(k + ":l", "o1", 2)
        kv.push_front(k + ":l", "o2", 2)
        kv.push_front(k + ":l", "o3", 2)
        assert kv.range(k + ":l", 10) == ["o3", "o2"]
        kv.list_remove(k + ":l", "o3")
        assert kv.range(k + ":l", 10) == ["o2"]
        kv.set_counter(k + ":c", 5)
        assert kv.incr(k + ":c", -2) == 3
        assert kv.counters([k + ":c", k + ":none"]) == [3, None]
        assert kv.incr(k + ":t", 1, ttl_seconds=60) == 1
        assert kv.incr(k + ":t", 1, ttl_seconds=60) == 2
    finally:
        for suffix in ("", ":l"):
            kv.delete(k + suffix)
        for suffix in (":c", ":t"):
            kv._cref(k + suffix).delete()
