# EcoFlow AI independent synthetic model evaluation

## Scope and model

This report evaluates the existing saved model without fitting or changing it. The bundle in `model_improved.pkl` contains an `IsolationForest` (`n_estimators=200`, `max_samples="auto"`, `max_features=1.0`, `contamination=0.01`, `random_state=42`) and its fitted `StandardScaler`. The scaler was loaded and used through `transform`; it was never refitted. Feature order is exactly `ph, temperature, turbidity`. Isolation Forest output `-1` is counted as anomaly and `1` as normal. All precision, recall, F1 and confusion matrices treat anomaly as the positive class. Precision is undefined when there are no predicted positives (`TP + FP = 0`), recall is undefined when there are no actual positives (`TP + FN = 0`), and F1 is undefined when its denominator (`2TP + FP + FN`) is zero. The evaluation script reports zero for an undefined precision, recall or F1 through its `zero_division=0` convention; such a displayed zero should not be interpreted as a defined metric value of zero. False-positive rate is undefined when there are no actual negatives (`TN + FP = 0`); the metrics CSV marks those scenario values as `NA`.

The model-development record describes the original training data as a deterministic split of the normal synthetic series: the first two thirds (48 rows) were used for training, and the final third (24 rows) was reserved as normal holdout. The 168-row evaluation holdout combines those 24 normal readings with the 72 gradual-deterioration and 72 sudden-pollution readings. This holdout was previously used to compare candidate model configurations and select one; it is validation/model-selection data, not an independent final test.

## Source dataset verification

The processed CSVs were checked directly before evaluation. Training has 48 feature rows, all labelled normal. The holdout has 168 feature rows: 88 normal and 80 anomaly. Its scenario counts are normal 24, gradual deterioration 72, and sudden pollution 72. Feature files have exactly the ordered columns `ph, temperature, turbidity`; labels and metadata have matching row counts. There are no missing, nonnumeric, or nonfinite feature values, no missing labels or scenario values, and no exact feature-row overlap between training and holdout. These counts agree with the supplied `quality_summary.json`.

Three unlabelled MongoDB readings are excluded from supervised metrics. They have no verified `expected_status`, so counting them would require inventing ground truth. They are not included in either evaluation dataset.

## Original holdout reproduction

The unchanged model reproduced the previously reported result exactly (up to rounding). The overall metrics below have nonzero denominators and are defined:

| Rows | Accuracy | Precision | Recall | F1 | False-positive rate |
|---:|---:|---:|---:|---:|---:|
| 168 | 98.81% | 97.56% | 100.00% | 98.77% | 2.27% |

Confusion matrix, rows = expected `[normal, anomaly]`, columns = predicted `[normal, anomaly]`:

```text
[[86, 2],
 [ 0,80]]
```

The two errors are false positives among expected-normal readings; there are no false negatives in this previously used holdout. Scenario results appear in `independent_evaluation_metrics.csv`.

## Fresh independent synthetic dataset

`generate_independent_test.py` uses NumPy's fixed seed `731904` and generates 600 new readings, independent of the saved source rows. It writes separate feature, expected-label and metadata CSVs under `datasets/independent_test/`. There are 100 rows in each of six scenarios: normal, gradual deterioration, sudden pollution, borderline, single-parameter anomaly, and multiple-parameter anomaly. The resulting project-rule labels are 237 normal and 363 anomaly. All features are finite and present; target and metadata row counts align exactly. Comparing exact three-feature tuples against both original training and holdout feature files found zero overlap.

Labels are assigned from the project simulation definitions: pH 6.5–8.5, temperature 20–35 °C, and turbidity 0–30 NTU, inclusive. A row is normal only if every feature is within its range. These are project-defined synthetic labelling thresholds, not official regulatory water-quality standards. Expected labels are generated from those rules without using model predictions. The final generated set contains 237 normal and 363 anomaly readings.

### Independent evaluation results

| Rows | Accuracy | Precision | Recall | F1 | False-positive rate |
|---:|---:|---:|---:|---:|---:|
| 600 | 79.17% | 96.12% | 68.32% | 79.87% | 4.22% |

Confusion matrix, rows = expected `[normal, anomaly]`, columns = predicted `[normal, anomaly]`:

```text
[[227, 10],
 [115,248]]
```

The model produced 10 false positives and 115 false negatives. Scenario detail (TN/FP/FN/TP):

