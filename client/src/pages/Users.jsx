import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import FormField from "../components/FormField";
import useAuth from "../hooks/useAuth";
import api, { getErrorMessage } from "../services/api";

const emptyForm = { name: "", email: "", password: "" };

export default function Users() {
  const { user } = useAuth();
  const isOwner = user.role === "owner";

  const [users, setUsers] = useState([]);
  const [form, setForm] = useState(emptyForm);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const loadUsers = useCallback(
    () =>
      api
        .get("/users")
        .then(({ data }) => setUsers(data.users))
        .catch((err) => setError(getErrorMessage(err)))
        .finally(() => setLoading(false)),
    []
  );

  useEffect(() => {
    loadUsers();
  }, [loadUsers]);

  const handleChange = (e) => setForm({ ...form, [e.target.name]: e.target.value });

  const addCashier = async (e) => {
    e.preventDefault();
    setError("");
    setSaving(true);
    try {
      await api.post("/users", form);
      setForm(emptyForm);
      await loadUsers();
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const toggleStatus = async (id) => {
    setError("");
    try {
      await api.patch(`/users/${id}/status`);
      await loadUsers();
    } catch (err) {
      setError(getErrorMessage(err));
    }
  };

  return (
    <div className="mx-auto max-w-4xl p-8">
      <Link to="/dashboard" className="text-sm text-emerald-800 underline">
        Back to dashboard
      </Link>
      <h1 className="mb-6 mt-2 text-2xl font-semibold text-slate-900">Users</h1>

      {error && (
        <p role="alert" className="mb-4 rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">
          {error}
        </p>
      )}

      {isOwner && (
        <form
          onSubmit={addCashier}
          className="mb-8 grid gap-4 rounded-lg border border-slate-200 bg-white p-5 sm:grid-cols-3"
        >
          <FormField label="Cashier name" id="name" value={form.name} onChange={handleChange} required />
          <FormField label="Email" id="email" type="email" value={form.email} onChange={handleChange} required />
          <FormField label="Password" id="password" type="password" autoComplete="new-password" value={form.password} onChange={handleChange} required />
          <button
            type="submit"
            disabled={saving}
            className="rounded-md bg-emerald-800 px-4 py-2.5 text-sm font-medium text-white hover:bg-emerald-900 disabled:opacity-60 sm:col-span-3 sm:justify-self-start"
          >
            {saving ? "Adding..." : "Add cashier"}
          </button>
        </form>
      )}

      <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
        <table className="w-full text-left text-sm">
          <thead className="bg-slate-50 text-slate-600">
            <tr>
              <th className="px-4 py-3 font-medium">Name</th>
              <th className="px-4 py-3 font-medium">Email</th>
              <th className="px-4 py-3 font-medium">Role</th>
              <th className="px-4 py-3 font-medium">Status</th>
              <th className="px-4 py-3" />
            </tr>
          </thead>
          <tbody>
            {loading && (
              <tr>
                <td colSpan={5} className="px-4 py-6 text-center text-slate-500">
                  Loading...
                </td>
              </tr>
            )}
            {users.map((u) => (
              <tr key={u.id} className="border-t border-slate-100">
                <td className="px-4 py-3">{u.name}</td>
                <td className="px-4 py-3">{u.email}</td>
                <td className="px-4 py-3 capitalize">{u.role}</td>
                <td className="px-4 py-3">{u.isActive ? "Active" : "Deactivated"}</td>
                <td className="px-4 py-3 text-right">
                  {u.id !== user.id && (u.role === "cashier" || user.role === "admin") && (
                    <button
                      onClick={() => toggleStatus(u.id)}
                      className="text-emerald-800 underline"
                    >
                      {u.isActive ? "Deactivate" : "Activate"}
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}