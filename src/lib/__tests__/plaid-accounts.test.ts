import { describe, it, expect } from "vitest";
import { keptAccountIds, pickCardAccount, type PlaidAccount } from "../plaid-accounts";

const account = (account_id: string, type: string, subtype: string | null): PlaidAccount => ({
  account_id,
  type,
  subtype,
  mask: account_id.slice(-4),
});

const CHECKING = account("chk-0001", "depository", "checking");
const SAVINGS = account("sav-0002", "depository", "savings");
const RESERVE = account("csr-0003", "credit", "credit card");
const FREEDOM = account("cff-0004", "credit", "credit card");
const LINE = account("loc-0005", "credit", "line of credit");

describe("pickCardAccount", () => {
  it("keeps the stored account when it is a credit card", () => {
    expect(pickCardAccount([CHECKING, RESERVE, FREEDOM], "cff-0004")).toBe(FREEDOM);
  });

  it("falls back to the only credit card when the stored account is not one", () => {
    expect(pickCardAccount([CHECKING, SAVINGS, RESERVE], "chk-0001")).toBe(RESERVE);
    expect(pickCardAccount([RESERVE], "")).toBe(RESERVE);
  });

  it("returns null when several cards exist and none is the stored account", () => {
    expect(pickCardAccount([CHECKING, RESERVE, FREEDOM], "chk-0001")).toBeNull();
  });

  it("returns null when the login has no credit card", () => {
    expect(pickCardAccount([CHECKING, SAVINGS, LINE], "chk-0001")).toBeNull();
  });
});

describe("keptAccountIds", () => {
  it("keeps only the card account", () => {
    expect([...keptAccountIds([CHECKING, RESERVE, FREEDOM], "csr-0003")]).toEqual(["csr-0003"]);
    expect([...keptAccountIds([CHECKING, RESERVE], "chk-0001")]).toEqual(["csr-0003"]);
  });

  it("keeps every credit card when the card is ambiguous, never other accounts", () => {
    expect([...keptAccountIds([CHECKING, RESERVE, FREEDOM, LINE], "chk-0001")]).toEqual(["csr-0003", "cff-0004"]);
  });

  it("keeps nothing when there is no credit card", () => {
    expect(keptAccountIds([CHECKING, SAVINGS], "chk-0001").size).toBe(0);
  });
});
