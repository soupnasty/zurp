import { createMcpHandler } from "@modelcontextprotocol/server";
import { buildServer } from "@/lib/mcp/server";
import { verifyApiToken } from "@/lib/mcp/tokens";
import { createRateLimiter } from "@/lib/rate-limiter";

const limiter = createRateLimiter(60_000, 60);

// Stateless: a fresh server per request, scoped to the token's user.
const handler = createMcpHandler(({ authInfo }) => buildServer(authInfo!.extra!.userId as string));

/**
 * The MCP endpoint (Streamable HTTP). Read-only access to the caller's
 * cards and benefits, authenticated by the personal token from Settings.
 */
async function handle(request: Request): Promise<Response> {
  const token = /^Bearer\s+(\S+)$/i.exec(request.headers.get("authorization") ?? "")?.[1];
  const userId = token ? await verifyApiToken(token) : null;
  if (!token || !userId) {
    return Response.json(
      { error: "Unauthorized" },
      { status: 401, headers: { "WWW-Authenticate": "Bearer" } }
    );
  }

  const limit = limiter(`mcp:${userId}`);
  if (!limit.allowed) {
    return Response.json(
      { error: "Too many requests" },
      { status: 429, headers: { "Retry-After": String(Math.ceil((limit.retryAfterMs ?? 0) / 1000)) } }
    );
  }

  return handler.fetch(request, {
    authInfo: { token, clientId: "zurp-personal-token", scopes: [], extra: { userId } },
  });
}

export { handle as GET, handle as POST, handle as DELETE };
