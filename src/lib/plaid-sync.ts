import { plaidClient } from "@/lib/plaid";
import { decrypt } from "@/lib/encryption";
import { db } from "@/db";
import * as schema from "@/db/schema";
import { eq, and, or, lt, isNull, inArray } from "drizzle-orm";
import { processTransactionsForConnection } from "@/lib/engine/orchestrator";
import { keptAccountIds, pickCardAccount } from "@/lib/plaid-accounts";
import type { RemovedTransaction, Transaction } from "plaid";

export interface SyncResult {
  added: number;
  modified: number;
  removed: number;
}

const SYNC_LOCK_TTL_MS = 5 * 60 * 1000; // 5 minutes

/**
 * Shared sync logic used by the manual sync API route and webhook handler.
 * Uses transactionsSync (cursor-based) to fetch new/modified/removed transactions.
 *
 * History depth is controlled by `days_requested: 365` set during Link token
 * creation. Plaid signals data readiness via INITIAL_UPDATE (30 days) and
 * HISTORICAL_UPDATE (full history) webhooks. transactionsSync gracefully
 * returns empty results if called before data is ready (no PRODUCT_NOT_READY).
 *
 * An Item covers every account the user shared at the bank. Only the
 * card account's transactions are stored (see plaid-accounts.ts); the
 * cursor still tracks the whole Item, so existing cursors stay valid.
 *
 * Uses a DB-level sync lock (syncLockedUntil) to prevent concurrent syncs
 * for the same connection. The lock has a 5-minute TTL to prevent deadlocks.
 */
