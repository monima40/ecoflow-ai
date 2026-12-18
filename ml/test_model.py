#!/usr/bin/env python3
"""Testing scaffold for Member 1's Isolation Forest model.

Important: this file does NOT create, import, train, or retrain a model. It only
provides integration points and a repeatable way to test the trained model once
Member 1 shares it.

The default input is the feature-only test split produced by validate_data.py.
``expected_status`` is read from a separate target file and is never passed to
``predict()``.
"""

from __future__ import annotations

import argparse
from pathlib import Path
from typing import Any, List, Optional

import pandas as pd

from dataset_config import FEATURE_COLUMNS, LABEL_COLUMN

ML_DIR = Path(__file__).resolve().parent
MODEL_DATA_DIR = ML_DIR / "datasets" / "processed" / "isolation_forest"

DEFAULT_DATA = MODEL_DATA_DIR / "test_features.csv"
DEFAULT_TARGETS = MODEL_DATA_DIR / "test_expected_status.csv"
DEFAULT_METADATA = MODEL_DATA_DIR / "test_metadata.csv"
DEFAULT_PREDICTIONS = ML_DIR / "datasets" / "processed" / "model_test_predictions.csv"

# ---------------------------------------------------------------------------
# INTEGRATION POINTS FOR MEMBER 1
# Fill these in when the trained Isolation Forest model is ready.
# ---------------------------------------------------------------------------

# Leave as None until the model path is known. You can also pass --model later.
MODEL_PATH: Optional[str] = None


def load_model(model_path: str) -> Any:
    """Load Member 1's trained model from ``model_path``.

    Suggested implementation (do not add training here)::

        import joblib
        return joblib.load(model_path)

    Replace ``joblib`` with whatever format Member 1 actually uses.
    """
    raise NotImplementedError(
        "load_model() is not implemented yet. Member 1 should load the saved "
        f"model from {model_path!r} here. Do not train a model in this function."
    )


def predict(model: Any, features: pd.DataFrame) -> Any:
    """Return one prediction per row in ``features``.

    ``features`` always has exactly the columns: ph, temperature, turbidity.

    This function may call any prediction interface Member 1 uses, for example
    ``model.predict(features)``. If raw output is numeric (such as -1 / 1),
    translate it here to labels like ``normal`` / ``anomaly`` so the comparison
    with ``expected_status`` is meaningful.
    """
    raise NotImplementedError(
        "predict() is not implemented yet. Member 1 should call the trained "
        "model's own prediction method here and return one label per row."
    )


# ---------------------------------------------------------------------------
# TEST FRAMEWORK (no model development happens below this line)
# ---------------------------------------------------------------------------


def _print_integration_help() -> None:
    print("No trained model is configured yet, so no test was run.")
    print("Integration steps for Member 1:")
    print("  1. Set MODEL_PATH near the top of this file, or pass --model <path>.")
    print("  2. Implement load_model() using the real saved-model format.")
    print("  3. Implement predict() using the model's real prediction interface.")
    print("  4. Run: python ml/test_model.py")
    print("Features come from isolation_forest/test_features.csv only.")
    print(f"Evaluation targets come from {DEFAULT_TARGETS.name}.")
    print("Until then, dataset preparation and validation can continue independently.")


def _normalise_labels(values: pd.Series) -> pd.Series:
    """Compare labels case-insensitively without assuming model output types."""
    return values.astype("string").str.strip().str.lower()


def _label_agreement(frame: pd.DataFrame) -> tuple[int, int, Optional[float]]:
    """Return comparable count, matching count and agreement rate."""
    expected = _normalise_labels(frame[LABEL_COLUMN])
    predicted = _normalise_labels(frame["predicted_status"])
    comparable = expected.notna() & (expected != "unknown") & predicted.notna()
    matches = expected[comparable] == predicted[comparable]
    rate = float(matches.mean()) if comparable.any() else None
    return int(comparable.sum()), int(matches.sum()), rate


