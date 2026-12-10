const IST = "Asia/Kolkata";
const YMD = /^\d{4}-\d{2}-\d{2}$/;

// Today's date in India as YYYY-MM-DD
const todayStr = () => new Date().toLocaleDateString("en-CA", { timeZone: IST });

const addDays = (str, n) => {
  const d = new Date(`${str}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};

const isValidDate = (str) => {
  if (typeof str !== "string" || !YMD.test(str)) return false;
  const d = new Date(`${str}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === str;
};

// Midnight (India time) at the start of a YYYY-MM-DD date
const istStart = (str) => new Date(`${str}T00:00:00+05:30`);

// Reads ?from=&to= (YYYY-MM-DD, India dates). Defaults to the last `defaultDays` days.
// `to` is inclusive. Returns Date objects where `to` is the exclusive end.
function parseRange(req, res, defaultDays = 30) {
  const bad = (message) => {
    res.status(400);
    return new Error(message);
  };

  const toStr = req.query.to || todayStr();
  const fromStr = req.query.from || addDays(toStr, -(defaultDays - 1));

  if (!isValidDate(fromStr) || !isValidDate(toStr)) {
    throw bad("Dates must be in YYYY-MM-DD format");
  }
  if (fromStr > toStr) throw bad("The 'from' date cannot be after the 'to' date");

  const days = (Date.parse(`${toStr}T00:00:00Z`) - Date.parse(`${fromStr}T00:00:00Z`)) / 86400000 + 1;
  if (days > 366) throw bad("Choose a date range of up to 1 year");

  return {
    fromStr,
    toStr,
    from: istStart(fromStr),
    to: istStart(addDays(toStr, 1)),
  };
}

// All period start dates between two dates, so empty periods show as 0
function periodKeys(fromStr, toStr, period) {
  const keys = [];
  const d = new Date(`${fromStr}T00:00:00Z`);
  const end = new Date(`${toStr}T00:00:00Z`);

  if (period === "weekly") d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7)); // back to Monday
  if (period === "monthly") d.setUTCDate(1);

  while (d <= end) {
    keys.push(d.toISOString().slice(0, 10));
    if (period === "daily") d.setUTCDate(d.getUTCDate() + 1);
    else if (period === "weekly") d.setUTCDate(d.getUTCDate() + 7);
    else d.setUTCMonth(d.getUTCMonth() + 1);
  }
  return keys;
}

module.exports = { IST, todayStr, addDays, isValidDate, istStart, parseRange, periodKeys };