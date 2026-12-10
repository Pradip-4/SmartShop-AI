import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import Receipt from "../components/Receipt";
import useCart from "../hooks/useCart";
import api, { getErrorMessage } from "../services/api";

const money = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
});

const inputClass =
  "rounded-md border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-emerald-700 focus:ring-2 focus:ring-emerald-700/25";

// Quantity box that lets you type decimals like 1.5 without jumping
function QtyInput({ value, max, onCommit }) {
  const [draft, setDraft] = useState(null);

  const handleChange = (e) => {
    const raw = e.target.value;
    setDraft(raw);
    const n = Number(raw);
    if (raw === "" || !(n > 0)) return;
    const clamped = Math.min(n, max);
    if (clamped !== n) setDraft(String(clamped));
    onCommit(clamped);
  };

  return (
    <input
      type="number"
      min="0"
      step="any"
      value={draft ?? String(value)}
      onFocus={() => setDraft(String(value))}
      onBlur={() => setDraft(null)}
      onChange={handleChange}
      className={`${inputClass} w-20 text-right`}
      aria-label="Quantity"
    />
  );
}

export default function Billing() {
  const {
    items,
    discountType,
    discountValue,
    taxRate,
    totals,
    addItem,
    updateQuantity,
    removeItem,
    clearCart,
    setDiscountType,
    setDiscountValue,
    setTaxRate,
  } = useCart();

  const [search, setSearch] = useState("");
  const [products, setProducts] = useState([]);
  const [loadingProducts, setLoadingProducts] = useState(true);
  const [refresh, setRefresh] = useState(0);

  const [paymentMethod, setPaymentMethod] = useState("cash");
  const [paymentStatus, setPaymentStatus] = useState("paid");
  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [completedSale, setCompletedSale] = useState(null);

  // Product search (waits 300 ms after typing)
  useEffect(() => {
    let active = true;
    const timer = setTimeout(() => {
      api
        .get("/products", {
          params: { status: "active", limit: 30, ...(search ? { search } : {}) },
        })
        .then((res) => active && setProducts(res.data.products))
        .catch((err) => active && setError(getErrorMessage(err)))
        .finally(() => active && setLoadingProducts(false));
    }, 300);

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [search, refresh]);

  // Press Enter in the search box to add the first in-stock result
  const handleSearchKey = (e) => {
    if (e.key !== "Enter") return;
    e.preventDefault();
    const first = products.find((p) => p.stock > 0);
    if (first) {
      addItem(first);
      setSearch("");
    }
  };

  const completeSale = async () => {
    setError("");
    setSubmitting(true);
    try {
      const { data } = await api.post("/billing", {
        items: items.map((i) => ({ productId: i.productId, quantity: i.quantity })),
        discountType,
        discountValue: Number(discountValue) || 0,
        taxRate: Number(taxRate),
        paymentMethod,
        paymentStatus,
        customerName,
        customerPhone,
      });
      setCompletedSale(data.sale);
      clearCart();
      setCustomerName("");
      setCustomerPhone("");
      setPaymentMethod("cash");
      setPaymentStatus("paid");
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setSubmitting(false);
      setRefresh((n) => n + 1); // reload stock numbers
    }
  };

  // After a sale: show the receipt
  if (completedSale) {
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
            onClick={() => setCompletedSale(null)}
            className="rounded-md border border-slate-300 px-4 py-2 text-sm hover:bg-slate-100"
          >
            New bill
          </button>
        </div>
        <Receipt sale={completedSale} />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl p-6">
      <Link to="/dashboard" className="text-sm text-emerald-800 underline">
        Back to dashboard
      </Link>
      <h1 className="mb-4 mt-2 text-2xl font-semibold text-slate-900">Billing</h1>

      {error && (
        <p role="alert" className="mb-4 rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">
          {error}
        </p>
      )}

      <div className="grid gap-6 lg:grid-cols-5">
        {/* Product search */}
        <section className="lg:col-span-2">
          <input
            type="search"
            autoFocus
            placeholder="Search product or SKU (Enter adds first result)"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onKeyDown={handleSearchKey}
            className={`${inputClass} w-full`}
          />
          <ul className="mt-3 max-h-[28rem] divide-y divide-slate-100 overflow-y-auto rounded-lg border border-slate-200 bg-white">
            {loadingProducts && <li className="p-4 text-sm text-slate-500">Loading...</li>}
            {!loadingProducts && products.length === 0 && (
              <li className="p-4 text-sm text-slate-500">No products found.</li>
            )}
            {products.map((p) => (
              <li key={p._id}>
                <button
                  disabled={p.stock <= 0}
                  onClick={() => addItem(p)}
                  className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left hover:bg-emerald-50 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <span>
                    <span className="block font-medium text-slate-900">{p.name}</span>
                    <span className="text-xs text-slate-500">
                      {p.category} | {p.stock > 0 ? `${p.stock} ${p.unit} in stock` : "Out of stock"}
                    </span>
                  </span>
                  <span className="text-sm font-medium">{money.format(p.sellingPrice)}</span>
                </button>
              </li>
            ))}
          </ul>
        </section>

        {/* Cart */}
        <section className="space-y-4 lg:col-span-3">
          <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-slate-600">
                <tr>
                  <th className="px-3 py-2 font-medium">Item</th>
                  <th className="px-3 py-2 text-right font-medium">Price</th>
                  <th className="px-3 py-2 text-center font-medium">Qty</th>
                  <th className="px-3 py-2 text-right font-medium">Total</th>
                  <th className="px-3 py-2" />
                </tr>
              </thead>
              <tbody>
                {items.length === 0 && (
                  <tr>
                    <td colSpan={5} className="px-3 py-8 text-center text-slate-500">
                      Cart is empty. Search and click a product to add it.
                    </td>
                  </tr>
                )}
                {items.map((i) => (
                  <tr key={i.productId} className="border-t border-slate-100">
                    <td className="px-3 py-2">
                      <p className="font-medium text-slate-900">{i.name}</p>
                      <p className="text-xs text-slate-500">
                        Max {i.stock} {i.unit}
                      </p>
                    </td>
                    <td className="px-3 py-2 text-right">{money.format(i.price)}</td>
                    <td className="px-3 py-2">
                      <div className="flex items-center justify-center gap-1">
                        <button
                          onClick={() => updateQuantity(i.productId, i.quantity - 1)}
                          className="h-8 w-8 rounded border border-slate-300 hover:bg-slate-100"
                          aria-label="Decrease quantity"
                        >
                          -
                        </button>
                        <QtyInput
                          value={i.quantity}
                          max={i.stock}
                          onCommit={(q) => updateQuantity(i.productId, q)}
                        />
                        <button
                          onClick={() => updateQuantity(i.productId, i.quantity + 1)}
                          disabled={i.quantity >= i.stock}
                          className="h-8 w-8 rounded border border-slate-300 hover:bg-slate-100 disabled:opacity-40"
                          aria-label="Increase quantity"
                        >
                          +
                        </button>
                      </div>
                    </td>
                    <td className="px-3 py-2 text-right font-medium">
                      {money.format(Math.round(i.price * i.quantity * 100) / 100)}
                    </td>
                    <td className="px-3 py-2 text-right">
                      <button
                        onClick={() => removeItem(i.productId)}
                        className="text-red-700 underline"
                      >
                        Remove
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="grid gap-4 rounded-lg border border-slate-200 bg-white p-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-sm text-slate-700">Discount</label>
              <div className="flex gap-2">
                <select
                  value={discountType}
                  onChange={(e) => setDiscountType(e.target.value)}
                  className={inputClass}
                >
                  <option value="amount">INR</option>
                  <option value="percent">%</option>
                </select>
                <input
                  type="number"
                  min="0"
                  step="any"
                  placeholder="0"
                  value={discountValue}
                  onChange={(e) => setDiscountValue(e.target.value)}
                  className={`${inputClass} w-full`}
                />
              </div>
            </div>
            <div>
              <label className="mb-1 block text-sm text-slate-700">GST</label>
              <select
                value={taxRate}
                onChange={(e) => setTaxRate(Number(e.target.value))}
                className={`${inputClass} w-full`}
              >
                {[0, 5, 12, 18, 28].map((r) => (
                  <option key={r} value={r}>
                    {r}%
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-sm text-slate-700">Payment method</label>
              <select
                value={paymentMethod}
                onChange={(e) => setPaymentMethod(e.target.value)}
                className={`${inputClass} w-full`}
              >
                <option value="cash">Cash</option>
                <option value="upi">UPI</option>
                <option value="card">Card</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-sm text-slate-700">Payment status</label>
              <select
                value={paymentStatus}
                onChange={(e) => setPaymentStatus(e.target.value)}
                className={`${inputClass} w-full`}
              >
                <option value="paid">Paid</option>
                <option value="pending">Pending (pay later)</option>
              </select>
            </div>
            <input
              placeholder="Customer name (optional)"
              value={customerName}
              onChange={(e) => setCustomerName(e.target.value)}
              className={inputClass}
            />
            <input
              placeholder="Customer phone (optional)"
              value={customerPhone}
              onChange={(e) => setCustomerPhone(e.target.value)}
              className={inputClass}
            />
          </div>

          <div className="rounded-lg border border-slate-200 bg-white p-4">
            <dl className="space-y-1 text-sm">
              <div className="flex justify-between">
                <dt className="text-slate-600">Subtotal</dt>
                <dd>{money.format(totals.subtotal)}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-600">Discount</dt>
                <dd>-{money.format(totals.discountAmount)}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-600">GST ({taxRate}%)</dt>
                <dd>{money.format(totals.taxAmount)}</dd>
              </div>
              <div className="flex justify-between border-t border-slate-200 pt-2 text-lg font-semibold">
                <dt>Total</dt>
                <dd>{money.format(totals.total)}</dd>
              </div>
            </dl>
            <div className="mt-4 flex gap-3">
              <button
                onClick={completeSale}
                disabled={items.length === 0 || submitting}
                className="flex-1 rounded-md bg-emerald-800 py-3 font-medium text-white hover:bg-emerald-900 disabled:opacity-50"
              >
                {submitting ? "Saving..." : "Complete sale"}
              </button>
              <button
                onClick={clearCart}
                disabled={items.length === 0 || submitting}
                className="rounded-md border border-slate-300 px-4 py-3 text-sm hover:bg-slate-100 disabled:opacity-50"
              >
                Clear
              </button>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}