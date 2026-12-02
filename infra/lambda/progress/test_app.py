"""Unit tests for the progress Lambda, with boto3 replaced by an in-memory table.

  python3 -m unittest discover -s infra/lambda/progress
"""
import base64
import json
import os
import sys
import types
import unittest

os.environ.update(TABLE="t", REGION="us-east-1", USER_POOL_ID="us-east-1_abc", CLIENT_ID="client123")


class FakeTable:
    def __init__(self):
        self.items = {}

    def get_item(self, Key, ConsistentRead=False):
        it = self.items.get(Key["sub"])
        return {"Item": dict(it)} if it else {}

    def put_item(self, Item):
        self.items[Item["sub"]] = dict(Item)

    def delete_item(self, Key):
        self.items.pop(Key["sub"], None)


FAKE = FakeTable()
sys.modules["boto3"] = types.SimpleNamespace(resource=lambda name: types.SimpleNamespace(Table=lambda n: FAKE))
sys.path.insert(0, os.path.dirname(__file__))
import app  # noqa: E402


def ev(method, path, sub="user-1", body=None, ctype="application/json", b64=False):
    e = {"rawPath": path, "requestContext": {"http": {"method": method}}, "headers": {}}
    if sub:
        e["requestContext"]["authorizer"] = {"jwt": {"claims": {"sub": sub}}}
    if ctype:
        e["headers"]["Content-Type"] = ctype
    if body is not None:
        e["body"] = base64.b64encode(body.encode()).decode() if b64 else body
        e["isBase64Encoded"] = b64
    return e


def backup(**keys):
    return json.dumps({"app": "the-daily-catholic", "v": 2, "exported": "x", "keys": keys or {"bpm.habit": '{"days":{}}'}})


class T(unittest.TestCase):
    def setUp(self):
        FAKE.items.clear()

    def test_config_is_public(self):
        r = app.handler(ev("GET", "/api/config", sub=None), None)
        self.assertEqual(r["statusCode"], 200)
        self.assertEqual(json.loads(r["body"]), {"region": "us-east-1", "userPoolId": "us-east-1_abc", "clientId": "client123"})

    def test_progress_needs_sign_in(self):
        for m in ("GET", "PUT", "DELETE"):
            self.assertEqual(app.handler(ev(m, "/api/progress", sub=None, body=backup()), None)["statusCode"], 401)

    def test_get_when_nothing_saved(self):
        r = app.handler(ev("GET", "/api/progress"), None)
        self.assertEqual((r["statusCode"], json.loads(r["body"])), (200, {"data": None}))

    def test_put_then_get_round_trip_and_drops_device_keys(self):
        body = backup(**{"bpm.habit": '{"days":{"2026-12-01":["game"]}}', "bpm.acct": '{"refresh":"secret"}', "bpm.g.loaves": "{}"})
        r = app.handler(ev("PUT", "/api/progress", body=body), None)
        self.assertEqual(r["statusCode"], 200)
        got = json.loads(app.handler(ev("GET", "/api/progress"), None)["body"])
        self.assertEqual(set(got["data"]["keys"]), {"bpm.habit", "bpm.g.loaves"})
        self.assertEqual(got["data"]["app"], "the-daily-catholic")
        self.assertIsInstance(got["updated"], int)

    def test_base64_body(self):
        self.assertEqual(app.handler(ev("PUT", "/api/progress", body=backup(), b64=True), None)["statusCode"], 200)

    def test_each_person_sees_only_their_own(self):
        app.handler(ev("PUT", "/api/progress", sub="a", body=backup()), None)
        r = app.handler(ev("GET", "/api/progress", sub="b"), None)
        self.assertEqual(json.loads(r["body"]), {"data": None})

    def test_rejects(self):
        cases = [
            (ev("PUT", "/api/progress", body=backup(), ctype="text/plain"), 415),
            (ev("PUT", "/api/progress", body="not json"), 400),
            (ev("PUT", "/api/progress", body=json.dumps({"app": "other", "keys": {"bpm.x": "1"}})), 400),
            (ev("PUT", "/api/progress", body=json.dumps({"app": "the-daily-catholic", "keys": {"evil": "1"}})), 400),
            (ev("PUT", "/api/progress", body=json.dumps({"app": "the-daily-catholic", "keys": {"bpm.x": 5}})), 400),
            (ev("PUT", "/api/progress", body=json.dumps({"app": "the-daily-catholic", "keys": {"bpm.acct": "x"}})), 400),
            (ev("PUT", "/api/progress", body=json.dumps([1, 2])), 400),
            (ev("PUT", "/api/progress", body=backup(**{"bpm.big": "x" * (351 * 1024)})), 413),
            (ev("POST", "/api/progress", body=backup()), 405),
            (ev("GET", "/api/other"), 404),
        ]
        for e, code in cases:
            self.assertEqual(app.handler(e, None)["statusCode"], code, e.get("body", "")[:80])
        self.assertEqual(FAKE.items, {})

    def test_delete(self):
        app.handler(ev("PUT", "/api/progress", body=backup()), None)
        self.assertEqual(app.handler(ev("DELETE", "/api/progress"), None)["statusCode"], 200)
        self.assertEqual(FAKE.items, {})
        self.assertEqual(app.handler(ev("DELETE", "/api/progress"), None)["statusCode"], 200)  # already gone is fine

    def test_never_403(self):
        for e in (ev("GET", "/api/progress", sub=None), ev("PATCH", "/api/progress"), ev("PUT", "/api/progress", body="x")):
            self.assertNotEqual(app.handler(e, None)["statusCode"], 403)


if __name__ == "__main__":
    unittest.main()
