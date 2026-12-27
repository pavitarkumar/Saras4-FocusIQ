"""Run after browser consent. Sends cumulative synthetic snapshots only."""

import os, time, random, httpx
from datetime import datetime, timedelta
from zoneinfo import ZoneInfo
from dotenv import load_dotenv

load_dotenv()
rng = random.Random()
zone = ZoneInfo("Asia/Kolkata")


def today():
    return datetime.now(zone).date()


def sample():
    return {
        k: rng.randint(120, v * 60)
        for k, v in dict(
            Instagram=120, LeetCode=90, YouTube=80, Gaming=55, Notion=50
        ).items()
    }


with httpx.Client(
    base_url=os.getenv("API_URL", "http://127.0.0.1:8000"),
    headers={
        "Authorization": "Bearer "
        + __import__("getpass").getpass("Temporary Firebase ID token: ")
    },
    timeout=45,
    trust_env=False,
) as client:

    def send(day, apps):
        r = client.post("/demo", json=dict(day=str(day), apps=apps))
        if r.status_code == 403:
            raise SystemExit("Open the website and accept consent first.")
        r.raise_for_status()
        print("synthetic", day, r.json(), flush=True)

    day = today()
    for i in range(6, 0, -1):
        send(day - timedelta(days=i), sample())
    apps = sample()
    while True:
        if day != today():
            day, apps = today(), sample()
        send(day, apps)
        time.sleep(4)
        if sum(apps.values()) <= 86400 - 4:
            apps[rng.choice(list(apps))] += 4
