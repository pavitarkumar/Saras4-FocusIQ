"""Write a local .env from a downloaded service account without printing secrets."""

from pathlib import Path
import base64, json, sys
from dotenv import set_key

if len(sys.argv) != 2:
    raise SystemExit("Supply the full path to the downloaded service account JSON.")
raw = Path(sys.argv[1]).read_bytes()
obj = json.loads(raw)
if obj.get("type") != "service_account" or not obj.get("private_key"):
    raise SystemExit("Expected the Firebase Admin service account JSON file.")
p = Path(__file__).with_name(".env")
if not p.exists():
    p.write_bytes(p.with_name(".env.example").read_bytes())
set_key(str(p), "FIREBASE_PROJECT_ID", obj["project_id"], quote_mode="never")
set_key(
    str(p),
    "FIREBASE_SERVICE_ACCOUNT_B64",
    base64.b64encode(raw).decode(),
    quote_mode="never",
)
print("Updated api/.env. Keep it private.")
