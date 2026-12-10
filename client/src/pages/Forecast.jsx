import { useEffect, useState } from "react";
import {
  Bar,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import StatCard from "../components/StatCard";
import api, { getErrorMessage } from "../services/api";

const money = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 2,
});

const num = (n) =>
  n === null || n === undefined ? "-" : Number(n).toLocaleString("en-IN", { maximumFractionDigits: 2 });

const shortDate = (date) =>
  new Date(`${date}T00:00:00`).toLocaleDateString("en-IN", { day: "numeric", month: "short" });

const inputClass =
  "rounded-md border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-emerald-700 focus:ring-2 focus:ring-emerald-700/25";

const STATUS = {
  urgent: { label: "Order now", cls: "bg-red-50 text-red-700" },
  reorder: { label: "Reorder", cls: "bg-amber-50 text-amber-800" },
  ok: { label: "OK", cls: "bg-emerald-50 text-emerald-800" },
  "no-demand": { label: "No recent demand", cls: "bg-slate-100 text-slate-600" },
};

function ProductChart({ detail, onClose }) {
  const { item, chart, params } = detail;

  return (
    <section className="rounded-lg border border-slate-200 bg-white p-5">
      <div className="mb-3 flex items-start justify-between gap-3">
        <div>
          <h2 className="font-semibold text-slate-900">{item.name}: demand and forecast</h2>
          <p className="text-sm text-slate-600">
            Bars are units really sold each day. The solid line is the {params.window}-day moving average
            (what the method would have forecast that day). The dashed line is the forecast for the next{" "}
            {params.horizon} days: {num(item.avgDaily)} {item.unit} per day.
          </p>
        </div>
        <button onClick={onClose} className="rounded-md border border-slate-300 px-3 py-1.5 text-sm hover:bg-slate-100">
          Close
        </button>
      </div>
      <div className="h-72">
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={chart.map((row) => ({ ...row, label: shortDate(row.date) }))}>
            <CartesianGrid strokeDasharray="3 3" vertical={false} />
            <XAxis dataKey="label" minTickGap={20} />
            <YAxis allowDecimals={false} />
            <Tooltip />
            <Legend />
            <Bar dataKey="actual" name="Actual sold" fill="#a7c4b8" />
            <Line dataKey="movingAvg" name="Moving average" stroke="#065f46" strokeWidth={2} dot={false} />
            <Line
              dataKey="forecast"
              name="Forecast"
              stroke="#d97706"
              strokeWidth={2}
              strokeDasharray="6 4"
              dot={false}
            />
          </ComposedChart>
        </ResponsiveContainer>
      </div>
    </section>
  );
}

