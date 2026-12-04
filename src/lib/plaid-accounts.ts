/**
 * Which of a bank login's accounts is the credit card zurp tracks.
 *
 * A Plaid Item covers every account the user shared (checking, savings,
 * other cards). Only the card's transactions belong in zurp. Pure.
 */

export interface PlaidAccount {
  account_id: string;
  type: string;
  subtype: string | null;
  mask: string | null;
}

export function creditCardAccounts<T extends PlaidAccount>(accounts: T[]): T[] {
  return accounts.filter((a) => a.type === "credit" && a.subtype === "credit card");
}

/**
 * The card account for a connection: the stored account when it is a
 * credit card, else the Item's only credit card. Null when the Item has
 * no credit card, or has several and the stored account is not one of
 * them (older links stored the first account selected, of any type).
 */
export function pickCardAccount<T extends PlaidAccount>(accounts: T[], storedAccountId: string): T | null {
  const cards = creditCardAccounts(accounts);
  return cards.find((a) => a.account_id === storedAccountId) ?? (cards.length === 1 ? cards[0] : null);
}

/**
 * Account ids whose transactions to keep: the card account, or every
 * credit card when the card cannot be told apart. Never a non-card account.
 */
export function keptAccountIds(accounts: PlaidAccount[], storedAccountId: string): Set<string> {
  const picked = pickCardAccount(accounts, storedAccountId);
  return new Set(picked ? [picked.account_id] : creditCardAccounts(accounts).map((a) => a.account_id));
}
