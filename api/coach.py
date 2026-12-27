import os, json
import pandas as pd
from train import FIELDS


def compare(model, profile, target, days):
    # Shift up to two hours in 15-minute steps. Preserve sleep and total hours.
    options = []
    for i in range(9):
        for j in range(9 - i):
            row = profile.copy()
            row["social_hours"] -= i / 4
            row["gaming_hours"] -= j / 4
            row["study_hours"] += (i + j) / 4
            if min(row.values()) >= 0 and (i + j == 0 or row["study_hours"] <= 6):
                options.append(row)
    scores = model.predict(pd.DataFrame(options)[FIELDS]).clip(0, 100)
    choices = [
        dict(
            study=r["study_hours"],
            social=r["social_hours"],
            gaming=r["gaming_hours"],
            extra=round((r["study_hours"] - profile["study_hours"]) * 60),
            score=round(float(s), 2),
        )
        for r, s in zip(options, scores)
    ]
    best = max(choices, key=lambda c: c["score"])
    goal = min(target, best["score"])
    feasible = sorted(
        [c for c in choices if c["score"] >= goal],
        key=lambda c: (c["extra"], -c["score"]),
    )
    shortlist = [c for c in feasible if c["extra"] == feasible[0]["extra"]]
    chosen = shortlist[0]
    engine = "Local planner"
    if os.getenv("BEDROCK_MODEL_ID"):
        try:
            import boto3
            from botocore.config import Config

            client = boto3.client(
                "bedrock-runtime",
                region_name=os.getenv("AWS_REGION"),
                config=Config(
                    connect_timeout=3, read_timeout=12, retries={"max_attempts": 0}
                ),
            )
            prompt = (
                "Compare these model-scored study routines. Choose the index from allowed "
                "that best balances remaining leisure and score. Return JSON only with "
                "index (zero based integer into allowed) and tip (one short study tip, no scores or promises). "
                + json.dumps(
                    dict(
                        days=days,
                        goal=goal,
                        baseline=choices[0],
                        maximum=best,
                        allowed=shortlist,
                    )
                )
            )
            result = client.converse(
                modelId=os.environ["BEDROCK_MODEL_ID"],
                messages=[{"role": "user", "content": [{"text": prompt}]}],
                inferenceConfig={"temperature": 0, "maxTokens": 180},
            )
            answer = json.loads(result["output"]["message"]["content"][0]["text"])
            index = answer["index"]
            if (
                type(index) != int
                or not 0 <= index < len(shortlist)
                or not isinstance(answer["tip"], str)
            ):
                raise ValueError()
            chosen = shortlist[index]
            tip = answer["tip"][:300]
            engine = "Amazon Bedrock"
        except Exception:
            engine = "Local planner (Bedrock unavailable)"
    if engine.startswith("Local"):
        tip = (
            "Move your first saved block to practice questions. Keep your sleep schedule."
            if chosen["extra"]
            else "Keep your routine and review mistakes after each practice session."
        )
    minutes = round(chosen["study"] * 60)
    return dict(
        engine=engine,
        tip=tip,
        goal=goal,
        limited=target > goal,
        days=days,
        compared=len(choices),
        baseline=choices[0]["score"],
        routine=chosen,
        schedule={
            "Review notes": minutes // 4,
            "Practice questions": minutes - minutes // 2,
            "Correct mistakes": minutes // 2 - minutes // 4,
        },
    )
