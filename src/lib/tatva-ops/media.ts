import { resolveTatvaStack, type TatvaStack } from "@/lib/tatva-ops/stack";

type Env = Record<string, string | undefined>;

/** The CloudFront host TatvaOps serves media from on Dev (verified there). Never accepted on production. */
export const TATVA_DEV_MEDIA_HOST = "d187u6mpwmtl08.cloudfront.net";

function hostOf(value: string): string {
  try {
    return new URL(/^https?:\/\//i.test(value) ? value : `https://${value}`).hostname.toLowerCase();
  } catch {
    return "";
  }
}

/**
 * Hosts a TatvaOps picture may come from on this stack. Dev: the Dev CloudFront host plus TATVA_MEDIA_HOSTS.
 * Production: TATVA_MEDIA_HOSTS only, without the Dev host, so nothing is accepted until the production host
 * has been confirmed and set. S3 bucket hosts are never accepted: TatvaOps buckets are private.
 */
export function tatvaMediaHosts(env: Env = process.env, stack: TatvaStack = resolveTatvaStack(env)): string[] {
  const listed = (env.TATVA_MEDIA_HOSTS ?? "").split(/[\s,;]+/).filter(Boolean).map(hostOf).filter(Boolean);
  const hosts = stack === "dev" ? [TATVA_DEV_MEDIA_HOST, ...listed] : listed.filter((host) => host !== TATVA_DEV_MEDIA_HOST);
  return [...new Set(hosts.filter((host) => !host.endsWith(".amazonaws.com")))];
}

/**
 * A TatvaOps picture link that may be shown or stored: https, on an approved host. Null for anything else,
 * the private bucket links included. Use the url TatvaOps returned; never build one from a key.
 */
export function tatvaMediaUrl(value: unknown, env: Env = process.env): string | null {
  if (typeof value !== "string" || !value.trim()) return null;
  let url: URL;
  try {
    url = new URL(value.trim());
  } catch {
    return null;
  }
  if (url.protocol !== "https:" || url.username || url.password) return null;
  return tatvaMediaHosts(env).includes(url.hostname.toLowerCase()) ? url.toString() : null;
}
