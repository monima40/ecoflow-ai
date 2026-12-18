#!/usr/bin/env python3
"""Validate dataset quality and write cleaned + model-ready datasets.

This script reads every CSV in ``datasets/raw`` and ``datasets/simulated`` by
default. It checks:

* missing values, duplicates, invalid values and data types
* allowed scenario names and ``expected_status`` labels
* label consistency against the generated water-quality readings
* gradual deterioration trends and sudden pollution transitions

Outputs:

* ``datasets/processed/cleaned_readings.csv``
* ``datasets/processed/quality_summary.json``
* ``datasets/processed/isolation_forest/`` feature/target/metadata splits
"""

from __future__ import annotations

import argparse
import json
import os
from datetime import datetime, timezone
from pathlib import Path
from typing import Dict, List, Tuple

import numpy as np
import pandas as pd

from dataset_config import (
    ALLOWED_SCENARIOS,
    ALLOWED_STATUSES,
    CANONICAL_COLUMNS,
    COMBINED_SIMULATED_FILES,
    FEATURE_COLUMNS,
    LABEL_COLUMN,
    NORMAL_TRAIN_FRACTION,
    status_from_readings,
)

ML_DIR = Path(__file__).resolve().parent
RAW_DIR = ML_DIR / "datasets" / "raw"
SIMULATED_DIR = ML_DIR / "datasets" / "simulated"
PROCESSED_DIR = ML_DIR / "datasets" / "processed"
MODEL_DIR = PROCESSED_DIR / "isolation_forest"

DEFAULT_OUTPUT = PROCESSED_DIR / "cleaned_readings.csv"
DEFAULT_SUMMARY = PROCESSED_DIR / "quality_summary.json"


def _report_path(path: Path) -> str:
    """Return a portable path relative to ``ml/`` for JSON reports."""
    resolved = path.resolve()
    try:
        return resolved.relative_to(ML_DIR.resolve()).as_posix()
    except ValueError:
        try:
            return Path(os.path.relpath(resolved, ML_DIR.resolve())).as_posix()
        except ValueError:
            return path.name


def _safe_error(message: str) -> str:
    """Keep machine-local paths out of error text stored in reports."""
    return message.replace(str(ML_DIR), "ml").replace(str(ML_DIR.resolve()), "ml")


TEXT_COLUMNS = ("scenario", LABEL_COLUMN)

# Limits copied from backend/models/WaterReading.js and the backend route checks.
NUMERIC_RULES = {
    "ph": {"lower": 0.0, "upper": 14.0},
    "temperature": {"lower": -10.0, "upper": 100.0},
    "turbidity": {"lower": 0.0, "upper": None},
}

PER_SCENARIO_FILES = ("gradual_deterioration.csv", "sudden_pollution.csv")


def _input_priority(path: Path) -> int:
    """Put raw/per-scenario files first and the combined file last."""
    if path.name in COMBINED_SIMULATED_FILES:
        return 2
    if "simulated" in path.parts:
        return 1
    return 0


def discover_inputs(inputs: List[Path] | None) -> List[Path]:
    """Return explicit inputs, or the pipeline's Mongo + simulated CSVs.

    Historical research CSVs (for example ``Water quality.csv``) are deliberately
    excluded from the default run so research, simulated and MongoDB records stay
    separate. Pass them explicitly with ``--input`` if you really want to check
    them with these simulated-data rules.
    """
    if inputs:
        candidates = list(inputs)
    else:
        mongo_export = RAW_DIR / "mongo_readings.csv"
        candidates = (
            [mongo_export] if mongo_export.is_file() else []
        ) + sorted(SIMULATED_DIR.glob("*.csv"))
    return sorted(candidates, key=lambda path: (_input_priority(path), str(path)))


