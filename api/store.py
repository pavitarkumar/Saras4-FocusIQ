"""One bounded record per student. Mutations run inside a database transaction."""

import os, json, base64, sqlite3
from pathlib import Path
from dotenv import load_dotenv
import firebase_admin
from firebase_admin import credentials, firestore

load_dotenv()
project = os.environ["FIREBASE_PROJECT_ID"]
mode = os.getenv("STORAGE", "firestore")
if mode not in ("sqlite", "firestore", "postgres"):
    raise ValueError("Invalid STORAGE")
if os.getenv("FIREBASE_AUTH_EMULATOR_HOST"):
    if (
        not project.startswith("demo-")
        or (
            mode != "sqlite"
            and not (
                mode == "firestore"
                and os.getenv("FIRESTORE_EMULATOR_HOST") == "127.0.0.1:8080"
            )
        )
        or os.getenv("RENDER")
    ):
        raise RuntimeError("Auth emulator is only for local demo projects.")
    firebase_admin.initialize_app(options={"projectId": project})
else:
    raw_sa = os.environ["FIREBASE_SERVICE_ACCOUNT_B64"].strip()
    if raw_sa.startswith("{"):
        info = json.loads(raw_sa)
    else:
        b64 = "".join(raw_sa.split())
        b64 += "=" * (-len(b64) % 4)
        info = json.loads(base64.b64decode(b64))
    if "private_key" in info and isinstance(info["private_key"], str):
        info["private_key"] = info["private_key"].replace("\\n", "\n")
    if info.get("project_id") != project:
        raise RuntimeError("Wrong Firebase project")
    if not firebase_admin._apps:
        firebase_admin.initialize_app(credentials.Certificate(info))
if mode == "firestore":
    if os.getenv("FIREBASE_AUTH_EMULATOR_HOST"):
        from google.cloud.firestore import Client
        from google.auth.credentials import AnonymousCredentials

        client = Client(project=project, credentials=AnonymousCredentials())
    else:
        client = firestore.client()
elif mode == "sqlite":
    local = Path("data/accounts.db")
    local.parent.mkdir(exist_ok=True)
    with sqlite3.connect(local) as db:
        db.execute(
            "CREATE TABLE IF NOT EXISTS focusiq_accounts(account_id TEXT PRIMARY KEY,state TEXT NOT NULL)"
        )
else:
    import psycopg


def encode(state):
    payload = json.dumps(state, ensure_ascii=False, separators=(",", ":"))
    if len(payload.encode()) > 950000:
        from fastapi import HTTPException

        raise HTTPException(413, "Reduce the number of app labels.")
    return payload


def firestore_access(key, fn):
    ref = client.collection("focusiq_accounts").document(key)

    def read(tx=None):
        doc = ref.get(transaction=tx)
        return json.loads(doc.get("state")) if doc.exists else {}

    if fn is None:
        return read()

    @firestore.transactional
    def update(tx):
        state = read(tx)
        result = fn(state)
        if state:
            tx.set(ref, {"state": encode(state)})
        else:
            tx.delete(ref)
        return result

    return update(client.transaction())


def access(key, fn=None):
    if mode == "firestore":
        return firestore_access(key, fn)
    pg = mode == "postgres"
    db = (
        psycopg.connect(os.environ["DATABASE_URL"])
        if pg
        else sqlite3.connect(local, timeout=10)
    )
    try:

        def query(sql, args=()):
            return db.execute(sql.replace("?", "%s") if pg else sql, args)

        if fn:
            if pg:
                query("SELECT pg_advisory_xact_lock(hashtextextended(?,0))", (key,))
            else:
                query("BEGIN IMMEDIATE")
        row = query(
            "SELECT state FROM focusiq_accounts WHERE account_id=?", (key,)
        ).fetchone()
        state = json.loads(row[0]) if row else {}
        if fn is None:
            return state
        result = fn(state)
        if state:
            query(
                "INSERT INTO focusiq_accounts VALUES (?,?) ON CONFLICT(account_id) DO UPDATE SET state=excluded.state",
                (key, encode(state)),
            )
        else:
            query("DELETE FROM focusiq_accounts WHERE account_id=?", (key,))
        db.commit()
        return result
    finally:
        db.close()
