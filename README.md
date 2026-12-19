# EcoFlow AI

EcoFlow AI is a BRAC Hackathon prototype for textile and garment effluent
treatment teams in Bangladesh. A pH excursion or turbidity change can be missed
when readings are reviewed separately. The dashboard combines factory-specific
monitoring, explanations and a reviewable history for operators and supervisors.
It does not control treatment equipment or certify discharge safety.

## Architecture and responsibilities

React and Vite call Express through Axios. Express checks the JWT and current
user, scopes queries to the assigned factory in MongoDB Atlas, verifies the
linked reading and sends three numbers to FastAPI. The saved StandardScaler
and Isolation Forest classify the reading. A separate risk engine checks
demonstration thresholds. Express persists the analysis and serves history
and alerts. Browser clients never need database or signing credentials.

| Team | Contribution |
| --- | --- |
| Member 1 | Isolation Forest, risk engine, FastAPI and independent evaluation |
| Member 2 | Express API, authorization, Atlas, integration, QA and publication |
| Member 3 | Synthetic scenarios, dataset validation and research documentation |
| Member 4 | Dashboard, authenticated AI views and observed trends |

## Local setup

Use Node.js 24, npm and Python 3.12. From a **disposable clean checkout**
install dependencies once. Historical generated files are tracked in this
repository. Keep dependency and build output changes out of source commits.
Use an external environment directory with enough space.

```powershell
npm.cmd ci
npm.cmd ci --prefix backend
py -3.12 -m venv ..\ecoflow-venv
..\ecoflow-venv\Scripts\python.exe -m pip install -r ml-service/requirements.txt
..\ecoflow-venv\Scripts\python.exe -m pip check
```

Use a trusted model checkout and compatible scikit-learn environment.
MongoDB must support transactions for factory provisioning. Configure Atlas
network access and set MONGODB_URI and JWT_SECRET privately in backend/.env.
Use a strong random signing secret. Never put them in Vite variables or Git.
Use an authorized existing administrator. ADMIN_EMAIL, ADMIN_NAME and
ADMIN_PASSWORD are used only by the separate administrator bootstrap script.
Do not seed a shared database automatically.

Open three PowerShell terminals at the repository root.

```powershell
..\ecoflow-venv\Scripts\python.exe -m uvicorn api.main:app --app-dir ml-service --host 127.0.0.1 --port 8001
```

```powershell
$env:HOST="127.0.0.1"
$env:PORT="5055"
$env:CLIENT_URL="http://localhost:5173"
$env:ML_SERVICE_URL="http://127.0.0.1:8001"
$env:ML_SERVICE_TIMEOUT_MS="10000"
npm.cmd start --prefix backend
```

```powershell
$env:VITE_API_URL="http://127.0.0.1:5055"
npm.cmd run dev -- --host localhost --port 5173 --strictPort
```

Use http://localhost:5173 in the browser. Axios appends /api. Both service
roots respond to GET /. FastAPI exposes POST /predict and /docs.
Run npm.cmd test --prefix backend only against a designated test database.
The regression suite creates and cleans test fixtures and substitutes ML
responses. Verify the real prediction path separately. Build with
`npm.cmd run build -- --outDir ../ecoflow-build` in a fresh output directory.

## Factory access and workflow

Each account has one factoryId. System Administrators provision a separate
factory and dedicated administrator together under Factories. They may edit
their own profile and manage the factories they created, including disabling
those other factories. Creation grants no access to their readings or billing.
Use User Management when signed into the appropriate factory to assign new
employees. Existing factories, including GreenTex, need no reseeding.

- POST /api/auth/login issues a JWT. GET /api/auth/me returns the account.
- Operators, supervisors and administrators can create readings and analyze
  them. Factory Managers can view readings, history and alerts.
- GET and POST /api/readings list and record measurements. Monitoring shows
  change per minute between the latest two distinct observation times.
  These observed trends do not forecast future conditions.
- POST /api/ai/analyze accepts ph, temperature, turbidity, readingId and source.
  The response includes isAnomaly, anomalyScore, severity, parameters and
  explanation under analysis. A positive score can coexist with Critical risk.
