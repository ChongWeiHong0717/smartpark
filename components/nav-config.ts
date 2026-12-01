import type { Role } from "@/lib/roles";

/** Icon names are mapped to lucide components in nav-client.tsx (components cannot cross the server/client boundary). */
export type NavIcon =
  | "home"
  | "book"
  | "bookings"
  | "credits"
  | "vehicles"
  | "fines"
  | "carparks"
  | "reports"
  | "users"
  | "buildings"
  | "reservations"
  | "transactions"
  | "compensation"
  | "blocked"
  | "settings"
  | "bell";

export type NavItem = { href: string; label: string; icon: NavIcon; /** shown in the phone tab bar */ tab?: boolean };

export const NAV: Record<Role, NavItem[]> = {
  customer: [
    { href: "/customer", label: "Home", icon: "home", tab: true },
    { href: "/customer/book", label: "Book", icon: "book", tab: true },
    { href: "/customer/reservations", label: "Bookings", icon: "bookings", tab: true },
    { href: "/customer/credits", label: "Credits", icon: "credits", tab: true },
    { href: "/customer/vehicles", label: "Vehicles", icon: "vehicles" },
    { href: "/customer/penalties", label: "Fines", icon: "fines" },
    { href: "/carparks", label: "Carparks", icon: "carparks" },
  ],
  security: [
    { href: "/security", label: "Home", icon: "home", tab: true },
    { href: "/security/reports", label: "Reports", icon: "reports", tab: true },
    { href: "/carparks", label: "Carparks", icon: "carparks", tab: true },
  ],
  admin: [
    { href: "/admin", label: "Home", icon: "home", tab: true },
    { href: "/admin/users", label: "Users", icon: "users" },
    { href: "/admin/carparks", label: "Carparks", icon: "buildings" },
    { href: "/admin/reservations", label: "Reservations", icon: "reservations", tab: true },
    { href: "/admin/transactions", label: "Transactions", icon: "transactions" },
    { href: "/security/reports", label: "Reports", icon: "reports", tab: true },
    { href: "/admin/compensation", label: "Compensation", icon: "compensation", tab: true },
    { href: "/admin/blocked", label: "Blocked", icon: "blocked" },
    { href: "/admin/settings", label: "Settings", icon: "settings" },
  ],
};

export const ROLE_LABEL: Record<Role, string> = { customer: "Customer", security: "Security", admin: "Administrator" };

/** Role home pages match exactly; other items also match their sub-pages. */
export function isActive(pathname: string, href: string): boolean {
  if (href === "/customer" || href === "/security" || href === "/admin") return pathname === href;
  return pathname === href || pathname.startsWith(`${href}/`);
}
