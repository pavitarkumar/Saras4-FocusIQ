import os, json, secrets, time, hashlib, logging
from datetime import date, datetime, timedelta
from typing import Literal
from zoneinfo import ZoneInfo
from fastapi import FastAPI, Depends, Header, HTTPException, Request
from fastapi.responses import JSONResponse
from collections import Counter
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, ConfigDict, Field, model_validator
from firebase_admin import auth, exceptions as fb_exceptions
import joblib, pandas as pd
from store import access, mode
from train import DATA, train, FIELDS
from coach import compare

zone = ZoneInfo("Asia/Kolkata")


def now():
    return datetime.now(zone)


def digest(secret):
    return hashlib.sha256(secret.encode()).hexdigest()


path = DATA / "model.joblib"
model, metrics = joblib.load(path) if path.exists() else train()
app = FastAPI(title="FocusIQ 2")
app.add_middleware(
    CORSMiddleware,
    allow_origins=[os.environ["WEB_ORIGIN"].rstrip("/")],
    allow_methods=["GET", "POST", "DELETE"],
    allow_headers=["Authorization", "Content-Type"],
)


# In-process guard for a small college deployment. Keep provider quotas too.
bucket = Counter()
window = 0


@app.middleware("http")
async def privacy(request, call_next):
    global window
    if request.method != "OPTIONS" and request.url.path != "/health":
        minute = int(time.monotonic() // 60)
        if minute != window:
            bucket.clear()
            window = minute
        route = request.url.path
        peer = request.client.host if request.client else "unknown"
        if len(bucket) > 50000:
            return JSONResponse({"detail": "Server busy."}, status_code=429)
        key = (peer, "exchange" if route == "/pair/redeem" else "all")
        bucket[key] += 1
        if bucket[key] > (50 if route == "/pair/redeem" else 900):
            return JSONResponse(
                {"detail": "Slow down and try again in a minute."}, status_code=429
            )
        size = request.headers.get("content-length", "0")
        if not size.isdigit() or len(size) > 8 or int(size) > 150000:
            return JSONResponse({"detail": "Request too large."}, status_code=413)
    response = await call_next(request)
    response.headers["Cache-Control"] = "no-store"
    return response


log = logging.getLogger("focusiq.auth")


def ending_code(account_key: str) -> str:
    return str(int(account_key[:8], 16) % 10000).zfill(4)


def _auth_fail(request: Request, status: int, detail: str, exc: Exception | None = None):
    req_id = secrets.token_hex(6)
    exc_name = type(exc).__name__ if exc else "AuthValidation"
    log.warning(
        "auth_error req_id=%s path=%s status=%s exc=%s emulator=%s",
        req_id,
        request.url.path,
        status,
        exc_name,
        bool(os.getenv("FIREBASE_AUTH_EMULATOR_HOST")),
    )
    raise HTTPException(status, detail)


def student(request: Request, authorization: str = Header("")):
    if not authorization.startswith("Bearer ") or len(authorization) <= 7:
        _auth_fail(request, 401, "Missing or invalid Authorization header. Sign in with Google.")
    token = authorization[7:].strip()
    if not token:
        _auth_fail(request, 401, "Missing Firebase ID token. Sign in with Google.")
    try:
        claims = auth.verify_id_token(token, check_revoked=True)
    except auth.ExpiredIdTokenError as exc:
        _auth_fail(request, 401, "Firebase token expired. Please refresh or sign in again.", exc)
    except auth.RevokedIdTokenError as exc:
        _auth_fail(request, 401, "Firebase session revoked. Sign in again.", exc)
    except auth.UserDisabledError as exc:
        _auth_fail(request, 403, "This Google account is disabled.", exc)
    except auth.CertificateFetchError as exc:
        _auth_fail(request, 503, "Unable to fetch Firebase signing certificates.", exc)
    except auth.InsufficientPermissionError as exc:
        _auth_fail(request, 500, "Firebase Admin SDK lacks permission to verify sessions.", exc)
    except auth.InvalidIdTokenError as exc:
        msg = str(exc).lower()
        if any(k in msg for k in ("audience", "issuer", "project")) or os.getenv(
            "FIREBASE_AUTH_EMULATOR_HOST"
        ):
            _auth_fail(
                request,
                401,
                "Firebase project mismatch or invalid token. Check backend Firebase configuration.",
                exc,
            )
        _auth_fail(request, 401, "Invalid Firebase token. Sign in again.", exc)
    except fb_exceptions.FirebaseError as exc:
        _auth_fail(request, 503, "Firebase authentication service error.", exc)
    except ValueError as exc:
        _auth_fail(request, 401, "Malformed Firebase token. Sign in again.", exc)

    provider = claims.get("firebase", {}).get("sign_in_provider")
    if provider != "google.com":
        _auth_fail(request, 403, "Google Sign-In is required for this account.")
    uid = claims.get("uid")
    if not uid or not isinstance(uid, str):
        _auth_fail(request, 401, "Invalid Firebase token claims.")
    return digest(uid)


def require(state):
    if not state.get("consent"):
        raise HTTPException(403, "Accept consent first.")
    return state


@app.get("/health")
def health():
    return {"ready": True}


@app.get("/account")
def account(key=Depends(student)):
    return {"consent": bool(access(key).get("consent")), "ending": ending_code(key)}


@app.post("/consent")
def accept(key=Depends(student)):
    access(key, lambda s: s.setdefault("consent", now().isoformat()))
    return {"consent": True}


@app.delete("/consent")
def erase(key=Depends(student)):
    access(key, lambda s: s.clear())
    return {"consent": False}


@app.post("/pair")
def pair(key=Depends(student)):
    ticket = secrets.token_urlsafe(32)
    expires = int(time.time()) + 120

    def issue(s):
        require(s)
        s["ticket"] = digest(ticket)
        s["expires"] = expires

    access(key, issue)
    return dict(
        account=key, ticket=ticket, expires=expires, ending=ending_code(key)
    )


class Strict(BaseModel):
    model_config = ConfigDict(extra="forbid", allow_inf_nan=False)


class Exchange(Strict):
    account: str = Field(pattern="^[a-f0-9]{64}$")
    ticket: str = Field(pattern="^[a-zA-Z0-9_-]{43}$")


@app.post("/pair/redeem")
def redeem(p: Exchange):
    secret = secrets.token_urlsafe(32)

    def claim(s):
        if not secrets.compare_digest(
            s.get("ticket", ""), digest(p.ticket)
        ) or time.time() >= s.get("expires", 0):
            raise HTTPException(401, "QR expired or already used.")
        require(s)
        del s["ticket"], s["expires"]
        s["device"] = digest(secret)
        s["linked"] = now().isoformat()
        s.pop("last", None)

    access(p.account, claim)
    return {"token": p.account + "." + secret}


def unlink(s):
    for field in ["device", "linked", "last", "ticket", "expires"]:
        s.pop(field, None)


@app.delete("/pair")
def disconnect(key=Depends(student)):
    access(key, unlink)
    return {"linked": False}


def device(authorization: str = Header("")):
    import re

    match = re.fullmatch(r"Device ([a-f0-9]{64})\.([a-zA-Z0-9_-]{43})", authorization)
    if not match:
        raise HTTPException(401, "Scan a new QR.")
    key, token = match.groups()

    def commit(fn):
        def checked(s):
            if not secrets.compare_digest(s.get("device", ""), digest(token)):
                raise HTTPException(401, "Device revoked.")
            return fn(require(s))

        return access(key, checked)

    return commit


@app.delete("/device")
def forget(commit=Depends(device)):
    commit(unlink)
    return {"linked": False}


class Snapshot(Strict):
    apps: dict[str, int] = Field(max_length=500)
    day: date


def record(s, p, source):
    require(s)
    today = now().date()
    if (
        p.day > today
        or p.day < today - timedelta(days=6)
        or (source == "android" and p.day != today)
    ):
        raise HTTPException(422, "Check device date and time.")
    if (
        any(not k.strip() or len(k) > 150 or v < 0 for k, v in p.apps.items())
        or sum(p.apps.values()) > 86400
    ):
        raise HTTPException(422, "Invalid app name or total exceeds 24 hours.")
    if len(json.dumps(p.apps, ensure_ascii=False).encode()) > 45000:
        raise HTTPException(413, "Too many app names.")
    stamp = now().isoformat()
    if source == "android":
        if (
            s.get("last")
            and (now() - datetime.fromisoformat(s["last"])).total_seconds() < 3
        ):
            raise HTTPException(429, "Wait before retrying.")
        s["last"] = stamp
    rows = s.setdefault(source, {})
    rows[str(p.day)] = [p.apps, stamp]
    s[source] = {k: v for k, v in rows.items() if k >= str(today - timedelta(days=6))}
    return {"seconds": sum(p.apps.values())}


@app.post("/usage")
def usage(p: Snapshot, commit=Depends(device)):
    return commit(lambda s: record(s, p, "android"))


@app.post("/demo")
def demo(p: Snapshot, key=Depends(student)):
    return access(key, lambda s: record(s, p, "synthetic"))


def category(name):
    name = name.lower()
    if any(
        s in name
        for s in ["leetcode", "classroom", "coursera", "notion", "anki", "khan academy"]
    ):
        return "Productive"
    if any(
        s in name
        for s in [
            "instagram",
            "facebook",
            "snapchat",
            "tiktok",
            "reddit",
            "gaming",
            "games",
            "pubg",
            "minecraft",
        ]
    ):
        return "Non-productive"
    return "Other"


@app.get("/dashboard")
def dashboard(
    source: Literal["android", "synthetic"] = "android", key=Depends(student)
):
    today = now().date()
    state = require(access(key))
    byday = state.get(source, {})
    apps, updated = byday.get(str(today), ({}, None))
    trend = []
    for i in reversed(range(7)):
        d = str(today - timedelta(days=i))
        trend.append(
            dict(
                day=d,
                minutes=(
                    round(sum(byday[d][0].values()) / 60, 1) if d in byday else None
                ),
            )
        )
    status = DATA / "pipeline.json"
    return dict(
        source=source,
        ending=ending_code(key),
        updated=updated,
        today=str(today),
        trend=trend,
        metrics=metrics,
        apps=[
            dict(name=k, seconds=v, category=category(k))
            for k, v in sorted(apps.items(), key=lambda x: -x[1])
        ],
        db={
            "firestore": "Firebase Firestore",
            "sqlite": "Local SQLite",
            "postgres": "Supabase PostgreSQL",
        }[mode],
        linked=state.get("linked"),
        last=state.get("last"),
        pending=state.get("expires", 0) > time.time(),
        saved={k: state.get(k, []) for k in ["predictions", "plans"]},
        history={
            day: record[0]
            for day, record in byday.items()
            if day >= str(today - timedelta(days=6))
        },
        pipeline=(
            json.loads(status.read_text())
            if status.exists()
            else "S3 & Databricks off · local CSV"
        ),
        coach=(
            "Bedrock configured"
            if os.getenv("BEDROCK_MODEL_ID")
            else "Bedrock off · local planner"
        ),
    )


class Routine(Strict):
    previous_marks: float = Field(ge=0, le=100)
    attendance: float = Field(ge=0, le=100)
    study_hours: float = Field(ge=0, le=24)
    social_hours: float = Field(ge=0, le=24)
    gaming_hours: float = Field(ge=0, le=24)
    sleep_hours: float = Field(ge=0, le=24)

    @model_validator(mode="after")
    def check(self):
        if sum(getattr(self, f) for f in FIELDS[2:]) > 24:
            raise ValueError("Daily hours cannot exceed 24")
        return self


class Goal(Routine):
    target: float = Field(ge=0, le=100)
    exam_date: date


def save(key, table, payload, result):
    def save_record(s):
        require(s)
        entry = {
            "created": now().isoformat(),
            "inputs": payload.model_dump(mode="json"),
            "output": result,
        }
        s[table] = [entry] + s.get(table, [])[:4]

    access(key, save_record)
    return result


@app.post("/predict")
def predict(p: Routine, preview: bool = False, key=Depends(student)):
    require(access(key))
    frame = pd.DataFrame([p.model_dump()])[FIELDS]
    score = float(model.predict(frame)[0])
    effects = (frame.iloc[0] - model.focus_mean) * model.coef_
    result = dict(
        score=round(max(0, min(score, 100)), 2), effects=effects.round(2).to_dict()
    )
    return result if preview else save(key, "predictions", p, result)


@app.post("/plan")
def plan(p: Goal, key=Depends(student)):
    require(access(key))
    bucket[("plan", key)] += 1
    if bucket[("plan", key)] > 6:
        raise HTTPException(429, "Wait a minute before generating another plan.")
    days = (p.exam_date - now().date()).days
    if days < 1:
        raise HTTPException(422, "Choose a future exam date.")
    return save(
        key,
        "plans",
        p,
        compare(model, p.model_dump(include=set(FIELDS)), p.target, days),
    )
