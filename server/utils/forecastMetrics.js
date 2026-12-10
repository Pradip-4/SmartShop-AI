const mean = (arr) => (arr.length ? arr.reduce((sum, v) => sum + v, 0) / arr.length : 0);

// Sample standard deviation (0 if fewer than 2 values)
const stdDev = (arr) => {
  if (arr.length < 2) return 0;
  const m = mean(arr);
  return Math.sqrt(arr.reduce((sum, v) => sum + (v - m) ** 2, 0) / (arr.length - 1));
};

// Average of the previous `window` values for every position (null until enough values)
const rollingAverages = (series, window) =>
  series.map((_, i) => (i >= window ? mean(series.slice(i - window, i)) : null));

// Replays the method on the most recent days: each day is forecast from the
// `window` days before it, then compared with what really happened.
// Returns null when there are fewer than `minTestDays` days to test on.
function backtest(series, window, maxTestDays, minTestDays) {
  const testDays = Math.min(maxTestDays, series.length - window);
  if (testDays < minTestDays) return null;

  const actual = [];
  const forecast = [];
  for (let i = series.length - testDays; i < series.length; i++) {
    actual.push(series[i]);
    forecast.push(mean(series.slice(i - window, i)));
  }
  return { actual, forecast };
}

// MAE   = average absolute error per day, in units
// WAPE  = total absolute error / total actual sales, in %
// Bias  = (total forecast - total actual) / total actual, in %  (positive = over-forecast)
function evaluate(actual, forecast) {
  const n = actual.length;
  let absError = 0;
  let actualSum = 0;
  let forecastSum = 0;

  for (let i = 0; i < n; i++) {
    absError += Math.abs(actual[i] - forecast[i]);
    actualSum += actual[i];
    forecastSum += forecast[i];
  }

  return {
    testDays: n,
    mae: n ? absError / n : null,
    wape: actualSum > 0 ? (absError / actualSum) * 100 : null,
    biasPercent: actualSum > 0 ? ((forecastSum - actualSum) / actualSum) * 100 : null,
    absErrorSum: absError,
    forecastSum,
    actualSum,
  };
}

module.exports = { mean, stdDev, rollingAverages, backtest, evaluate };