def run(
    data_path: Path,
    model_path: Optional[str],
    output_path: Path,
    targets_path: Optional[Path],
) -> int:
    """Test the already-trained model with feature-only inputs."""
    if not data_path.is_file():
        print(f"Feature file not found: {data_path}")
        print("Run validate_data.py first to create the model-ready splits.")
        return 1

    try:
        data = pd.read_csv(data_path)
    except Exception as exc:
        print(f"Could not read feature file {data_path}: {exc}")
        return 1

    missing_columns = [column for column in FEATURE_COLUMNS if column not in data.columns]
    if missing_columns:
        print(f"Feature file is missing column(s): {', '.join(missing_columns)}")
        return 1

    extra_columns = [column for column in data.columns if column not in FEATURE_COLUMNS]
    if extra_columns:
        print(
            "Feature file contains non-feature column(s): "
            f"{', '.join(extra_columns)}. Only {FEATURE_COLUMNS} may be used."
        )
        return 1

    chosen_model_path = model_path or MODEL_PATH
    if not chosen_model_path:
        _print_integration_help()
        return 0

    if targets_path is not None and targets_path.is_file():
        try:
            targets = pd.read_csv(targets_path)
        except Exception as exc:
            print(f"Could not read target file {targets_path}: {exc}")
            return 1
        if LABEL_COLUMN not in targets.columns:
            print(f"Target file must contain a '{LABEL_COLUMN}' column.")
            return 1
        if len(targets) != len(data):
            print(
                f"Target/feature length mismatch: {len(targets)} targets, "
                f"{len(data)} features."
            )
            return 1
    elif LABEL_COLUMN in data.columns:
        targets = data[[LABEL_COLUMN]].copy()
    else:
        print(
            "No evaluation target found. Pass --targets or include an "
            f"'{LABEL_COLUMN}' column in the feature file."
        )
        return 1

    try:
        model = load_model(chosen_model_path)
        raw_predictions = predict(model, data[FEATURE_COLUMNS].copy())
    except NotImplementedError as exc:
        print(f"Integration not complete: {exc}")
        return 2
    except Exception as exc:
        print(f"Model test failed while loading or predicting: {exc}")
        return 1

    try:
        predictions: List[Any] = list(raw_predictions)
    except TypeError:
        print("predict() must return one prediction for every input row.")
        return 1

    if len(predictions) != len(data):
        print(
            f"Prediction count mismatch: got {len(predictions)}, expected {len(data)}."
        )
        return 1

    results = data[FEATURE_COLUMNS].copy()
    results["predicted_status"] = [str(value) for value in predictions]
    results[LABEL_COLUMN] = targets[LABEL_COLUMN].astype(str).values

    metadata_path = DEFAULT_METADATA if data_path == DEFAULT_DATA else data_path.with_name(
        "test_metadata.csv"
    )
    if metadata_path.is_file():
        metadata = pd.read_csv(metadata_path)
        if len(metadata) == len(results):
            for column in ("scenario", "source_file"):
                if column in metadata.columns:
                    results[column] = metadata[column].values

    try:
        output_path.parent.mkdir(parents=True, exist_ok=True)
        results.to_csv(output_path, index=False)
    except OSError as exc:
        print(f"Could not save predictions: {exc}")
        return 1

    print(f"Tested {len(results)} feature rows with model: {chosen_model_path}")
    print(f"Predictions saved to: {output_path}")

    comparable, matching, rate = _label_agreement(results)
    if comparable == 0:
        print("No comparable labelled rows; skipped label comparison.")
        return 0

    print(f"Comparable labelled rows : {comparable}")
    print(f"Matching labels          : {matching}")
    print(f"Label agreement          : {rate:.2%}")

    if "scenario" in results.columns:
        for scenario, group in results.groupby("scenario"):
            group_comparable, group_matching, group_rate = _label_agreement(group)
            if group_comparable:
                print(
                    f"  {scenario}: {group_matching}/{group_comparable} "
                    f"({group_rate:.2%})"
                )

    print(
        "Note: this is a dataset/model integration check, not model training "
        "or model development."
    )
    return 0


def main(argv: List[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        description="Test Member 1's trained model with feature-only test data."
    )
    parser.add_argument(
        "--data",
        type=Path,
        default=DEFAULT_DATA,
        help=f"Feature-only test CSV (default: {DEFAULT_DATA}).",
    )
    parser.add_argument(
        "--targets",
        type=Path,
        default=None,
        help=f"Separate expected_status CSV (default: {DEFAULT_TARGETS} for default data).",
    )
    parser.add_argument(
        "--model",
        type=str,
        default=None,
        help="Path to Member 1's trained model. Overrides MODEL_PATH in this file.",
    )
    parser.add_argument(
        "--output",
        type=Path,
        default=DEFAULT_PREDICTIONS,
        help=f"Where to save predictions (default: {DEFAULT_PREDICTIONS}).",
    )
    args = parser.parse_args(argv)

    targets_path = args.targets
    if targets_path is None and args.data == DEFAULT_DATA:
        targets_path = DEFAULT_TARGETS

    return run(args.data, args.model, args.output, targets_path)


if __name__ == "__main__":
    raise SystemExit(main())
