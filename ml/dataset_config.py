"""Shared constants for EcoFlow dataset generation, validation and model testing.

Keeping these values in one place prevents the generator and validator from
silently using different definitions of "healthy" water quality.
"""

from __future__ import annotations

# Only these three columns may be used as Isolation Forest input features.
FEATURE_COLUMNS = ["ph", "temperature", "turbidity"]
LABEL_COLUMN = "expected_status"
CANONICAL_COLUMNS = ["timestamp", *FEATURE_COLUMNS, "scenario", LABEL_COLUMN]

# Project-defined simulation thresholds for labelling SYNTHETIC data.
# These are NOT regulatory/legal limits and are never used to filter or delete
# unusual real observations. Member 1's model receives only FEATURE_COLUMNS.
HEALTHY_RANGES = {
    "ph": {"min": 6.5, "max": 8.5},
    "temperature": {"min": 20.0, "max": 35.0},
    "turbidity": {"min": 0.0, "max": 30.0},
}

ALLOWED_SCENARIOS = {
    "normal",
    "gradual_deterioration",
    "sudden_pollution",
    "unknown",  # raw MongoDB rows have no scenario label
}
ALLOWED_STATUSES = {"normal", "anomaly", "unknown"}

GENERATED_SCENARIOS = ("normal", "gradual_deterioration", "sudden_pollution")
COMBINED_SIMULATED_FILES = {"simulated_all.csv"}

# Deterministic split: first 2/3 of normal.csv = training, last 1/3 = test holdout.
NORMAL_TRAIN_FRACTION = 2.0 / 3.0


def status_from_readings(ph: object, temperature: object, turbidity: object) -> str:
    """Return a status label using only the three water-quality readings.

    A reading is ``normal`` only when all three values are inside their healthy
    ranges. Any out-of-range value makes the row ``anomaly``. Missing/non-numeric
    values return ``unknown`` so validation can report them instead of guessing.
    """
    values = {"ph": ph, "temperature": temperature, "turbidity": turbidity}
    for name, raw_value in values.items():
        try:
            value = float(raw_value)
        except (TypeError, ValueError):
            return "unknown"
        if value != value:  # NaN check without importing numpy/pandas here
            return "unknown"

        rule = HEALTHY_RANGES[name]
        if value < rule["min"] or value > rule["max"]:
            return "anomaly"
    return "normal"
