# EcoFlow AI - Dataset Preparation & Validation (`ml/`)

This folder belongs to **Member 3 (Dataset Preparation and Validation)**. It does
not contain an ML model, and it does not modify the React frontend or the
Node.js/Express backend.

## Folder structure

```text
ml/
├── .gitignore
├── README.md
├── dataset_config.py     # shared thresholds, feature allowlist, vocabularies
├── clean_research_data.py
├── export_data.py
├── generate_data.py
├── validate_data.py
├── test_model.py
└── datasets/
    ├── raw/              # MongoDB export + untouched historical research CSV
    ├── processed/        # cleaned data, quality report, Isolation Forest splits
    └── simulated/        # generated scenario datasets
```

## Setup

Use Python 3.9 or newer. On Windows, `py -3` can be used instead of `python`.

```bash
python -m pip install pandas pymongo
```

`pandas` and `numpy` are used for validation/testing. `pymongo` is only needed
for `export_data.py`.

### Database configuration

No new database configuration is created here. The export script reads the
existing `MONGODB_URI` environment variable:

1. from the shell environment,
2. from the project root `.env`,
3. from `backend/.env` as a fallback.

This is the same variable used by `backend/config/db.js`. Credentials are never
hardcoded or printed. If the URI has no database path, both the backend driver
and this script use MongoDB's default database, `test`.

## Shared rules (`dataset_config.py`)

All scripts use the same definitions:

- **Model features:** `ph`, `temperature`, `turbidity` only.
- **Healthy ranges:**
  - pH `6.5–8.5`
  - temperature `20–35 °C`
  - turbidity `0–30 NTU`
- **Label rule:** a row is `normal` only when all three readings are inside
  those ranges. Any out-of-range reading makes it `anomaly`.
- **Allowed scenarios:** `normal`, `gradual_deterioration`, `sudden_pollution`,
  `unknown`.
- **Allowed statuses:** `normal`, `anomaly`, `unknown`.

These ranges are **project-defined simulation thresholds**, not regulatory or
legal limits. They label synthetic data only and are never used to delete or
“correct” unusual readings in research or MongoDB data. Time/progress is never
used to assign a label.

## 1. Export original readings from MongoDB

```bash
python ml/export_data.py
```

Optional:

```bash
python ml/export_data.py --limit 500
python ml/export_data.py --output ml/datasets/raw/my_export.csv
```

Output: `ml/datasets/raw/mongo_readings.csv`

The `waterreadings` collection is read using fields verified from
`backend/models/WaterReading.js`:

`_id`, `factoryId`, `recordedBy`, `ph`, `temperature`, `turbidity`,
`recordedAt`, `source`, `createdAt`, `updatedAt`.

Any extra field found in MongoDB is appended to the CSV instead of being lost.
If the collection is empty, a header-only CSV is written. Validation never
modifies this raw file.

## 2. Generate simulated wastewater datasets

```bash
python ml/generate_data.py
```

Optional reproducibility/settings:

```bash
python ml/generate_data.py --seed 7 --points 96 --start 2026-02-01T00:00:00
```

Outputs in `ml/datasets/simulated/`:

| File | Scenario | Behaviour |
| --- | --- | --- |
| `normal.csv` | `normal` | Stable pH ~7.2, temperature ~27 °C, turbidity ~12 NTU |
| `gradual_deterioration.csv` | `gradual_deterioration` | pH, temperature and turbidity drift upward over time |
| `sudden_pollution.csv` | `sudden_pollution` | Normal baseline, then a sudden jump after ~70% of readings |
| `simulated_all.csv` | all three | Combined convenience file; validation gives it lowest priority |

Every file has exactly these columns:

```text
timestamp, ph, temperature, turbidity, scenario, expected_status
```

The default seed is `42`, and each scenario uses a seed derived from it, so
rerunning with the same arguments produces the same files. Timestamps are
hourly; each scenario starts 3 days after the previous one.

For gradual deterioration and sudden pollution, once a real threshold is
crossed the series stays anomalous. If noise would make a later reading look
healthy again, that row is **re-drawn with fresh noise**; no value is nudged,
clipped or invented to force a label. Normal rows are also drawn by rejection
sampling so every baseline row is genuinely healthy. Labels still come only from
the final readings, not from the scenario name or time/progress.

## 3. Validate data and create model-ready datasets

