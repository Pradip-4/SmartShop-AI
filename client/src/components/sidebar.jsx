import { NavLink } from "react-router-dom";
import useAuth from "../hooks/useAuth";

const LINKS = [
  { to: "/dashboard", label: "Dashboard", roles: ["owner", "cashier", "admin"] },
  { to: "/billing", label: "New bill", roles: ["owner", "cashier"] },
  { to: "/products", label: "Products", roles: ["owner", "cashier"] },
  { to: "/inventory", label: "Inventory", roles: ["owner"] },
  { to: "/sales", label: "Sales", roles: ["owner", "cashier"] },
  { to: "/reports", label: "Reports", roles: ["owner"] },
  { to: "/forecast", label: "Forecast", roles: ["owner"] },
  { to: "/users", label: "Users", roles: ["owner", "admin"] },
];

export default function Sidebar({ open, onClose }) {
  const { user } = useAuth();

  return (
    <>
      {open && (
        <div
          className="fixed inset-0 z-20 bg-black/40 lg:hidden print:hidden"
          onClick={onClose}
          aria-hidden="true"
        />
      )}

      <aside
        className={`fixed inset-y-0 left-0 z-30 flex w-60 flex-col bg-emerald-950 text-emerald-50 transition-transform lg:sticky lg:top-0 lg:h-screen lg:shrink-0 lg:translate-x-0 print:hidden ${
          open ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="px-6 py-5 text-lg font-semibold">ShopSmart AI</div>

        <nav className="flex-1 space-y-1 px-3">
          {LINKS.filter((link) => link.roles.includes(user.role)).map((link) => (
            <NavLink
              key={link.to}
              to={link.to}
              onClick={onClose}
              className={({ isActive }) =>
                `block rounded-md px-3 py-2 text-sm ${
                  isActive
                    ? "bg-emerald-800 font-medium text-white"
                    : "text-emerald-100 hover:bg-emerald-900"
                }`
              }
            >
              {link.label}
            </NavLink>
          ))}
        </nav>

        <p className="px-6 py-4 text-xs text-emerald-200/70">Built for small retail shops</p>
      </aside>
    </>
  );
}