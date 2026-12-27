"""Batch pipeline. Cloud export is restricted to generated synthetic training rows."""

import json, os, httpx
from dotenv import load_dotenv
from train import DATA, generate, clean

load_dotenv()
df = generate()
df.to_csv(DATA / "synthetic.csv", index=False)
features = clean(df).copy()
features["leisure_hours"] = features.social_hours + features.gaming_hours
features["marks_band"] = (features.previous_marks // 10).astype(int)
features.to_csv(DATA / "features.csv", index=False)
features.groupby("marks_band").final_marks.agg(["count", "mean"]).to_csv(
    DATA / "bands.csv"
)
storage = "S3 off · local CSV"
compute = "Databricks off · local pandas"
bucket = os.getenv("S3_BUCKET")
if bucket:
    try:
        import boto3

        boto3.client("s3", region_name=os.getenv("AWS_REGION")).upload_file(
            str(DATA / "synthetic.csv"), bucket, "focusiq/synthetic.csv"
        )
        storage = "S3 uploaded"
    except Exception as e:
        storage = "S3 failed · local CSV"
        print(type(e).__name__)
if storage == "S3 uploaded" and all(
    os.getenv(k) for k in ["DATABRICKS_HOST", "DATABRICKS_TOKEN", "DATABRICKS_JOB_ID"]
):
    try:
        host = os.environ["DATABRICKS_HOST"].rstrip("/")
        if not host.startswith("https://"):
            raise ValueError()
        r = httpx.post(
            host + "/api/2.1/jobs/run-now",
            headers={"Authorization": "Bearer " + os.environ["DATABRICKS_TOKEN"]},
            json={
                "job_id": int(os.environ["DATABRICKS_JOB_ID"]),
                "notebook_params": {"bucket": bucket},
            },
            timeout=20,
        )
        r.raise_for_status()
        compute = "Databricks submitted #" + str(r.json()["run_id"]) + " · local copy"
    except Exception as e:
        compute = "Databricks failed · local pandas"
        print(type(e).__name__)
status = storage + " / " + compute
print(status)
(DATA / "pipeline.json").write_text(json.dumps(status))
