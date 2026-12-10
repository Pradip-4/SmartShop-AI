import { useEffect, useState } from "react";
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import StatCard from "../components/StatCard";
import api, { getErrorMessage } from "../services/api";

const money = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 2,
});

const inputClass =
  "rounded-md border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-emerald-700 focus:ring-2 focus:ring-emerald-700/25";

const ymd = (d) => d.toLocaleDateString("en-CA");
const daysAgo = (n) => {
  const d = new Date();
  d.setDate(d.getDate() - n);
  return ymd(d);
};

const PRESETS = [
  { label: "Today", range: () => ({ from: ymd(new Date()), to: ymd(new Date()) }) },
  { label: "Last 7 days", range: () => ({ from: daysAgo(6), to: ymd(new Date()) }) },
  { label: "Last 30 days", range: () => ({ from: daysAgo(29), to: ymd(new Date()) }) },
  {
    label: "This month",
    range: () => {
      const now = new Date();
      return { from: ymd(new Date(now.getFullYear(), now.getMonth(), 1)), to: ymd(now) };
    },
  },
];

const periodLabel = (period, date) => {
  const d = new Date(`${date}T00:00:00`);
  if (period === "monthly") {
    return d.toLocaleDateString("en-IN", { month: "short", year: "numeric" });
  }
  const text = d.toLocaleDateString("en-IN", { day: "numeric", month: "short" });
  return period === "weekly" ? `Week of ${text}` : text;
};

