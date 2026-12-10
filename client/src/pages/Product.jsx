import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import useAuth from "../hooks/useAuth";
import api, { getErrorMessage } from "../services/api";

const money = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 2,
});

const selectClass =
  "rounded-md border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-emerald-700 focus:ring-2 focus:ring-emerald-700/25";

export default function Product() {
  const { user } = useAuth();
  const isOwner = user.role === "owner";

  const [filters, setFilters] = useState({
    search: "",
    category: "",
    status: "active",
    lowStock: false,
    page: 1,
  });
  const [data, setData] = useState({ products: [], total: 0, pages: 1 });
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [refresh, setRefresh] = useState(0);

  const updateFilter = (key, value) =>
    setFilters((prev) => ({ ...prev, [key]: value, page: key === "page" ? value : 1 }));

  // Category dropdown options
  useEffect(() => {
    api
      .get("/products/categories")
      .then((res) => setCategories(res.data.categories))
      .catch(() => {});
  }, [refresh]);

  // Load products (waits 300 ms after typing in the search box)
  useEffect(() => {
    let active = true;
    const timer = setTimeout(() => {
      const params = { status: filters.status, page: filters.page };
      if (filters.search) params.search = filters.search;
      if (filters.category) params.category = filters.category;
      if (filters.lowStock) params.lowStock = "true";

      api
        .get("/products", { params })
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
  }, [filters, refresh]);

  const toggleStatus = async (id) => {
    try {
      await api.patch(`/products/${id}/status`);
      setRefresh((n) => n + 1);
    } catch (err) {
      setError(getErrorMessage(err));
    }
  };

  return (
    <div className="mx-auto max-w-6xl p-8">
      <Link to="/dashboard" className="text-sm text-emerald-800 underline">
        Back to dashboard
      </Link>

      <div className="mb-6 mt-2 flex items-center justify-between">
        <h1 className="text-2xl font-semibold text-slate-900">Products</h1>
        {isOwner && (
          <Link
            to="/products/new"
            className="rounded-md bg-emerald-800 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-900"
          >
            Add product
          </Link>
        )}
      </div>

      <div className="mb-4 flex flex-wrap items-center gap-3">
        <input
          type="search"
          placeholder="Search by name or SKU"
          value={filters.search}
          onChange={(e) => updateFilter("search", e.target.value)}
          className={`${selectClass} w-64`}
        />
        <select
          value={filters.category}
          onChange={(e) => updateFilter("category", e.target.value)}
          className={selectClass}
        >
          <option value="">All categories</option>
          {categories.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
        <select
          value={filters.status}
          onChange={(e) => updateFilter("status", e.target.value)}
          className={selectClass}
        >
          <option value="active">Active</option>
          <option value="inactive">Deactivated</option>
          <option value="all">All</option>
        </select>
        <label className="flex items-center gap-2 text-sm text-slate-700">
          <input
            type="checkbox"
            checked={filters.lowStock}
            onChange={(e) => updateFilter("lowStock", e.target.checked)}
          />
          Low stock only
        </label>
      </div>

      {error && (
        <p role="alert" className="mb-4 rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">
          {error}
        </p>
      )}

      <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
        <table className="w-full text-left text-sm">
          <thead className="bg-slate-50 text-slate-600">
            <tr>
              <th className="px-4 py-3 font-medium">Name</th>
              <th className="px-4 py-3 font-medium">SKU</th>
              <th className="px-4 py-3 font-medium">Category</th>
              <th className="px-4 py-3 text-right font-medium">Cost</th>
              <th className="px-4 py-3 text-right font-medium">Price</th>
              <th className="px-4 py-3 text-right font-medium">Stock</th>
              <th className="px-4 py-3 font-medium">Status</th>
              {isOwner && <th className="px-4 py-3" />}
            </tr>
          </thead>
          <tbody>
            {loading && (
              <tr>
                <td colSpan={8} className="px-4 py-6 text-center text-slate-500">
                  Loading...
                </td>
              </tr>
            )}
            {!loading && data.products.length === 0 && (
              <tr>
                <td colSpan={8} className="px-4 py-8 text-center text-slate-500">
                  No products found.
                </td>
              </tr>
            )}
            {data.products.map((p) => {
              const low = p.stock <= p.reorderLevel;
              return (
                <tr key={p._id} className="border-t border-slate-100">
                  <td className="px-4 py-3 font-medium text-slate-900">{p.name}</td>
                  <td className="px-4 py-3 text-slate-600">{p.sku || "-"}</td>
                  <td className="px-4 py-3">{p.category}</td>
                  <td className="px-4 py-3 text-right">{money.format(p.costPrice)}</td>
                  <td className="px-4 py-3 text-right">{money.format(p.sellingPrice)}</td>
                  <td className="px-4 py-3 text-right">
                    <span
                      className={
                        low
                          ? "rounded bg-red-50 px-2 py-0.5 font-medium text-red-700"
                          : ""
                      }
                    >
                      {p.stock} {p.unit}
                    </span>
                  </td>
                  <td className="px-4 py-3">{p.isActive ? "Active" : "Deactivated"}</td>
                  {isOwner && (
                    <td className="space-x-4 px-4 py-3 text-right">
                      <Link to={`/products/${p._id}/edit`} className="text-emerald-800 underline">
                        Edit
                      </Link>
                      <button
                        onClick={() => toggleStatus(p._id)}
                        className="text-emerald-800 underline"
                      >
                        {p.isActive ? "Deactivate" : "Activate"}
                      </button>
                    </td>
                  )}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <div className="mt-4 flex items-center justify-between text-sm text-slate-600">
        <span>{data.total} product(s)</span>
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