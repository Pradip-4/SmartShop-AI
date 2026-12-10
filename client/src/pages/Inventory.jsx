import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import FormField from "../components/FormField";
import api, { getErrorMessage } from "../services/api";

const inputClass =
  "rounded-md border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-emerald-700 focus:ring-2 focus:ring-emerald-700/25";

const TYPE_LABEL = {
  opening: "Opening stock",
  purchase: "Purchase",
  sale: "Sale",
  return: "Return",
  damage: "Damaged",
  adjustment: "Stock count",
};

const ACTIONS = [
  { type: "purchase", label: "Add stock" },
  { type: "return", label: "Return" },
  { type: "damage", label: "Damaged" },
  { type: "adjustment", label: "Count" },
];

const MODAL_TITLE = {
  purchase: "Add stock (purchase)",
  return: "Customer return",
  damage: "Damaged goods",
  adjustment: "Stock count correction",
};

/* ---------- Form shown in a popup ---------- */
function MovementModal({ product, type, onClose, onSaved }) {
  const [form, setForm] = useState({
    quantity: "",
    newStock: "",
    unitCost: "",
    updateCostPrice: true,
    supplier: "",
    reference: "",
    note: "",
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const handleChange = (e) => {
    const { name, value, type: inputType, checked } = e.target;
    setForm((f) => ({ ...f, [name]: inputType === "checkbox" ? checked : value }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setSaving(true);

    const payload = {
      productId: product._id,
      type,
      note: form.note,
      reference: form.reference,
    };
    if (type === "adjustment") payload.newStock = Number(form.newStock);
    else payload.quantity = Number(form.quantity);

    if (type === "purchase") {
      payload.supplier = form.supplier;
      if (form.unitCost !== "") {
        payload.unitCost = Number(form.unitCost);
        payload.updateCostPrice = form.updateCostPrice;
      }
    }

    try {
      await api.post("/inventory/movements", payload);
      onSaved(`${MODAL_TITLE[type]} saved for ${product.name}`);
    } catch (err) {
      setError(getErrorMessage(err));
      setSaving(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-10 flex items-center justify-center bg-black/40 p-4"
    >
      <form
        onSubmit={handleSubmit}
        className="max-h-full w-full max-w-md space-y-4 overflow-y-auto rounded-lg bg-white p-6"
      >
        <div>
          <h2 className="text-lg font-semibold text-slate-900">{MODAL_TITLE[type]}</h2>
          <p className="text-sm text-slate-600">
            {product.name} | current stock: {product.stock} {product.unit}
          </p>
        </div>

        {error && (
          <p role="alert" className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">
            {error}
          </p>
        )}

        {type === "adjustment" ? (
          <FormField
            label={`Counted stock (${product.unit})`}
            id="newStock"
            type="number"
            min="0"
            step="any"
            value={form.newStock}
            onChange={handleChange}
            required
          />
        ) : (
          <FormField
            label={`Quantity (${product.unit})`}
            id="quantity"
            type="number"
            min="0"
            step="any"
            value={form.quantity}
            onChange={handleChange}
            required
          />
        )}

        {type === "purchase" && (
          <>
            <FormField
              label="Cost price per unit (optional)"
              id="unitCost"
              type="number"
              min="0"
              step="any"
              value={form.unitCost}
              onChange={handleChange}
            />
            {form.unitCost !== "" && (
              <label className="flex items-center gap-2 text-sm text-slate-700">
                <input
                  type="checkbox"
                  name="updateCostPrice"
                  checked={form.updateCostPrice}
                  onChange={handleChange}
                />
                Also update the product's cost price
              </label>
            )}
            <FormField
              label="Supplier (optional)"
              id="supplier"
              value={form.supplier}
              onChange={handleChange}
            />
          </>
        )}

        {(type === "purchase" || type === "return") && (
          <FormField
            label={type === "return" ? "Bill number (optional)" : "Invoice number (optional)"}
            id="reference"
            value={form.reference}
            onChange={handleChange}
          />
        )}

        <FormField
          label={type === "damage" || type === "adjustment" ? "Reason (required)" : "Note (optional)"}
          id="note"
          value={form.note}
          onChange={handleChange}
          required={type === "damage" || type === "adjustment"}
        />

        <div className="flex gap-3">
          <button
            type="submit"
            disabled={saving}
            className="rounded-md bg-emerald-800 px-5 py-2.5 text-sm font-medium text-white hover:bg-emerald-900 disabled:opacity-60"
          >
            {saving ? "Saving..." : "Save"}
          </button>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md border border-slate-300 px-5 py-2.5 text-sm hover:bg-slate-100"
          >
            Cancel
          </button>
        </div>
      </form>
    </div>
  );
}

/* ---------- Tab 1: current stock ---------- */
function StockTab() {
  const [filters, setFilters] = useState({ search: "", lowStock: false, page: 1 });
  const [data, setData] = useState({ products: [], total: 0, pages: 1 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [refresh, setRefresh] = useState(0);
  const [modal, setModal] = useState(null); // { product, type }

  const updateFilter = (key, value) =>
    setFilters((prev) => ({ ...prev, [key]: value, page: key === "page" ? value : 1 }));

  useEffect(() => {
    let active = true;
    const timer = setTimeout(() => {
      const params = { status: "active", page: filters.page };
      if (filters.search) params.search = filters.search;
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

  const handleSaved = (message) => {
    setModal(null);
    setNotice(message);
    setRefresh((n) => n + 1);
  };

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <input
          type="search"
          placeholder="Search by name or SKU"
          value={filters.search}
          onChange={(e) => updateFilter("search", e.target.value)}
          className={`${inputClass} w-64`}
        />
        <label className="flex items-center gap-2 text-sm text-slate-700">
          <input
            type="checkbox"
            checked={filters.lowStock}
            onChange={(e) => updateFilter("lowStock", e.target.checked)}
          />
          Low stock only
        </label>
      </div>

      {notice && (
        <p className="mb-4 rounded-md bg-emerald-50 px-3 py-2 text-sm text-emerald-800">{notice}</p>
      )}
      {error && (
        <p role="alert" className="mb-4 rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">
          {error}
        </p>
      )}

      <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
        <table className="w-full text-left text-sm">
          <thead className="bg-slate-50 text-slate-600">
            <tr>
              <th className="px-4 py-3 font-medium">Product</th>
              <th className="px-4 py-3 font-medium">Category</th>
              <th className="px-4 py-3 text-right font-medium">Stock</th>
              <th className="px-4 py-3 text-right font-medium">Reorder at</th>
              <th className="px-4 py-3 font-medium">Status</th>
              <th className="px-4 py-3 font-medium">Record</th>
            </tr>
          </thead>
          <tbody>
            {loading && (
              <tr>
                <td colSpan={6} className="px-4 py-6 text-center text-slate-500">
                  Loading...
                </td>
              </tr>
            )}
            {!loading && data.products.length === 0 && (
              <tr>
                <td colSpan={6} className="px-4 py-8 text-center text-slate-500">
                  No products found.
                </td>
              </tr>
            )}
            {data.products.map((p) => {
              const out = p.stock <= 0;
              const low = !out && p.stock <= p.reorderLevel;
              return (
                <tr key={p._id} className="border-t border-slate-100">
                  <td className="px-4 py-3 font-medium text-slate-900">{p.name}</td>
                  <td className="px-4 py-3">{p.category}</td>
                  <td className="px-4 py-3 text-right">
                    {p.stock} {p.unit}
                  </td>
                  <td className="px-4 py-3 text-right">{p.reorderLevel}</td>
                  <td className="px-4 py-3">
                    {out && <span className="rounded bg-red-50 px-2 py-0.5 text-red-700">Out of stock</span>}
                    {low && <span className="rounded bg-amber-50 px-2 py-0.5 text-amber-800">Low</span>}
                    {!out && !low && <span className="text-emerald-800">OK</span>}
                  </td>
                  <td className="space-x-3 px-4 py-3">
                    {ACTIONS.map((a) => (
                      <button
                        key={a.type}
                        onClick={() => {
                          setNotice("");
                          setModal({ product: p, type: a.type });
                        }}
                        className="text-emerald-800 underline"
                      >
                        {a.label}
                      </button>
                    ))}
                  </td>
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

      {modal && (
        <MovementModal
          product={modal.product}
          type={modal.type}
          onClose={() => setModal(null)}
          onSaved={handleSaved}
        />
      )}
    </div>
  );
}

/* ---------- Tab 2: movement history ---------- */
function HistoryTab() {
  const [filters, setFilters] = useState({ type: "", search: "", page: 1 });
  const [data, setData] = useState({ movements: [], total: 0, pages: 1 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const updateFilter = (key, value) =>
    setFilters((prev) => ({ ...prev, [key]: value, page: key === "page" ? value : 1 }));

  useEffect(() => {
    let active = true;
    const timer = setTimeout(() => {
      const params = { page: filters.page };
      if (filters.type) params.type = filters.type;
      if (filters.search) params.search = filters.search;

      api
        .get("/inventory/movements", { params })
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

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <input
          type="search"
          placeholder="Search by product name"
          value={filters.search}
          onChange={(e) => updateFilter("search", e.target.value)}
          className={`${inputClass} w-64`}
        />
        <select
          value={filters.type}
          onChange={(e) => updateFilter("type", e.target.value)}
          className={inputClass}
        >
          <option value="">All types</option>
          {Object.entries(TYPE_LABEL).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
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
              <th className="px-4 py-3 font-medium">Date</th>
              <th className="px-4 py-3 font-medium">Product</th>
              <th className="px-4 py-3 font-medium">Type</th>
              <th className="px-4 py-3 text-right font-medium">Change</th>
              <th className="px-4 py-3 text-right font-medium">Before / After</th>
              <th className="px-4 py-3 font-medium">Details</th>
              <th className="px-4 py-3 font-medium">By</th>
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
            {!loading && data.movements.length === 0 && (
              <tr>
                <td colSpan={7} className="px-4 py-8 text-center text-slate-500">
                  No stock movements yet.
                </td>
              </tr>
            )}
            {data.movements.map((m) => (
              <tr key={m._id} className="border-t border-slate-100">
                <td className="whitespace-nowrap px-4 py-3 text-slate-600">
                  {new Date(m.createdAt).toLocaleString("en-IN")}
                </td>
                <td className="px-4 py-3 font-medium text-slate-900">{m.productName}</td>
                <td className="px-4 py-3">{TYPE_LABEL[m.type]}</td>
                <td
                  className={`px-4 py-3 text-right font-medium ${
                    m.quantityChange > 0 ? "text-emerald-800" : "text-red-700"
                  }`}
                >
                  {m.quantityChange > 0 ? "+" : ""}
                  {m.quantityChange}
                </td>
                <td className="px-4 py-3 text-right text-slate-600">
                  {m.stockBefore} to {m.stockAfter}
                </td>
                <td className="px-4 py-3 text-slate-600">
                  {[m.reference, m.supplier, m.note].filter(Boolean).join(" | ") || "-"}
                </td>
                <td className="px-4 py-3 text-slate-600">{m.createdByName}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="mt-4 flex items-center justify-between text-sm text-slate-600">
        <span>{data.total} record(s)</span>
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

/* ---------- Page ---------- */
export default function Inventory() {
  const [tab, setTab] = useState("stock");

  const tabClass = (name) =>
    `border-b-2 px-4 py-2 text-sm font-medium ${
      tab === name
        ? "border-emerald-800 text-emerald-900"
        : "border-transparent text-slate-600 hover:text-slate-900"
    }`;

  return (
    <div className="mx-auto max-w-6xl p-8">
      <Link to="/dashboard" className="text-sm text-emerald-800 underline">
        Back to dashboard
      </Link>
      <h1 className="mb-4 mt-2 text-2xl font-semibold text-slate-900">Inventory</h1>

      <div className="mb-6 flex gap-2 border-b border-slate-200">
        <button className={tabClass("stock")} onClick={() => setTab("stock")}>
          Current stock
        </button>
        <button className={tabClass("history")} onClick={() => setTab("history")}>
          Movement history
        </button>
      </div>

      {tab === "stock" ? <StockTab /> : <HistoryTab />}
    </div>
  );
}