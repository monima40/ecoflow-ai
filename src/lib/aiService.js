
import API from './api';

// Historical backend fixtures used two explicit messages. Never infer this from a score or input source.
export function isMockPrediction(explanation) {
  return /mock prediction/i.test(explanation) || /^Mock anomaly for backend test\.?$/i.test(explanation?.trim());
}

export function normalizePrediction(data) {
  const result = data?.analysis ?? data?.prediction;

  if (!data?.success || !result) {
    throw new Error('Invalid AI prediction response.');
  }

  const isAnomaly =
    result.isAnomaly ?? result.is_anomaly;

  const anomalyScore =
    result.anomalyScore ?? result.anomaly_score;

  if (
    typeof isAnomaly !== 'boolean' ||
    !Number.isFinite(anomalyScore)
  ) {
    throw new Error('Invalid AI prediction values.');
  }

  const severity = String(
    result.severity ?? ''
  ).toLowerCase();

  if (!['normal', 'warning', 'critical'].includes(severity)) {
    throw new Error('Invalid AI severity level.');
  }

  const explanation = result.explanation ?? '';

  return {
    id: result._id ?? result.id ?? null,
    readingId: result.readingId?._id ?? result.readingId ?? null,
    ph: result.ph ?? null,
    temperature: result.temperature ?? null,
    turbidity: result.turbidity ?? null,
    analyzedBy: result.analyzedBy ?? null,
    workflow: result.workflow,
    stage: result.readingId?.stage ?? 'unspecified',
    isAnomaly,
    anomalyScore,
    severity:
      severity.charAt(0).toUpperCase() +
      severity.slice(1),
    parameters: Array.isArray(result.parameters)
      ? result.parameters
      : [],
    explanation,
    isMock: isMockPrediction(explanation),
    source: result.source ?? null,
    createdAt: result.createdAt ?? null,
  };
}

export async function analyzeReading(reading) {
  try {
    if (!reading) {
      throw new Error('No water reading available.');
    }

    const payload = {
      ph: reading.ph,
      temperature: reading.temp ?? reading.temperature,
      turbidity: reading.turb ?? reading.turbidity,
    };

    if (!Object.values(payload).every(Number.isFinite)) {
      throw new Error('Invalid water reading values.');
    }

    if (reading.id || reading._id) {
      payload.readingId = reading.id ?? reading._id;
    }

    if (reading.source) {
      payload.source = reading.source;
    }

    const response = await API.post(
      '/ai/analyze',
      payload,
      { timeout: 180000 }
    );

    return {
      ok: true,
      analysis: normalizePrediction(response.data),
    };

  } catch (error) {
    return {
      ok: false,
      uncertain: ['ECONNABORTED', 'ETIMEDOUT', 'ERR_NETWORK'].includes(error.code) ||
        [502, 503, 504].includes(error.response?.status),
      message:
        error.response?.data?.message ||
        error.message ||
        'AI analysis failed.',
    };
  }
}

// Shared function for retrieving saved AI records.
async function fetchAIRecords(
  endpoint,
  collection,
  page = 1,
  limit = 20
) {
  try {
    if (
      !Number.isInteger(page) ||
      !Number.isInteger(limit) ||
      page < 1 ||
      limit < 1
    ) {
      throw new Error('Invalid pagination values.');
    }

    const response = await API.get(endpoint, {
      params: {
        page,
        limit: Math.min(limit, 100),
      },
    });

    const data = response.data;

    if (
      data?.success !== true ||
      !Array.isArray(data[collection]) ||
      !Number.isInteger(data.total) ||
      data.total < 0 ||
      !Number.isInteger(data.page) ||
      data.page < 1 ||
      !Number.isInteger(data.limit) ||
      data.limit < 1 ||
      data.limit > 100
    ) {
      throw new Error('Invalid AI records response.');
    }

    const records = data[collection].map((record) =>
      normalizePrediction({
        success: true,
        analysis: record,
      })
    );

    return {
      ok: true,
      records,
      totals: data.totals,
      outstanding: data.outstanding?.map(analysis => normalizePrediction({ success: true, analysis })),
      total: data.total,
      page: data.page,
      limit: data.limit,
      totalPages: Math.ceil(data.total / data.limit),
    };

  } catch (error) {
    return {
      ok: false,
      message:
        error.response?.data?.message ||
        error.message ||
        'Unable to retrieve AI records.',
    };
  }
}

// Retrieve all saved AI analyses.
export function fetchAIHistory(page = 1, limit = 20) {
  return fetchAIRecords(
    '/ai/history',
    'analyses',
    page,
    limit
  );
}

// Retrieve detected anomalies.
export function fetchAIAlerts(page = 1, limit = 20) {
  return fetchAIRecords(
    '/ai/alerts',
    'alerts',
    page,
    limit
  );
}
