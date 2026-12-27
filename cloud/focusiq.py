# Databricks notebook source
dbutils.widgets.text("bucket", "")
bucket = dbutils.widgets.get("bucket")
assert bucket and "/" not in bucket
root = f"s3://{bucket}/focusiq/"
from pyspark.sql import functions as F

# COMMAND ----------
fields = [
    "previous_marks",
    "attendance",
    "study_hours",
    "social_hours",
    "gaming_hours",
    "sleep_hours",
    "final_marks",
]
raw = spark.read.option("header", True).csv(root + "synthetic.csv")
clean = (
    raw.selectExpr(*[f"try_cast({k} as double) as {k}" for k in fields])
    .na.drop()
    .dropDuplicates()
)
for k in fields:
    clean = clean.filter(F.col(k).between(0, 100))
clean = clean.filter(sum(F.col(k) for k in fields[2:6]) <= 24)

# COMMAND ----------
features = clean.withColumn(
    "leisure_hours", F.col("social_hours") + F.col("gaming_hours")
).withColumn("marks_band", F.floor(F.col("previous_marks") / 10))
bands = features.groupBy("marks_band").agg(
    F.count("*").alias("count"), F.avg("final_marks").alias("mean")
)
features.write.mode("overwrite").parquet(root + "features")
bands.write.mode("overwrite").parquet(root + "bands")
display(bands.orderBy("marks_band"))
