// Small presentational pieces shared by the booking, credits and staff pages.
import Link from "next/link";
import type { ReactNode } from "react";
import type { CreditKind, ReservationStatus } from "@/generated/prisma/enums";
import { STATUS_LABEL } from "@/lib/booking/status";
import { formatRM } from "@/lib/money";

const STATUS_STYLE: Record<ReservationStatus, string> = {
  booked: "bg-blue-100 text-blue-800",
  checked_in: "bg-green-100 text-green-800",
  completed: "bg-slate-100 text-slate-700",
  cancelled: "bg-slate-100 text-slate-500",
  no_show: "bg-amber-100 text-amber-800",
};

export function StatusBadge({ status }: { status: ReservationStatus }) {
  return (
    <span className={`inline-block rounded-full px-2 py-0.5 text-xs font-medium ${STATUS_STYLE[status]}`}>
      {STATUS_LABEL[status]}
    </span>
  );
}

export const CREDIT_KIND_LABEL: Record<CreditKind, string> = {
  topup: "Top-up",
  booking_charge: "Booking",
  cancellation_refund: "Cancellation refund",
  overstay_charge: "Overstay",
  compensation: "Compensation",
  compensation_expiry: "Compensation expired",
};

/** Signed amount: green for credit added, slate for credit spent. */
export function Amount({ sen }: { sen: number }) {
  return (
    <span className={`font-mono tabular-nums ${sen > 0 ? "text-green-700" : "text-slate-800"}`}>
      {sen > 0 ? "+" : "−"}
      {formatRM(Math.abs(sen))}
    </span>
  );
}

export function BalanceTile({ balanceSen }: { balanceSen: number }) {
  return (
    <div className="rounded-xl bg-blue-600 p-4 text-white">
      <p className="text-sm text-blue-100">Credit balance</p>
      <p className="text-3xl font-semibold tabular-nums">{formatRM(balanceSen)}</p>
    </div>
  );
}

export function LinkButton({ href, children, tone = "primary" }: { href: string; children: ReactNode; tone?: "primary" | "secondary" }) {
  const style =
    tone === "primary"
      ? "bg-blue-600 text-white hover:bg-blue-700"
      : "border border-slate-300 bg-white text-slate-800 hover:bg-slate-100";
  return (
    <Link href={href} className={`inline-block rounded-lg px-4 py-2.5 text-center font-medium ${style}`}>
      {children}
    </Link>
  );
}
