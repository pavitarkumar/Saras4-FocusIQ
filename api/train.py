"""Run from api/. All inputs are daily averages in hours or percentages."""

from pathlib import Path
import argparse, joblib, numpy as np, pandas as pd
from sklearn.linear_model import LinearRegression
from sklearn.model_selection import train_test_split
from sklearn.metrics import mean_absolute_error, r2_score

FIELDS = [
    "previous_marks",
    "attendance",
    "study_hours",
    "social_hours",
    "gaming_hours",
    "sleep_hours",
]
COLUMNS = FIELDS + ["final_marks"]
DATA = Path("data")
DATA.mkdir(exist_ok=True)


def generate():
    rng = np.random.default_rng(42)

    def sample(mu, sd, lo, hi):
        return rng.normal(mu, sd, 1000).clip(lo, hi)

    prev = sample(68, 14, 20, 99)
    att = sample(80, 11, 35, 100)
    study = sample(2.6, 1.25, 0, 6)
    social = sample(2.7, 1.3, 0, 6)
    game = sample(1, 0.9, 0, 3)
    sleep = sample(7.2, 1, 4, 9)
    final = (
        13
        + 0.51 * prev
        + 0.18 * att
        + 4 * study
        - 1.2 * social
        - 1.6 * game
        - 0.9 * (sleep - 7.5) ** 2
        + rng.normal(0, 6, 1000)
    ).clip(0, 100)
    return pd.DataFrame(
        dict(zip(COLUMNS, [prev, att, study, social, game, sleep, final]))
    ).round(2)


def clean(df):
    d = df[COLUMNS].apply(pd.to_numeric, errors="coerce").dropna().drop_duplicates()
    return d[
        (d >= 0).all(axis=1)
        & (d <= 100).all(axis=1)
        & (d[FIELDS[2:]].sum(axis=1) <= 24)
    ]


def train(actual=None):
    df = generate()
    df.to_csv(DATA / "synthetic.csv", index=False)
    count = 0
    if actual:
        real = clean(pd.read_csv(actual))
        if real.empty:
            raise ValueError("No valid records with actual final_marks")
        df = clean(pd.concat([df, real], ignore_index=True))
        count = len(df) - 1000
    a, b = train_test_split(df, test_size=0.2, random_state=42)
    model = LinearRegression().fit(a[FIELDS], a.final_marks)
    model.focus_mean = a[FIELDS].mean()
    pred = model.predict(b[FIELDS]).clip(0, 100)
    metrics = dict(
        r2=float(r2_score(b.final_marks, pred)),
        mae=float(mean_absolute_error(b.final_marks, pred)),
        train=len(a),
        test=len(b),
        actual=count,
    )
    print(metrics)
    joblib.dump((model, metrics), DATA / "model.tmp")
    (DATA / "model.tmp").replace(DATA / "model.joblib")
    return model, metrics


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--actual")
    train(parser.parse_args().actual)
