import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { CircleAlert, CircleCheck, Info, TriangleAlert } from "lucide-react";

/** Shared input look: used by Field and by the GET search forms. */
export const inputClass =
  "w-full rounded-xl border border-line-strong bg-surface px-3.5 py-2.5 text-base text-fg shadow-xs outline-none transition placeholder:text-subtle focus:border-accent focus:ring-4 focus:ring-accent/15 aria-invalid:border-danger sm:text-sm";
export const selectClass = `${inputClass} appearance-none bg-[url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='16' height='16' fill='none' stroke='%238390a6' stroke-width='2' viewBox='0 0 24 24'><path d='m6 9 6 6 6-6'/></svg>")] bg-[length:16px] bg-[right_0.75rem_center] bg-no-repeat pr-9`;
export const labelClass = "text-sm font-medium text-fg";

export function Field({
  label,
  name,
  errors,
  hint,
  ...input
}: { label: string; name: string; errors?: string[]; hint?: string } & ComponentProps<"input">) {
  const errorId = `${name}-error`;
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={name} className={labelClass}>
        {label}
      </label>
      <input
        id={name}
        name={name}
        aria-invalid={errors?.length ? true : undefined}
        aria-describedby={errors?.length ? errorId : undefined}
        className={inputClass}
        {...input}
      />
      {hint && !errors?.length ? <p className="text-xs text-subtle">{hint}</p> : null}
      {errors?.length ? (
        <p id={errorId} className="text-sm text-danger">
          {errors[0]}
        </p>
      ) : null}
    </div>
  );
}

export type ButtonVariant = "primary" | "secondary" | "ghost" | "danger";
export type ButtonSize = "sm" | "md";

const VARIANT: Record<ButtonVariant, string> = {
  primary: "bg-accent text-accent-fg shadow-sm shadow-accent/20 hover:bg-accent-hover",
  secondary: "border border-line-strong bg-surface text-fg shadow-xs hover:bg-surface-2",
  ghost: "text-muted hover:bg-surface-2 hover:text-fg",
  danger: "border border-danger/30 bg-surface text-danger hover:bg-danger-soft",
};
const SIZE: Record<ButtonSize, string> = {
  sm: "gap-1.5 rounded-lg px-3 py-1.5 text-sm",
  md: "gap-2 rounded-xl px-4 py-2.5 text-sm",
};

/** Class list for anything that should look like a button (buttons and links). */
export function buttonClass(variant: ButtonVariant = "primary", size: ButtonSize = "md") {
  return `inline-flex items-center justify-center font-semibold transition active:scale-[0.98] disabled:pointer-events-none disabled:opacity-60 ${VARIANT[variant]} ${SIZE[size]}`;
}

export function Button({
  className = "",
  variant = "primary",
  size = "md",
  icon: Icon,
  children,
  ...props
}: ComponentProps<"button"> & { variant?: ButtonVariant; size?: ButtonSize; icon?: LucideIcon }) {
  return (
    <button className={`${buttonClass(variant, size)} ${className}`} {...props}>
      {Icon ? <Icon className="size-4" aria-hidden /> : null}
      {children}
    </button>
  );
}

export type Tone = "error" | "success" | "warning" | "info";
const ALERT: Record<Tone, { cls: string; icon: LucideIcon }> = {
  error: { cls: "border-danger/25 bg-danger-soft text-danger", icon: CircleAlert },
  success: { cls: "border-success/25 bg-success-soft text-success", icon: CircleCheck },
  warning: { cls: "border-warning/25 bg-warning-soft text-warning", icon: TriangleAlert },
  info: { cls: "border-info/25 bg-info-soft text-info", icon: Info },
};

export function Alert({ tone = "error", children }: { tone?: Tone; children: ReactNode }) {
  const { cls, icon: Icon } = ALERT[tone];
  return (
    <div role={tone === "error" ? "alert" : "status"} className={`flex items-start gap-2.5 rounded-xl border px-3.5 py-3 text-sm ${cls}`}>
      <Icon className="mt-px size-4 shrink-0" aria-hidden />
      <div className="min-w-0 flex-1 [&_a]:font-semibold [&_a]:underline">{children}</div>
    </div>
  );
}

export function Card({
  title,
  description,
  action,
  icon: Icon,
  padding = "normal",
  className = "",
  children,
}: {
  title?: ReactNode;
  description?: ReactNode;
  action?: ReactNode;
  icon?: LucideIcon;
  padding?: "normal" | "none";
  className?: string;
  children: ReactNode;
}) {
  const header =
    title || action ? (
      <div className={`flex items-start justify-between gap-3 ${padding === "none" ? "px-5 pt-5 sm:px-6" : ""} mb-4`}>
        <div className="flex min-w-0 items-start gap-3">
          {Icon ? (
            <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-accent-soft text-accent-text">
              <Icon className="size-[18px]" aria-hidden />
            </span>
          ) : null}
          <div className="min-w-0">
            {title ? <h2 className="text-base font-semibold tracking-tight text-fg">{title}</h2> : null}
            {description ? <p className="mt-0.5 text-sm text-muted">{description}</p> : null}
          </div>
        </div>
        {action ? <div className="shrink-0">{action}</div> : null}
      </div>
    ) : null;
  return (
    <section
      className={`rounded-2xl border border-line bg-surface shadow-card ${padding === "none" ? "overflow-hidden" : "p-5 sm:p-6"} ${className}`}
    >
      {header}
      {children}
    </section>
  );
}