| Scenario | Rows | Accuracy | Precision | Recall | F1 | TN / FP / FN / TP |
|---|---:|---:|---:|---:|---:|---:|
| Normal | 100 | 93.00% | 42.86% | 50.00% | 46.15% | 90 / 4 / 3 / 3 |
| Gradual deterioration | 100 | 93.00% | 91.67% | 98.51% | 94.96% | 27 / 6 / 1 / 66 |
| Sudden pollution | 100 | 100.00% | 100.00% | 100.00% | 100.00% | 60 / 0 / 0 / 40 |
| Borderline | 100 | 50.00% | 0.00% | 0.00% | 0.00% | 50 / 0 / 50 / 0 |
| Single-parameter anomaly | 100 | 55.00% | 100.00% | 55.00% | 70.97% | 0 / 0 / 45 / 55 |
| Multiple-parameter anomaly | 100 | 84.00% | 100.00% | 84.00% | 91.30% | 0 / 0 / 16 / 84 |

In the borderline scenario, precision is undefined because no readings were predicted anomalous; the reported 0.00% follows the evaluator's zero-division convention. In the original holdout's all-normal scenario, precision, recall and F1 are undefined because both the actual-positive and predicted-positive denominators are zero; the CSV records zeros by the same convention. Other displayed scenario precision, recall and F1 values have nonzero denominators. False-positive rate is undefined for the single-parameter and multiple-parameter scenarios because those scenarios contain no actual normal readings; the metrics CSV records `NA` for those values.

## Error analysis and interpretation

All 50 anomalous borderline readings were missed. Their measurements sit just outside a project threshold, yet are not necessarily easy to isolate relative to the normal-only training observations. The model also missed 45 of 100 single-parameter anomalies and 16 of 100 multiple-parameter anomalies. These missed single-parameter cases show a limitation of isolation-based scoring when only one value has crossed a rule boundary. Gradual deterioration had one missed anomaly; sudden pollution had none in this generated sample.

Of the 10 false positives, 6 came from gradual deterioration and 4 from the normal scenario. Each was within the project threshold ranges, but their combinations received anomaly predictions from isolation-based scoring relative to the fitted reference observations. The normal generator itself yielded six threshold-defined anomalies among its 100 noisy readings, which explains three false negatives in that scenario as well as the 94 normal examples. The model identifies observations that are easier to isolate; it does not directly estimate probability density. Its scoring rule and the independent synthetic labels based on per-feature thresholds measure different properties, so disagreement is expected.

## Input domain and interpretation

The [scenario metrics](independent_evaluation_metrics.csv) and
[per-reading predictions](datasets/independent_test/predictions.csv) retain
all 600 synthetic readings. Ten have negative turbidity, including eight
borderline readings and two from the normal scenario. All ten have anomaly
labels. The model missed nine (false negatives) and detected one (true
positive). The backend rejects negative turbidity before inference, so these
rows test the offline model outside the accepted API input range.

The multiple-parameter scenario describes the sampling method. Of its 100
rows, 25 violated one parameter range, 46 violated two and 29 violated all
three. Its 84 detected anomalies cover that entire mixture.

The model classifies observations as normal or anomalous. Threshold checks
can independently raise risk severity to Critical even for a normal ML
classification. The evaluator exports classifications without raw anomaly
scores. These results assess model classification only.

The 1,495 historical research readings were excluded from the committed
training, model-selection validation and independent synthetic evaluation
datasets. See the [dataset methodology and provenance](README.md#historical-research-data-kept-separate).

## Limitations

- Both datasets are synthetic. These measurements and labels do not establish real-world water-quality detection accuracy or regulatory compliance.
- The original holdout informed model selection, so its strong score is not an unbiased final-test estimate.
- The independent dataset is reproducible but uses designed distributions and threshold-based labels. Results depend on those generator choices and do not represent all real sensors, sites, seasons, calibration drift, or contaminant patterns.
- The trained Isolation Forest was fit on a small, normal-only synthetic training set. Isolation-based scoring can miss threshold violations that are not easy to isolate and flag in-range combinations that are easier to isolate.
- The project thresholds are simulation definitions only; field validation with independently verified measurements and appropriate domain standards is needed before operational claims.

## Artifact integrity

The initial and final SHA-256 for `model_improved.pkl` are both:

```text
3BD2E31D2A80323CC4DA314E5AA442CB6D6CF3114A20A1B49F95AEC27460025F
```

The trained model and scaler were loaded for inference only. The original `evaluate.py`, model reports, comparison CSV, backend, frontend, FastAPI service, prediction logic, and risk engine were not modified. Predictions for the fresh dataset were saved in `datasets/independent_test/predictions.csv` to support row-level error review.
