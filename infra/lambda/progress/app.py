"""Optional accounts: the cloud copy of a person's Daily Catholic progress backup.

Behind an API Gateway HTTP API (payload format 2.0), reached same-origin through CloudFront at /api/*.
  GET    /api/config    no sign-in; {region, userPoolId, clientId} so the site needs no hand-copied ids
  GET    /api/progress  the saved backup, or {"data": null} when there is none yet
  PUT    /api/progress  replace it (the app always merges with the saved copy before it uploads)
  DELETE /api/progress  delete it (part of "Delete my account")
The progress routes sit behind a Cognito JWT authorizer, so the person is the token's `sub` and nothing else.
The stored item is the same JSON as the app's backup file, minus the keys it keeps on the device only.
Never answers 403: CloudFront turns 403s into the site's index page.
"""
import base64
import json
import os
import time

import boto3

MAX_BYTES = 350 * 1024  # a DynamoDB item holds 400 KB; a real backup is a few KB
APP = "the-daily-catholic"
# keys the app never puts in the cloud copy (sign-in tokens, and what stays on the device by promise)
DEVICE_ONLY = ("bpm.acct",)

_table = None


def table():
    global _table
    if _table is None:
        _table = boto3.resource("dynamodb").Table(os.environ["TABLE"])
    return _table


def reply(status, body=None):
    out = {"statusCode": status, "headers": {"cache-control": "no-store"}}
    if body is not None:
        out["headers"]["content-type"] = "application/json"
        out["body"] = body if isinstance(body, str) else json.dumps(body, separators=(",", ":"))
    return out


def sub_of(event):
    claims = (((event.get("requestContext") or {}).get("authorizer") or {}).get("jwt") or {}).get("claims") or {}
    sub = claims.get("sub")
    return sub if isinstance(sub, str) and 0 < len(sub) <= 128 else None


def header(event, name):
    for k, v in (event.get("headers") or {}).items():
        if k.lower() == name:
            return v or ""
    return ""


def clean(raw):
    """The body as a backup object with only the app's own keys, or None if it is not one."""
    try:
        data = json.loads(raw)
    except (ValueError, UnicodeDecodeError):
        return None
    if not isinstance(data, dict) or data.get("app") != APP or not isinstance(data.get("keys"), dict):
        return None
    keys = {}
    for k, v in data["keys"].items():
        if not isinstance(k, str) or not isinstance(v, str) or not k.startswith("bpm.") or len(k) > 200:
            return None
        if k.startswith(DEVICE_ONLY):
            continue
        keys[k] = v
    if not keys:
        return None
    v = data.get("v")
    return {"app": APP, "v": v if isinstance(v, int) else 0, "keys": keys}


def handler(event, context):
    http = (event.get("requestContext") or {}).get("http") or {}
    method, path = http.get("method", ""), event.get("rawPath", "")

    if path == "/api/config":
        if method != "GET":
            return reply(405, {"error": "method"})
        return reply(200, {"region": os.environ["REGION"], "userPoolId": os.environ["USER_POOL_ID"], "clientId": os.environ["CLIENT_ID"]})

    if path != "/api/progress":
        return reply(404, {"error": "not found"})
    sub = sub_of(event)
    if not sub:
        return reply(401, {"error": "sign in"})

    if method == "GET":
        item = table().get_item(Key={"sub": sub}, ConsistentRead=True).get("Item")
        if not item:
            return reply(200, {"data": None})
        # the stored text is already JSON; it is passed through as it was saved
        return reply(200, '{"updated":%d,"data":%s}' % (int(item.get("updated", 0)), item["data"]))

    if method == "PUT":
        if not header(event, "content-type").lower().startswith("application/json"):
            return reply(415, {"error": "send application/json"})
        body = event.get("body") or ""
        try:
            raw = base64.b64decode(body) if event.get("isBase64Encoded") else body.encode("utf-8")
        except (ValueError, TypeError):
            return reply(400, {"error": "bad body"})
        if len(raw) > MAX_BYTES:
            return reply(413, {"error": "too large"})
        data = clean(raw)
        if data is None:
            return reply(400, {"error": "not a Daily Catholic backup"})
        text = json.dumps(data, separators=(",", ":"), ensure_ascii=False)
        if len(text.encode("utf-8")) > MAX_BYTES:
            return reply(413, {"error": "too large"})
        now = int(time.time() * 1000)
        table().put_item(Item={"sub": sub, "data": text, "updated": now})
        return reply(200, {"updated": now})

    if method == "DELETE":
        table().delete_item(Key={"sub": sub})
        return reply(200, {"deleted": True})

    return reply(405, {"error": "method"})
