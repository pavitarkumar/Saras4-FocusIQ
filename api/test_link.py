"""Local auth boundary tests. Uses a temporary SQLite store and simulated verified claims."""

import os, re, json, tempfile, unittest
from pathlib import Path
from unittest.mock import patch
from concurrent.futures import ThreadPoolExecutor

os.environ.update(
    FIREBASE_PROJECT_ID="demo-focusiq",
    FIREBASE_AUTH_EMULATOR_HOST="127.0.0.1:9099",
    STORAGE="sqlite",
    WEB_ORIGIN="http://localhost:3000",
    BEDROCK_MODEL_ID="",
)
import main, store
from fastapi.testclient import TestClient

api = TestClient(main.app)
A = {"Authorization": "Bearer A"}
B = {"Authorization": "Bearer B"}
PHONE_ONLY = {"Authorization": "Bearer PHONE_ONLY"}
payload = {"day": str(main.now().date()), "apps": {"Instagram": 100, "Study": 200}}
routine = dict(zip(main.FIELDS, [65, 80, 2, 3, 1, 7]))


def mock(token, **kw):
    if token == "PHONE_ONLY":
        return {
            "uid": "P",
            "firebase": {"sign_in_provider": "phone"},
            "phone_number": "+16505550123",
        }
    if token == "EXPIRED":
        raise main.auth.ExpiredIdTokenError("Token expired", cause=None)
    if token == "REVOKED":
        raise main.auth.RevokedIdTokenError("Token revoked")
    if token == "DISABLED":
        raise main.auth.UserDisabledError("User disabled")
    if token == "CERT_ERR":
        raise main.auth.CertificateFetchError("Cert fetch failed", cause=None)
    if token not in ["A", "B"]:
        raise main.auth.InvalidIdTokenError("Invalid token")
    return {
        "uid": token,
        "firebase": {"sign_in_provider": "google.com"},
        "email": f"{token.lower()}@example.com",
    }


