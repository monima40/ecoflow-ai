
import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';

import {
  Sparkles,
  FlaskConical,
  RefreshCw,
  AlertTriangle,
  Database,
  BrainCircuit,
} from 'lucide-react';

import { useApp } from '../store';
import { KEYS, PARAMS, fmt } from '../lib/engine';

import {
  Modal,
  Card,
  Badge,
  Btn,
  Tip,
  Skeleton,
  useReady,
  Empty,
  cx,
} from '../components/ui';

import AlertSummary from '../components/AlertSummary';
import AlertModal from '../components/AlertModal';

// Format the raw Isolation Forest decision_function score.
// This is not a probability or percentage.
function formatScore(score) {
  if (!Number.isFinite(score)) return 'Unavailable';
  if (score === 0) return '0';

  const value =
    Math.abs(score) < 0.000001
      ? score.toExponential(4)
      : String(score);

  return score > 0 ? `+${value}` : value;
}

function classification(record) {
  if (record.isAnomaly === true) return 'Outlier (anomaly)';
  if (record.isAnomaly === false) return 'Inlier';
  return 'Unavailable';
}

function formatTime(timestamp) {
  return Number.isFinite(timestamp)
    ? fmt(timestamp)
    : 'Unavailable';
}

function isMockPrediction(record) {
  return record.isMock || /^Mock anomaly for backend test\.?$/i.test(record.explanation?.trim());
}

function AnalysisDetails({ record, onClose }) {
  const mock = isMockPrediction(record);
  return (
    <Modal title="Analysis details" onClose={onClose}>
      <div className="space-y-4 break-words text-sm text-slate-700">
        <p>{Number.isFinite(record.t) ? new Date(record.t).toLocaleString('en-GB') : 'Date unavailable'}</p>
        <p>Input: {record.source || 'Unknown'} · Stage: {record.stage || 'unspecified'}</p>
        {mock && <p className="font-semibold text-amber-700">Historical mock prediction — backend test only</p>}
        <dl className="grid grid-cols-2 gap-3">
          <dt>Risk severity</dt><dd><Badge v={record.severity} /></dd>
          <dt>{mock ? 'Recorded classification' : 'ML classification'}</dt><dd>{classification(record)}</dd>
          <dt>{mock ? 'Recorded test score' : 'Raw ML score'}</dt><dd className="font-mono">{formatScore(record.anomalyScore)}</dd>
          {KEYS.map(key => (
            <div key={key} className="col-span-2 grid grid-cols-2 gap-3">
              <dt>{PARAMS[key].label}</dt>
              <dd>{Number.isFinite(record.values?.[key])
                ? `${record.values[key]} ${PARAMS[key].unit}` : 'Unavailable'}</dd>
            </div>
          ))}
        </dl>
        <p><strong>Affected parameters</strong> {record.parameters?.join(', ') || 'None reported'}</p>
        <div className="rounded-xl bg-teal-50 p-4">
          <h3 className="font-semibold text-teal-950">Saved explanation</h3>
          <p className="mt-2 whitespace-pre-wrap">{record.explanation || 'No explanation available.'}</p>
        </div>
      </div>
    </Modal>
  );
}