export async function triggerSync(connectionId: string): Promise<SyncResult> {
  const connection = await db.query.plaidConnections.findFirst({
    where: eq(schema.plaidConnections.id, connectionId),
  });

  if (!connection) {
    throw new Error(`Connection not found: ${connectionId}`);
  }

  if (connection.status === "disconnected") {
    throw new Error(`Connection is disconnected: ${connectionId}`);
  }

  // Acquire sync lock (atomic UPDATE with WHERE to prevent races)
  const lockExpiry = new Date(Date.now() + SYNC_LOCK_TTL_MS);
  const lockResult = await db
    .update(schema.plaidConnections)
    .set({ syncLockedUntil: lockExpiry })
    .where(
      and(
        eq(schema.plaidConnections.id, connectionId),
        or(
          isNull(schema.plaidConnections.syncLockedUntil),
          lt(schema.plaidConnections.syncLockedUntil, new Date())
        )
      )
    );

  // If no rows were updated, another sync is in progress
  if (lockResult.rowCount === 0) {
    console.log(`Sync already in progress for connection ${connectionId}, skipping`);
    return { added: 0, modified: 0, removed: 0 };
  }

  const accessToken = decrypt(connection.plaidAccessToken);

  try {
    // Paginated sync
    let cursor = connection.lastSyncCursor || undefined;
    let hasMore = true;
    let added: Transaction[] = [];
    let modified: Transaction[] = [];
    let removed: RemovedTransaction[] = [];

    while (hasMore) {
      const response = await plaidClient.transactionsSync({
        access_token: accessToken,
        cursor,
      });

      added = added.concat(response.data.added);
      modified = modified.concat(response.data.modified);
      removed = removed.concat(response.data.removed);
      hasMore = response.data.has_more;
      cursor = response.data.next_cursor;
    }

    // Keep only the card account. Older links stored the first account the
    // user selected, of any type, so re-derive it from the Item each sync.
    const { accounts } = (await plaidClient.accountsGet({ access_token: accessToken })).data;
    const cardAccount = pickCardAccount(accounts, connection.accountId);
    const kept = keptAccountIds(accounts, connection.accountId);
    if (cardAccount && cardAccount.account_id !== connection.accountId) {
      await db
        .update(schema.plaidConnections)
        .set({ accountId: cardAccount.account_id, accountMask: cardAccount.mask })
        .where(eq(schema.plaidConnections.id, connection.id));
    }
    const fetched = added.length;
    added = added.filter((tx) => kept.has(tx.account_id));
    modified = modified.filter((tx) => kept.has(tx.account_id));

    console.log(
      `[sync] connection=${connectionId} | mode=${connection.lastSyncCursor ? "incremental" : "initial"} | card accounts=${kept.size}${cardAccount ? "" : " (card not identified)"} | added=${added.length} of ${fetched} modified=${modified.length} removed=${removed.length}`
    );

    // Upsert added transactions (batch insert)
    if (added.length > 0) {
      const dates = added.map((tx) => tx.date).sort();
      const pendingCount = added.filter((tx) => tx.pending).length;
      console.log(
        `[sync] date range: ${dates[0]} → ${dates[dates.length - 1]} | pending: ${pendingCount}/${added.length}`
      );
      for (const tx of added.slice(0, 10)) {
        console.log(
          `  ${tx.date} | $${tx.amount.toFixed(2)} | ${tx.merchant_name || tx.name} | ${tx.personal_finance_category?.primary ?? "–"} / ${tx.personal_finance_category?.detailed ?? "–"}`
        );
      }
      if (added.length > 10) console.log(`  ... and ${added.length - 10} more`);

      await db
        .insert(schema.transactions)
        .values(
          added.map((tx) => ({
            id: tx.transaction_id,
            plaidConnectionId: connection.id,
            accountId: tx.account_id,
            userId: connection.userId,
            date: new Date(tx.date),
            datetime: tx.authorized_datetime
              ? new Date(tx.authorized_datetime)
              : tx.datetime
                ? new Date(tx.datetime)
                : null,
            merchantName: tx.merchant_name || tx.name,
            merchantNameRaw: tx.name,
            merchantEntityId: tx.merchant_entity_id || null,
            amount: tx.amount,
            plaidCategoryPrimary:
              tx.personal_finance_category?.primary || null,
            plaidCategoryDetailed:
              tx.personal_finance_category?.detailed || null,
            plaidCategoryConfidence:
              tx.personal_finance_category?.confidence_level || null,
            paymentChannel: tx.payment_channel || null,
            pending: tx.pending,
            matchedStatus: "unmatched",
          }))
        )
        .onConflictDoNothing();
    }

    // Update modified transactions sequentially to avoid parallel HTTP
    // request storm on Neon's HTTP driver (each row has different values)
    for (const tx of modified) {
      await db
        .update(schema.transactions)
        .set({
          date: new Date(tx.date),
          datetime: tx.authorized_datetime
            ? new Date(tx.authorized_datetime)
            : tx.datetime
              ? new Date(tx.datetime)
              : null,
          merchantName: tx.merchant_name || tx.name,
          merchantNameRaw: tx.name,
          merchantEntityId: tx.merchant_entity_id || null,
          amount: tx.amount,
          plaidCategoryPrimary:
            tx.personal_finance_category?.primary || null,
          plaidCategoryDetailed:
            tx.personal_finance_category?.detailed || null,
          plaidCategoryConfidence:
            tx.personal_finance_category?.confidence_level || null,
          paymentChannel: tx.payment_channel || null,
          pending: tx.pending,
        })
        .where(eq(schema.transactions.id, tx.transaction_id));
    }

    // Remove deleted transactions (batch delete)
    const removedIds = removed
      .map((tx) => tx.transaction_id)
      .filter((id): id is string => !!id);
    if (removedIds.length > 0) {
      await db
        .delete(schema.transactions)
        .where(inArray(schema.transactions.id, removedIds));
    }

    // Update sync cursor, timestamp, and promote syncStatus on first sync
    const syncUpdate: Record<string, unknown> = {
      lastSyncCursor: cursor,
      lastSyncedAt: new Date(),
    };
    if (connection.syncStatus === "pending" && added.length > 0) {
      syncUpdate.syncStatus = "initial";
    }
    await db
      .update(schema.plaidConnections)
      .set(syncUpdate)
      .where(eq(schema.plaidConnections.id, connection.id));

    // Run matching engine
    await processTransactionsForConnection(connection.id);

    return {
      added: added.length,
      modified: modified.length,
      removed: removed.length,
    };
  } finally {
    // Release sync lock (clear the timestamp)
    await db
      .update(schema.plaidConnections)
      .set({ syncLockedUntil: null })
      .where(eq(schema.plaidConnections.id, connectionId));
  }
}