export default function Reports() {
  const [range, setRange] = useState(() => PRESETS[2].range());
  const [period, setPeriod] = useState("daily");
  const [sortBy, setSortBy] = useState("revenue");
  const [data, setData] = useState(null);
  const [error, setError] = useState("");

  // Identifies the request the current data belongs to
  const key = `${range.from}|${range.to}|${period}|${sortBy}`;

  useEffect(() => {
    let active = true;
    const params = { from: range.from, to: range.to };

    Promise.all([
      api.get("/reports/summary", { params }),
      api.get("/reports/trend", { params: { ...params, period } }),
      api.get("/reports/products", { params: { ...params, sortBy } }),
    ])
      .then(([summary, trend, products]) => {
        if (!active) return;
        setError("");
        setData({
          key,
          period: trend.data.period,
          summary: summary.data.summary,
          trend: trend.data.trend,
          products: products.data.products,
        });
      })
      .catch((err) => active && setError(getErrorMessage(err)));

    return () => {
      active = false;
    };
  }, [range.from, range.to, period, sortBy, key]);

  const loading = !data || data.key !== key;
  const s = data?.summary;

  return (
    <div className="mx-auto max-w-6xl space-y-6 p-6 lg:p-8">
      <h1 className="text-2xl font-semibold text-slate-900">Reports</h1>

      {/* Controls */}
      <div className="flex flex-wrap items-end gap-3">
        <div className="flex flex-wrap gap-2">
          {PRESETS.map((p) => (
            <button
              key={p.label}
              onClick={() => setRange(p.range())}
              className="rounded-md border border-slate-300 bg-white px-3 py-2 text-sm hover:bg-slate-100"
            >
              {p.label}
            </button>
          ))}
        </div>
        <label className="text-sm text-slate-600">
          From
          <input
            type="date"
            value={range.from}
            max={range.to}
            onChange={(e) => setRange((r) => ({ ...r, from: e.target.value }))}
            className={`${inputClass} ml-2`}
          />
        </label>
        <label className="text-sm text-slate-600">
          To
          <input
            type="date"
            value={range.to}
            min={range.from}
            onChange={(e) => setRange((r) => ({ ...r, to: e.target.value }))}
            className={`${inputClass} ml-2`}
          />
        </label>
        <label className="text-sm text-slate-600">
          View
          <select
            value={period}
            onChange={(e) => setPeriod(e.target.value)}
            className={`${inputClass} ml-2`}
          >
            <option value="daily">Daily</option>
            <option value="weekly">Weekly</option>
            <option value="monthly">Monthly</option>
          </select>
        </label>
      </div>

      {error && (
        <p role="alert" className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">
          {error}
        </p>
      )}
      {loading && !error && <p className="text-slate-600">Loading report...</p>}

      {data && (
        <div className={loading ? "space-y-6 opacity-50" : "space-y-6"}>
          {/* Summary cards */}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <StatCard
              label="Billed amount"
              value={money.format(s.billed)}
              hint={`${s.bills} bills | includes GST`}
            />
            <StatCard
              label="Net sales"
              value={money.format(s.netSales)}
              hint="After discounts, before GST"
            />
            <StatCard
              label="Gross profit"
              value={money.format(s.grossProfit)}
              tone={s.grossProfit < 0 ? "warning" : "good"}
              hint={
                s.marginPercent === null
                  ? "No cost prices on these sales"
                  : `${s.marginPercent}% margin | cost of goods ${money.format(s.costOfGoods)}`
              }
            />
            <StatCard label="Average bill" value={money.format(s.avgBill)} />
            <StatCard label="Items sold" value={s.itemsSold} />
            <StatCard
              label="GST collected"
              value={money.format(s.gst)}
              hint={`Discounts given: ${money.format(s.discount)}`}
            />
          </div>

          {s.pending > 0 && (
            <p className="rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-800">
              {money.format(s.pending)} of the billed amount is still pending payment.
            </p>
          )}
          {s.unknownCostLines > 0 && (
            <p className="rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-800">
              {s.unknownCostLines} sold line(s) have no cost price, so they are left out of the profit
              figures. Add cost prices on the Products page to include them in future sales.
            </p>
          )}

          {/* Trend chart and table */}
          <section className="rounded-lg border border-slate-200 bg-white p-5">
            <h2 className="mb-4 font-semibold text-slate-900">
              {data.period === "daily" ? "Daily" : data.period === "weekly" ? "Weekly" : "Monthly"} sales
            </h2>
            {data.trend.every((row) => row.bills === 0) ? (
              <p className="py-10 text-center text-sm text-slate-500">
                No sales in this date range.
              </p>
            ) : (
              <>
                <div className="h-72">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={data.trend.map((row) => ({
                        ...row,
                        label: periodLabel(data.period, row.period),
                      }))}
                    >
                      <CartesianGrid strokeDasharray="3 3" vertical={false} />
                      <XAxis dataKey="label" />
                      <YAxis />
                      <Tooltip formatter={(value) => money.format(value)} />
                      <Legend />
                      <Bar dataKey="sales" name="Billed" fill="#065f46" radius={[4, 4, 0, 0]} />
                      <Bar dataKey="grossProfit" name="Gross profit" fill="#d97706" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>

                <div className="mt-4 max-h-72 overflow-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="sticky top-0 bg-white text-slate-600">
                      <tr>
                        <th className="py-2 pr-3 font-medium">Period</th>
                        <th className="py-2 pr-3 text-right font-medium">Bills</th>
                        <th className="py-2 pr-3 text-right font-medium">Billed</th>
                        <th className="py-2 text-right font-medium">Gross profit</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.trend.map((row) => (
                        <tr key={row.period} className="border-t border-slate-100">
                          <td className="py-2 pr-3">{periodLabel(data.period, row.period)}</td>
                          <td className="py-2 pr-3 text-right">{row.bills}</td>
                          <td className="py-2 pr-3 text-right">{money.format(row.sales)}</td>
                          <td className="py-2 text-right">{money.format(row.grossProfit)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {data.period !== "daily" && (
                  <p className="mt-2 text-xs text-slate-500">
                    The first and last periods may be partial, because they follow your date range.
                  </p>
                )}
              </>
            )}
          </section>

          {/* Product-wise */}
          <section className="rounded-lg border border-slate-200 bg-white p-5">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
              <h2 className="font-semibold text-slate-900">Product-wise sales</h2>
              <label className="text-sm text-slate-600">
                Sort by
                <select
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value)}
                  className={`${inputClass} ml-2`}
                >
                  <option value="revenue">Revenue</option>
                  <option value="quantity">Quantity sold</option>
                  <option value="grossProfit">Gross profit</option>
                </select>
              </label>
            </div>

            {data.products.length === 0 ? (
              <p className="py-8 text-center text-sm text-slate-500">No products sold in this range.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="text-slate-600">
                    <tr>
                      <th className="py-2 pr-3 font-medium">Product</th>
                      <th className="py-2 pr-3 text-right font-medium">Quantity</th>
                      <th className="py-2 pr-3 text-right font-medium">Revenue</th>
                      <th className="py-2 pr-3 text-right font-medium">Gross profit</th>
                      <th className="py-2 text-right font-medium">Margin</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.products.map((p) => (
                      <tr key={p.productId} className="border-t border-slate-100">
                        <td className="py-2.5 pr-3 font-medium text-slate-900">{p.name}</td>
                        <td className="py-2.5 pr-3 text-right">
                          {p.quantity} {p.unit}
                        </td>
                        <td className="py-2.5 pr-3 text-right">{money.format(p.revenue)}</td>
                        <td className="py-2.5 pr-3 text-right">
                          {p.grossProfit === null ? "-" : money.format(p.grossProfit)}
                        </td>
                        <td className="py-2.5 text-right">
                          {p.marginPercent === null ? "-" : `${p.marginPercent}%`}
                          {p.missingCost && p.marginPercent !== null && (
                            <span className="ml-1 text-xs text-amber-700" title="Some sales had no cost price">
                              *
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            <p className="mt-3 text-xs text-slate-500">
              Product figures are before bill-level discounts, so they can add up to a little more than
              the net sales above. A dash means no cost price was saved for that product. A star means some
              of its sales had no cost price and are excluded from the margin. The top 50 products are shown.
            </p>
          </section>
        </div>
      )}
    </div>
  );
}