#!/usr/bin/env python3
"""Generate reproducible simulated wastewater readings.

Three scenarios are produced:

* ``normal`` - stable, healthy treatment conditions.
* ``gradual_deterioration`` - slow drift toward unhealthy conditions.
* ``sudden_pollution`` - a sharp change after a stable period.

``expected_status`` is derived only from the three generated readings using the
project-defined simulation thresholds in ``dataset_config.py``. Time/progress is
never used as a label. For deterioration/pollution scenarios, once a threshold
is crossed the series stays anomalous; if a random draw would flip back to
healthy, that row is re-drawn with fresh noise rather than altered. No reading
is nudged or clipped to force a label.

Only the requested columns are written:
``timestamp, ph, temperature, turbidity, scenario, expected_status``.
Values stay inside the ranges defined by ``backend/models/WaterReading.js``.
"""

from __future__ import annotations

import argparse
import csv
import random
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Callable, Dict, List

from dataset_config import status_from_readings

ML_DIR = Path(__file__).resolve().parent
DEFAULT_OUTPUT_DIR = ML_DIR / "datasets" / "simulated"

COLUMNS = [
    "timestamp",
    "ph",
    "temperature",
    "turbidity",
    "scenario",
    "expected_status",
]

DEFAULT_SEED = 42
DEFAULT_POINTS = 72
DEFAULT_START = "2026-01-01T00:00:00"

SCENARIO_FILES = {
    "normal": "normal.csv",
    "gradual_deterioration": "gradual_deterioration.csv",
    "sudden_pollution": "sudden_pollution.csv",
}

# Offsets keep the three reproducible timelines separate when files are combined.
SCENARIO_OFFSETS = {
    "normal": timedelta(0),
    "gradual_deterioration": timedelta(days=3),
    "sudden_pollution": timedelta(days=6),
}

# Same physical limits as the Mongoose schema (ph 0-14, temp -10-100, turbidity >= 0).
SCHEMA_LOWER = {"ph": 0.0, "temperature": -10.0, "turbidity": 0.0}
SCHEMA_UPPER = {"ph": 14.0, "temperature": 100.0}

# Maximum fresh draws allowed when a post-anomaly row would look healthy again.
MAX_ANOMALY_REDRAWS = 20


def _clamp(value: float, lower: float, upper: float | None = None) -> float:
    """Keep a value inside the database schema limits."""
    value = max(lower, value)
    if upper is not None:
        value = min(upper, value)
    return round(value, 2)


def _make_row(
    timestamp: datetime,
    ph: float,
    temperature: float,
    turbidity: float,
    scenario: str,
) -> Dict[str, str | float]:
    """Build one row and label it from the final clamped readings."""
    clean_ph = _clamp(ph, SCHEMA_LOWER["ph"], SCHEMA_UPPER["ph"])
    clean_temperature = _clamp(
        temperature, SCHEMA_LOWER["temperature"], SCHEMA_UPPER["temperature"]
    )
    clean_turbidity = _clamp(turbidity, SCHEMA_LOWER["turbidity"])

    return {
        "timestamp": timestamp.strftime("%Y-%m-%dT%H:%M:%SZ"),
        "ph": clean_ph,
        "temperature": clean_temperature,
        "turbidity": clean_turbidity,
        "scenario": scenario,
        "expected_status": status_from_readings(
            clean_ph, clean_temperature, clean_turbidity
        ),
    }


def _normal_measurement(rng: random.Random) -> tuple[float, float, float]:
    """Draw a healthy baseline reading by rejection sampling.

    Values are never clipped or overwritten. If a draw falls outside the shared
    healthy thresholds, it is discarded and a fresh one is drawn, so every
    ``normal.csv`` row is genuinely healthy and still label-consistent.
    """
    while True:
        ph = rng.gauss(7.2, 0.25)
        temperature = rng.gauss(27.0, 2.5)
        turbidity = abs(rng.gauss(12.0, 4.0))
        if status_from_readings(ph, temperature, turbidity) == "normal":
            return ph, temperature, turbidity


def _normal_row(
    step: int, count: int, timestamp: datetime, rng: random.Random
) -> Dict[str, str | float]:
    """Scenario A: stable normal water quality."""
    ph, temperature, turbidity = _normal_measurement(rng)
    return _make_row(timestamp, ph, temperature, turbidity, "normal")


def _gradual_row(
    step: int, count: int, timestamp: datetime, rng: random.Random
) -> Dict[str, str | float]:
    """Scenario B: readings drift slowly out of the healthy range."""
    progress = step / (count - 1) if count > 1 else 0.0
    ph = 7.2 + 2.0 * progress + rng.gauss(0.0, 0.12)
    temperature = 27.0 + 14.0 * progress + rng.gauss(0.0, 0.8)
    # Lower noise than the old version so the worsening trend is not masked by
    # jitter; labels still come only from the generated readings.
    turbidity = 12.0 + 95.0 * progress + rng.gauss(0.0, 3.0)
    return _make_row(
        timestamp, ph, temperature, turbidity, "gradual_deterioration"
    )


