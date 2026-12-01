import Link from "next/link";

/** The SmartPark mark: a "P" tile and the wordmark. */
export function Logo({ href = "/", size = "md" }: { href?: string; size?: "md" | "lg" }) {
  const tile = size === "lg" ? "size-10 rounded-xl text-xl" : "size-8 rounded-lg text-base";
  return (
    <Link href={href} className="flex items-center gap-2.5 font-semibold tracking-tight text-fg">
      <span
        className={`grid place-items-center bg-gradient-to-br from-indigo-500 to-violet-500 font-bold text-white shadow-sm shadow-indigo-500/30 ${tile}`}
        aria-hidden
      >
        P
      </span>
      <span className={size === "lg" ? "text-xl" : "text-[17px]"}>
        Smart<span className="text-accent-text">Park</span>
      </span>
    </Link>
  );
}
