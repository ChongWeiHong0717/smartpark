import "server-only";
import type { CreditKind, Prisma } from "@/generated/prisma/client";
import { expiredUnspent } from "@/lib/credits/expiry";
import { db } from "@/lib/db";
import { formatRM, parseRMToSen } from "@/lib/money";
import { fail, ok, type ServiceResult } from "@/lib/result";
import { assertRole, type Actor } from "@/lib/roles";
import { getSettings } from "@/services/settings";

type Tx = Prisma.TransactionClient;

export type CreditEntryDTO = {
  id: number;
  amountSen: number;
  kind: CreditKind;
  note: string;
  reservationId: number | null;
  createdAt: Date;
};

/**
 * Locks the user's row until the transaction ends. Every change to a user's
 * credits takes this lock first, so two spends can never use the same credit.
 */
export async function lockUser(tx: Tx, userId: number): Promise<boolean> {
  const rows = await tx.$queryRaw<{ id: number }[]>`SELECT id FROM User WHERE id = ${userId} FOR UPDATE`;
  return rows.length === 1;
}

/**
 * Balance in sen: the sum of the user's ledger entries. Top-ups and refunds never
 * expire; unspent compensation credit is removed by a `compensation_expiry` entry
 * written by the timed rules (expireCompensation), so the sum stays correct.
 */
export async function balanceOf(userId: number, client: Tx | typeof db = db): Promise<number> {
  const { _sum } = await client.creditEntry.aggregate({ where: { userId }, _sum: { amountSen: true } });
  return _sum.amountSen ?? 0;
}

/** Appends one ledger entry. The caller holds the user lock. */
export async function addEntry(
  tx: Tx,
  entry: {
    userId: number;
    amountSen: number;
    kind: CreditKind;
    note: string;
    reservationId?: number;
    createdById?: number;
    expiresAt?: Date;
  },
) {
  if (!Number.isInteger(entry.amountSen) || entry.amountSen === 0) throw new Error("Credit entries need a non-zero whole amount.");
  if (entry.expiresAt && entry.kind !== "compensation") throw new Error("Only compensation credit expires.");
  return tx.creditEntry.create({
    data: { ...entry, reservationId: entry.reservationId ?? null, expiresAt: entry.expiresAt ?? null },
  });
}

/**
 * Timed rule: writes one `compensation_expiry` entry per customer whose compensation credit
 * has passed its expiry unspent. Re-checked under the user lock, so reruns write nothing.
 * Returns the number of customers whose credit expired.
 */
export async function expireCompensation(now: Date): Promise<number> {
  const users = await db.creditEntry.findMany({
    where: { kind: "compensation", expiresAt: { lte: now } },
    distinct: ["userId"],
    select: { userId: true },
    orderBy: { userId: "asc" },
  });
  let count = 0;
  for (const { userId } of users) {
    const expired = await db.$transaction(async (tx) => {
      await lockUser(tx, userId);
      const entries = await tx.creditEntry.findMany({
        where: { userId },
        select: { id: true, amountSen: true, kind: true, expiresAt: true },
      });
      const amount = expiredUnspent(entries, now);
      if (amount > 0) {
        await addEntry(tx, { userId, amountSen: -amount, kind: "compensation_expiry", note: "Unspent compensation credit expired" });
      }
      return amount;
    }, { isolationLevel: "ReadCommitted" });
    if (expired > 0) count += 1;
  }
  return count;
}

export async function getMyBalance(actor: Actor): Promise<number> {
  assertRole(actor, "customer");
  return balanceOf(actor.id);
}

export async function listMyEntries(actor: Actor, take = 100): Promise<CreditEntryDTO[]> {
  assertRole(actor, "customer");
  return db.creditEntry.findMany({
    where: { userId: actor.id },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take,
    select: { id: true, amountSen: true, kind: true, note: true, reservationId: true, createdAt: true },
  });
}

/** Simulated top-up: the "payment" always succeeds and the amount is added as credits. */
export async function topUp(actor: Actor, amountInput: unknown): Promise<ServiceResult<{ amountSen: number; balanceSen: number }>> {
  assertRole(actor, "customer");
  const amountSen = typeof amountInput === "string" ? parseRMToSen(amountInput) : null;
  if (amountSen === null) return fail("Enter an amount in ringgit, e.g. 20 or 20.50.", "amount");
  const settings = await getSettings();
  if (amountSen < settings.topUpMinSen || amountSen > settings.topUpMaxSen) {
    return fail(`Top up between ${formatRM(settings.topUpMinSen)} and ${formatRM(settings.topUpMaxSen)}.`, "amount");
  }

  const balanceSen = await db.$transaction(async (tx) => {
    await lockUser(tx, actor.id);
    await addEntry(tx, { userId: actor.id, amountSen, kind: "topup", note: "Top-up (simulated payment)", createdById: actor.id });
    return balanceOf(actor.id, tx);
  }, { isolationLevel: "ReadCommitted" });
  return ok({ amountSen, balanceSen });
}

export type LedgerRow = CreditEntryDTO & { user: { id: number; name: string; email: string } };

/** Admin view of the whole ledger, newest first. */
export async function listLedger(actor: Actor, take = 200): Promise<LedgerRow[]> {
  assertRole(actor, "admin");
  return db.creditEntry.findMany({
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take,
    select: {
      id: true,
      amountSen: true,
      kind: true,
      note: true,
      reservationId: true,
      createdAt: true,
      user: { select: { id: true, name: true, email: true } },
    },
  });
}