export default function Forecast() {
  const [params, setParams] = useState({ window: 14, horizon: 7, leadTime: 3, serviceLevel: 95 });
  const [forecast, setForecast] = useState(null);
  const [loadingLatest, setLoadingLatest] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState("");
  const [filters, setFilters] = useState({ search: "", status: "" });
  const [selectedId, setSelectedId] = useState(null);
  const [detail, setDetail] = useState(null);

  // Show the most recent saved forecast
  useEffect(() => {
    let active = true;
    api
      .get("/forecast/latest")
      .then((res) => {
        if (!active) return;
        const saved = res.data.forecast;
        setForecast(saved);
        if (saved) {
          const { window, horizon, leadTime, serviceLevel } = saved.params;
          setParams({ window, horizon, leadTime, serviceLevel });
        }
      })
      .catch((err) => active && setError(getErrorMessage(err)))
      .finally(() => active && setLoadingLatest(false));
    return () => {
      active = false;
    };
  }, []);

  // Chart data for the selected product (uses the settings of the shown forecast)
  const detailKey = forecast && selectedId ? `${selectedId}|${forecast._id}` : null;
  useEffect(() => {
    if (!detailKey) return;
    let active = true;
    const { window, horizon, leadTime, serviceLevel } = forecast.params;
    api
      .get(`/forecast/product/${selectedId}`, { params: { window, horizon, leadTime, serviceLevel } })
      .then((res) => active && setDetail({ key: detailKey, ...res.data }))
      .catch((err) => active && setError(getErrorMessage(err)));
    return () => {
      active = false;
    };
  }, [detailKey, forecast, selectedId]);

  const generate = async () => {
    setError("");
    setGenerating(true);
    try {
      const { data } = await api.post("/forecast/generate", params);
      setForecast(data.forecast);
      setSelectedId(null);
      setDetail(null);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setGenerating(false);
    }
  };

  const setParam = (key) => (e) => setParams((p) => ({ ...p, [key]: Number(e.target.value) }));

  if (loadingLatest) return <p className="p-8 text-slate-600">Loading...</p>;

  const f = forecast;
  const p = f?.params;
  const s = f?.summary;

  const items = f
    ? f.items.filter(
        (i) =>
          (!filters.status || i.status === filters.status) &&
          (!filters.search || i.name.toLowerCase().includes(filters.search.toLowerCase()))
      )
    : [];

  return (
    <div className="mx-auto max-w-6xl space-y-6 p-6 lg:p-8">
      <div>
        <h1 className="text-2xl font-semibold text-slate-900">Demand forecast</h1>
        <p className="mt-1 text-sm text-slate-600">
          Estimates how much of each product you will sell and when to reorder, using moving averages of
          your past sales.
        </p>
      </div>

      {/* Settings */}
      <div className="flex flex-wrap items-end gap-4 rounded-lg border border-slate-200 bg-white p-4">
        <label className="text-sm text-slate-600">
          Average over
          <select value={params.window} onChange={setParam("window")} className={`${inputClass} mt-1 block`}>
            <option value={7}>Last 7 days</option>
            <option value={14}>Last 14 days</option>
            <option value={28}>Last 28 days</option>
          </select>
        </label>
        <label className="text-sm text-slate-600">
          Forecast period
          <select value={params.horizon} onChange={setParam("horizon")} className={`${inputClass} mt-1 block`}>
            <option value={7}>Next 7 days</option>
            <option value={14}>Next 14 days</option>
            <option value={30}>Next 30 days</option>
          </select>
        </label>
        <label className="text-sm text-slate-600">
          Supplier lead time (days)
          <input
            type="number"
            min="1"
            max="30"
            value={params.leadTime}
            onChange={setParam("leadTime")}
            className={`${inputClass} mt-1 block w-32`}
          />
        </label>
        <label className="text-sm text-slate-600">
          Service level
          <select value={params.serviceLevel} onChange={setParam("serviceLevel")} className={`${inputClass} mt-1 block`}>
            <option value={90}>90%</option>
            <option value={95}>95%</option>
            <option value={99}>99%</option>
          </select>
        </label>
        <button
          onClick={generate}
          disabled={generating}
          className="rounded-md bg-emerald-800 px-5 py-2.5 text-sm font-medium text-white hover:bg-emerald-900 disabled:opacity-60"
        >
          {generating ? "Calculating..." : "Generate forecast"}
        </button>
      </div>

      {error && (
        <p role="alert" className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">
          {error}
        </p>
      )}

      {!f && (
        <p className="rounded-lg border border-dashed border-slate-300 bg-white p-8 text-center text-slate-600">
          No forecast yet. Choose your settings and click Generate forecast.
        </p>
      )}

      {f && (
        <>
          <p className="text-sm text-slate-600">
            Generated {new Date(f.createdAt).toLocaleString("en-IN")} | {p.window}-day average,{" "}
            {p.horizon}-day forecast, {p.leadTime}-day lead time, {p.serviceLevel}% service level.
            Today's sales are not included, because the day is not finished.
          </p>

          {f.meta.shopHistoryDays < p.window && (
            <p className="rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-800">
              Your shop has only {f.meta.shopHistoryDays} day(s) of sales history, but a {p.window}-day
              average needs at least {p.window}. These forecasts are rough guesses until more sales are
              recorded.
            </p>
          )}

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <StatCard label="Order now" value={s.urgent} tone={s.urgent > 0 ? "warning" : "default"} hint="Stock will not last the lead time" />
            <StatCard label="Reorder" value={s.reorder} tone={s.reorder > 0 ? "warning" : "default"} hint="At or below the reorder point" />
            <StatCard
              label="Estimated order value"
              value={money.format(s.totalOrderValue)}
              hint={
                s.orderValueMissingCost > 0
                  ? `Excludes ${s.orderValueMissingCost} product(s) without a cost price`
                  : "At your cost prices"
              }
            />
            <StatCard label="Products analysed" value={s.products} hint={`${s.ok} OK | ${s.noDemand} with no recent demand`} />
            <StatCard
              label="Products with little data"
              value={s.lowData}
              tone={s.lowData > 0 ? "warning" : "default"}
              hint={`Fewer than ${p.window} days of history`}
            />
            <StatCard
              label="Forecast error (WAPE)"
              value={s.accuracy && s.accuracy.wape !== null ? `${s.accuracy.wape}%` : "-"}
              hint={
                s.accuracy
                  ? `MAE ${num(s.accuracy.mae)} units/day | bias ${s.accuracy.biasPercent > 0 ? "+" : ""}${s.accuracy.biasPercent}%`
                  : "Not enough history to measure"
              }
            />
          </div>

          {/* Table */}
          <section className="rounded-lg border border-slate-200 bg-white p-5">
            <div className="mb-3 flex flex-wrap items-center gap-3">
              <h2 className="mr-auto font-semibold text-slate-900">Products</h2>
              <input
                type="search"
                placeholder="Search product"
                value={filters.search}
                onChange={(e) => setFilters((x) => ({ ...x, search: e.target.value }))}
                className={`${inputClass} w-52`}
              />
              <select
                value={filters.status}
                onChange={(e) => setFilters((x) => ({ ...x, status: e.target.value }))}
                className={inputClass}
              >
                <option value="">All statuses</option>
                {Object.entries(STATUS).map(([value, st]) => (
                  <option key={value} value={value}>
                    {st.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="text-slate-600">
                  <tr>
                    <th className="py-2 pr-3 font-medium">Product</th>
                    <th className="py-2 pr-3 text-right font-medium">Stock</th>
                    <th className="py-2 pr-3 text-right font-medium">Avg per day</th>
                    <th className="py-2 pr-3 text-right font-medium">Next {p.horizon} days</th>
                    <th className="py-2 pr-3 text-right font-medium">Reorder point</th>
                    <th className="py-2 pr-3 text-right font-medium">Days of stock</th>
                    <th className="py-2 pr-3 text-right font-medium">Suggested order</th>
                    <th className="py-2 pr-3 font-medium">Status</th>
                    <th className="py-2 pr-3 text-right font-medium">Error</th>
                    <th className="py-2" />
                  </tr>
                </thead>
                <tbody>
                  {items.length === 0 && (
                    <tr>
                      <td colSpan={10} className="py-8 text-center text-slate-500">
                        No products match.
                      </td>
                    </tr>
                  )}
                  {items.map((i) => (
                    <tr key={i.productId} className="border-t border-slate-100 align-top">
                      <td className="py-3 pr-3">
                        <p className="font-medium text-slate-900">{i.name}</p>
                        {i.warnings.map((w) => (
                          <p key={w} className="mt-0.5 max-w-xs text-xs text-amber-700">
                            {w}
                          </p>
                        ))}
                        <p className="mt-0.5 text-xs text-slate-500">
                          Confidence: {i.confidence} | {i.historyDays} day(s) of history
                        </p>
                      </td>
                      <td className="py-3 pr-3 text-right">
                        {num(i.stock)} {i.unit}
                      </td>
                      <td className="py-3 pr-3 text-right">
                        {num(i.avgDaily)}
                        {i.trendPercent !== null && (
                          <p className="text-xs text-slate-500">
                            {i.trendPercent > 0 ? "+" : ""}
                            {i.trendPercent}% vs prior week
                          </p>
                        )}
                      </td>
                      <td className="py-3 pr-3 text-right">{num(i.forecastDemand)}</td>
                      <td className="py-3 pr-3 text-right">
                        {i.reorderPoint}
                        <p className="text-xs text-slate-500">yours: {i.currentReorderLevel}</p>
                      </td>
                      <td className="py-3 pr-3 text-right">{i.daysOfCover === null ? "-" : i.daysOfCover}</td>
                      <td className="py-3 pr-3 text-right">
                        {i.suggestedOrder > 0 ? (
                          <>
                            <span className="font-medium text-slate-900">
                              {i.suggestedOrder} {i.unit}
                            </span>
                            {i.orderValue > 0 && <p className="text-xs text-slate-500">{money.format(i.orderValue)}</p>}
                          </>
                        ) : (
                          "-"
                        )}
                      </td>
                      <td className="py-3 pr-3">
                        <span className={`rounded px-2 py-0.5 text-xs ${STATUS[i.status].cls}`}>
                          {STATUS[i.status].label}
                        </span>
                      </td>
                      <td className="py-3 pr-3 text-right text-xs text-slate-600">
                        {i.metrics && i.metrics.wape !== null ? (
                          <>
                            WAPE {i.metrics.wape}%
                            <p>
                              bias {i.metrics.biasPercent > 0 ? "+" : ""}
                              {i.metrics.biasPercent}%
                            </p>
                          </>
                        ) : (
                          "-"
                        )}
                      </td>
                      <td className="py-3 text-right">
                        <button onClick={() => setSelectedId(i.productId)} className="text-emerald-800 underline">
                          Chart
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          {selectedId && !detail && <p className="text-sm text-slate-600">Loading chart...</p>}
          {selectedId && detail && detail.key === detailKey && (
            <ProductChart detail={detail} onClose={() => setSelectedId(null)} />
          )}

          {/* Methodology */}
          <section className="rounded-lg border border-slate-200 bg-white p-5 text-sm text-slate-700">
            <h2 className="mb-3 font-semibold text-slate-900">How this forecast works</h2>
            <ol className="list-decimal space-y-2 pl-5">
              <li>
                <strong>Data.</strong> For each product, the units sold on each of the last 90 finished days.
                Days with no sale count as 0. Counting starts when the product was added or first sold.
              </li>
              <li>
                <strong>Moving average.</strong> Average daily demand is the mean of the last {p.window} days.
                Next {p.horizon} days = average daily demand x {p.horizon}.
              </li>
              <li>
                <strong>Safety stock</strong> = z x standard deviation of daily demand x square root of lead
                time. Here z = {p.z} for a {p.serviceLevel}% service level, meaning stock should cover demand in
                about {p.serviceLevel} of 100 reorder cycles.
              </li>
              <li>
                <strong>Reorder point</strong> = average daily demand x lead time ({p.leadTime} days) + safety stock.
              </li>
              <li>
                <strong>Suggested order</strong> = order-up-to level - current stock, where order-up-to level =
                average daily demand x (lead time + {p.horizon} days) + safety stock. It is suggested only when
                stock is at or below the reorder point.
              </li>
              <li>
                <strong>Status.</strong> Order now: stock is less than average demand x lead time, so it will
                run out before a new order arrives. Reorder: stock is at or below the reorder point.
              </li>
              <li>
                <strong>Accuracy.</strong> The method is replayed on the last {28} days: each day is forecast
                from the {p.window} days before it and compared with what sold. MAE is the average miss in
                units per day. WAPE is total miss divided by total sales. Bias is total forecast minus total
                sales, as a percentage of sales (positive means the forecast was too high).
              </li>
              <li>
                <strong>Data warnings.</strong> A product is flagged when it has fewer than {p.window} days of
                history, when it sold on fewer than 3 of the last {p.window} days, or when there are too few
                days to measure accuracy.
              </li>
            </ol>
            <p className="mt-3 text-slate-600">
              Limits: a moving average does not know about festivals, price changes or weather, and days when
              a product was out of stock look like days with no demand. Treat the numbers as a starting point
              for your own judgement, especially for products flagged as low confidence.
            </p>
          </section>
        </>
      )}
    </div>
  );
}