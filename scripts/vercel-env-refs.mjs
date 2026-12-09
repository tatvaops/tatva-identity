/** Print Supabase JWT project refs from a vercel env pull file (no secrets). */
import { readFileSync } from "node:fs";

function jwtRef(token) {
  if (!token || token === "[SENSITIVE]") return token ?? "missing";
  const part = token.split(".")[1];
  if (!part) return "invalid";
  try {
    const padded = part.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - (part.length % 4)) % 4);
    const json = JSON.parse(Buffer.from(padded, "base64").toString("utf8"));
    return json.ref ?? "no-ref";
  } catch {
    return "parse-failed";
  }
}

function urlRef(url) {
  const m = url?.match(/^https:\/\/([a-z0-9]+)\.supabase\.co/);
  return m?.[1] ?? url?.slice(0, 40) ?? "missing";
}

const path = process.argv[2] || ".env.vercel.prod";
const text = readFileSync(path, "utf8");
const env = Object.fromEntries(
  text
    .split("\n")
    .filter((line) => line && !line.startsWith("#"))
    .map((line) => {
      const i = line.indexOf("=");
      return [line.slice(0, i), line.slice(i + 1)];
    }),
);
console.log(
  JSON.stringify(
    {
      NEXT_PUBLIC_SUPABASE_URL: urlRef(env.NEXT_PUBLIC_SUPABASE_URL),
      anon_ref: jwtRef(env.NEXT_PUBLIC_SUPABASE_ANON_KEY),
      service_ref: jwtRef(env.SUPABASE_SERVICE_ROLE_KEY),
      vision_otp: env.TATVA_VISION_OTP_ENABLED ?? "(unset)",
      users_api_base: env.TATVA_USERS_API_BASE_URL ? "set" : "(default)",
    },
    null,
    2,
  ),
);