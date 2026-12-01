// Small presentational pieces shared by the booking, credits and staff pages.
import Link from "next/link";
import type { ReactNode } from "react";
import type { CreditKind, ReservationStatus } from "@/generated/prisma/enums";
import { STATUS_LABEL } from "@/lib/booking/status";
import { formatRM } from "@/lib/money";
import { Wallet, type LucideIcon } from "lucide-react";
import { Badge, buttonClass, type BadgeTone, type ButtonSize, type ButtonVariant } from "./ui";

const STATUS_TONE: Record<ReservationStatus, BadgeTone> = {
  booked: "accent",
  checked_in: "success",
  completed: "neutral",
  cancelled: "neutral",
  no_show: "warning",
};

export function StatusBadge({ status }: { status: ReservationStatus }) {
  return (
    <Badge tone={STATUS_TONE[status]} dot>
      {STATUS_LABEL[status]}
    </Badge>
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

/** Signed amount: green for credit added, neutral for credit spent. */
export function Amount({ sen }: { sen: number }) {
  return (
    <span className={`font-mono font-medium tabular-nums ${sen > 0 ? "text-success" : "text-fg"}`}>
      {sen > 0 ? "+" : "−"}
      {formatRM(Math.abs(sen))}
    </span>
  );
}

export function BalanceTile({ balanceSen }: { balanceSen: number }) {
  return (
    <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-indigo-600 via-indigo-500 to-violet-500 p-5 text-white shadow-pop">
      <div className="pointer-events-none absolute -top-10 -right-10 size-40 rounded-full bg-surface/10" aria-hidden />
      <div className="pointer-events-none absolute -bottom-16 right-16 size-32 rounded-full bg-surface/10" aria-hidden />
      <div className="relative flex items-center gap-2 text-sm text-indigo-100">
        <Wallet className="size-4" aria-hidden />
        Credit balance
      </div>
      <p className="relative mt-2 text-3xl font-semibold tracking-tight tabular-nums sm:text-4xl">{formatRM(balanceSen)}</p>
    </div>
  );
}

export function LinkButton({
  href,
  children,
  tone = "primary",
  size = "md",
  icon: Icon,
}: {
  href: string;
  children: ReactNode;
  tone?: ButtonVariant;
  size?: ButtonSize;
  icon?: LucideIcon;
}) {
  return (
    <Link href={href} className={buttonClass(tone, size)}>
      {Icon ? <Icon className="size-4" aria-hidden /> : null}
      {children}
    </Link>
  );
}
