import { tatvaBearerHeaders, tatvaFetch, tatvaUsersApiKey, tatvaUsersApiKeyHeaders } from "@/lib/tatva-ops/http";
import {
  isTatvaObjectId,
  tatvaProjectAddressPath,
  tatvaUserAddressPath,
  tatvaUserPath,
  tatvaUserProjectsFullPath,
  tatvaUserProjectsGridPath,
} from "@/lib/tatva-ops/paths";
import { resolveTatvaApiBaseUrl, tatvaIdentityIssuer } from "@/lib/tatva-ops/stack";

/**
 * Project and PM-user reads use the WhatsApp OTP access token as Bearer.
 * Never send a token minted by another stack (check issuer before calling).
 */
export function assertSameStackToken(accessToken: string, env: Record<string, string | undefined> = process.env): boolean {
  const expected = tatvaIdentityIssuer(env);
  try {
    const parts = accessToken.split(".");
    if (parts.length < 3 || !parts[1]) return true; // opaque tokens: rely on cookie issuer binding
    const payload = JSON.parse(Buffer.from(parts[1], "base64url").toString("utf8")) as { iss?: unknown };
    if (typeof payload.iss !== "string" || !payload.iss.trim()) return true;
    const iss = payload.iss.trim().toLowerCase();
    // iss may be a hostname or a logical name; reject when it clearly names the other host
    const other =
      expected.includes("opsapi") && !expected.includes("devopsapi")
        ? "devopsapi.withtatva.ai"
        : "opsapi.withtatva.ai";
    if (iss.includes(other)) return false;
    return true;
  } catch {
    return true;
  }
}

export async function fetchTatvaUser(userId: string, accessToken: string) {
  if (!isTatvaObjectId(userId) || accessToken.trim().length < 20) return null;
  if (!assertSameStackToken(accessToken)) return null;
  const result = await tatvaFetch(tatvaUserPath(userId), { headers: tatvaBearerHeaders(accessToken) });
  return result.ok ? result.json : null;
}

export async function fetchTatvaUserProjectsGrid(
  userId: string,
  accessToken: string,
  page = 1,
  limit = 9,
) {
  if (!isTatvaObjectId(userId) || accessToken.trim().length < 20) return null;
  if (!assertSameStackToken(accessToken)) return null;
  const result = await tatvaFetch(tatvaUserProjectsGridPath(userId, page, limit), {
    headers: tatvaBearerHeaders(accessToken),
  });
  if (result.status === 401 || result.status === 403) return { error: "rejected" as const };
  return result.ok ? result.json : null;
}

export async function fetchTatvaUserProjectsFull(userId: string, accessToken: string) {
  if (!isTatvaObjectId(userId) || accessToken.trim().length < 20) return null;
  if (!assertSameStackToken(accessToken)) return null;
  const result = await tatvaFetch(tatvaUserProjectsFullPath(userId), {
    headers: tatvaBearerHeaders(accessToken),
  });
  if (result.status === 401 || result.status === 403) return { error: "rejected" as const };
  return result.ok ? result.json : null;
}

export async function fetchTatvaUserAddress(
  userId: string,
  options: { accessToken?: string; useUsersKey?: boolean } = {},
) {
  if (!isTatvaObjectId(userId)) return null;
  const token = options.accessToken?.trim() ?? "";
  if (token && !assertSameStackToken(token)) return null;
  const attempts: Array<Record<string, string>> = [];
  if (options.useUsersKey) {
    const keyHeaders = tatvaUsersApiKeyHeaders();
    if (keyHeaders["x-api-key"]) attempts.push(keyHeaders);
  }
  if (token.length >= 20) attempts.push(tatvaBearerHeaders(token));
  for (const headers of attempts) {
    const result = await tatvaFetch(tatvaUserAddressPath(userId), { headers });
    if (result.ok) return result.json;
  }
  return null;
}

export async function fetchTatvaProjectAddress(
  projectId: string,
  options: { accessToken?: string; useUsersKey?: boolean } = {},
) {
  if (!isTatvaObjectId(projectId)) return null;
  const token = options.accessToken?.trim() ?? "";
  if (token && !assertSameStackToken(token)) return null;
  const attempts: Array<Record<string, string>> = [];
  if (token.length >= 20) attempts.push(tatvaBearerHeaders(token));
  if (options.useUsersKey) {
    const keyHeaders = tatvaUsersApiKeyHeaders();
    if (keyHeaders["x-api-key"]) attempts.push(keyHeaders);
  }
  for (const headers of attempts) {
    const result = await tatvaFetch(tatvaProjectAddressPath(projectId), { headers });
    if (result.ok) return result.json;
  }
  return null;
}

/** Operator-safe summary — no secrets. */
export function tatvaProjectsEnvStatus(env: Record<string, string | undefined> = process.env) {
  return {
    baseUrl: resolveTatvaApiBaseUrl(env),
    usersKeyConfigured: Boolean(tatvaUsersApiKey(env)),
  };
}
