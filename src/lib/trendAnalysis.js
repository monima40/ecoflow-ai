
export function calculateTrend(readings, key) {
    const valid = readings
      .filter(
        (r) =>
          Number.isFinite(r.t) &&
          Number.isFinite(r[key])
      )
      .sort((a, b) => a.t - b.t);

    if (valid.length < 2) return null;

    const latest = valid.at(-1);

    const previous = valid
      .slice(0, -1)
      .reverse()
      .find((r) => r.t < latest.t && (r.stage ?? 'unspecified') === (latest.stage ?? 'unspecified'));

    if (!previous) return null;

    const minutes = (latest.t - previous.t) / 60000;
    const change = latest[key] - previous[key];
    const rate = change / minutes;

    const direction =
      change > 0
        ? 'Increasing'
        : change < 0
          ? 'Decreasing'
          : 'Stable';

    return {
      current: latest[key],
      previous: previous[key],
      change,
      rate,
      minutes,
      direction,
      updatedAt: latest.t,
    };
  }
