import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import StatCard from "../components/StatCard";
import useAuth from "../hooks/useAuth";
import api, { getErrorMessage } from "../services/api";

const money = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 2,
});

const shortDate = (date) =>
  new Date(`${date}T00:00:00`).toLocaleDateString("en-IN", { day: "numeric", month: "short" });

function AdminHome({ user }) {
  return (
    <div className="mx-auto max-w-3xl p-8">
      <h1 className="text-2xl font-semibold text-slate-900">Welcome, {user.name}</h1>
      <p className="mt-2 text-slate-600">
        You are signed in as a platform admin. Shop dashboards are shown to shop owners and cashiers.
      </p>
      <Link
        to="/users"
        className="mt-6 inline-block rounded-md bg-emerald-800 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-900"
      >
        Manage users
      </Link>
    </div>
  );
}

function ShopDashboard() {
  const { user } = useAuth();
  const isOwner = user.role === "owner";

  const [data, setData] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    api
      .get("/dashboard/summary")
      .then((res) => active && setData(res.data))
      .catch((err) => active && setError(getErrorMessage(err)));
    return () => {
      active = false;
    };
  }, []);

  if (error) {
    return (
      <div className="mx-auto max-w-6xl p-8">
        <p role="alert" className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">
          {error}
        </p>
      </div>
    );
  }
  if (!data) return <p className="p-8 text-slate-600">Loading dashboard...</p>;

  const { stats, ownerStats, chart, lowStock, recentSales } = data;
  const weekTotal = chart ? chart.reduce((sum, d) => sum + d.sales, 0) : 0;

  return (
    <div className="mx-auto max-w-6xl space-y-6 p-6 lg:p-8">
      <h1 className="text-2xl font-semibold text-slate-900">Dashboard</h1>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {isOwner && ownerStats && (
          <>
            <StatCard
              label="Total sales"
              value={money.format(ownerStats.totalSales)}
              hint={`${ownerStats.totalBills} bills in total`}
            />
            <StatCard label="Today's sales" value={money.format(ownerStats.todaySales)} tone="good" />
          </>
        )}
        <StatCard label="Today's transactions" value={stats.todayTransactions} />
        <StatCard label="Total products" value={stats.totalProducts} hint="Active products" />
        <StatCard
          label="Low-stock products"
          value={stats.lowStockCount}
          tone={stats.lowStockCount > 0 ? "warning" : "default"}
          hint="At or below reorder level"
        />
        {isOwner && ownerStats && (
          <StatCard
            label="Payment pending"
            value={money.format(ownerStats.pendingAmount)}
            tone={ownerStats.pendingAmount > 0 ? "warning" : "default"}
            hint="Bills marked pay later"
          />
        )}
      </div>

      {isOwner && chart && (
        <section className="rounded-lg border border-slate-200 bg-white p-5">
          <div className="mb-4 flex items-baseline justify-between">
            <h2 className="font-semibold text-slate-900">Sales, last 7 days</h2>
            <p className="text-sm text-slate-600">{money.format(weekTotal)} in total</p>
          </div>
          {weekTotal === 0 ? (
            <p className="py-10 text-center text-sm text-slate-500">
              No sales in the last 7 days yet. Make a bill to see the chart.
            </p>
          ) : (
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chart.map((d) => ({ ...d, label: shortDate(d.date) }))}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="label" />
                  <YAxis />
                  <Tooltip formatter={(value) => money.format(value)} />
                  <Bar dataKey="sales" name="Sales" fill="#065f46" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </section>
      )}

      <div className="grid gap-6 lg:grid-cols-5">
        <section className="rounded-lg border border-slate-200 bg-white p-5 lg:col-span-2">
          <div className="mb-3 flex items-baseline justify-between">
            <h2 className="font-semibold text-slate-900">Low stock</h2>
            {isOwner && (
              <Link to="/inventory" className="text-sm text-emerald-800 underline">
                Restock
              </Link>
            )}
          </div>
          {lowStock.length === 0 ? (
            <p className="py-6 text-center text-sm text-slate-500">All products are well stocked.</p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {lowStock.map((p) => (
                <li key={p._id} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                  <span className="font-medium text-slate-900">{p.name}</span>
                  <span className={p.stock <= 0 ? "text-red-700" : "text-amber-700"}>
                    {p.stock <= 0 ? "Out of stock" : `${p.stock} ${p.unit} left`}
                    <span className="text-slate-500"> (reorder at {p.reorderLevel})</span>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="rounded-lg border border-slate-200 bg-white p-5 lg:col-span-3">
          <h2 className="mb-3 font-semibold text-slate-900">Recent transactions</h2>
          {recentSales.length === 0 ? (
            <p className="py-6 text-center text-sm text-slate-500">No bills yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="text-slate-600">
                  <tr>
                    <th className="py-2 pr-3 font-medium">Bill</th>
                    <th className="py-2 pr-3 font-medium">Customer</th>
                    <th className="py-2 pr-3 font-medium">Payment</th>
                    <th className="py-2 pr-3 text-right font-medium">Total</th>
                    <th className="py-2 font-medium">Time</th>
                  </tr>
                </thead>
                <tbody>
                  {recentSales.map((s) => (
                    <tr key={s._id} className="border-t border-slate-100">
                      <td className="py-2.5 pr-3 font-medium text-slate-900">{s.billNumber}</td>
                      <td className="py-2.5 pr-3">{s.customerName || "Walk-in"}</td>
                      <td className="py-2.5 pr-3 uppercase">
                        {s.paymentMethod}
                        {s.paymentStatus === "pending" && (
                          <span className="ml-2 rounded bg-amber-50 px-1.5 py-0.5 text-xs normal-case text-amber-800">
                            Pending
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 pr-3 text-right">{money.format(s.total)}</td>
                      <td className="whitespace-nowrap py-2.5 text-slate-600">
                        {new Date(s.createdAt).toLocaleString("en-IN", {
                          day: "numeric",
                          month: "short",
                          hour: "numeric",
                          minute: "2-digit",
                        })}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

export default function Dashboard() {
  const { user } = useAuth();
  return user.role === "admin" ? <AdminHome user={user} /> : <ShopDashboard />;
}