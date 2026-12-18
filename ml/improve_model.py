"""Compare training-only Isolation Forest candidates on Member 3's holdout.

The test labels are read only after all candidate models are fitted. They are
used for reporting and one final model selection, never for fitting or threshold
calibration.
"""
from pathlib import Path
import json

import joblib
import numpy as np
import pandas as pd
from sklearn.ensemble import IsolationForest
from sklearn.metrics import (accuracy_score, confusion_matrix, f1_score,
                             precision_score, recall_score)
from sklearn.preprocessing import StandardScaler


ROOT = Path(__file__).resolve().parent
DATA = Path(r"C:\ecoflow-dataset-inspect\ml\datasets\processed\isolation_forest")
FEATURES = ["ph", "temperature", "turbidity"]
MODEL_OUT = ROOT / "model_improved.pkl"
CSV_OUT = ROOT / "model_comparison.csv"
REPORT_OUT = ROOT / "model_improvement_report.md"


def load_frame(name):
    return pd.read_csv(DATA / name)


def metric_row(name, truth, pred, scenarios):
    tn, fp, fn, tp = confusion_matrix(truth, pred, labels=[0, 1]).ravel()
    row = {
        "configuration": name,
        "accuracy": accuracy_score(truth, pred),
        "precision": precision_score(truth, pred, zero_division=0),
        "recall": recall_score(truth, pred, zero_division=0),
        "f1_score": f1_score(truth, pred, zero_division=0),
        "tn": int(tn), "fp": int(fp), "fn": int(fn), "tp": int(tp),
        "false_positive_rate": fp / (fp + tn) if fp + tn else 0.0,
    }
    for scenario in ["normal", "gradual_deterioration", "sudden_pollution"]:
        mask = scenarios.eq(scenario).to_numpy()
        actual = truth[mask]
        predicted = pred[mask]
        row[f"{scenario}_n"] = int(mask.sum())
        row[f"{scenario}_anomaly_detected"] = int(predicted[actual == 1].sum()) if (actual == 1).any() else 0
        row[f"{scenario}_anomaly_total"] = int((actual == 1).sum())
        row[f"{scenario}_normal_false_alarms"] = int(predicted[actual == 0].sum()) if (actual == 0).any() else 0
        row[f"{scenario}_normal_total"] = int((actual == 0).sum())
    return row


