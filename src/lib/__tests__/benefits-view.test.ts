import { describe, it, expect } from "vitest";
import { buildBenefitsView, groupBenefits, money, shortDate, type CardBenefit } from "../benefits-view";

const row = (o: Partial<CardBenefit> & { id: string }): CardBenefit => ({
  name: o.id,
  group: null,
  category: "travel",
  kind: "credit",
  value: 100,
  per: "month",
  state: "unused",
  used: 0,
  remaining: 100,
  deadline: "2026-12-31",
  daysLeft: 27,
  enrollment: "not_needed",
  tracking: "automatic",
  notForMe: false,
  markedByUser: false,
  reminder: "on",
  benefitEnds: null,
  description: "",
  card: "Sapphire Reserve",
  ...o,
});

const membership = (id: string, state: "active" | "not_activated") =>
  row({ id, kind: "membership", state, used: null, remaining: null, deadline: null, daysLeft: null });

describe("buildBenefitsView", () => {
  const view = buildBenefitsView([
    row({ id: "travel", remaining: 120, used: 180, state: "partly_used", deadline: "2027-01-31", daysLeft: 58 }),
    row({ id: "lyft", remaining: 10 }),
    row({ id: "hotel", remaining: 300 }),
    row({ id: "peloton", remaining: 0, used: 10, state: "used" }),
    row({ id: "skipped", remaining: 50, notForMe: true }),
    membership("apple", "active"),
    membership("dashpass", "not_activated"),
  ]);

  it("lists open credits soonest first, then memberships to turn on", () => {
    expect(view.toUse.map((r) => r.id)).toEqual(["hotel", "lyft", "travel", "dashpass"]);
    expect(view.toUseTotal).toBe(430);
  });

  it("lists used credits and active memberships as used", () => {
    expect(view.used.map((r) => r.id)).toEqual(["peloton", "apple"]);
  });

  it("puts not-for-me benefits last in All and nowhere else", () => {
    expect(view.all.map((r) => r.id)).toEqual(["hotel", "lyft", "travel", "dashpass", "peloton", "apple", "skipped"]);
  });

  it("summarizes the nearest deadline", () => {
    expect(view.deadlineLine).toBe("2 credits end Dec 31, in 27 days. 1 later.");
    expect(buildBenefitsView([row({ id: "a", daysLeft: 1 })]).deadlineLine).toBe("1 credit ends Dec 31, tomorrow.");
    expect(buildBenefitsView([row({ id: "a", daysLeft: 0 })]).deadlineLine).toBe("1 credit ends Dec 31, today.");
  });

  it("has no deadline line when nothing is open", () => {
    const done = buildBenefitsView([row({ id: "a", remaining: 0, used: 100, state: "used" })]);
    expect(done).toMatchObject({ toUse: [], toUseTotal: 0, deadlineLine: null });
  });
});

describe("groupBenefits", () => {
  const edit = (id: string, o: Partial<CardBenefit> = {}) =>
    row({ id, name: "The Edit Hotel Credit", value: 250, remaining: 250, ...o });

  it("merges credits with the same name on one card into one row", () => {
    const [set, other] = groupBenefits([edit("edit_1"), edit("edit_2"), row({ id: "lyft" })]);
    expect(set).toMatchObject({ id: "edit_1", name: "The Edit Hotel Credit", count: 2, value: 500, remaining: 500, used: 0, state: "unused" });
    expect(other).toMatchObject({ id: "lyft", count: 1 });
  });

  it("merges a display group and names the row after it", () => {
    const [set] = groupBenefits([
      row({ id: "dd_15", name: "DoorDash $15 Promo", group: "DoorDash", value: 15, remaining: 15 }),
      row({ id: "dd_10a", name: "DoorDash Non-Restaurant Promo 1", group: "DoorDash", value: 10, remaining: 0, used: 10, state: "used" }),
    ]);
    expect(set).toMatchObject({ id: "dd_15", name: "DoorDash", count: 2, value: 25, used: 10, remaining: 15, state: "partly_used" });
  });

  it("opens the member that still has money and ends soonest", () => {
    const [set] = groupBenefits([
      edit("edit_1", { remaining: 0, used: 250, state: "used" }),
      edit("edit_2", { deadline: "2026-12-31", daysLeft: 27 }),
    ]);
    expect(set).toMatchObject({ id: "edit_2", remaining: 250, used: 250, state: "partly_used", daysLeft: 27 });
  });

  it("keeps the same name on different cards apart, and never merges memberships", () => {
    expect(groupBenefits([edit("a"), edit("b", { card: "Platinum" })])).toHaveLength(2);
    expect(groupBenefits([membership("apple", "active"), { ...membership("music", "active"), name: "apple" }])).toHaveLength(2);
  });

  it("drops not-for-me members, and marks a set that is all not-for-me", () => {
    const [partly] = groupBenefits([edit("edit_1", { notForMe: true }), edit("edit_2")]);
    expect(partly).toMatchObject({ id: "edit_2", count: 1, remaining: 250, notForMe: false });
    const [all] = groupBenefits([edit("edit_1", { notForMe: true }), edit("edit_2", { notForMe: true })]);
    expect(all).toMatchObject({ count: 2, notForMe: true });
  });

  it("shows a reminder as off only when every member's is off", () => {
    expect(groupBenefits([edit("a", { reminder: "off" }), edit("b")])[0].reminder).toBe("on");
    expect(groupBenefits([edit("a", { reminder: "off" }), edit("b", { reminder: "off" })])[0].reminder).toBe("off");
  });
});

describe("formatting", () => {
  it("formats money and dates", () => {
    expect(money(300)).toBe("$300");
    expect(money(1275)).toBe("$1,275");
    expect(money(12.95)).toBe("$12.95");
    expect(money(12.5)).toBe("$12.50");
    expect(shortDate("2027-01-05")).toBe("Jan 5");
  });
});