class Tests(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory(ignore_cleanup_errors=True)
        self.addCleanup(temp.cleanup)
        store.local = Path(temp.name) / "test.db"
        with store.sqlite3.connect(store.local) as db:
            db.execute(
                "CREATE TABLE focusiq_accounts(account_id TEXT PRIMARY KEY,state TEXT NOT NULL)"
            )
        p = patch.object(main.auth, "verify_id_token", side_effect=mock)
        p.start()
        self.addCleanup(p.stop)
        for user in (A, B):
            api.post("/consent", headers=user)

    def ticket(self):
        qr = api.post("/pair", headers=A).json()
        return {"account": qr["account"], "ticket": qr["ticket"]}

    def link(self):
        t = api.post("/pair/redeem", json=self.ticket()).json()["token"]
        return {"Authorization": "Device " + t}

    def test_auth(self):
        self.assertEqual(api.get("/dashboard").status_code, 401)
        self.assertEqual(api.get("/account", headers=PHONE_ONLY).status_code, 403)
        self.assertEqual(
            api.get("/account", headers={"Authorization": "Bearer EXPIRED"}).status_code,
            401,
        )
        self.assertEqual(
            api.get("/account", headers={"Authorization": "Bearer REVOKED"}).status_code,
            401,
        )
        self.assertEqual(
            api.get("/account", headers={"Authorization": "Bearer DISABLED"}).status_code,
            403,
        )
        self.assertEqual(
            api.get("/account", headers={"Authorization": "Bearer CERT_ERR"}).status_code,
            503,
        )
        self.assertEqual(
            api.get("/account", headers={"Authorization": "Bearer BAD"}).status_code,
            401,
        )
        self.assertEqual(api.get("/account", headers=A).status_code, 200)
        self.assertEqual(api.get("/dashboard", headers=self.link()).status_code, 401)
        self.assertEqual(api.post("/usage", json=payload, headers=A).status_code, 401)

    def test_qr_and_ending_format(self):
        acc = api.get("/account", headers=A).json()
        pair = api.post("/pair", headers=A).json()
        dash = api.get("/dashboard?source=android", headers=A).json()
        self.assertRegex(acc["ending"], r"^[0-9]{4}$")
        self.assertEqual(acc["ending"], pair["ending"])
        self.assertEqual(acc["ending"], dash["ending"])
        self.assertRegex(pair["account"], r"^[0-9a-f]{64}$")
        self.assertRegex(pair["ticket"], r"^[A-Za-z0-9_-]{43}$")
        qr_json = json.dumps(
            {
                "v": 2,
                "api": "https://api.example.com",
                "account": pair["account"],
                "ticket": pair["ticket"],
                "ending": pair["ending"],
            }
        )
        self.assertLess(len(qr_json), 900)

    def test_replay_race(self):
        ticket = self.ticket()
        with ThreadPoolExecutor(2) as pool:
            statuses = pool.map(
                lambda _: api.post("/pair/redeem", json=ticket).status_code, range(2)
            )
        self.assertEqual(sorted(statuses), [200, 401])

    def test_expiry(self):
        ticket = self.ticket()
        store.access(main.digest("A"), lambda s: s.update(expires=0))
        self.assertEqual(api.post("/pair/redeem", json=ticket).status_code, 401)

    def test_isolation_and_no_duplicate_usage(self):
        token = self.link()
        r1 = api.post("/usage", headers=token, json=payload)
        self.assertEqual(r1.status_code, 200)
        self.assertEqual(r1.json()["seconds"], 300)
        # Backdate last sync beyond 3s cooldown before second cumulative snapshot
        store.access(
            main.digest("A"),
            lambda s: s.update(last=(main.now() - main.timedelta(seconds=5)).isoformat()),
        )
        # Second cumulative snapshot replaces the first instead of summing
        updated = {"day": payload["day"], "apps": {"Instagram": 150, "Study": 250}}
        r2 = api.post("/usage", headers=token, json=updated)
        self.assertEqual(r2.status_code, 200)
        self.assertEqual(r2.json()["seconds"], 400)
        api.post("/predict", headers=A, json=routine)
        a, b = [api.get("/dashboard?source=android", headers=h).json() for h in (A, B)]
        self.assertTrue(a["apps"] and a["saved"]["predictions"])
        self.assertEqual(sum(x["seconds"] for x in a["apps"]), 400)
        self.assertFalse(b["apps"] or b["saved"]["predictions"] or b["linked"])
        # Cross-account device token forgery rejected
        forged = {"Authorization": "Device " + main.digest("B") + "." + token["Authorization"].split(".")[1]}
        self.assertEqual(api.post("/usage", headers=forged, json=payload).status_code, 401)

    def test_replace_and_revoke(self):
        old, new = self.link(), self.link()
        self.assertEqual(api.post("/usage", headers=old, json=payload).status_code, 401)
        self.assertEqual(api.delete("/device", headers=new).status_code, 200)
        self.assertEqual(api.post("/usage", headers=new, json=payload).status_code, 401)
        # Website DELETE /pair also revokes device and pending tickets
        active = self.link()
        self.assertEqual(api.delete("/pair", headers=A).status_code, 200)
        self.assertEqual(api.post("/usage", headers=active, json=payload).status_code, 401)

    def test_delete(self):
        token = self.link()
        api.post("/usage", headers=token, json=payload)
        api.delete("/consent", headers=A)
        self.assertEqual(api.get("/dashboard", headers=A).status_code, 403)
        self.assertEqual(
            api.post("/usage", headers=token, json=payload).status_code, 401
        )

    def test_limits(self):
        self.assertEqual(
            api.post(
                "/usage", headers=self.link(), json=payload | {"apps": {"X": 86401}}
            ).status_code,
            422,
        )
        self.assertEqual(
            api.post(
                "/predict", headers=A, json=routine | {"sleep_hours": 23}
            ).status_code,
            422,
        )
        body = routine | dict(
            target=100, exam_date=str(main.now().date() + main.timedelta(days=30))
        )
        self.assertTrue(api.post("/plan", headers=A, json=body).json()["limited"])


if __name__ == "__main__":
    unittest.main()
