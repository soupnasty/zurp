import "server-only";
import { createHash, randomBytes } from "crypto";
import { db } from "@/db";
import { eq } from "drizzle-orm";
import * as schema from "@/db/schema";

const PREFIX = "zurp_";

function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

/**
 * Create the user's token, replacing any existing one. Returns the
 * plaintext, which is never stored and cannot be shown again.
 */
export async function createApiToken(userId: string): Promise<string> {
  const token = PREFIX + randomBytes(32).toString("base64url");
  const row = { tokenHash: hashToken(token), createdAt: new Date(), lastUsedAt: null };
  await db
    .insert(schema.apiTokens)
    .values({ userId, ...row })
    .onConflictDoUpdate({ target: schema.apiTokens.userId, set: row });
  return token;
}

export async function revokeApiToken(userId: string): Promise<void> {
  await db.delete(schema.apiTokens).where(eq(schema.apiTokens.userId, userId));
}

export async function getApiTokenInfo(
  userId: string
): Promise<{ createdAt: Date; lastUsedAt: Date | null } | null> {
  const row = await db.query.apiTokens.findFirst({
    where: eq(schema.apiTokens.userId, userId),
    columns: { createdAt: true, lastUsedAt: true },
  });
  return row ?? null;
}

/** The user a token belongs to, or null. Stamps the token as used. */
export async function verifyApiToken(token: string): Promise<string | null> {
  if (!token.startsWith(PREFIX)) return null;
  const [row] = await db
    .update(schema.apiTokens)
    .set({ lastUsedAt: new Date() })
    .where(eq(schema.apiTokens.tokenHash, hashToken(token)))
    .returning({ userId: schema.apiTokens.userId });
  return row?.userId ?? null;
}
