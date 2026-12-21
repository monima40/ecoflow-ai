# EcoFlow AI
**Smarter Monitoring, Cleaner Water.**

EcoFlow AI helps industrial effluent treatment plant (ETP) teams in Bangladesh spot unusual wastewater readings, assess risk and follow an investigation from the first alert to resolution.

**BRAC AetherMind 2026 National Innovation Challenge — Final Round** · Team Innovex

## [Open the live application ↗](https://ecoflow-ai.vercel.app/)

[![Cloud demo](https://img.shields.io/badge/EcoFlow-Cloud%20demo-087F73)](https://ecoflow-ai.vercel.app/)
![Isolation Forest](https://img.shields.io/badge/AI-Isolation%20Forest-216A54)
[![MIT license](https://img.shields.io/badge/License-MIT-174565)](LICENSE)

[GitHub](https://github.com/monima40/ecoflow-ai) · [Express backend](https://ecoflow-ai-q0uf.onrender.com/) · [FastAPI ML service](https://ecoflow-ai-ml.onrender.com/)

**API reference** · [FastAPI Swagger UI](https://ecoflow-ai-ml.onrender.com/docs) · [Express OpenAPI source](backend/docs/openapi.js)

The live FastAPI reference covers prediction. The read-only Express reference documents requests, responses and role permissions. Once the documentation release is active on Render, open [Swagger UI](https://ecoflow-ai-q0uf.onrender.com/api-docs) or [OpenAPI JSON](https://ecoflow-ai-q0uf.onrender.com/api-docs.json).

The Android app is a web-based wrapper around this same hosted dashboard. It uses the same sign-in, factory permissions and cloud services and requires internet access.

The dashboard requires a factory account. The first request can take a moment while the cloud services wake up. If an analysis times out, refresh history before submitting it again.

## A shift handover should answer three questions

**What changed? How serious is it? Who followed up?**

In Bangladesh’s textile, garment, dyeing and finishing factories, a wastewater problem can develop between manual checks. When readings, warnings and follow-up notes live in different places, the next shift may miss a change or repeat an investigation.

**The ETP physically treats wastewater. EcoFlow AI monitors the process.** It connects observations, model results and staff decisions in one factory-specific record.

| Operational challenge | What the team can do in EcoFlow AI |
|---|---|
| Scattered measurements | Record pH, temperature (°C) and turbidity (NTU) at Inlet, Treatment or Outlet. See the source, observation time and latest condition for each stage. |
| Changes hidden in a logbook | Review increasing or decreasing trends within the same stage. Missing readings stay empty, older records without stage information stay unspecified, and observations over 24 hours old are marked stale. |
| Unusual readings without context | See the trained model’s classification and raw score alongside Normal, Warning or Critical risk, affected parameters and an explanation. |
| Alerts lost between shifts | Use the notification bell and unresolved counts. Acknowledge an alert, add investigation notes and record resolution. Closing an investigation leaves the measurement and prediction intact. |
| Time-consuming reporting | Review saved analyses, filter monitoring reports by date and export CSV. Recent views cover up to 500 readings, 100 analyses and 100 alerts. |

### Follow one reading through the live product

1. **Water Monitoring** — In an authorized demo factory, choose a stage and save a manual reading or simulate normal, abnormal or recovery input. Physical sensors are not connected.
2. **AI Insights** — Run ML Analysis on a saved manual reading. Simulation controls already request a real prediction. Compare the model result with risk severity.
3. **Investigations** — Open an alert, record what you checked and refresh to see the saved note. A supervisor can resolve the incident. Recheck the latest water condition separately.

> **Demo boundary.** The optional browser-only rule demonstration runs separately from trained ML. The live release can still show historical backend test predictions in history and counts. Eleven records were identified by explicit test text, including the +0.92 outlier and ten zero scores. Use a fresh analysis for the demonstration. A score alone cannot establish a record’s origin.

## How a reading becomes an alert

```mermaid
flowchart TD
    A[Manual or simulated reading] --> B[React dashboard on Vercel]
    B --> C[Express on Render]
    C --> D[Check account, role and factory]
    D --> E[FastAPI on Render]
    E --> F[Saved StandardScaler]
    F --> G[Isolation Forest]
    E -->|Original measurements| H[Custom risk engine]
    G -->|Classification and score| H
    H --> I[Express saves analysis and identifies alerts]
    I --> J[(MongoDB Atlas)]
    J -->|Factory history and investigations| C
    C -->|Authorized results| B
```

Express verifies the reading against the signed-in factory and sends only **pH, temperature and turbidity**, in that order, to FastAPI. Stage and source remain context. The browser communicates with Express. Database credentials stay on the server.

### Why an inlier can still be critical

Confirmed industrial incidents are scarce. The team trained an unsupervised **Isolation Forest** on normal examples. A fitted **StandardScaler** puts measurements with different units on comparable scales. The forest uses random splits to isolate observations. Unusual combinations often take fewer splits to separate.

The improved model uses 200 trees, contamination 0.01 and random seed 42. Negative decision scores indicate outliers, positive scores indicate inliers and zero is the boundary before rounding. Scores are neither confidence nor pollution percentages.

The custom risk engine checks the original measurements against project thresholds and combines those findings with the ML signal. An outlier **or** Warning/Critical severity qualifies for an alert. Dashboard monitoring ranges serve a separate visual purpose.

| Verified cloud example | pH | °C | NTU | Raw score | ML result | Risk |
|---|---:|---:|---:|---:|---|---|
| Normal sample | 7.2 | 28 | 10 | +0.2069 | Inlier | Normal |
| Critical acidity | 3.0 | 28 | 10 | +0.0814 | Inlier | Critical |
| Unusual combination | 7.0 | 90 | 500 | −0.0028 | Outlier | Critical |

**The second row is the reason for two checks.** The forest did not flag the combination, but pH 3 crossed a critical threshold. The operator still received an alert. EcoFlow AI runs its own trained model and risk logic without a generative AI API in the prediction path.

## Evidence and limits

The team cleaned 435 input readings, removing 216 duplicates and zero invalid rows. Three of the 219 remaining readings were unlabeled MongoDB entries and were excluded. Of 216 labelled synthetic readings, 48 normal examples trained the model. The other 168 covered normal operation, gradual deterioration and sudden pollution.

| Evaluation | Readings | Accuracy | Precision | Recall | F1 | False-positive rate |
|---|---:|---:|---:|---:|---:|---:|
| Model-selection validation | 168 | 98.81% | 97.56% | 100% | 98.77% | 2.27% |
| Independent synthetic test | 600 | 79.17% | 96.12% | 68.32% | 79.87% | 4.22% |
| Filtered subset of that test | 590 | 80.34% | 96.11% | 69.97% | 80.98% | 4.22% |
| External exploratory study | 5,575 | Unverified | — | — | — | — |

The first split shared a generator with training and informed model selection. The separate six-scenario test gives a more useful picture of missed events. The frozen detector missed 115 labelled anomalies, including all 50 borderline anomalies. The filtered result excludes ten negative turbidity readings that Express would reject. These metrics evaluate the detector alone.

<details>
<summary>Confusion matrices, data quality and research sources</summary>

Matrices use rows for actual normal/anomaly and columns for predicted normal/anomaly.

| Validation | Independent synthetic | Filtered subset |
|---|---|---|
| `[[86, 2], [0, 80]]` | `[[227, 10], [115, 248]]` | `[[227, 10], [106, 247]]` |

The ten excluded rows contributed nine false negatives and one true positive. In the multiple-parameter scenario, 25 readings violated one range, 46 violated two and 29 violated three.

- [Mutiara, freshwater fishpond](https://doi.org/10.5281/zenodo.19210095) · CC BY 4.0 · 2,153 observations.
- [Sandeep Manjanna, Lac Hertel, Canada](https://github.com/SandeepManjanna/water_quality_dataset) · MIT · 3,422 distinct measurement combinations from 4,514 observations.
- [Iqbal and Rahman, Bangladesh textile ETPs](https://doi.org/10.17632/t48gky2cn7.1) · CC BY 4.0 per metadata · reviewed only. Turbidity was unavailable.
- The team separately investigated 1,495 Bangladesh river records. Their original provenance was incomplete, so they were excluded from training and evaluation.

The frozen model flagged 1,544 pond and 3,422 lake observations. Pond and lake conditions differ from factory effluent. These flag counts illustrate domain shift. Neither source supplies independent industrial incident labels, so accuracy cannot be calculated.

[Dataset and training notes](ml/README.md) · [Independent report](ml/independent_evaluation_report.md) · [Metrics CSV](ml/independent_evaluation_metrics.csv) · [External study and licenses](ml/real_world/README.md) · [Isolation Forest paper by Liu, Ting and Zhou](https://doi.org/10.1109/ICDM.2008.17)

</details>

## People, permissions and scale

A System Administrator creates a factory and a dedicated administrator under **Factories**. The new administrator signs in separately and adds employees through **User Management**. Each account has one operational factory. Creating another factory does not grant access to its readings.

| Role | Factory access |
|---|---|
| ETP Operator | Record, analyze, acknowledge and add notes |
| ETP Supervisor | Operator actions plus resolution |
| Factory Manager | Review readings, history, alerts and investigation notes |
| System Administrator | Investigate and resolve, manage authorized factories and users, simulate checkout |

**Verified in the cloud** — The team tested all four roles, factory isolation, all three stages, model predictions, persistent notes, resolution, notification counts and simulated receipt retrieval after refresh. The responsive interface was checked at desktop and mobile widths.

## A business model for factory teams

EcoFlow AI proposes a B2B subscription for textile, garment, dyeing, finishing and other industrial ETP operators. A factory can start with manual observations and existing staff before investing in sensor integration.

| Proposed plan | Monthly | Yearly | Intended value |
|---|---:|---:|---|
| Starter | BDT 2,999 | BDT 28,790 | Single-factory monitoring, anomaly detection and basic reports |
| Professional | BDT 7,999 | BDT 76,790 | Up to five factories, AI alerts and advanced reporting |
| Enterprise | BDT 14,999 | BDT 143,990 | Multi-factory management and enterprise reporting |

**Preview mode** costs nothing. Yearly prices save approximately 20% compared with 12 monthly selections, rounded to whole BDT. System Administrators can preview a plan for one calendar month or year. Factory history shows the plan, billing cycle, amount, activation date, expiry and status. No real payments, automatic renewals or commercial limits are active.

Monthly and annual subscriptions could fund hosting, support, security updates and model monitoring. Onboarding, premium analytics, enterprise reports and calibrated sensor integration could provide additional revenue.

Factory isolation has been demonstrated. Serving thousands of users across Bangladesh would require load tests, database capacity planning and scaling the web, API and prediction services independently. That capacity has not been demonstrated.

## Impact to measure in a factory pilot

| Goal | Proposed indicator |
|---|---|
| **SDG 6 · Clean Water and Sanitation, Target 6.3** | Time from a confirmed abnormal condition to detection, plus abnormal readings per 100 observations |
| **SDG 9 · Industry, Innovation and Infrastructure** | Monitoring coverage by stage and staff time spent preparing reports |
| **SDG 12 · Responsible Consumption and Production** | Operator response time, investigations completed and unresolved alerts at shift handover |

Earlier warnings and clearer handovers could help teams act sooner. A pilot must compare these indicators against a baseline before claiming savings or pollution reduction.

## Technology and external services

| Tools or services | Contribution |
|---|---|
| React, Vite, React Router, Axios, Tailwind CSS, Lucide, Recharts | Responsive dashboard, navigation, API requests, icons and trend charts |
| Node.js, Express, Mongoose, JWT, bcrypt | Factory-scoped APIs, persistence, authentication and password hashing |
| Python, FastAPI, Uvicorn, scikit-learn, pandas, NumPy, Joblib | Dataset preparation, model training, saved preprocessing and inference |
| Vercel, Render, MongoDB Atlas | Frontend hosting, Express and FastAPI hosting, managed records |
| Git, GitHub, Playwright, Chrome, Shields.io | Version control, collaboration, browser checks and README badges |
| Resend API | Password recovery integration. Expiring single-use links and session invalidation were tested in isolation. External inbox delivery remains unverified. |
| SSLCOMMERZ API | Optional sandbox integration with controlled tests. Provider verification is pending. Live collection is disabled. |

## AI-assisted development

Our team used **ChatGPT** to organize requirements and draft documentation, **OpenCode** to help integrate the backend and ML service and prepare tests, and **OpenAI Codex** to implement features, debug code, run browser tests and review evaluation results.

We independently trained the Isolation Forest model that detects anomalies in water readings. These development tools play no role in live predictions.

## Team Innovex

| Member | Contributions |
|---|---|
| [Nushrath Jahan Monima](https://github.com/monima40) · ML | Isolation Forest, preprocessing, FastAPI, risk engine and evaluation |
| [Tayeba Sultana](https://github.com/tayeba-sultana) · Backend and integration | Database, authentication, ML integration, factory management, investigations, subscriptions, recovery, external study, testing and cloud release |
| [Samia Rahman](https://github.com/tosamia) · Data and research | Dataset preparation, validation, research, documentation, business research, SDG alignment and presentation preparation |
| [Saifa Islam](https://github.com/saifa-islam) · Frontend and UX | Dashboard, AI Insights, history, alerts and dynamic water-quality trends |

## Next steps

1. Separate historical test records from live operational views and complete external email and payment sandbox verification.
2. Pilot calibrated sensors with authorized factories. Compare stage-specific observations against independently labelled incidents and monitor model drift.
3. Evaluate combined alerts with environmental professionals. Observed trends are not forecasts. Three measurements cannot establish industrial safety or regulatory compliance.

© 2026 Team Innovex · [MIT License](LICENSE). External datasets and open-source dependencies retain their own terms. We thank the data contributors, research authors and open-source maintainers. We also thank **BRAC University Computer Club** for organizing **BRAC AetherMind 2026**.

**Make every unusual reading easier to notice, investigate and act on. For cleaner water in Bangladesh.**
