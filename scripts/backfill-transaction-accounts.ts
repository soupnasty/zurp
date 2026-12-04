/**
 * One-time cleanup for transactions synced before the card-account filter
 * (see src/lib/plaid-accounts.ts). Until then a sync stored every account
 * in the Item: checking, savings, other cards.
 *
 * For each connection it re-reads the Item's full history from Plaid to
 * learn which account each stored transaction belongs to, then:
 *   - tags the card account's rows with account_id
 *   - deletes rows that belong to any other account
 *   - corrects the connection's stored card account
 *   - reprocesses the card's credit matching
 * Rows Plaid no longer returns are left alone. Connections Plaid rejects
 * (login required, removed) are skipped. Sync cursors are not touched.
 *
 * Items with no credit card at all are skipped too, unless
 * --remove-cardless is passed: then the Item is removed at Plaid and the
 * connection deleted (cascading to its transactions and card profile),
 * the same steps as Unlink in Settings. zurp cannot track a card there.
 *
 * Dry run (default) only reads and reports:
 *   npx tsx --conditions=react-server scripts/backfill-transaction-accounts.ts
 * Apply, optionally to one connection:
 *   npx tsx --conditions=react-server scripts/backfill-transaction-accounts.ts --apply [--remove-cardless] [--connection <id>]
 */
import { config } from "dotenv";
config({ path: ".env.local", quiet: true });

const APPLY = process.argv.includes("--apply");
const REMOVE_CARDLESS = process.argv.includes("--remove-cardless");
const ONLY = process.argv.includes("--connection")
  ? process.argv[process.argv.indexOf("--connection") + 1]
  : null;
const CHUNK = 500;

async function main() {
  // Imported after dotenv so the DB and Plaid clients see the env.
  const { db } = await import("../src/db");
  const schema = await import("../src/db/schema");
  const { and, eq, inArray, ne } = await import("drizzle-orm");
  const { plaidClient } = await import("../src/lib/plaid");
  const { decrypt } = await import("../src/lib/encryption");
  const { creditCardAccounts, keptAccountIds, pickCardAccount } = await import("../src/lib/plaid-accounts");
  const { reprocessAllTransactions } = await import("../src/lib/engine/orchestrator");

  const connections = await db.query.plaidConnections.findMany({
    where: ONLY
      ? eq(schema.plaidConnections.id, ONLY)
      : ne(schema.plaidConnections.status, "disconnected"),
  });
  console.log(`${APPLY ? "APPLY" : "DRY RUN"}: ${connections.length} connection(s)\n`);

  const totals = { fixed: 0, skipped: 0, keep: 0, remove: 0, unknown: 0, cardCorrected: 0, unlinked: 0, unlinkedRows: 0 };

  for (const conn of connections) {
    const label = `${conn.id.slice(0, 8)} ${conn.status.padEnd(12)}`;
    try {
      const accessToken = decrypt(conn.plaidAccessToken);
      const { accounts } = (await plaidClient.accountsGet({ access_token: accessToken })).data;
      const cards = creditCardAccounts(accounts);
      const picked = pickCardAccount(accounts, conn.accountId);
      const kept = keptAccountIds(accounts, conn.accountId);
      const rows = await db
        .select({ id: schema.transactions.id })
        .from(schema.transactions)
        .where(eq(schema.transactions.plaidConnectionId, conn.id));

      if (cards.length === 0) {
        const types = accounts.map((a) => a.subtype).sort().join(", ");
        console.log(
          `${label} NO CREDIT CARD (${conn.institutionName}: ${types}) | rows=${rows.length} | ${
            REMOVE_CARDLESS ? (APPLY ? "unlinked" : "would unlink") : "skipped"
          }`
        );
        if (!REMOVE_CARDLESS) {
          totals.skipped++;
          continue;
        }
        totals.unlinked++;
        totals.unlinkedRows += rows.length;
        if (APPLY) {
          await plaidClient.itemRemove({ access_token: accessToken });
          await db.delete(schema.plaidConnections).where(eq(schema.plaidConnections.id, conn.id));
        }
        continue;
      }

      // Full history, without saving the cursor.
      const accountOf = new Map<string, string>();
      let cursor: string | undefined;
      let hasMore = true;
      while (hasMore) {
        const { data } = await plaidClient.transactionsSync({ access_token: accessToken, cursor });
        for (const tx of [...data.added, ...data.modified]) accountOf.set(tx.transaction_id, tx.account_id);
        for (const tx of data.removed) accountOf.delete(tx.transaction_id);
        hasMore = data.has_more;
        cursor = data.next_cursor;
      }

      const keep = new Map<string, string[]>();
      const remove: string[] = [];
      let unknown = 0;
      for (const { id } of rows) {
        const accountId = accountOf.get(id);
        if (!accountId) unknown++;
        else if (kept.has(accountId)) keep.set(accountId, [...(keep.get(accountId) ?? []), id]);
        else remove.push(id);
      }
      const keepCount = [...keep.values()].reduce((n, ids) => n + ids.length, 0);

      const card = !picked
        ? `ambiguous (${cards.length} cards, stored account is not one)`
        : picked.account_id === conn.accountId
          ? cards.length > 1 ? `stored card ok (1 of ${cards.length})` : "stored card ok"
          : "stored account was not the card -> corrected";
      console.log(
        `${label} accounts=${accounts.length} cards=${cards.length} | ${card} | rows=${rows.length} keep=${keepCount} remove=${remove.length} unknown=${unknown}`
      );

      totals.fixed++;
      totals.keep += keepCount;
      totals.remove += remove.length;
      totals.unknown += unknown;
      if (picked && picked.account_id !== conn.accountId) totals.cardCorrected++;
      if (!APPLY) continue;

      if (picked && picked.account_id !== conn.accountId) {
        await db
          .update(schema.plaidConnections)
          .set({ accountId: picked.account_id, accountMask: picked.mask })
          .where(eq(schema.plaidConnections.id, conn.id));
      }
      for (const [accountId, ids] of keep) {
        for (let i = 0; i < ids.length; i += CHUNK) {
          await db
            .update(schema.transactions)
            .set({ accountId })
            .where(inArray(schema.transactions.id, ids.slice(i, i + CHUNK)));
        }
      }
      for (let i = 0; i < remove.length; i += CHUNK) {
        await db.delete(schema.transactions).where(inArray(schema.transactions.id, remove.slice(i, i + CHUNK)));
      }
      if (remove.length > 0) {
        const profile = await db.query.cardProfiles.findFirst({
          where: and(eq(schema.cardProfiles.plaidConnectionId, conn.id), eq(schema.cardProfiles.isActive, true)),
        });
        if (profile) await reprocessAllTransactions(profile.id);
      }
    } catch (err) {
      const e = err as { response?: { data?: { error_code?: string } }; message?: string };
      totals.skipped++;
      console.log(`${label} SKIPPED: ${e.response?.data?.error_code ?? e.message}`);
    }
  }

  console.log(
    `\n${APPLY ? "Applied" : "Would apply"} to ${totals.fixed} connection(s); skipped ${totals.skipped}.` +
      ` Rows kept ${totals.keep}, removed ${totals.remove}, left unknown ${totals.unknown}.` +
      ` Stored card account corrected on ${totals.cardCorrected}.` +
      (REMOVE_CARDLESS
        ? ` ${APPLY ? "Unlinked" : "Would unlink"} ${totals.unlinked} connection(s) with no credit card (${totals.unlinkedRows} rows).`
        : "")
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