- GET /api/ai/history returns analyses. GET /api/ai/alerts returns ML anomalies
  plus Warning or Critical assessments. The dashboard shows up to 100 recent
  records of each kind and up to 500 readings. Local demo alert actions in
  Insights are separate from saved backend analyses.

## Subscription demonstration

| Proposed plan | BDT per month | Proposed scope |
| --- | ---: | --- |
| Starter | 2,999 | Single factory, AI detection and basic reports |
| Professional | 7,999 | Up to five factories, alerts and advanced reports |
| Enterprise | 14,999 | Multi-factory management and enterprise features |

GET /api/subscriptions lists plans and recent receipts for the current factory.
Only its System Administrator can confirm a plan through POST /api/subscriptions.
The server sets prices and records a simulated receipt for one calendar month.
No payment credentials, actual charges, automatic renewals or enforced plan
limits are involved. Expiration does not remove demo access.

## Password recovery

Set RESET_APP_URL to the trusted HTTPS frontend origin, RESET_EMAIL_FROM to
a verified sender and RESEND_API_KEY privately on the server for email delivery.
Without these settings no email is sent. The login page links to /forgot-password.
POST /api/auth/forgot-password responds generically. A 256-bit single-use token
travels in the email link fragment and only its SHA-256 digest is stored.
POST /api/auth/reset-password checks the 15-minute lifetime, requires at least
12 characters and at most 72 bytes, hashes with bcrypt and invalidates older JWTs.
Request throttling is in-process. Use shared limits, monitored delivery and a
verified provider before deployment. Automated checks use an injected test
mailer only. Production delivery has not been verified.

## Dataset and evaluation

Of 435 inputs, 216 cross-file duplicates and zero invalid readings were
removed. The 219 clean rows include three unlabeled MongoDB records excluded
from the split. Of 216 labeled synthetic rows, 48 normal observations trained
the scaler and estimator. The 168-reading validation set (88 normal, 80 anomaly)
helped select the model. Baseline false positives fell from 18 to 2 there.
Isolation Forest supports training on normal examples with few labeled
incidents. The saved model uses 200 estimators, contamination 0.01 and random
state 42, with feature order ph, temperature, turbidity.

| Set | Accuracy | Precision | Recall | F1 | FPR | Matrix (TN FP / FN TP) |
| --- | ---: | ---: | ---: | ---: | ---: | --- |
| Model-selection validation, 168 | 98.81% | 97.56% | 100% | 98.77% | 2.27% | 86 2 / 0 80 |
| Independent synthetic, 600 (237 normal, 363 anomaly) | 79.17% | 96.12% | 68.32% | 79.87% | 4.22% | 227 10 / 115 248 |
| Supplementary filtered, 590 | 80.34% | 96.11% | 69.97% | 80.98% | 4.22% | 227 10 / 106 247 |

The supplementary calculation uses the committed predictions filtered to
the backend numeric ranges (pH 0-14, temperature -10-100, turbidity at least
zero). Ten negative turbidity readings were excluded. This is a subset of
the same experiment, not another independent test. The original results remain
unchanged. See the [ML guide](ml/README.md), [metrics](ml/independent_evaluation_metrics.csv)
and [evaluation report](ml/independent_evaluation_report.md).

Training and original validation share a synthetic methodology. The model
missed all 50 anomaly-labeled borderline readings. Twenty-five multiple-parameter
scenario rows violate only one range. The combined ML and risk engine has not
been comprehensively evaluated. Thresholds are illustrative, not certified
regulatory standards. The separate 1,495 historical Bangladesh river readings
have incompletely verified provenance and did not train or validate these models.
Synthetic evaluation cannot establish real-world industrial performance.

## Scope and next steps

Monitoring can support water-quality review (SDG 6), industrial monitoring
infrastructure (SDG 9) and responsible production practices (SDG 12). No
measured environmental impact is claimed. Future work includes physical
sensors, automatic polling, field validation beyond the three features,
audited alert workflows and full pagination.

ChatGPT, Codex and OpenCode assisted implementation, QA and documentation.
The team remains responsible for project decisions and verification.
