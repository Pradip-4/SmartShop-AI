const items = [
  ["Basmati rice 5 kg", "640"],
  ["Toor dal 1 kg", "165"],
  ["Sunflower oil 1 L", "152"],
  ["Tea 250 g", "118"],
];

function Receipt() {
  return (
    <div className="w-full max-w-sm -rotate-1 bg-white px-6 py-5 font-mono text-sm text-slate-800 shadow-2xl">
      <p className="text-center text-base font-bold">ShopSmart AI</p>
      <p className="mb-3 text-center text-xs text-slate-500">Bill SS-000142</p>
      <div className="space-y-1 border-y border-dashed border-slate-400 py-3">
        {items.map(([name, price]) => (
          <div key={name} className="flex justify-between">
            <span>{name}</span>
            <span>{price}</span>
          </div>
        ))}
      </div>
      <div className="space-y-1 py-3">
        <div className="flex justify-between text-slate-500">
          <span>GST 5%</span>
          <span>54</span>
        </div>
        <div className="flex justify-between font-bold">
          <span>Total (INR)</span>
          <span>1,129</span>
        </div>
      </div>
      <p className="border-t border-dashed border-slate-400 pt-3 text-xs text-amber-700">
        Low stock: Toor dal, 6 left. Reorder suggested.
      </p>
    </div>
  );
}

export default function AuthLayout({ title, subtitle, children }) {
  return (
    <div className="grid min-h-screen md:grid-cols-2">
      <aside className="hidden flex-col justify-between bg-emerald-950 p-10 text-emerald-50 md:flex">
        <p className="text-xl font-semibold">ShopSmart AI</p>
        <div className="space-y-8">
          <h2 className="max-w-md text-3xl font-semibold leading-snug">
            Billing, stock and demand forecasts for the shop around the corner.
          </h2>
          <Receipt />
        </div>
        <p className="text-sm text-emerald-200/70">Built for small retail shops.</p>
      </aside>

      <main className="flex items-center justify-center bg-white px-6 py-12">
        <div className="w-full max-w-md">
          <p className="mb-8 text-lg font-semibold text-emerald-900 md:hidden">ShopSmart AI</p>
          <h1 className="text-2xl font-semibold text-slate-900">{title}</h1>
          <p className="mb-8 mt-1 text-slate-600">{subtitle}</p>
          {children}
        </div>
      </main>
    </div>
  );
}