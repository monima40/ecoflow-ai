"""Evaluate the saved EcoFlow Isolation Forest without fitting any components.

Features, labels, and optional scenario metadata are read from separate CSVs.
The existing bundle's fitted scaler is applied as-is. Anomaly is the positive
class in all reported metrics.
"""

from __future__ import annotations

import argparse
from pathlib import Path
import sys

import joblib
import numpy as np
import pandas as pd
from sklearn.metrics import (accuracy_score, classification_report,
                             confusion_matrix, f1_score, precision_score,
                             recall_score)

ML_DIR = Path(__file__).resolve().parent
DATA_DIR = ML_DIR / "datasets" / "processed" / "isolation_forest"
FEATURE_COLUMNS = ["ph", "temperature", "turbidity"]
DEFAULT_FEATURES = DATA_DIR / "test_features.csv"
DEFAULT_TARGETS = DATA_DIR / "test_expected_status.csv"
DEFAULT_METADATA = DATA_DIR / "test_metadata.csv"
DEFAULT_MODEL = ML_DIR / "model_improved.pkl"


class EvaluationError(ValueError):
    """Input data or saved model is not compatible with this evaluator."""


def load_bundle(path: Path) -> tuple[object, object]:
    if not path.is_file():
        raise EvaluationError(f"Model file not found: {path}")
    try:
        bundle = joblib.load(path)
    except Exception as exc:
        raise EvaluationError(f"Could not load model bundle {path}: {exc}") from exc
    if not isinstance(bundle, dict) or not {"model", "scaler", "features"}.issubset(bundle):
        raise EvaluationError("Incompatible model bundle: expected a dict with model, scaler, and features")
    if list(bundle["features"]) != FEATURE_COLUMNS:
        raise EvaluationError(f"Incompatible model feature order: expected {FEATURE_COLUMNS}, got {bundle['features']}")
    model, scaler = bundle["model"], bundle["scaler"]
    if not callable(getattr(scaler, "transform", None)) or not callable(getattr(model, "predict", None)):
        raise EvaluationError("Incompatible model bundle: model.predict and scaler.transform are required")
    scaler_order = getattr(scaler, "feature_names_in_", None)
    if scaler_order is not None and list(scaler_order) != FEATURE_COLUMNS:
        raise EvaluationError(f"Scaler feature order is incompatible: {list(scaler_order)}")
    model_width = getattr(model, "n_features_in_", len(FEATURE_COLUMNS))
    scaler_width = getattr(scaler, "n_features_in_", len(FEATURE_COLUMNS))
    if model_width != len(FEATURE_COLUMNS) or scaler_width != len(FEATURE_COLUMNS):
        raise EvaluationError("Incompatible model bundle: model/scaler must accept exactly three features")
    return model, scaler


def read_csv(path: Path, role: str) -> pd.DataFrame:
    if not path.is_file():
        raise EvaluationError(f"{role} file not found: {path}")
    try:
        return pd.read_csv(path)
    except Exception as exc:
        raise EvaluationError(f"Could not read {role} file {path}: {exc}") from exc