def normalise_columns(frame: pd.DataFrame) -> pd.DataFrame:
    """Map raw MongoDB field names to the common ML column names."""
    work = frame.copy()

    # The raw export uses recordedAt; simulated data already uses timestamp.
    if "timestamp" not in work.columns and "recordedAt" in work.columns:
        work = work.rename(columns={"recordedAt": "timestamp"})

    # Add any missing canonical column so validation can report it as missing.
    for column in CANONICAL_COLUMNS:
        if column not in work.columns:
            work[column] = pd.NA

    for column in TEXT_COLUMNS:
        work[column] = work[column].astype("string").str.strip()
        work[column] = work[column].replace("", pd.NA)

    return work


def check_allowed_values(work: pd.DataFrame) -> Dict[str, object]:
    """Confirm scenario/status values are from the agreed vocabularies."""
    result: Dict[str, object] = {}
    for column, allowed in (
        ("scenario", ALLOWED_SCENARIOS),
        (LABEL_COLUMN, ALLOWED_STATUSES),
    ):
        values = work[column].astype(str)
        invalid = values[~values.isin(allowed)]
        result[column] = {
            "invalid_count": int(invalid.size),
            "examples": sorted(invalid.unique().tolist())[:5],
        }
    return result


def check_label_consistency(work: pd.DataFrame) -> Dict[str, object]:
    """Compare expected_status with labels derived from the three readings."""
    examples: List[Dict[str, object]] = []
    normal_on_unhealthy = 0
    anomaly_on_healthy = 0

    for _, row in work.iterrows():
        expected = str(row[LABEL_COLUMN])
        if expected == "unknown":
            continue

        derived = status_from_readings(
            row["ph"], row["temperature"], row["turbidity"]
        )
        if derived == "unknown" or expected == derived:
            continue

        if expected == "normal":
            normal_on_unhealthy += 1
            reason = "normal_label_on_unhealthy_reading"
        else:
            anomaly_on_healthy += 1
            reason = "anomaly_label_on_healthy_reading"

        if len(examples) < 10:
            examples.append(
                {
                    "timestamp": str(row["timestamp"]),
                    "ph": row["ph"],
                    "temperature": row["temperature"],
                    "turbidity": row["turbidity"],
                    "expected_status": expected,
                    "derived_status": derived,
                    "reason": reason,
                }
            )

    suspicious = normal_on_unhealthy + anomaly_on_healthy
    return {
        "suspicious_count": suspicious,
        "normal_label_on_unhealthy": normal_on_unhealthy,
        "anomaly_label_on_healthy": anomaly_on_healthy,
        "examples": examples,
    }


def check_label_state(work: pd.DataFrame, scenario: str) -> Dict[str, object]:
    """Check that once anomaly starts, the scenario does not flip back."""
    statuses = work[LABEL_COLUMN].astype(str).tolist()
    first_anomaly = next(
        (index for index, status in enumerate(statuses) if status == "anomaly"), None
    )
    normal_after: List[int] = []
    if first_anomaly is not None:
        normal_after = [
            index
            for index, status in enumerate(statuses)
            if index > first_anomaly and status == "normal"
        ]
    return {
        "scenario": scenario,
        "first_anomaly_index": first_anomaly,
        "normal_rows_after_first_anomaly": len(normal_after),
        "examples": normal_after[:10],
        "status": "ok" if len(normal_after) == 0 else "suspicious",
    }


