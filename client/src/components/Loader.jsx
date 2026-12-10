export default function Loader({ label = "Loading..." }) {
  return (
    <div className="flex min-h-screen items-center justify-center gap-3 text-slate-600">
      <span className="h-5 w-5 animate-spin rounded-full border-2 border-emerald-700 border-t-transparent" />
      <span>{label}</span>
    </div>
  );
}