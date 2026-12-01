import type { CreditKind } from "@/generated/prisma/enums";

export type LedgerEntry = { id: number; amountSen: number; kind: CreditKind; expiresAt: Date | null };

type Lot = { remaining: number; expiresAt: number | null };

/** Soonest expiry first; credits that never expire last. Stable for equal expiry. */
function bySpendOrder(a: Lot, b: Lot): number {
  if (a.expiresAt === b.expiresAt) return 0;
  if (a.expiresAt === null) return 1;
  if (b.expiresAt === null) return -1;
  return a.expiresAt - b.expiresAt;
}

function consume(lots: Lot[], amount: number, filter: (lot: Lot) => boolean): void {
  let left = amount;
  for (const lot of [...lots].filter((l) => l.remaining > 0 && filter(l)).sort(bySpendOrder)) {
    if (left <= 0) break;
    const take = Math.min(lot.remaining, left);
    lot.remaining -= take;
    left -= take;
  }
}

/**
 * How much compensation credit has expired by `now` and is still unspent, so an expiry
 * entry should remove it. The ledger is replayed in id order: credit goes into lots,
 * spending takes from the soonest-expiring lot first (so compensation is used before
 * credits that never expire), and earlier expiry entries remove expired lots.
 */
export function expiredUnspent(entries: LedgerEntry[], now: Date): number {
  const lots: Lot[] = [];
  for (const e of [...entries].sort((a, b) => a.id - b.id)) {
    if (e.amountSen > 0) {
      lots.push({ remaining: e.amountSen, expiresAt: e.expiresAt ? e.expiresAt.getTime() : null });
    } else if (e.kind === "compensation_expiry") {
      consume(lots, -e.amountSen, (l) => l.expiresAt !== null);
    } else {
      consume(lots, -e.amountSen, () => true);
    }
  }
  const cutoff = now.getTime();
  const expired = lots.filter((l) => l.expiresAt !== null && l.expiresAt <= cutoff).reduce((sum, l) => sum + l.remaining, 0);
  const balance = entries.reduce((sum, e) => sum + e.amountSen, 0);
  return Math.max(0, Math.min(expired, balance));
}

/** Adds whole calendar months in UTC (a 31st rolls into the next month when the target is shorter). */
export function addMonths(date: Date, months: number): Date {
  const d = new Date(date.getTime());
  d.setUTCMonth(d.getUTCMonth() + months);
  return d;
}