def evaluate(features_path: Path, target_path: Path, metadata_path: Path | None,
             model_path: Path) -> dict:
    features = read_csv(features_path, "Feature")
    if list(features.columns) != FEATURE_COLUMNS:
        raise EvaluationError(f"Feature columns must be exactly {FEATURE_COLUMNS} in that order; got {list(features.columns)}")
    x = features.apply(pd.to_numeric, errors="coerce")
    if x.empty or not np.isfinite(x.to_numpy(dtype=float)).all():
        raise EvaluationError("Feature data must contain at least one row and only finite numeric values")

    targets = read_csv(target_path, "Target")
    if list(targets.columns) != ["expected_status"]:
        raise EvaluationError("Target CSV must contain exactly one column: expected_status")
    if len(targets) != len(x):
        raise EvaluationError(f"Target/feature row mismatch: {len(targets)} labels for {len(x)} feature rows")
    labels = targets["expected_status"].astype("string").str.strip().str.lower()
    if labels.isna().any() or not labels.isin(["normal", "anomaly"]).all():
        raise EvaluationError("Targets must be complete and contain only 'normal' or 'anomaly'")

    metadata = None
    if metadata_path is not None:
        metadata = read_csv(metadata_path, "Metadata")
        if len(metadata) != len(x):
            raise EvaluationError(f"Metadata/feature row mismatch: {len(metadata)} metadata rows for {len(x)} feature rows")

    model, scaler = load_bundle(model_path)
    try:
        scaled = scaler.transform(x[FEATURE_COLUMNS])
        raw_predictions = np.asarray(model.predict(scaled)).reshape(-1)
    except Exception as exc:
        raise EvaluationError(f"Model prediction failed: {exc}") from exc
    if len(raw_predictions) != len(x) or not np.isin(raw_predictions, [-1, 1]).all():
        raise EvaluationError("Model must return one Isolation Forest prediction (-1 or 1) per row")

    # Isolation Forest: -1 is anomaly; 1 is normal.
    y_true = (labels == "anomaly").astype(int).to_numpy()
    y_pred = (raw_predictions == -1).astype(int)
    tn, fp, fn, tp = confusion_matrix(y_true, y_pred, labels=[0, 1]).ravel()
    summary = {
        "rows": len(x), "normal": int((y_true == 0).sum()), "anomaly": int((y_true == 1).sum()),
        "accuracy": float(accuracy_score(y_true, y_pred)),
        "precision": float(precision_score(y_true, y_pred, zero_division=0)),
        "recall": float(recall_score(y_true, y_pred, zero_division=0)),
        "f1_score": float(f1_score(y_true, y_pred, zero_division=0)),
        "false_positive_rate": float(fp / (fp + tn)) if fp + tn else 0.0,
        "tn": int(tn), "fp": int(fp), "fn": int(fn), "tp": int(tp),
    }
    report = classification_report(y_true, y_pred, labels=[0, 1],
                                   target_names=["normal", "anomaly"], zero_division=0,
                                   output_dict=True)
    scenarios: dict[str, dict] = {}
    if metadata is not None:
        if "scenario" not in metadata.columns:
            raise EvaluationError("Metadata CSV must include a 'scenario' column")
        scenario_values = metadata["scenario"].astype("string").str.strip()
        if scenario_values.isna().any() or scenario_values.eq("").any():
            raise EvaluationError("Scenario metadata must be complete")
        for scenario in scenario_values.unique():
            mask = scenario_values.eq(scenario).to_numpy()
            stn, sfp, sfn, stp = confusion_matrix(y_true[mask], y_pred[mask], labels=[0, 1]).ravel()
            scenarios[str(scenario)] = {
                "rows": int(mask.sum()), "accuracy": float(accuracy_score(y_true[mask], y_pred[mask])),
                "precision": float(precision_score(y_true[mask], y_pred[mask], zero_division=0)),
                "recall": float(recall_score(y_true[mask], y_pred[mask], zero_division=0)),
                "f1_score": float(f1_score(y_true[mask], y_pred[mask], zero_division=0)),
                "tn": int(stn), "fp": int(sfp), "fn": int(sfn), "tp": int(stp),
            }
    predictions = features.copy()
    predictions["expected_status"] = labels.to_numpy()
    predictions["predicted_status"] = np.where(y_pred == 1, "anomaly", "normal")
    if metadata is not None:
        for col in metadata.columns:
            predictions[col] = metadata[col].to_numpy()
    return {"summary": summary, "classification_report": report, "scenarios": scenarios,
            "predictions": predictions}


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--features", type=Path, default=DEFAULT_FEATURES)
    parser.add_argument("--target", "--targets", dest="target", type=Path, default=DEFAULT_TARGETS)
    parser.add_argument("--metadata", type=Path, default=None)
    parser.add_argument("--model", type=Path, default=DEFAULT_MODEL)
    parser.add_argument("--predictions", type=Path, default=None,
                        help="Optional path to save per-reading predictions")
    args = parser.parse_args(argv)
    metadata_path = args.metadata
    if metadata_path is None and args.features == DEFAULT_FEATURES and args.target == DEFAULT_TARGETS:
        metadata_path = DEFAULT_METADATA
    try:
        result = evaluate(args.features, args.target, metadata_path, args.model)
    except EvaluationError as exc:
        print(f"Evaluation error: {exc}", file=sys.stderr)
        return 2
    s = result["summary"]
    print(f"Rows: {s['rows']} (normal={s['normal']}, anomaly={s['anomaly']})")
    print(f"Accuracy={s['accuracy']:.6f} Precision={s['precision']:.6f} Recall={s['recall']:.6f} F1={s['f1_score']:.6f} FPR={s['false_positive_rate']:.6f}")
    print(f"Confusion matrix [normal, anomaly] rows/columns: [[{s['tn']}, {s['fp']}], [{s['fn']}, {s['tp']}]]")
    print("Classification report:")
    print(classification_report(result["predictions"]["expected_status"].map({"normal": 0, "anomaly": 1}),
                                result["predictions"]["predicted_status"].map({"normal": 0, "anomaly": 1}),
                                labels=[0, 1], target_names=["normal", "anomaly"], zero_division=0))
    if result["scenarios"]:
        print("Scenario-wise results (TN/FP/FN/TP):")
        for name, row in result["scenarios"].items():
            print(f"  {name}: n={row['rows']} acc={row['accuracy']:.4f} precision={row['precision']:.4f} recall={row['recall']:.4f} F1={row['f1_score']:.4f} matrix={row['tn']}/{row['fp']}/{row['fn']}/{row['tp']}")
    if args.predictions:
        args.predictions.parent.mkdir(parents=True, exist_ok=True)
        result["predictions"].to_csv(args.predictions, index=False)
        print(f"Predictions saved to: {args.predictions}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
