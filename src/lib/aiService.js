
import API from './api';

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
    isAnomaly,
    anomalyScore,
    severity:
      severity.charAt(0).toUpperCase() +
      severity.slice(1),
    parameters: Array.isArray(result.parameters)
      ? result.parameters
      : [],
    explanation,
    isMock: /mock prediction/i.test(explanation),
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
      { timeout: 15000 }
    );

    return {
      ok: true,
      analysis: normalizePrediction(response.data),
    };

  } catch (error) {
    return {
      ok: false,
      message:
        error.response?.data?.message ||
        error.message ||
        'AI analysis failed.',
    };
  }
}