export function PageHeader({ title, subtitle, actions }: { title: ReactNode; subtitle?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        <h1 className="text-2xl font-semibold tracking-tight text-fg sm:text-[1.75rem]">{title}</h1>
        {subtitle ? <p className="mt-1 text-sm text-muted">{subtitle}</p> : null}
      </div>
      {actions ? <div className="flex flex-wrap gap-2">{actions}</div> : null}
    </div>
  );
}

export type BadgeTone = "neutral" | "accent" | "success" | "warning" | "danger" | "info";
const BADGE: Record<BadgeTone, string> = {
  neutral: "bg-surface-2 text-muted ring-line",
  accent: "bg-accent-soft text-accent-text ring-accent/20",
  success: "bg-success-soft text-success ring-success/20",
  warning: "bg-warning-soft text-warning ring-warning/20",
  danger: "bg-danger-soft text-danger ring-danger/20",
  info: "bg-info-soft text-info ring-info/20",
};

export function Badge({ tone = "neutral", dot = false, children }: { tone?: BadgeTone; dot?: boolean; children: ReactNode }) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium whitespace-nowrap ring-1 ring-inset ${BADGE[tone]}`}
    >
      {dot ? <span className="size-1.5 rounded-full bg-current" aria-hidden /> : null}
      {children}
    </span>
  );
}

const STAT_TONE: Record<BadgeTone, string> = {
  neutral: "bg-surface-2 text-muted",
  accent: "bg-accent-soft text-accent-text",
  success: "bg-success-soft text-success",
  warning: "bg-warning-soft text-warning",
  danger: "bg-danger-soft text-danger",
  info: "bg-info-soft text-info",
};

export function Stat({
  label,
  value,
  hint,
  icon: Icon,
  tone = "accent",
}: {
  label: ReactNode;
  value: ReactNode;
  hint?: ReactNode;
  icon?: LucideIcon;
  tone?: BadgeTone;
}) {
  return (
    <div className="rounded-2xl border border-line bg-surface p-4 shadow-card">
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm font-medium text-muted">{label}</p>
        {Icon ? (
          <span className={`grid size-8 place-items-center rounded-lg ${STAT_TONE[tone]}`}>
            <Icon className="size-4" aria-hidden />
          </span>
        ) : null}
      </div>
      <p className="mt-2 text-2xl font-semibold tracking-tight text-fg tabular-nums">{value}</p>
      {hint ? <p className="mt-0.5 text-xs text-subtle">{hint}</p> : null}
    </div>
  );
}

export function EmptyState({
  icon: Icon,
  title,
  children,
  action,
}: {
  icon?: LucideIcon;
  title: ReactNode;
  children?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center gap-2 rounded-xl border border-dashed border-line-strong px-6 py-10 text-center">
      {Icon ? (
        <span className="mb-1 grid size-11 place-items-center rounded-2xl bg-surface-2 text-subtle">
          <Icon className="size-5" aria-hidden />
        </span>
      ) : null}
      <p className="font-medium text-fg">{title}</p>
      {children ? <div className="max-w-sm text-sm text-muted">{children}</div> : null}
      {action ? <div className="mt-2">{action}</div> : null}
    </div>
  );
}

/** Horizontally scrolling table with a tinted header row. */
export function Table({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    <div className="-mx-5 overflow-x-auto sm:-mx-6">
      <table className={`w-full border-collapse text-left text-sm ${className}`}>{children}</table>
    </div>
  );
}

export function THead({ children }: { children: ReactNode }) {
  return (
    <thead className="border-y border-line bg-surface-2/70 text-xs font-medium tracking-wide text-muted uppercase">{children}</thead>
  );
}

export function TBody({ children }: { children: ReactNode }) {
  return <tbody className="divide-y divide-line [&>tr]:transition-colors [&>tr:hover]:bg-surface-2/50">{children}</tbody>;
}

export function Th({ children, className = "", ...props }: ComponentProps<"th">) {
  return (
    <th className={`px-3 py-2.5 font-medium whitespace-nowrap first:pl-5 last:pr-5 sm:first:pl-6 sm:last:pr-6 ${className}`} {...props}>
      {children}
    </th>
  );
}

export function Td({ children, className = "", ...props }: ComponentProps<"td">) {
  return (
    <td className={`px-3 py-3 align-top text-fg first:pl-5 last:pr-5 sm:first:pl-6 sm:last:pr-6 ${className}`} {...props}>
      {children}
    </td>
  );
}

export function PageSkeleton() {
  return (
    <div className="mx-auto w-full max-w-5xl p-4 sm:p-8 lg:pl-72">
      <div className="h-8 w-48 animate-pulse rounded-lg bg-surface-2" />
      <div className="mt-2 h-4 w-72 animate-pulse rounded bg-surface-2" />
      <div className="mt-8 grid gap-4 sm:grid-cols-3">
        {[0, 1, 2].map((i) => (
          <div key={i} className="h-24 animate-pulse rounded-2xl bg-surface-2" />
        ))}
      </div>
      <div className="mt-4 h-56 animate-pulse rounded-2xl bg-surface-2" />
    </div>
  );
}

export function TextLink({ className = "", ...props }: ComponentProps<typeof Link>) {
  return <Link className={`font-medium text-accent-text underline-offset-4 hover:underline ${className}`} {...props} />;
}

/** A number plate, styled like the real thing. */
export function Plate({ children }: { children: ReactNode }) {
  return (
    <span className="inline-block rounded-md border border-fg/70 bg-surface px-1.5 font-mono text-[0.85em] font-semibold tracking-wider text-fg">
      {children}
    </span>
  );
}

/** "← Back to …" link for a page subtitle. */
export function BackLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link href={href} className="inline-flex items-center gap-1 font-medium text-accent-text hover:underline">
      <span aria-hidden>←</span> {children}
    </Link>
  );
}
