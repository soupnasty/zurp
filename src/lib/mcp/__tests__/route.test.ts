import { describe, it, expect, vi, beforeEach } from "vitest";
import type { CardBenefits } from "../data";

const verifyApiToken = vi.fn<(token: string) => Promise<string | null>>();
const loadCards = vi.fn<(userId: string) => Promise<CardBenefits[]>>();
vi.mock("@/lib/mcp/tokens", () => ({ verifyApiToken }));
vi.mock("@/lib/mcp/data", () => ({ loadCards }));

const { POST } = await import("@/app/api/mcp/route");

const CARD: CardBenefits = {
  id: "profile-1",
  cardType: "amex_platinum",
  name: "Platinum Card",
  issuer: "amex",
  annualFee: 895,
  lastFour: "1001",
  cardYear: { start: "2026-03-01", end: "2027-02-28", estimated: false },
  transactions: { connection: "active", lastSynced: "2026-12-04T10:00:00.000Z" },
  termsVerified: "2026-12-03",
  benefits: [
    {
      id: "plat_uber_cash",
      name: "Uber Cash",
      group: null,
      category: "transport",
      kind: "credit",
      value: 15,
      per: "month",
      state: "unused",
      used: 0,
      remaining: 15,
      deadline: "2026-12-31",
      daysLeft: 28,
      enrollment: "not_needed",
      tracking: "automatic",
      notForMe: false,
      benefitEnds: null,
      description: "",
    },
  ],
};

/** One JSON-RPC call; the reply is plain JSON or a single SSE event. */
async function rpc(method: string, params: unknown = {}, token: string | null = "zurp_good") {
  const res = await POST(
    new Request("http://localhost/api/mcp", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        accept: "application/json, text/event-stream",
        ...(token ? { authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
    })
  );
  const text = await res.text();
  const data = /^data: (.*)$/m.exec(text)?.[1] ?? text;
  return { status: res.status, body: data ? JSON.parse(data) : null };
}

const toolJson = (body: { result: { content: { text: string }[] } }) =>
  JSON.parse(body.result.content[0].text);

beforeEach(() => {
  verifyApiToken.mockReset().mockImplementation(async (t) => (t === "zurp_good" ? "user-1" : null));
  loadCards.mockReset().mockResolvedValue([CARD]);
});

describe("POST /api/mcp", () => {
  it("rejects a missing or unknown token without touching user data", async () => {
    expect((await rpc("tools/list", {}, null)).status).toBe(401);
    expect((await rpc("tools/list", {}, "zurp_bad")).status).toBe(401);
    expect(loadCards).not.toHaveBeenCalled();
  });

  it("answers the initialize handshake", async () => {
    const { status, body } = await rpc("initialize", {
      protocolVersion: "2025-06-18",
      capabilities: {},
      clientInfo: { name: "test", version: "0" },
    });
    expect(status).toBe(200);
    expect(body.result.serverInfo.name).toBe("zurp");
    expect(body.result.instructions).toContain("read-only");
  });

  it("lists the three read-only tools", async () => {
    const { status, body } = await rpc("tools/list");
    expect(status).toBe(200);
    const tools = body.result.tools as { name: string; annotations: { readOnlyHint: boolean } }[];
    expect(tools.map((t) => t.name).sort()).toEqual(["get_benefit", "list_benefits", "list_cards"]);
    expect(tools.every((t) => t.annotations.readOnlyHint)).toBe(true);
  });

  it("loads data for the token's user only", async () => {
    const { body } = await rpc("tools/call", { name: "list_cards", arguments: {} });
    expect(loadCards).toHaveBeenCalledWith("user-1");
    expect(toolJson(body).cards[0]).toMatchObject({
      id: "profile-1",
      name: "Platinum Card",
      benefitCount: 1,
      unusedCredits: 15,
    });
    expect(toolJson(body).cards[0]).not.toHaveProperty("benefits");
  });

  it("filters benefits by deadline and reports an unknown card", async () => {
    const soon = await rpc("tools/call", { name: "list_benefits", arguments: { expiring_within_days: 30 } });
    expect(toolJson(soon.body).cards[0].benefits.map((b: { id: string }) => b.id)).toEqual(["plat_uber_cash"]);

    const none = await rpc("tools/call", { name: "list_benefits", arguments: { expiring_within_days: 7 } });
    expect(toolJson(none.body).cards[0]).toMatchObject({ benefits: [], unusedCredits: 0 });

    const missing = await rpc("tools/call", { name: "list_benefits", arguments: { card_id: "nope" } });
    expect(missing.body.result.isError).toBe(true);
  });

  it("returns how-to detail from the card registry", async () => {
    const { body } = await rpc("tools/call", { name: "get_benefit", arguments: { benefit_id: "plat_uber_cash" } });
    const detail = toolJson(body);
    expect(detail.status).toMatchObject({ remaining: 15 });
    expect(detail.howToUse.length).toBeGreaterThan(0);

    const missing = await rpc("tools/call", { name: "get_benefit", arguments: { benefit_id: "nope" } });
    expect(missing.body.result.isError).toBe(true);
  });
});
