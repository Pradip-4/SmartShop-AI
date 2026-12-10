import { useState } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import AuthLayout from "../components/AuthLayout";
import FormField from "../components/FormField";
import useAuth from "../hooks/useAuth";
import { getErrorMessage } from "../services/api";

export default function Register() {
  const { user, register } = useAuth();
  const navigate = useNavigate();

  const [form, setForm] = useState({
    name: "",
    shopName: "",
    email: "",
    password: "",
    confirmPassword: "",
  });
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  if (user) return <Navigate to="/dashboard" replace />;

  const handleChange = (e) => setForm({ ...form, [e.target.name]: e.target.value });

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");

    if (form.password.length < 6) return setError("Password must be at least 6 characters");
    if (form.password !== form.confirmPassword) return setError("Passwords do not match");

    setSubmitting(true);
    try {
      const { name, shopName, email, password } = form;
      await register({ name, shopName, email, password });
      navigate("/dashboard", { replace: true });
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthLayout
      title="Register your shop"
      subtitle="You will be the owner and can add cashiers later."
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <p role="alert" className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">
            {error}
          </p>
        )}
        <FormField label="Your name" id="name" autoComplete="name" value={form.name} onChange={handleChange} required />
        <FormField label="Shop name" id="shopName" value={form.shopName} onChange={handleChange} required />
        <FormField label="Email" id="email" type="email" autoComplete="email" value={form.email} onChange={handleChange} required />
        <FormField label="Password" id="password" type="password" autoComplete="new-password" value={form.password} onChange={handleChange} required />
        <FormField label="Confirm password" id="confirmPassword" type="password" autoComplete="new-password" value={form.confirmPassword} onChange={handleChange} required />
        <button
          type="submit"
          disabled={submitting}
          className="w-full rounded-md bg-emerald-800 py-2.5 font-medium text-white transition hover:bg-emerald-900 focus:outline-none focus:ring-2 focus:ring-emerald-700 focus:ring-offset-2 disabled:opacity-60"
        >
          {submitting ? "Creating account..." : "Create account"}
        </button>
      </form>
      <p className="mt-6 text-sm text-slate-600">
        Already registered?{" "}
        <Link to="/login" className="font-medium text-emerald-800 underline">
          Sign in
        </Link>
      </p>
    </AuthLayout>
  );
}