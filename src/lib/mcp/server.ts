import { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";
import { getCardDefinition } from "@/lib/cards";
import { round2 } from "@/lib/rewards/types";
import { CATEGORY_LABELS } from "@/lib/spending/categories";
import type { SpendingCategory } from "@/lib/spending/types";
import { unusedCredits } from "./benefits";
import { loadCards, loadTransactions } from "./data";
import { filterTransactions, summarizeSpending } from "./spending";

const INSTRUCTIONS = `zurp tracks the benefits on the user's premium credit cards: statement credits, memberships, and how much of each has been used. Every tool is read-only.

Used amounts come from card transactions synced through Plaid and matched to credits. A purchase from the last few days may not be counted yet, and a credit whose tracking is "manual" only changes when the user marks it used in zurp. Each card reports when its transactions last synced and the date its benefit terms were last verified against the issuer; say so when either is old. A card whose transactions.connection is "not_linked" was added by hand: it has no transactions, and its used amounts are only what the user marked in zurp.

Transactions are posted purchases only: pending ones, card payments, transfers and annual fees are left out. They come from every account under the linked bank login, so they can include purchases made on another account at that bank. Amounts are positive for purchases and negative for refunds and statement credits.`;

const READ_ONLY = { readOnlyHint: true, openWorldHint: false };

const json = (data: unknown) => ({
  content: [{ type: "text" as const, text: JSON.stringify(data) }],
});
const fail = (text: string) => ({
  isError: true,
  content: [{ type: "text" as const, text }],
});
const DAY_MS = 24 * 60 * 60 * 1000;
const CATEGORIES = Object.keys(CATEGORY_LABELS) as [SpendingCategory, ...SpendingCategory[]];

const RANGE_INPUT = {
  card_id: z.string().optional().describe("Limit to one card (id from list_cards). Omit for all cards."),
  start_date: z.iso.date().optional().describe("First day, YYYY-MM-DD."),
  end_date: z.iso.date().optional().describe("Last day, YYYY-MM-DD. Defaults to today."),
};

/** Inclusive YYYY-MM-DD bounds, defaulting to the `defaultDays` ending today. */
function dateRange(startDate: string | undefined, endDate: string | undefined, defaultDays: number) {
  const end = endDate ?? new Date().toISOString().slice(0, 10);
  const start =
    startDate ?? new Date(Date.parse(end) - (defaultDays - 1) * DAY_MS).toISOString().slice(0, 10);
  return { start, end, query: { start: new Date(start), end: new Date(Date.parse(end) + DAY_MS) } };
}

const sumRemaining = (rows: { remaining: number | null }[]) =>
  round2(rows.reduce((s, r) => s + (r.remaining ?? 0), 0));

/** The MCP server for one authenticated user. Built fresh per request. */
export function buildServer(userId: string): McpServer {
  const server = new McpServer({ name: "zurp", version: "1.0.0" }, { instructions: INSTRUCTIONS });

  server.registerTool(
    "list_cards",
    {
      title: "List cards",
      description:
        "The credit cards the user tracks in zurp: annual fee, card year, how fresh the transaction data is, and the dollars of credit still unused in the running periods. Call this first to get card ids.",
      annotations: READ_ONLY,
    },
    async () => {
      const cards = await loadCards(userId);
      return json({
        cards: cards.map(({ benefits, ...card }) => ({
          ...card,
          benefitCount: benefits.length,
          unusedCredits: sumRemaining(unusedCredits(benefits)),
        })),
      });
    }
  );

  server.registerTool(
    "list_benefits",
    {
      title: "List benefits",
      description:
        "Every benefit on the user's cards with its status in the running period: value, dollars used and remaining, the deadline to use what remains, and whether enrollment is needed. Use the filters to answer \"what haven't I used?\" or \"what expires soon?\". Call get_benefit for how to use one.",
      inputSchema: z.object({
        card_id: z.string().optional().describe("Limit to one card (id from list_cards). Omit for all cards."),
        unused_only: z
          .boolean()
          .optional()
          .describe(
            "Only credits with money left in the running period, soonest deadline first. Leaves out memberships and benefits the user marked not for them."
          ),
        expiring_within_days: z
          .number()
          .int()
          .min(0)
          .optional()
          .describe("Only unused credits whose deadline is within this many days. Implies unused_only."),
      }),
      annotations: READ_ONLY,
    },
    async ({ card_id, unused_only, expiring_within_days }) => {
      const all = await loadCards(userId);
      const cards = card_id ? all.filter((c) => c.id === card_id) : all;
      if (card_id && cards.length === 0) {
        return fail("No card with that id. Call list_cards for valid ids.");
      }
      const filtered = unused_only || expiring_within_days !== undefined;
      return json({
        today: new Date().toISOString().slice(0, 10),
        cards: cards.map((c) => {
          const benefits = filtered ? unusedCredits(c.benefits, expiring_within_days) : c.benefits;
          return {
            id: c.id,
            name: c.name,
            unusedCredits: sumRemaining(unusedCredits(benefits)),
            benefits,
          };
        }),
      });
    }
  );

  server.registerTool(
    "get_benefit",
    {
      title: "Get benefit",
      description:
        "Full detail on one benefit: what it covers, the conditions to know (enrollment, exclusions, deadlines), step-by-step how to use it, the caps in its fine print, links, and its current status. Use when the user asks how to use or redeem a benefit, or is planning a purchase or trip it could cover.",
      inputSchema: z.object({
        benefit_id: z.string().describe("Benefit id from list_benefits."),
      }),
      annotations: READ_ONLY,
    },
    async ({ benefit_id }) => {
      for (const card of await loadCards(userId)) {
        const def = getCardDefinition(card.cardType)?.benefits.find((b) => b.id === benefit_id);
        if (!def) continue;
        return json({
          card: { id: card.id, name: card.name, termsVerified: card.termsVerified },
          // Null when the benefit's period is not running or it was discontinued.
          status: card.benefits.find((b) => b.id === benefit_id) ?? null,
          name: def.name,
          description: def.details?.description ?? def.description,
          needToKnow: def.details?.needToKnow ?? [],
          finePrint: def.details?.finePrint ?? null,
          howToUse: def.details?.howToUse ?? [],
          links: def.details?.links ?? [],
          notes: def.notes,
          benefitEnds: def.sunsetDate,
          source: def.sourceUrl,
        });
      }
      return fail("No benefit with that id on the user's cards. Call list_benefits for valid ids.");
    }
  );

  server.registerTool(
    "list_transactions",
    {
      title: "List transactions",
      description:
        "Posted purchases, newest first, each with its spending category and any card credit it was counted toward. Use to check whether a purchase counted toward a credit, to find purchases at a merchant, or to see what the user bought in a period. Defaults to the last 30 days.",
      inputSchema: z.object({
        ...RANGE_INPUT,
        merchant: z.string().optional().describe("Case-insensitive part of the merchant name, e.g. \"uber\"."),
        category: z.enum(CATEGORIES).optional().describe("Only this spending category."),
        credit_only: z.boolean().optional().describe("Only purchases that counted toward a card credit."),
        limit: z.number().int().min(1).max(200).optional().describe("Most rows to return. Default 50."),
      }),
      annotations: READ_ONLY,
    },
    async ({ card_id, start_date, end_date, merchant, category, credit_only, limit }) => {
      const range = dateRange(start_date, end_date, 30);
      if (range.start > range.end) return fail("start_date is after end_date.");
      const all = await loadTransactions(userId, range.query, card_id);
      if (!all) return fail("No card with that id. Call list_cards for valid ids.");
      const matching = filterTransactions(all, { merchant, category, creditOnly: credit_only });
      const transactions = matching.slice(0, limit ?? 50);
      return json({
        range: { start: range.start, end: range.end },
        matching: matching.length,
        returned: transactions.length,
        transactions,
      });
    }
  );

  server.registerTool(
    "get_spending_summary",
    {
      title: "Get spending summary",
      description:
        "Spending totals for a period: overall, by category with the top merchants in each, and by month. Use to see where the user's money goes, for example to judge which credits fit their habits. Defaults to the last 90 days.",
      inputSchema: z.object(RANGE_INPUT),
      annotations: READ_ONLY,
    },
    async ({ card_id, start_date, end_date }) => {
      const range = dateRange(start_date, end_date, 90);
      if (range.start > range.end) return fail("start_date is after end_date.");
      const txs = await loadTransactions(userId, range.query, card_id);
      if (!txs) return fail("No card with that id. Call list_cards for valid ids.");
      return json({ range: { start: range.start, end: range.end }, ...summarizeSpending(txs) });
    }
  );

  return server;
}
