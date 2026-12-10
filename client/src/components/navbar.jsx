import useAuth from "../hooks/useAuth";

export default function Navbar({ onMenu }) {
  const { user, logout } = useAuth();

  return (
    <header className="flex items-center justify-between border-b border-slate-200 bg-white px-4 py-3 print:hidden">
      <div className="flex items-center gap-3">
        <button
          onClick={onMenu}
          aria-label="Open menu"
          className="rounded-md border border-slate-300 px-3 py-1.5 text-sm lg:hidden"
        >
          Menu
        </button>
        <p className="font-medium text-slate-900">{user.shop?.name || "Admin panel"}</p>
      </div>

      <div className="flex items-center gap-4">
        <div className="hidden text-right text-sm sm:block">
          <p className="font-medium text-slate-900">{user.name}</p>
          <p className="capitalize text-slate-500">{user.role}</p>
        </div>
        <button
          onClick={logout}
          className="rounded-md border border-slate-300 px-4 py-2 text-sm hover:bg-slate-100"
        >
          Log out
        </button>
      </div>
    </header>
  );
}