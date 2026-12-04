import { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";
import { getCardDefinition } from "@/lib/cards";
import { round2 } from "@/lib/rewards/types";
import { unusedCredits } from "./benefits";
import { loadCards } from "./data";

const INSTRUCTIONS = `zurp tracks the benefits on the user's premium credit cards: statement credits, memberships, and how much of each has been used. Every tool is read-only.

Used amounts come from card transactions synced through Plaid and matched to credits. A purchase from the last few days may not be counted yet, and a credit whose tracking is "manual" only changes when the user marks it used in zurp. Each card reports when its transactions last synced and the date its benefit terms were last verified against the issuer; say so when either is old.`;

const READ_ONLY = { readOnlyHint: true, openWorldHint: false };

const json = (data: unknown) => ({
  content: [{ type: "text" as const, text: JSON.stringify(data) }],
});
const fail = (text: string) => ({
  isError: true,
  content: [{ type: "text" as const, text }],
});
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
        "Full detail on one benefit: what it covers, step-by-step how to use it, links, restrictions, and its current status. Use when the user asks how to use or redeem a benefit, or is planning to use one.",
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

  return server;
}
