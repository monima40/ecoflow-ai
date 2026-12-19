"""Generate a deterministic, independently sampled synthetic test set."""

from __future__ import annotations

import argparse
from pathlib import Path
import sys

import numpy as np
import pandas as pd

ML_DIR = Path(__file__).resolve().parent
OUT_DIR = ML_DIR / "datasets" / "independent_test"
FEATURES = ["ph", "temperature", "turbidity"]
SEED = 731_904
SIZE = 600


def labels_for(frame: pd.DataFrame) -> np.ndarray:
    # Project simulation ranges, not official regulatory limits.
    normal = frame["ph"].between(6.5, 8.5) & frame["temperature"].between(20, 35) & frame["turbidity"].between(0, 30)
    return np.where(normal, "normal", "anomaly")


def generate(seed: int = SEED) -> tuple[pd.DataFrame, pd.DataFrame, pd.DataFrame]:
    rng = np.random.default_rng(seed)
    rows: list[dict[str, float | str | int]] = []

    def add(scenario: str, ph: float, temp: float, turb: float, index: int) -> None:
        rows.append({"ph": float(ph), "temperature": float(temp), "turbidity": float(turb),
                     "scenario": scenario, "reading_index": index})

    # 100 independently drawn normal readings.
    for i in range(100):
        add("normal", rng.normal(7.15, .32), rng.normal(27.5, 2.5), rng.normal(12.0, 5.0), i)

    # 100 readings on a gradual path, with independent sensor noise per row.
    for i in range(100):
        t = i / 99
        add("gradual_deterioration", rng.normal(7.1 + 1.8*t, .16),
            rng.normal(27 + 13*t, 1.3), rng.normal(12 + 55*t, 3.0), i)

    # Sudden event: normal baseline followed by multi-sensor pollution.
    for i in range(100):
        if i < 60:
            vals = (rng.normal(7.2, .3), rng.normal(28, 2), rng.normal(12, 4))
        else:
            vals = (rng.normal(9.0, .25), rng.normal(39, 2), rng.normal(75, 12))
        add("sudden_pollution", *vals, i)

    # Deliberately sampled just inside and outside each project threshold.
    for i in range(100):
        edge = i % 6
        ph, temp, turb = rng.normal(7.2, .12), rng.normal(27.5, .8), rng.normal(12, 1.5)
        delta = .03 if (i // 6) % 2 == 0 else -.03
        if edge == 0: ph = 6.5 + delta
        elif edge == 1: ph = 8.5 + delta
        elif edge == 2: temp = 20 + delta
        elif edge == 3: temp = 35 + delta
        elif edge == 4: turb = 0 + delta
        else: turb = 30 + delta
        add("borderline", ph, temp, turb, i)

    # Single parameter violations: one sensor out of range, other two in range.
    for i in range(100):
        ph, temp, turb = rng.uniform(6.7, 8.3), rng.uniform(21, 34), rng.uniform(1, 28)
        p = i % 3
        if p == 0: ph = rng.choice([rng.uniform(5.8, 6.49), rng.uniform(8.51, 9.2)])
        elif p == 1: temp = rng.choice([rng.uniform(15, 19.9), rng.uniform(35.1, 42)])
        else: turb = rng.uniform(31, 65)
        add("single_parameter_anomaly", ph, temp, turb, i)

    # At least two out of range parameters in each multi-parameter case.
    for i in range(100):
        ph, temp, turb = rng.uniform(5.6, 9.5), rng.uniform(15, 43), rng.uniform(31, 90)
        add("multiple_parameter_anomaly", ph, temp, turb, i)

    full = pd.DataFrame(rows)
    # Independent seeded shuffle avoids grouping metadata/order by class.
    full = full.iloc[rng.permutation(len(full))].reset_index(drop=True)
    features = full[FEATURES].copy()
    targets = pd.DataFrame({"expected_status": labels_for(features)})
    metadata = full[["scenario", "reading_index"]].copy()
    return features, targets, metadata


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output-dir", type=Path, default=OUT_DIR)
    parser.add_argument("--seed", type=int, default=SEED)
    args = parser.parse_args(argv)
    features, targets, metadata = generate(args.seed)
    args.output_dir.mkdir(parents=True, exist_ok=True)
    features.to_csv(args.output_dir / "features.csv", index=False, float_format="%.8f")
    targets.to_csv(args.output_dir / "expected_status.csv", index=False)
    metadata.to_csv(args.output_dir / "metadata.csv", index=False)
    print(f"Generated {len(features)} readings with seed {args.seed}: {args.output_dir}")
    print(f"Label counts: {targets.expected_status.value_counts().to_dict()}")
    print(f"Scenario counts: {metadata.scenario.value_counts().to_dict()}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