```bash
python ml/validate_data.py
```

Optional:

```bash
python ml/validate_data.py --input ml/datasets/simulated/normal.csv
python ml/validate_data.py --input ml/datasets/raw/mongo_readings.csv ml/datasets/simulated/sudden_pollution.csv
```

By default only `mongo_readings.csv` and the CSVs in `datasets/simulated/` are
validated. The historical research CSV is **not** included; pass it explicitly
with `--input` if you intentionally want these simulated-data rules applied to
it.

Main outputs:

- `ml/datasets/processed/cleaned_readings.csv`
- `ml/datasets/processed/quality_summary.json`

Validation covers:

- missing values, duplicates, invalid types/ranges and dtypes
- allowed `scenario` and `expected_status` vocabulary
- label consistency against the three readings
- gradual trend slopes/correlations
- sudden transition size and absence of label flip-back
- suspicious label examples in the JSON report

MongoDB's `recordedAt` is mapped to `timestamp`. Raw MongoDB rows keep their
real `source` value (`manual`, `simulated` or `sensor`) and get
`scenario = unknown` and `expected_status = unknown`, because exported records
are not human-labelled. A `source_file` column keeps every cleaned row
traceable to its original file. Raw/per-scenario files take priority over
`simulated_all.csv` during deduplication, so each scenario keeps the correct
`source_file`.

### Isolation Forest splits

`validate_data.py` also writes feature-only datasets to
`ml/datasets/processed/isolation_forest/`:

| File | Contents |
| --- | --- |
| `train_features.csv` | `ph,temperature,turbidity` from the first 2/3 of `normal.csv` |
| `train_expected_status.csv` | `expected_status` for the training rows |
| `test_features.csv` | `ph,temperature,turbidity` from the last 1/3 of `normal.csv` plus all gradual and sudden rows |
| `test_expected_status.csv` | `expected_status` for the test rows |
| `test_metadata.csv` | `scenario` and `source_file` for per-scenario reporting |
| `train_metadata.csv` | training trace metadata |

Rows with `expected_status = unknown` (the raw MongoDB records) are excluded
from both evaluation splits. `expected_status` is always stored separately; it
is never a feature. Training uses only healthy `normal.csv` rows; testing uses
the normal holdout plus gradual and sudden pollution rows.

### Historical research data (kept separate)

```bash
python ml/clean_research_data.py
```

- Input: `ml/datasets/raw/Water quality.csv` (never modified)
- Output: `ml/datasets/processed/research_water_quality.csv`

The script reads the UTF-8 source explicitly so `Temp (°C)` is recognised.
It keeps `wqi` and `pollution_label` only as research metadata; they are **not**
Isolation Forest features. Only rows missing the three model features or exact
duplicates are removed — unusual environmental readings (for example very high
turbidity) are preserved. This dataset is never mixed into the simulated or
MongoDB splits by `validate_data.py`.

## 4. Test Member 1's Isolation Forest model

```bash
python ml/test_model.py
```

Before Member 1 shares the trained model, this command prints the integration
checklist and exits successfully. It does **not** train a model.

When the model is ready, Member 1 edits only these integration points in
`test_model.py`:

1. `MODEL_PATH` - path to the saved model, or keep it `None` and use `--model`.
2. `load_model(model_path)` - load the saved model with its real format.
3. `predict(model, features)` - call the model's real prediction interface and
   return one label per row.

Example after integration:

```bash
python ml/test_model.py --model path/to/member1_model.ext
```

The test script:

- reads only `isolation_forest/test_features.csv`
- rejects any non-`ph/temperature/turbidity` column in the feature file
- reads `test_expected_status.csv` separately as the evaluation target
- passes only the three feature columns to `predict()`
- saves results to `ml/datasets/processed/model_test_predictions.csv`
- reports overall and per-scenario label agreement

Because the model filename and API are intentionally unknown, `predict()` is the
one place to translate raw model output (for example `-1` / `1`) into labels such
as `normal` / `anomaly` if needed.

## Notes

- Run `export_data.py` and/or `generate_data.py` before `validate_data.py`.
- Run `validate_data.py` before `test_model.py`.
- Scripts stop with a clear message on missing dependencies, missing files, bad
  arguments, empty datasets, invalid labels or MongoDB connection problems.
- No frontend, backend, MongoDB data, or ML model files are changed by these
  scripts.