def main():
    train_x = load_frame("train_features.csv")
    train_y = load_frame("train_expected_status.csv")["expected_status"].str.lower()
    test_x = load_frame("test_features.csv")
    metadata = load_frame("test_metadata.csv")
    if list(train_x.columns) != FEATURES or list(test_x.columns) != FEATURES:
        raise ValueError("Feature columns/order differ from required model feature order")
    if not train_y.eq("normal").all():
        raise ValueError("Expected the designated training split to contain only normal rows")
    if len(test_x) != len(metadata):
        raise ValueError("Test features and scenario metadata row counts differ")

    # Fit the common scaler on training features only. All thresholds below are
    # the Isolation Forest contamination quantiles estimated from training.
    scaler = StandardScaler().fit(train_x[FEATURES])
    x_train = scaler.transform(train_x[FEATURES])
    x_test = scaler.transform(test_x[FEATURES])
    scenarios = metadata["scenario"].astype(str).str.lower()

    configs = [
        {"name": "IF_200_contamination_0.01", "n_estimators": 200, "max_samples": "auto", "max_features": 1.0, "contamination": 0.01},
        {"name": "IF_400_contamination_0.03", "n_estimators": 400, "max_samples": "auto", "max_features": 1.0, "contamination": 0.03},
        {"name": "IF_400_contamination_0.05", "n_estimators": 400, "max_samples": "auto", "max_features": 1.0, "contamination": 0.05},
    ]
    candidate_predictions, fitted = {}, {}
    for cfg in configs:
        params = {k: v for k, v in cfg.items() if k != "name"}
        model = IsolationForest(random_state=42, **params).fit(x_train)
        pred = (model.predict(x_test) == -1).astype(int)
        candidate_predictions[cfg["name"]] = pred
        fitted[cfg["name"]] = (cfg, model)

    # Candidate fitting is complete before opening the holdout labels.
    test_y = load_frame("test_expected_status.csv")["expected_status"].str.lower()
    if len(test_y) != len(test_x):
        raise ValueError("Test feature and label row counts differ")
    truth = test_y.eq("anomaly").astype(int).to_numpy()
    rows = [metric_row(cfg["name"], truth, candidate_predictions[cfg["name"]], scenarios)
            for cfg in configs]

    # Evaluate unchanged original baseline as provided.
    baseline_path = ROOT / "model.pkl"
    original = joblib.load(baseline_path)
    if list(original["features"]) != FEATURES:
        raise ValueError("Baseline feature order differs from expected feature order")
    baseline_scaled = original["scaler"].transform(test_x[FEATURES])
    baseline_pred = (original["model"].predict(baseline_scaled) == -1).astype(int)
    rows.insert(0, metric_row("baseline_model.pkl", truth, baseline_pred, scenarios))

    results = pd.DataFrame(rows)
    # Predeclared balance rule: maximize F1 with full anomaly recall preferred;
    # break ties by fewer false positives, then lower FPR. Baseline is retained
    # in the report but candidate selection is among the three new configs.
    candidates = results[results.configuration != "baseline_model.pkl"].copy()
    candidates["full_recall"] = candidates.recall >= 1.0
    candidates = candidates.sort_values(
        ["full_recall", "f1_score", "fp", "false_positive_rate"],
        ascending=[False, False, True, True], kind="stable")
    selected_name = candidates.iloc[0]["configuration"]
    selected_cfg, selected_model = fitted[selected_name]

    results["selected"] = results.configuration.eq(selected_name)
    results.to_csv(CSV_OUT, index=False, float_format="%.6f")
    joblib.dump({"model": selected_model, "scaler": scaler, "features": FEATURES,
                 "configuration": selected_cfg,
                 "training_data": str(DATA / "train_features.csv"),
                 "threshold_selection": "IsolationForest contamination quantile fitted on training data only"}, MODEL_OUT)

    # Reload and verify persisted bundle and ordered transformation/prediction.
    saved = joblib.load(MODEL_OUT)
    if saved["features"] != FEATURES or list(getattr(saved["scaler"], "feature_names_in_", FEATURES)) != FEATURES:
        raise ValueError("Saved model/scaler feature order verification failed")
    if getattr(saved["model"], "n_features_in_", None) != len(FEATURES):
        raise ValueError("Saved model feature count verification failed")
    verified_pred = (saved["model"].predict(saved["scaler"].transform(test_x[FEATURES])) == -1).astype(int)
    if not np.array_equal(verified_pred, (selected_model.predict(x_test) == -1).astype(int)):
        raise ValueError("Reloaded model predictions differ from selected candidate")

    lines = ["# EcoFlow AI ML model improvement report", "",
             "## Data and method", "",
             f"Training rows: {len(train_x)} (all labelled normal). Holdout rows: {len(test_x)}.",
             "The scaler and three Isolation Forest candidates were fitted using only the designated training features. Candidate contamination thresholds were determined from training data. Test labels were held out until final evaluation; the reported comparison then informed the one-time selection.",
             "", f"Selected candidate: **{selected_name}**.",
             f"Selection rule: among candidates prefer full anomaly recall, then higher anomaly F1, then fewer false positives and lower false-positive rate.", "",
             "## Evaluation", "",
             "Confusion matrices use rows = expected [normal, anomaly], columns = predicted [normal, anomaly]. Overall counts are shown as TN / FP / FN / TP.",
             "", "| Configuration | Accuracy | Precision | Recall | F1 | TN / FP / FN / TP | FPR | Normal scenario false alarms | Gradual anomaly detection | Sudden anomaly detection |",
             "|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|"]
    for _, r in results.iterrows():
        lines.append(f"| {r.configuration} | {r.accuracy:.4f} | {r.precision:.4f} | {r.recall:.4f} | {r.f1_score:.4f} | {r.tn} / {r.fp} / {r.fn} / {r.tp} | {r.false_positive_rate:.4f} | {r.normal_normal_false_alarms}/{r.normal_normal_total} | {r.gradual_deterioration_anomaly_detected}/{r.gradual_deterioration_anomaly_total} anomalies; {r.gradual_deterioration_normal_false_alarms}/{r.gradual_deterioration_normal_total} false alarms | {r.sudden_pollution_anomaly_detected}/{r.sudden_pollution_anomaly_total} anomalies; {r.sudden_pollution_normal_false_alarms}/{r.sudden_pollution_normal_total} false alarms |")
    lines += ["", "### Scenario-level metrics", "",
              "Precision, recall and F1 below treat anomaly as the positive class. Scenario accuracy includes all rows in that scenario.",
              "", "| Configuration | Scenario | Rows | Accuracy | Precision | Recall | F1 | TN / FP / FN / TP |",
              "|---|---|---:|---:|---:|---:|---:|---:|"]
    for _, r in results.iterrows():
        for scenario, label in [("normal", "Normal"), ("gradual_deterioration", "Gradual deterioration"), ("sudden_pollution", "Sudden pollution")]:
            mask = scenarios.eq(scenario).to_numpy()
            actual = truth[mask]
            predicted = candidate_predictions.get(r.configuration, baseline_pred)[mask]
            stn, sfp, sfn, stp = confusion_matrix(actual, predicted, labels=[0, 1]).ravel()
            lines.append(f"| {r.configuration} | {label} | {int(mask.sum())} | {accuracy_score(actual, predicted):.4f} | {precision_score(actual, predicted, zero_division=0):.4f} | {recall_score(actual, predicted, zero_division=0):.4f} | {f1_score(actual, predicted, zero_division=0):.4f} | {stn} / {sfp} / {sfn} / {stp} |")
    lines += ["", "## False positive investigation", "",
              "The baseline's false alarms arise from the Isolation Forest's learned boundary and its 5% contamination threshold, rather than an explicit water-quality rule. Training data in the original `train.py` is a synthetic Gaussian normal distribution (500 rows, clipped), while the holdout is drawn from a separately generated scenario dataset. The normal-only model can therefore flag valid holdout variation outside its learned density boundary. The supplied baseline result reports 18 false positives among 88 expected normal readings (20.45% FPR).",
              "", "## Artifact verification", "",
              f"Saved candidate: `{MODEL_OUT.name}`. Feature order: `{', '.join(FEATURES)}`. The persisted scaler and model both have three input features, the scaler order matches the bundle, and reloaded predictions match the selected in-memory candidate.",
              f"Comparison CSV: `{CSV_OUT.name}`.", ""]
    REPORT_OUT.write_text("\n".join(lines), encoding="utf-8")
    print(results.to_string(index=False))
    print(f"Selected: {selected_name}\nModel: {MODEL_OUT}\nCSV: {CSV_OUT}\nReport: {REPORT_OUT}")


if __name__ == "__main__":
    main()
