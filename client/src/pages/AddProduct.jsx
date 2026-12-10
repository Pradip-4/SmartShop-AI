import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import FormField from "../components/FormField";
import api, { getErrorMessage } from "../services/api";

const UNITS = ["pcs", "kg", "g", "l", "ml", "pack", "box", "dozen"];

const emptyForm = {
  name: "",
  sku: "",
  category: "",
  unit: "pcs",
  costPrice: "",
  sellingPrice: "",
  stock: "",
  reorderLevel: "5",
};

export default function AddProduct() {
  const { id } = useParams(); // present when editing
  const isEdit = Boolean(id);
  const navigate = useNavigate();

  const [form, setForm] = useState(emptyForm);
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(isEdit);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    api
      .get("/products/categories")
      .then((res) => setCategories(res.data.categories))
      .catch(() => {});
  }, []);

  // Load the product when editing
  useEffect(() => {
    if (!id) return;
    let active = true;
    api
      .get(`/products/${id}`)
      .then(({ data }) => {
        if (!active) return;
        const p = data.product;
        setForm({
          name: p.name,
          sku: p.sku || "",
          category: p.category || "",
          unit: p.unit,
          costPrice: String(p.costPrice),
          sellingPrice: String(p.sellingPrice),
          stock: String(p.stock),
          reorderLevel: String(p.reorderLevel),
        });
      })
      .catch((err) => active && setError(getErrorMessage(err)))
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, [id]);

  const handleChange = (e) => setForm({ ...form, [e.target.name]: e.target.value });

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setSaving(true);

    const payload = {
      name: form.name,
      sku: form.sku,
      category: form.category || "General",
      unit: form.unit,
      costPrice: Number(form.costPrice || 0),
      sellingPrice: Number(form.sellingPrice),
      stock: Number(form.stock || 0),
      reorderLevel: Number(form.reorderLevel || 0),
    };

    try {
      if (isEdit) await api.put(`/products/${id}`, payload);
      else await api.post("/products", payload);
      navigate("/products");
    } catch (err) {
      setError(getErrorMessage(err));
      setSaving(false);
    }
  };

  const sellingBelowCost =
    form.sellingPrice !== "" &&
    form.costPrice !== "" &&
    Number(form.sellingPrice) < Number(form.costPrice);

  if (loading) return <p className="p-8 text-slate-600">Loading...</p>;

  return (
    <div className="mx-auto max-w-2xl p-8">
      <Link to="/products" className="text-sm text-emerald-800 underline">
        Back to products
      </Link>
      <h1 className="mb-6 mt-2 text-2xl font-semibold text-slate-900">
        {isEdit ? "Edit product" : "Add product"}
      </h1>

      <form
        onSubmit={handleSubmit}
        className="grid gap-4 rounded-lg border border-slate-200 bg-white p-6 sm:grid-cols-2"
      >
        {error && (
          <p role="alert" className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700 sm:col-span-2">
            {error}
          </p>
        )}

        <div className="sm:col-span-2">
          <FormField label="Product name" id="name" value={form.name} onChange={handleChange} required />
        </div>
        <FormField label="SKU / barcode (optional)" id="sku" value={form.sku} onChange={handleChange} />
        <FormField
          label="Category"
          id="category"
          list="category-options"
          placeholder="e.g. Grocery"
          value={form.category}
          onChange={handleChange}
        />
        <datalist id="category-options">
          {categories.map((c) => (
            <option key={c} value={c} />
          ))}
        </datalist>

        <div>
          <label htmlFor="unit" className="mb-1.5 block text-sm font-medium text-slate-700">
            Unit
          </label>
          <select
            id="unit"
            name="unit"
            value={form.unit}
            onChange={handleChange}
            className="w-full rounded-md border border-slate-300 bg-white px-3 py-2.5 outline-none focus:border-emerald-700 focus:ring-2 focus:ring-emerald-700/25"
          >
            {UNITS.map((u) => (
              <option key={u} value={u}>
                {u}
              </option>
            ))}
          </select>
        </div>
        <FormField label="Reorder level" id="reorderLevel" type="number" min="0" step="any" value={form.reorderLevel} onChange={handleChange} />

        <FormField label="Cost price (INR)" id="costPrice" type="number" min="0" step="any" value={form.costPrice} onChange={handleChange} />
        <FormField label="Selling price (INR)" id="sellingPrice" type="number" min="0" step="any" value={form.sellingPrice} onChange={handleChange} required />

        {sellingBelowCost && (
          <p className="rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-800 sm:col-span-2">
            Selling price is below cost price. This product will sell at a loss.
          </p>
        )}

                <div className="sm:col-span-2">
          <FormField
            label={isEdit ? "Current stock (change it from Inventory)" : "Opening stock"}
            id="stock"
            type="number"
            min="0"
            step="any"
            value={form.stock}
            onChange={handleChange}
            disabled={isEdit}
          />
        </div>

        <div className="flex gap-3 sm:col-span-2">
          <button
            type="submit"
            disabled={saving}
            className="rounded-md bg-emerald-800 px-5 py-2.5 text-sm font-medium text-white hover:bg-emerald-900 disabled:opacity-60"
          >
            {saving ? "Saving..." : isEdit ? "Save changes" : "Add product"}
          </button>
          <Link to="/products" className="rounded-md border border-slate-300 px-5 py-2.5 text-sm hover:bg-slate-100">
            Cancel
          </Link>
        </div>
      </form>
    </div>
  );
}