def check_gradual_trend(work: pd.DataFrame) -> Dict[str, object]:
    """Confirm that gradual deterioration worsens over time."""
    frame = work[FEATURE_COLUMNS].apply(pd.to_numeric, errors="coerce")
    if len(frame) < 2:
        return {"status": "not_enough_rows"}

    steps = pd.Series(range(len(frame)), index=frame.index, dtype=float)
    slopes: Dict[str, float] = {}
    correlations: Dict[str, float] = {}
    for column in FEATURE_COLUMNS:
        values = frame[column].astype(float)
        slopes[column] = round(float(np.polyfit(steps, values, 1)[0]), 3)
        correlations[column] = round(float(steps.corr(values)), 3)

    third = max(1, len(frame) // 3)
    first_mean = frame.iloc[:third].mean().round(2).to_dict()
    last_mean = frame.iloc[-third:].mean().round(2).to_dict()
    ok = all(value > 0 for value in slopes.values()) and all(
        value > 0.5 for value in correlations.values()
    )

    return {
        "status": "ok" if ok else "suspicious",
        "slopes_per_step": slopes,
        "correlations_with_time": correlations,
        "first_third_mean": first_mean,
        "last_third_mean": last_mean,
    }


def check_sudden_transition(work: pd.DataFrame) -> Dict[str, object]:
    """Confirm that sudden pollution has one clear normal-to-anomaly jump."""
    statuses = work[LABEL_COLUMN].astype(str).tolist()
    first_anomaly = next(
        (index for index, status in enumerate(statuses) if status == "anomaly"), None
    )
    if first_anomaly is None or first_anomaly == 0:
        return {
            "status": "suspicious",
            "reason": "no clear normal baseline before first anomaly",
            "first_anomaly_index": first_anomaly,
        }

    before = work.iloc[:first_anomaly]
    after = work.iloc[first_anomaly:]
    jumps = {
        column: round(float(after[column].mean() - before[column].mean()), 2)
        for column in FEATURE_COLUMNS
    }
    normal_after = int((after[LABEL_COLUMN].astype(str) == "normal").sum())
    ok = all(value > 0 for value in jumps.values()) and normal_after == 0

    return {
        "status": "ok" if ok else "suspicious",
        "first_anomaly_index": first_anomaly,
        "before_mean": before[FEATURE_COLUMNS].mean().round(2).to_dict(),
        "after_mean": after[FEATURE_COLUMNS].mean().round(2).to_dict(),
        "mean_jump": jumps,
        "normal_rows_after_first_anomaly": normal_after,
    }


def quality_checks(work: pd.DataFrame) -> Dict[str, object]:
    """Run label and scenario-structure checks on one cleaned dataframe."""
    scenarios = work["scenario"].dropna().astype(str).unique().tolist()
    scenario_checks: Dict[str, object] = {}

    if len(scenarios) == 1:
        scenario = scenarios[0]
        if scenario == "gradual_deterioration":
            scenario_checks["gradual_trend"] = check_gradual_trend(work)
            scenario_checks["label_state"] = check_label_state(work, scenario)
        elif scenario == "sudden_pollution":
            scenario_checks["sudden_transition"] = check_sudden_transition(work)
            scenario_checks["label_state"] = check_label_state(work, scenario)

    return {
        "allowed_values": check_allowed_values(work),
        "label_consistency": check_label_consistency(work),
        "scenario_checks": scenario_checks,
    }


def validate_dataframe(
    frame: pd.DataFrame, source_name: str
) -> Tuple[pd.DataFrame, Dict[str, object]]:
    """Validate one dataframe and return its cleaned rows plus a summary."""
    work = normalise_columns(frame)
    rows_in = len(work)

    dtypes_before = {column: str(work[column].dtype) for column in CANONICAL_COLUMNS}
    missing_values = {
        column: int(work[column].isna().sum()) for column in CANONICAL_COLUMNS
    }

    parsed_timestamp = pd.to_datetime(work["timestamp"], errors="coerce", utc=True)
    invalid_timestamp_values = int(
        (work["timestamp"].notna() & parsed_timestamp.isna()).sum()
    )

    duplicate_key = [
        column
        for column in [
            "factoryId",
            "recordedBy",
            "timestamp",
            "ph",
            "temperature",
            "turbidity",
            "scenario",
        ]
        if column in work.columns
    ]
    key_frame = work.copy()
    key_frame["timestamp"] = parsed_timestamp
    duplicate_mask = key_frame.duplicated(subset=duplicate_key, keep="first")
    duplicate_rows_removed = int(duplicate_mask.sum())
    work = work.loc[~duplicate_mask].copy()
    parsed_timestamp = parsed_timestamp.loc[~duplicate_mask]

    invalid_values: Dict[str, Dict[str, int]] = {}
    out_of_range_mask = pd.Series(False, index=work.index)
    for column, rule in NUMERIC_RULES.items():
        numeric = pd.to_numeric(work[column], errors="coerce")
        non_numeric = int((work[column].notna() & numeric.isna()).sum())

        lower = rule["lower"]
        upper = rule["upper"]
        if upper is None:
            range_mask = numeric.notna() & (numeric < lower)
        else:
            range_mask = numeric.notna() & ((numeric < lower) | (numeric > upper))

        invalid_values[column] = {
            "non_numeric": non_numeric,
            "out_of_range": int(range_mask.sum()),
        }
        out_of_range_mask |= range_mask
        work[column] = numeric

    drop_mask = (
        parsed_timestamp.isna()
        | work[FEATURE_COLUMNS].isna().any(axis=1)
        | out_of_range_mask
    )
    invalid_rows_removed = int(drop_mask.sum())

    work = work.loc[~drop_mask].copy()
    parsed_timestamp = parsed_timestamp.loc[~drop_mask]

    for column in TEXT_COLUMNS:
        work[column] = work[column].fillna("unknown").astype(str).str.strip()
        work[column] = work[column].replace("", "unknown")

    work["timestamp"] = parsed_timestamp.dt.strftime("%Y-%m-%dT%H:%M:%SZ")
    work["source_file"] = source_name

    dtypes_after = {column: str(work[column].dtype) for column in CANONICAL_COLUMNS}

    summary: Dict[str, object] = {
        "file": source_name,
        "rows_in": rows_in,
        "rows_out": len(work),
        "missing_values": missing_values,
        "duplicate_rows_removed": duplicate_rows_removed,
        "invalid_values": {
            "timestamp": {"non_datetime": invalid_timestamp_values},
            **invalid_values,
        },
        "invalid_rows_removed": invalid_rows_removed,
        "dtypes_before": dtypes_before,
        "dtypes_after": dtypes_after,
        "quality_checks": quality_checks(work),
    }
    return work, summary


def deduplicate_combined(frames: List[pd.DataFrame]) -> Tuple[pd.DataFrame, int]:
    """Remove records repeated across different input files."""
    if not frames:
        return pd.DataFrame(columns=CANONICAL_COLUMNS + ["source_file"]), 0

    combined = pd.concat(frames, ignore_index=True)
    duplicate_key = [
        column
        for column in [
            "factoryId",
            "recordedBy",
            "timestamp",
            "ph",
            "temperature",
            "turbidity",
            "scenario",
        ]
        if column in combined.columns
    ]
    key_frame = combined.copy()
    key_frame["timestamp"] = pd.to_datetime(
        key_frame["timestamp"], errors="coerce", utc=True
    )
    duplicate_mask = key_frame.duplicated(subset=duplicate_key, keep="first")
    return combined.loc[~duplicate_mask].copy(), int(duplicate_mask.sum())


def _write_feature_split(
    frame: pd.DataFrame,
    feature_path: Path,
    target_path: Path,
    metadata_path: Path,
) -> None:
    """Write model features, evaluation target and trace metadata separately."""
    feature_path.parent.mkdir(parents=True, exist_ok=True)
    frame[FEATURE_COLUMNS].to_csv(feature_path, index=False)
    frame[[LABEL_COLUMN]].to_csv(target_path, index=False)
    frame[["scenario", "source_file"]].to_csv(metadata_path, index=False)


def prepare_isolation_forest(combined: pd.DataFrame) -> Dict[str, object]:
    """Create feature-only train/test files for Member 1's Isolation Forest."""
    labeled = combined[combined[LABEL_COLUMN].astype(str) != "unknown"].copy()

    normal = labeled[
        (labeled["scenario"].astype(str) == "normal")
        & (labeled["source_file"] == "normal.csv")
    ].copy()
    anomalies = labeled[labeled["source_file"].isin(PER_SCENARIO_FILES)].copy()

    split = int(len(normal) * NORMAL_TRAIN_FRACTION)
    train = normal.iloc[:split].copy()
    holdout = normal.iloc[split:].copy()
    test = pd.concat([holdout, anomalies], ignore_index=True)

    if train.empty or test.empty:
        raise ValueError(
            "Isolation Forest split is empty: validate normal.csv plus gradual/"
            "sudden scenario files before creating model-ready datasets."
        )

    _write_feature_split(
        train,
        MODEL_DIR / "train_features.csv",
        MODEL_DIR / "train_expected_status.csv",
        MODEL_DIR / "train_metadata.csv",
    )
    _write_feature_split(
        test,
        MODEL_DIR / "test_features.csv",
        MODEL_DIR / "test_expected_status.csv",
        MODEL_DIR / "test_metadata.csv",
    )

    return {
        "features": FEATURE_COLUMNS,
        "target": LABEL_COLUMN,
        "exclude_status": "unknown",
        "train_rows": len(train),
        "test_rows": len(test),
        "test_normal_holdout_rows": len(holdout),
        "test_gradual_rows": int(
            (test["source_file"] == "gradual_deterioration.csv").sum()
        ),
        "test_sudden_rows": int((test["source_file"] == "sudden_pollution.csv").sum()),
        "files": {
            "train_features": _report_path(MODEL_DIR / "train_features.csv"),
            "train_target": _report_path(MODEL_DIR / "train_expected_status.csv"),
            "test_features": _report_path(MODEL_DIR / "test_features.csv"),
            "test_target": _report_path(MODEL_DIR / "test_expected_status.csv"),
            "test_metadata": _report_path(MODEL_DIR / "test_metadata.csv"),
        },
    }


def write_outputs(
    frames: List[pd.DataFrame], summary: Dict[str, object], output: Path, report: Path
) -> int:
    """Write the cleaned dataset, quality report and model-ready splits."""
    output.parent.mkdir(parents=True, exist_ok=True)
    report.parent.mkdir(parents=True, exist_ok=True)

    combined, cross_file_duplicates = deduplicate_combined(frames)
    ordered_columns = (
        CANONICAL_COLUMNS
        + ["source_file"]
        + [c for c in combined.columns if c not in CANONICAL_COLUMNS and c != "source_file"]
    )
    combined = combined[ordered_columns]
    combined.to_csv(output, index=False)

    totals = summary["totals"]
    totals["cross_file_duplicates_removed"] = cross_file_duplicates
    totals["rows_out"] = len(combined)
    summary["isolation_forest"] = prepare_isolation_forest(combined)

    with report.open("w", encoding="utf-8") as handle:
        json.dump(summary, handle, indent=2)
        handle.write("\n")

    return cross_file_duplicates


def print_summary(summary: Dict[str, object]) -> None:
    """Print a compact, beginner-friendly quality report."""
    totals = summary["totals"]
    print("\nDataset quality summary")
    print("-----------------------")
    print(f"Input files checked : {len(summary['input_files'])}")
    print(f"Rows read           : {totals['rows_in']}")
    print(f"Duplicates removed  : {totals['duplicate_rows_removed']} (within files)")
    print(
        "Duplicates removed  : "
        f"{totals['cross_file_duplicates_removed']} (across files)"
    )
    print(f"Invalid rows removed: {totals['invalid_rows_removed']}")
    print(f"Clean rows written  : {totals['rows_out']}")

    if "isolation_forest" in summary:
        split = summary["isolation_forest"]
        print(
            f"Isolation Forest    : {split['train_rows']} train rows, "
            f"{split['test_rows']} test rows"
        )

    for item in summary["per_file"]:
        print(f"\n- {item['file']}")
        if "error" in item:
            print(f"  SKIPPED: {item['error']}")
            continue
        print(
            f"  rows: {item['rows_in']} -> {item['rows_out']} "
            f"(duplicates: {item['duplicate_rows_removed']}, "
            f"invalid: {item['invalid_rows_removed']})"
        )
        missing = {k: v for k, v in item["missing_values"].items() if v}
        print(f"  missing values: {missing if missing else 'none'}")
        problems = {
            column: counts
            for column, counts in item["invalid_values"].items()
            if any(counts.values())
        }
        print(f"  invalid values: {problems if problems else 'none'}")

        checks = item.get("quality_checks", {})
        allowed = checks.get("allowed_values", {})
        bad_scenarios = allowed.get("scenario", {}).get("invalid_count", 0)
        bad_statuses = allowed.get(LABEL_COLUMN, {}).get("invalid_count", 0)
        print(f"  invalid vocab: scenario={bad_scenarios}, status={bad_statuses}")

        label_check = checks.get("label_consistency", {})
        print(f"  suspicious labels: {label_check.get('suspicious_count', 0)}")
        for example in label_check.get("examples", [])[:2]:
            print(f"    e.g. {example['reason']} at {example['timestamp']}")

        for name, check in checks.get("scenario_checks", {}).items():
            print(f"  {name}: {check.get('status', 'unknown')}")


def main(argv: List[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        description="Validate raw/simulated data and write model-ready datasets."
    )
    parser.add_argument(
        "--input",
        nargs="*",
        type=Path,
        default=None,
        help="Specific CSV file(s) to validate. Default: all raw and simulated CSVs.",
    )
    parser.add_argument(
        "--output",
        type=Path,
        default=DEFAULT_OUTPUT,
        help=f"Cleaned CSV path (default: {DEFAULT_OUTPUT}).",
    )
    parser.add_argument(
        "--summary",
        type=Path,
        default=DEFAULT_SUMMARY,
        help=f"Quality report path (default: {DEFAULT_SUMMARY}).",
    )
    args = parser.parse_args(argv)

    inputs = discover_inputs(args.input)
    if not inputs:
        print(
            "No CSV files found in datasets/raw or datasets/simulated. "
            "Run export_data.py and/or generate_data.py first."
        )
        return 1

    frames: List[pd.DataFrame] = []
    per_file: List[Dict[str, object]] = []

    for path in inputs:
        if not path.is_file():
            per_file.append({"file": _report_path(path), "error": "file not found"})
            print(f"Skipping {path}: file not found")
            continue
        try:
            frame = pd.read_csv(path)
        except Exception as exc:
            per_file.append(
                {"file": _report_path(path), "error": _safe_error(str(exc))}
            )
            print(f"Skipping {path}: could not read CSV ({exc})")
            continue

        cleaned, summary = validate_dataframe(frame, path.name)
        frames.append(cleaned)
        per_file.append(summary)

    report: Dict[str, object] = {
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "input_files": [_report_path(path) for path in inputs],
        "validation_rules": {
            "ph_schema": "0 to 14",
            "temperature_schema": "-10 to 100 degrees Celsius",
            "turbidity_schema": "greater than or equal to 0",
            "timestamp": "must parse as a date/time",
            "duplicates": (
                "checked with identifier columns when available, within each "
                "file and across combined files; raw/per-scenario files take priority"
            ),
            "healthy_ranges": {
                "ph": "6.5 to 8.5",
                "temperature": "20 to 35 degrees Celsius",
                "turbidity": "0 to 30 NTU",
                "note": (
                    "Project-defined thresholds for labelling simulated data, "
                    "not regulatory limits; never used to drop unusual readings"
                ),
            },
            "label_rule": (
                "normal only when all three readings are inside healthy ranges"
            ),
        },
        "totals": {
            "rows_in": sum(int(item.get("rows_in", 0)) for item in per_file),
            "duplicate_rows_removed": sum(
                int(item.get("duplicate_rows_removed", 0)) for item in per_file
            ),
            "cross_file_duplicates_removed": 0,
            "invalid_rows_removed": sum(
                int(item.get("invalid_rows_removed", 0)) for item in per_file
            ),
            "rows_out": sum(int(item.get("rows_out", 0)) for item in per_file),
        },
        "per_file": per_file,
    }

    try:
        write_outputs(frames, report, args.output, args.summary)
    except Exception as exc:
        print(f"Could not write cleaned data: {exc}")
        return 1

    print_summary(report)
    print(f"\nCleaned dataset: {args.output}")
    print(f"Quality report : {args.summary}")
    return 0 if frames else 1


if __name__ == "__main__":
    raise SystemExit(main())