def _sudden_row(
    step: int, count: int, timestamp: datetime, rng: random.Random
) -> Dict[str, str | float]:
    """Scenario C: normal baseline, then a sudden pollution event."""
    pollution_start = max(1, int(count * 0.7))
    if step < pollution_start:
        ph, temperature, turbidity = _normal_measurement(rng)
    else:
        ph = 7.2 + 1.7 + rng.gauss(0.0, 0.18)
        temperature = 28.0 + 11.0 + rng.gauss(0.0, 1.2)
        turbidity = 15.0 + 180.0 + rng.gauss(0.0, 12.0)

    return _make_row(timestamp, ph, temperature, turbidity, "sudden_pollution")


ROW_BUILDERS: Dict[
    str, Callable[[int, int, datetime, random.Random], Dict[str, str | float]]
] = {
    "normal": _normal_row,
    "gradual_deterioration": _gradual_row,
    "sudden_pollution": _sudden_row,
}


def generate_rows(
    scenario: str, count: int, start: datetime, seed: int
) -> List[Dict[str, str | float]]:
    """Generate rows for one scenario using a seed unique to that scenario."""
    rng = random.Random(f"{seed}:{scenario}")
    builder = ROW_BUILDERS[scenario]
    scenario_start = start + SCENARIO_OFFSETS[scenario]

    rows: List[Dict[str, str | float]] = []
    anomaly_locked = False
    for step in range(count):
        row = builder(step, count, scenario_start + timedelta(hours=step), rng)

        if scenario != "normal":
            if anomaly_locked:
                # Re-draw with fresh noise instead of altering a value. If all
                # attempts fail, keep the honest label and let validation flag
                # the label-state problem rather than inventing a reading.
                attempts = 0
                while (
                    row["expected_status"] != "anomaly"
                    and attempts < MAX_ANOMALY_REDRAWS
                ):
                    row = builder(
                        step, count, scenario_start + timedelta(hours=step), rng
                    )
                    attempts += 1
            elif row["expected_status"] == "anomaly":
                anomaly_locked = True

        rows.append(row)
    return rows


def write_csv(rows: List[Dict[str, str | float]], path: Path) -> None:
    """Write rows to a CSV file in the agreed column order."""
    path.parent.mkdir(parents=True, exist_ok=True)
    with path.open("w", newline="", encoding="utf-8") as handle:
        writer = csv.DictWriter(handle, fieldnames=COLUMNS)
        writer.writeheader()
        writer.writerows(rows)


def main(argv: List[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        description="Generate reproducible simulated wastewater datasets."
    )
    parser.add_argument(
        "--seed",
        type=int,
        default=DEFAULT_SEED,
        help=f"Reproducibility seed (default: {DEFAULT_SEED}).",
    )
    parser.add_argument(
        "--points",
        type=int,
        default=DEFAULT_POINTS,
        help=f"Readings per scenario (default: {DEFAULT_POINTS}).",
    )
    parser.add_argument(
        "--start",
        default=DEFAULT_START,
        help=f"Start timestamp for the normal scenario (default: {DEFAULT_START}).",
    )
    parser.add_argument(
        "--output-dir",
        type=Path,
        default=DEFAULT_OUTPUT_DIR,
        help=f"Directory for generated CSVs (default: {DEFAULT_OUTPUT_DIR}).",
    )
    args = parser.parse_args(argv)

    if args.points < 1:
        parser.error("--points must be a positive whole number")

    try:
        start = datetime.fromisoformat(args.start)
    except ValueError:
        parser.error("--start must be an ISO timestamp, e.g. 2026-01-01T00:00:00")

    if start.tzinfo is not None:
        start = start.astimezone(timezone.utc).replace(tzinfo=None)

    try:
        all_rows: List[Dict[str, str | float]] = []
        for scenario, filename in SCENARIO_FILES.items():
            rows = generate_rows(scenario, args.points, start, args.seed)
            output_path = args.output_dir / filename
            write_csv(rows, output_path)
            all_rows.extend(rows)
            print(f"Wrote {len(rows)} {scenario} row(s) to {output_path}")

        combined_path = args.output_dir / "simulated_all.csv"
        write_csv(all_rows, combined_path)
        print(f"Wrote {len(all_rows)} combined row(s) to {combined_path}")
    except OSError as exc:
        print(f"Could not write simulated data: {exc}")
        return 1

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
