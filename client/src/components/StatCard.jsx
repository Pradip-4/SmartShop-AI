const tones = {
  default: "text-slate-900",
  warning: "text-amber-700",
  good: "text-emerald-800",
};

export default function StatCard({ label, value, hint, tone = "default" }) {
  return (
    <div className="rounded-lg border border-slate-200 bg-white p-5">
      <p className="text-sm text-slate-600">{label}</p>
      <p className={`mt-1 text-2xl font-semibold ${tones[tone]}`}>{value}</p>
      {hint && <p className="mt-1 text-xs text-slate-500">{hint}</p>}
    </div>
  );
}