// Backend records are read-only.
// They do not use the local demo alert management system.
function AIRecordsTable({ records, onSelect, emptyText, alerts = false }) {
  if (!records.length) {
    return <Empty text={emptyText} />;
  }

  return (
    <div className="overflow-x-auto">
      <table className="w-full">
        <thead>
          <tr>
            {[
              'Risk severity',
              'ML classification',
              'Raw ML score',
              'Source',
              'Time',
              ...(alerts ? ['Investigation'] : []),
              'Details',
            ].map((heading) => (
              <th key={heading}>{heading}</th>
            ))}
          </tr>
        </thead>

        <tbody>
          {records.map((record) => (
            <tr key={record.id}>
              <td>
                <Badge v={record.severity} />
              </td>

              <td>{classification(record)}</td>

              <td className="font-mono text-xs">
                {formatScore(record.anomalyScore)}
              </td>

              <td>
                <Badge tone="sky">
                  {record.source || 'Unknown'} · {record.stage}
                </Badge>

                {isMockPrediction(record) && (
                  <span className="block text-xs text-amber-700 mt-1">
                    Mock prediction
                  </span>
                )}
              </td>

              <td className="whitespace-nowrap">
                {formatTime(record.t)}
              </td>

              {alerts && <td>{record.workflow?.status || 'Unavailable'}</td>}
              <td>
                <button
                  type="button"
                  onClick={() => onSelect(record.id)}
                  className="text-sm font-medium text-teal-700 hover:underline"
                >
                  {alerts ? 'Investigate' : 'View details'}
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function BackendAISection() {
  const {
    aiHistory,
    aiAlerts,
    latestAIAnalysis,
    aiLoading,
    aiError,
    aiAnalyzing,
    aiAnalysisError,
    canAnalyze,
    canViewAI,
    refreshAIData,
    runMLAnalysis,
  } = useApp();

  const [query, setQuery] = useSearchParams();
  const incident = query.get('incident');
  const [selectedId, setSelectedId] = useState(query.get('ai'));
  useEffect(() => setSelectedId(query.get('ai')), [query]);
  const [detailId, setDetailId] = useState(null);
  const detail = detailId && aiHistory.find(record => record.id === detailId);
  const [riskFilter, setRiskFilter] = useState('All');

  if (!canViewAI) {
    return (
      <Card className="p-5">
        <Empty text="Your account does not have access to backend AI records." />
      </Card>
    );
  }

  const selectedRecord =
    aiHistory.find((record) => record.id === selectedId) ||
    aiAlerts.find((record) => record.id === selectedId);

  const focus =
    selectedRecord ||
    aiHistory[0] || latestAIAnalysis ||
    null;

  const filteredAlerts = aiAlerts.filter(
    (record) =>
      riskFilter === 'All' ||
      record.severity === riskFilter
  );

  const handleAnalysis = async () => {
    const result = await runMLAnalysis();

    if (result.ok) {
      setSelectedId(result.analysis?.id ?? null);
    }
  };

  return (
    <section className="space-y-6">
      <div className="flex gap-3 items-start bg-teal-50 border border-teal-200 text-teal-900 rounded-xl p-4 text-sm">
        <BrainCircuit size={20} className="shrink-0 mt-0.5" />

        <div>
          <p className="font-semibold">
            Backend AI analysis
          </p>

          <p className="mt-1">
            Predictions are retrieved through the authenticated
            backend API. Isolation Forest classification and
            combined water quality risk severity are displayed
            independently.
          </p>

          <p className="mt-1 text-xs">
            Simulated input readings may also be analyzed by the
            backend. Input source and prediction method are
            separate concepts.
          </p>
        </div>
      </div>

      <Card className="p-5">
        <div className="flex flex-wrap justify-between gap-3 items-center">
          <h2 className="flex items-center gap-2 font-semibold text-navy-900">
            <Sparkles size={18} className="text-teal-700" />
            Backend AI anomaly and risk assessment
          </h2>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => refreshAIData()}
              disabled={aiLoading || aiAnalyzing}
              className="inline-flex items-center gap-2 px-3 py-2 rounded-lg border border-slate-300 text-sm font-medium disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <RefreshCw
                size={15}
                className={aiLoading ? 'animate-spin' : ''}
              />

              {aiLoading ? 'Refreshing...' : 'Refresh'}
            </button>

            {canAnalyze && (
              <button
                type="button"
                onClick={handleAnalysis}
                disabled={aiAnalyzing || aiLoading}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-teal-700 text-white text-sm font-medium hover:bg-teal-800 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <Sparkles size={15} />

                {aiAnalyzing
                  ? 'Analyzing...'
                  : 'Run ML analysis'}
              </button>
            )}
          </div>
        </div>

        {!canAnalyze && (
          <p className="mt-3 text-xs text-slate-500">
            Your role has read-only access to AI results.
          </p>
        )}

        {aiError && (
          <div
            role="alert"
            className="mt-4 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800"
          >
            <b>Unable to refresh backend AI records:</b>
            <p>{aiError}</p>

            <p className="mt-1 text-xs">
              Previously loaded records may be outdated.
            </p>
          </div>
        )}

        {aiAnalysisError && (
          <div
            role="alert"
            className="mt-4 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800"
          >
            <b>Analysis status</b>
            <p>{aiAnalysisError}</p>

            <p className="mt-1 text-xs">
              No simulated prediction was substituted.
              Check the reading and timestamp of any displayed result.
            </p>
          </div>
        )}

        {aiLoading && !aiAnalyzing && (
          <p role="status" className="mt-4 text-sm text-teal-800">
            Loading saved records. The cloud service may be starting.
          </p>
        )}

        {aiAnalyzing && (
          <div className="mt-4 rounded-lg bg-teal-50 p-3 text-sm text-teal-800">
            Analyzing your saved reading. The cloud services may be starting.
            Please keep this page open. This can take a few minutes.
          </div>
        )}

        {!focus ? (
          <Empty
            text={
              aiLoading
                ? 'Loading backend AI records...'
                : aiError
                  ? 'Backend AI records are unavailable.'
                  : 'No saved AI analysis is available yet.'
            }
          />
        ) : (
          <div className="mt-5 space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone="sky">{focus.id === aiHistory[0]?.id ? 'Latest saved analysis' : 'Selected analysis'}</Badge>

              <span className="text-xs text-slate-500">
                Analyzed {formatTime(focus.t)}
              </span>

              <Badge tone="sky">
                Input: {focus.source || 'Unknown'} · Stage: {focus.stage}
              </Badge>
            </div>

            {focus.isMock && (
              <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
                Temporary mock prediction — not a trained
                ML model result.
              </div>
            )}

            <div className="grid sm:grid-cols-3 gap-3">
              <div className="border border-slate-200 rounded-xl p-4">
                <p className="text-xs text-slate-500 mb-2">
                  Combined risk severity
                </p>

                <Badge v={focus.severity} />
              </div>

              <div className="border border-slate-200 rounded-xl p-4">
                <p className="text-xs text-slate-500 mb-2">
                  ML classification
                </p>

                <p className="font-semibold text-navy-900">
                  {classification(focus)}
                </p>
              </div>

              <div className="border border-slate-200 rounded-xl p-4">
                <p className="text-xs text-slate-500 mb-2">
                  Raw Isolation Forest score
                </p>

                <p className="font-mono font-semibold text-navy-900 break-all">
                  {formatScore(focus.anomalyScore)}
                </p>
              </div>
            </div>

            <p className="text-xs text-slate-500">
              Positive scores indicate inliers; negative scores
              indicate outliers. Zero is the decision boundary.
              The score is model-dependent, not a probability,
              confidence percentage or risk percentage.
            </p>

            {!focus.isAnomaly &&
              ['Warning', 'Critical'].includes(focus.severity) && (
                <div className="flex gap-2 items-start rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
                  <AlertTriangle size={18} className="shrink-0" />

                  <p>
                    The ML classification is an inlier, but
                    the combined assessment identifies elevated
                    water quality risk.
                  </p>
                </div>
              )}

            <div className="rounded-xl border border-teal-100 bg-teal-50/60 p-4">
              <p className="text-sm font-semibold text-teal-950">
                Backend explanation
              </p>

              <p className="mt-2 text-sm text-slate-700">
                {focus.explanation || 'No explanation provided.'}
              </p>
            </div>

            <div>
              <p className="text-sm font-semibold mb-2">
                Parameters involved
              </p>

              {focus.parameters.length ? (
                <div className="flex flex-wrap gap-2">
                  {focus.parameters.map((parameter, index) => (
                    <Badge key={index} tone="sky">
                      {parameter}
                    </Badge>
                  ))}
                </div>
              ) : (
                <p className="text-sm text-slate-500">
                  No affected parameters reported.
                </p>
              )}
            </div>

            <div>
              <p className="text-sm font-semibold mb-2">
                Analyzed water reading
              </p>

              <div className="grid sm:grid-cols-3 gap-3">
                {KEYS.map((key) => (
                  <div
                    key={key}
                    className="border border-slate-200 rounded-lg p-3"
                  >
                    <p className="text-xs text-slate-500">
                      {PARAMS[key].label}
                    </p>

                    <p className="mt-1 font-semibold text-navy-900">
                      {focus.values[key] == null
                        ? 'Unavailable'
                        : `${focus.values[key]} ${PARAMS[key].unit}`}
                    </p>
                  </div>
                ))}
              </div>
            </div>

            <p className="text-xs text-slate-500">
              Results support investigation and do not establish
              water safety or regulatory compliance. Model-version
              verification is not provided by the current API.
            </p>
          </div>
        )}
      </Card>

      <Card className="overflow-hidden">
        <div className="p-5">
          <h2 className="flex items-center gap-2 font-semibold text-navy-900">
            <Database size={18} className="text-teal-700" />
            Backend AI analysis history
          </h2>

          <p className="mt-1 text-xs text-slate-500">
            Showing up to 100 latest saved analyses.
          </p>
        </div>

        {detail && <AnalysisDetails record={detail} onClose={() => setDetailId(null)} />}
        <AIRecordsTable
          records={aiHistory}
          onSelect={setDetailId}
          emptyText={
            aiLoading
              ? 'Loading AI history...'
              : aiError
                ? 'AI history could not be retrieved.'
                : 'No saved analyses found.'
          }
        />
      </Card>

      <Card className="overflow-hidden">
        <div className="p-5 space-y-3">
          <div className="flex flex-wrap gap-2 items-center justify-between">
            <h2 className="flex items-center gap-2 font-semibold text-navy-900">
              <AlertTriangle
                size={18}
                className="text-amber-600"
              />

              Backend risk and anomaly alerts
            </h2>

            <div className="flex flex-wrap gap-1">
              {['All', 'Critical', 'Warning', 'Normal'].map(
                (severity) => (
                  <button
                    type="button"
                    key={severity}
                    onClick={() => setRiskFilter(severity)}
                    className={cx(
                      'px-3 py-1 rounded-full text-sm border',
                      riskFilter === severity
                        ? 'bg-navy-900 text-white border-navy-900'
                        : 'border-slate-300 text-slate-600'
                    )}
                  >
                    {severity}
                  </button>
                )
              )}
            </div>
          </div>

          <p className="text-xs text-slate-500">
            Includes ML anomalies and Warning/Critical risk
            readings, even when classified as inliers.
          </p>

          <p className="text-xs text-slate-500">
            Showing up to 100 latest backend alerts.
            Investigation status is separate from ML classification.
          </p>
        </div>

        <AlertSummary />
        {incident && <AlertModal key={incident} incident={incident} onClose={() => setQuery({})} />}
        <AIRecordsTable alerts
          records={filteredAlerts}
          onSelect={id => setQuery({ incident: id })}
          emptyText={
            aiLoading
              ? 'Loading backend alerts...'
              : aiError
                ? 'Backend alerts could not be retrieved.'
                : 'No backend alerts match this filter.'
          }
        />
      </Card>
    </section>
  );
}

// Existing simulated AI interface.
export default function Insights() {
  const { alerts, runAnalysis } = useApp();

  const ready = useReady();
  const [sp, setSp] = useSearchParams();
  const [sev, setSev] = useState('All');

  if (!ready) return <Skeleton />;

  const selectedId = sp.get('a');

  const focus =
    alerts.find((a) => a.id === selectedId) ||
    alerts.find((a) => a.status !== 'Resolved') ||
    alerts[0];

  const list = alerts.filter(
    (a) => sev === 'All' || a.severity === sev
  );

  const opened = alerts.find((a) => a.id === selectedId);

  const rerun = () => {
    const id = runAnalysis();
    if (id) setSp({ a: id });
  };

  const show = (id) => setSp({ a: id });
  const closeAlert = () => setSp({});

  return (
    <div className="space-y-6">
      <BackendAISection />

      <details className="space-y-5">
        <summary className="cursor-pointer font-semibold text-teal-800">
          Optional rule-based demonstration · browser session only
        </summary>

      <div className="border-t border-slate-200 pt-6">
        <h2 className="text-lg font-semibold text-navy-900">
          Simulated AI demonstration
        </h2>

        <p className="mt-1 text-sm text-slate-500">
          The following section uses the existing local
          rule-based demonstration, not backend ML predictions.
        </p>
      </div>

      <div className="flex gap-3 items-start bg-amber-50 border border-amber-200 text-amber-900 rounded-xl p-4 text-sm">
        <FlaskConical
          size={18}
          className="shrink-0 mt-0.5"
        />

        <p>
          <b>
            Simulated AI logic — not a trained production model.
          </b>{' '}
          Rules compare configured limits, a 12-reading baseline,
          and two six-reading trend windows, then look for
          combinations such as falling pH with rising turbidity.
          Results are investigation prompts, not diagnoses or
          compliance determinations.
        </p>
      </div>

      <Card className="p-5">
        <div className="flex flex-wrap justify-between gap-2 items-center">
          <h2 className="flex items-center gap-2 font-semibold text-navy-900">
            <Sparkles
              size={18}
              className="text-teal-700"
            />

            <Tip text="Anomaly detection looks for readings that differ from the normal recent pattern.">
              Simulated anomaly detection
            </Tip>
          </h2>

          <Btn v="secondary" onClick={rerun}>
            <RefreshCw size={15} />
            Re-run demo analysis
          </Btn>
        </div>

        {!focus ? (
          <Empty text="No anomalies detected." />
        ) : (
          <div className="grid lg:grid-cols-3 gap-6 mt-4">
            <div className="lg:col-span-2 space-y-3">
              <div className="flex flex-wrap gap-2 items-center">
                <Badge v={focus.severity} />
                <Badge v={focus.status} />

                <span className="text-sm text-slate-500">
                  Detected {fmt(focus.t)}
                </span>
              </div>

              <p className="text-lg font-semibold text-navy-900">
                {focus.issue}
              </p>

              {focus.analysis?.severityReason && (
                <p className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm">
                  <b>Severity rationale:</b>{' '}
                  {focus.analysis.severityReason}
                </p>
              )}

              <p className="text-sm text-slate-600">
                {focus.explanation}
              </p>

              {focus.reasons?.length > 0 && (
                <div className="rounded-xl border border-teal-100 bg-teal-50/60 p-4">
                  <p className="text-sm font-semibold text-teal-950">
                    Why this was flagged
                  </p>

                  <ul className="mt-2 list-disc space-y-1.5 pl-5 text-sm text-slate-700">
                    {focus.reasons.map((reason, i) => (
                      <li key={i}>{reason}</li>
                    ))}
                  </ul>
                </div>
              )}

              {focus.patterns?.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {focus.patterns.map((pattern) => (
                    <Badge key={pattern} tone="sky">
                      {pattern}
                    </Badge>
                  ))}
                </div>
              )}

              <p className="text-sm">
                <b>Parameters involved:</b> {focus.parameter}
              </p>

              <div>
                <p className="text-sm font-semibold mb-1">
                  Suggested investigation steps
                </p>

                <ol className="list-decimal ml-5 text-sm text-slate-600 space-y-1">
                  {focus.steps.map((s) => (
                    <li key={s}>{s}</li>
                  ))}
                </ol>
              </div>

              <Btn onClick={() => show(focus.id)}>
                Open alert
              </Btn>
            </div>

            <div className="space-y-2">
              <p className="text-sm font-semibold">
                Reading vs recent baseline
              </p>

              {KEYS.map((k) => (
                <div
                  key={k}
                  className="border border-slate-200 rounded-lg p-3 flex justify-between text-sm"
                >
                  <span>{PARAMS[k].label}</span>

                  <span>
                    {focus.base[k] !== undefined ? (
                      <>
                        <span className="text-slate-400">
                          {focus.base[k]} →
                        </span>{' '}

                        <b>
                          {focus.values[k]}
                          {PARAMS[k].unit}
                        </b>
                      </>
                    ) : (
                      <span className="text-slate-400">
                        n/a (older alert)
                      </span>
                    )}
                  </span>
                </div>
              ))}

              {focus.analysis?.trendChange && (
                <div className="space-y-1 border-t border-slate-100 pt-2">
                  <p className="text-xs font-semibold text-slate-600">
                    Recent trend shift (prior 6-reading average
                    → latest 6-reading average)
                  </p>

                  {KEYS.map((k) => (
                    <p
                      key={k}
                      className="flex justify-between gap-2 text-xs text-slate-500"
                    >
                      <span>{PARAMS[k].label}</span>

                      <span>
                        {focus.analysis.trendChange[k] > 0
                          ? '+'
                          : ''}

                        {focus.analysis.trendChange[k]}
                        {PARAMS[k].unit}
                      </span>
                    </p>
                  ))}
                </div>
              )}

              <p className="text-xs text-slate-500">
                Rule logic: configured limits, previous 12
                readings, two adjacent six-reading trends,
                and cross-parameter patterns. Sensitivity
                setting: {focus.analysis?.sensitivity ?? 'n/a'}.
              </p>
            </div>
          </div>
        )}
      </Card>

      <Card className="overflow-hidden">
        <div className="p-5 space-y-2">
          <div className="flex flex-wrap gap-2 items-center justify-between">
            <h2 className="font-semibold text-navy-900">
              Demo alert management
            </h2>

            <div className="flex gap-1">
              {['All', 'Critical', 'Warning', 'Low'].map((s) => (
                <button
                  key={s}
                  onClick={() => setSev(s)}
                  className={cx(
                    'px-3 py-1 rounded-full text-sm border',
                    sev === s
                      ? 'bg-navy-900 text-white border-navy-900'
                      : 'border-slate-300 text-slate-600'
                  )}
                >
                  {s}
                </button>
              ))}
            </div>
          </div>

          <p className="text-xs text-slate-500">
            Demo acknowledgement, resolution and notes are
            temporary and disappear on reload. They do not change backend alerts.
          </p>
        </div>

        {list.length === 0 ? (
          <Empty text="No alerts match this filter." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr>
                  {[
                    'ID',
                    'Detected issue',
                    'Type',
                    'Severity',
                    'Time',
                    'Status',
                    'Notes',
                  ].map((h) => (
                    <th key={h}>{h}</th>
                  ))}
                </tr>
              </thead>

              <tbody>
                {list.map((a) => (
                  <tr
                    key={a.id}
                    onClick={() => show(a.id)}
                    className="cursor-pointer hover:bg-slate-50"
                  >
                    <td className="font-medium">{a.id}</td>

                    <td className="min-w-52">{a.issue}</td>

                    <td>
                      <Badge tone="sky">
                        Demo anomaly
                      </Badge>
                    </td>

                    <td>
                      <Badge v={a.severity} />
                    </td>

                    <td className="whitespace-nowrap">
                      {fmt(a.t)}
                    </td>

                    <td>
                      <Badge v={a.status} />
                    </td>

                    <td>{a.notes.length}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {opened && (
        <AlertModal
          alert={opened}
          onClose={closeAlert}
        />
      )}
      </details>
    </div>
  );
}
