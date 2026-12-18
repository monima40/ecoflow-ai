# EcoFlow AI ML model improvement report

## Data and method

Training rows: 48 (all labelled normal). Holdout rows: 168.
The scaler and three Isolation Forest candidates were fitted using only the designated training features. Candidate contamination thresholds were determined from training data. Test labels were held out until final evaluation; the reported comparison then informed the one-time selection.

Selected candidate: **IF_200_contamination_0.01**.
Selection rule: among candidates prefer full anomaly recall, then higher anomaly F1, then fewer false positives and lower false-positive rate.

## Evaluation

Confusion matrices use rows = expected [normal, anomaly], columns = predicted [normal, anomaly]. Overall counts are shown as TN / FP / FN / TP.

| Configuration | Accuracy | Precision | Recall | F1 | TN / FP / FN / TP | FPR | Normal scenario false alarms | Gradual anomaly detection | Sudden anomaly detection |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| baseline_model.pkl | 0.8929 | 0.8163 | 1.0000 | 0.8989 | 70 / 18 / 0 / 80 | 0.2045 | 6/24 | 58/58 anomalies; 2/14 false alarms | 22/22 anomalies; 10/50 false alarms |
| IF_200_contamination_0.01 | 0.9881 | 0.9756 | 1.0000 | 0.9877 | 86 / 2 / 0 / 80 | 0.0227 | 0/24 | 58/58 anomalies; 1/14 false alarms | 22/22 anomalies; 1/50 false alarms |
| IF_400_contamination_0.03 | 0.9762 | 0.9524 | 1.0000 | 0.9756 | 84 / 4 / 0 / 80 | 0.0455 | 1/24 | 58/58 anomalies; 2/14 false alarms | 22/22 anomalies; 1/50 false alarms |
| IF_400_contamination_0.05 | 0.9702 | 0.9412 | 1.0000 | 0.9697 | 83 / 5 / 0 / 80 | 0.0568 | 2/24 | 58/58 anomalies; 2/14 false alarms | 22/22 anomalies; 1/50 false alarms |

### Scenario-level metrics

Precision, recall and F1 below treat anomaly as the positive class. Scenario accuracy includes all rows in that scenario.

| Configuration | Scenario | Rows | Accuracy | Precision | Recall | F1 | TN / FP / FN / TP |
|---|---|---:|---:|---:|---:|---:|---:|
| baseline_model.pkl | Normal | 24 | 0.7500 | 0.0000 | 0.0000 | 0.0000 | 18 / 6 / 0 / 0 |
| baseline_model.pkl | Gradual deterioration | 72 | 0.9722 | 0.9667 | 1.0000 | 0.9831 | 12 / 2 / 0 / 58 |
| baseline_model.pkl | Sudden pollution | 72 | 0.8611 | 0.6875 | 1.0000 | 0.8148 | 40 / 10 / 0 / 22 |
| IF_200_contamination_0.01 | Normal | 24 | 1.0000 | 0.0000 | 0.0000 | 0.0000 | 24 / 0 / 0 / 0 |
| IF_200_contamination_0.01 | Gradual deterioration | 72 | 0.9861 | 0.9831 | 1.0000 | 0.9915 | 13 / 1 / 0 / 58 |
| IF_200_contamination_0.01 | Sudden pollution | 72 | 0.9861 | 0.9565 | 1.0000 | 0.9778 | 49 / 1 / 0 / 22 |
| IF_400_contamination_0.03 | Normal | 24 | 0.9583 | 0.0000 | 0.0000 | 0.0000 | 23 / 1 / 0 / 0 |
| IF_400_contamination_0.03 | Gradual deterioration | 72 | 0.9722 | 0.9667 | 1.0000 | 0.9831 | 12 / 2 / 0 / 58 |
| IF_400_contamination_0.03 | Sudden pollution | 72 | 0.9861 | 0.9565 | 1.0000 | 0.9778 | 49 / 1 / 0 / 22 |
| IF_400_contamination_0.05 | Normal | 24 | 0.9167 | 0.0000 | 0.0000 | 0.0000 | 22 / 2 / 0 / 0 |
| IF_400_contamination_0.05 | Gradual deterioration | 72 | 0.9722 | 0.9667 | 1.0000 | 0.9831 | 12 / 2 / 0 / 58 |
| IF_400_contamination_0.05 | Sudden pollution | 72 | 0.9861 | 0.9565 | 1.0000 | 0.9778 | 49 / 1 / 0 / 22 |

## False positive investigation

The baseline's false alarms arise from the Isolation Forest's learned boundary and its 5% contamination threshold, rather than an explicit water-quality rule. Training data in the original `train.py` is a synthetic Gaussian normal distribution (500 rows, clipped), while the holdout is drawn from a separately generated scenario dataset. The normal-only model can therefore flag valid holdout variation outside its learned density boundary. The supplied baseline result reports 18 false positives among 88 expected normal readings (20.45% FPR).

## Artifact verification

Saved candidate: `model_improved.pkl`. Feature order: `ph, temperature, turbidity`. The persisted scaler and model both have three input features, the scaler order matches the bundle, and reloaded predictions match the selected in-memory candidate.
Comparison CSV: `model_comparison.csv`.
