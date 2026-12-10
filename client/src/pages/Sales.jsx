import { useEffect, useState } from "react";
import Receipt from "../components/Receipt";
import useAuth from "../hooks/useAuth";
import api, { getErrorMessage } from "../services/api";

const money = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
});

const inputClass =
  "rounded-md border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-emerald-700 focus:ring-2 focus:ring-emerald-700/25";

export default function Sales() {
  const { user } = useAuth();

  const [filters, setFilters] = useState({
    from: "",
    to: "",
    search: "",
    paymentMethod: "",
    paymentStatus: "",
    page: 1,
  });
  const [data, setData] = useState({
    sales: [],
    total: 0,
    pages: 1,
    summary: { bills: 0, total: 0 },
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [viewing, setViewing] = useState(null);

  const updateFilter = (key, value) =>
    setFilters((prev) => ({ ...prev, [key]: value, page: key === "page" ? value : 1 }));

  useEffect(() => {
    let active = true;
    const timer = setTimeout(() => {
      const params = { page: filters.page };
      ["from", "to", "search", "paymentMethod", "paymentStatus"].forEach((key) => {
        if (filters[key]) params[key] = filters[key];
      });

      api
        .get("/sales", { params })
        .then((res) => {
          if (!active) return;
          setData(res.data);
          setError("");
        })
        .catch((err) => active && setError(getErrorMessage(err)))
        .finally(() => active && setLoading(false));
    }, 300);

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [filters]);

  // A single bill: shows the receipt so it can be printed again
  if (viewing) {
    return (
      <div className="mx-auto max-w-md p-8">
        <div className="mb-4 flex gap-3 print:hidden">
          <button
            onClick={() => window.print()}
            className="rounded-md bg-emerald-800 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-900"
          >
            Print receipt
          </button>
          <button
            onClick={() => setViewing(null)}
            className="rounded-md border border-slate-300 px-4 py-2 text-sm hover:bg-slate-100"
          >
            Back to sales
          </button>
        </div>
        <Receipt sale={viewing} />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl p-6 lg:p-8">
      <h1 className="text-2xl font-semibold text-slate-900">Sales</h1>
      {user.role === "cashier" && (
        <p className="mt-1 text-sm text-slate-600">You can see the bills you made.</p>
      )}

      <div className="my-4 flex flex-wrap items-end gap-3">
        <input
          type="search"
          placeholder="Bill no, customer or phone"
          value={filters.search}
          onChange={(e) => updateFilter("search", e.target.value)}
          className={`${inputClass} w-64`}
        />
        <label className="text-sm text-slate-600">
          From
          <input
            type="date"
            value={filters.from}
            onChange={(e) => updateFilter("from", e.target.value)}
            className={`${inputClass} ml-2`}
          />
        </label>
        <label className="text-sm text-slate-600">
          To
          <input
            type="date"
            value={filters.to}
            onChange={(e) => updateFilter("to", e.target.value)}
            className={`${inputClass} ml-2`}
          />
        </label>
        <select
          value={filters.paymentMethod}
          onChange={(e) => updateFilter("paymentMethod", e.target.value)}
          className={inputClass}
        >
          <option value="">All methods</option>
          <option value="cash">Cash</option>
          <option value="upi">UPI</option>
          <option value="card">Card</option>
        </select>
        <select
          value={filters.paymentStatus}
          onChange={(e) => updateFilter("paymentStatus", e.target.value)}
          className={inputClass}
        >
          <option value="">Paid and pending</option>
          <option value="paid">Paid</option>
          <option value="pending">Pending</option>
        </select>
      </div>

      <p className="mb-3 text-sm text-slate-700">
        {data.summary.bills} bill(s) | {money.format(data.summary.total)} billed
      </p>

      {error && (
        <p role="alert" className="mb-4 rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">
          {error}
        </p>
      )}

      <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
        <table className="w-full text-left text-sm">
          <thead className="bg-slate-50 text-slate-600">
            <tr>
              <th className="px-4 py-3 font-medium">Date</th>
              <th className="px-4 py-3 font-medium">Bill no</th>
              <th className="px-4 py-3 font-medium">Customer</th>
              <th className="px-4 py-3 text-right font-medium">Items</th>
              <th className="px-4 py-3 font-medium">Payment</th>
              <th className="px-4 py-3 text-right font-medium">Total</th>
              <th className="px-4 py-3" />
            </tr>
          </thead>
          <tbody>
            {loading && (
              <tr>
                <td colSpan={7} className="px-4 py-6 text-center text-slate-500">
                  Loading...
                </td>
              </tr>
            )}
            {!loading && data.sales.length === 0 && (
              <tr>
                <td colSpan={7} className="px-4 py-8 text-center text-slate-500">
                  No bills found.
                </td>
              </tr>
            )}
            {data.sales.map((s) => (
              <tr key={s._id} className="border-t border-slate-100">
                <td className="whitespace-nowrap px-4 py-3 text-slate-600">
                  {new Date(s.createdAt).toLocaleString("en-IN")}
                </td>
                <td className="px-4 py-3 font-medium text-slate-900">{s.billNumber}</td>
                <td className="px-4 py-3">{s.customerName || "Walk-in"}</td>
                <td className="px-4 py-3 text-right">{s.items.length}</td>
                <td className="px-4 py-3 uppercase">
                  {s.paymentMethod}
                  {s.paymentStatus === "pending" && (
                    <span className="ml-2 rounded bg-amber-50 px-1.5 py-0.5 text-xs normal-case text-amber-800">
                      Pending
                    </span>
                  )}
                </td>
                <td className="px-4 py-3 text-right font-medium">{money.format(s.total)}</td>
                <td className="px-4 py-3 text-right">
                  <button onClick={() => setViewing(s)} className="text-emerald-800 underline">
                    View
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="mt-4 flex items-center justify-between text-sm text-slate-600">
        <span>{data.total} bill(s) found</span>
        <div className="flex items-center gap-3">
          <button
            disabled={filters.page <= 1}
            onClick={() => updateFilter("page", filters.page - 1)}
            className="rounded-md border border-slate-300 px-3 py-1.5 disabled:opacity-40"
          >
            Previous
          </button>
          <span>
            Page {filters.page} of {data.pages}
          </span>
          <button
            disabled={filters.page >= data.pages}
            onClick={() => updateFilter("page", filters.page + 1)}
            className="rounded-md border border-slate-300 px-3 py-1.5 disabled:opacity-40"
          >
            Next
          </button>
        </div>
      </div>
    </div>
  );
}