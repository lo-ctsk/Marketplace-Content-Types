// Content Management API access shared by build.mjs and seed.mjs.
// Loading this module reads credentials from .env.local / .env and exits if they are missing.
import { existsSync } from "node:fs";
import { join } from "node:path";
import { REPO_ROOT } from "./catalog.mjs";

export const REGION_HOSTS = {
  NA: "api.contentstack.io",
  EU: "eu-api.contentstack.com",
  AU: "au-api.contentstack.com",
  "AZURE-NA": "azure-na-api.contentstack.com",
  "AZURE-EU": "azure-eu-api.contentstack.com",
  "GCP-NA": "gcp-na-api.contentstack.com",
  "GCP-EU": "gcp-eu-api.contentstack.com",
};

// Nested global fields need this API version on global field requests.
export const GLOBAL_FIELD_API_VERSION = "3.2";

// ---------- setup ----------
export function fail(message, code = 1) {
  console.error(`\nERROR: ${message}`);
  process.exit(code);
}

// Same precedence as Next.js: .env.local wins over .env (loadEnvFile never overwrites a set variable).
const envFiles = [".env.local", ".env"].map((f) => join(REPO_ROOT, f)).filter(existsSync);
if (!envFiles.length) fail("no .env.local or .env file. Copy the CONTENTSTACK_* lines from .env.example and fill them in.");
for (const f of envFiles) process.loadEnvFile(f);

const env = (name) => process.env[name]?.replace(/\s+#.*$/, "").trim() || undefined;
// Fall back to the kickstart's NEXT_PUBLIC_ values for the non-secret settings.
export const API_KEY = env("CONTENTSTACK_API_KEY") ?? env("NEXT_PUBLIC_CONTENTSTACK_API_KEY");
export const TOKEN = env("CONTENTSTACK_MANAGEMENT_TOKEN");
export const REGION = (env("CONTENTSTACK_REGION") ?? env("NEXT_PUBLIC_CONTENTSTACK_REGION") ?? "NA").toUpperCase();
if (!API_KEY || !TOKEN) fail("set CONTENTSTACK_MANAGEMENT_TOKEN and CONTENTSTACK_API_KEY (or NEXT_PUBLIC_CONTENTSTACK_API_KEY) in .env.local or .env");
export const HOST = REGION_HOSTS[REGION];
if (!HOST) fail(`unknown CONTENTSTACK_REGION "${REGION}". Use one of: ${Object.keys(REGION_HOSTS).join(", ")}`);
// Delivery (CDN) host for the same region, used to check published content.
export const CDN_HOST = HOST.replace("api.contentstack.io", "cdn.contentstack.io").replace("-api.", "-cdn.");
// Publishing environment and delivery token come from the kickstart's NEXT_PUBLIC_ settings.
export const ENVIRONMENT = env("CONTENTSTACK_ENVIRONMENT") ?? env("NEXT_PUBLIC_CONTENTSTACK_ENVIRONMENT");
export const DELIVERY_TOKEN = env("CONTENTSTACK_DELIVERY_TOKEN") ?? env("NEXT_PUBLIC_CONTENTSTACK_DELIVERY_TOKEN");

// ---------- HTTP ----------
export class ApiError extends Error {
  constructor(status, body, method, path) {
    // Field-level problems come back as extra top-level keys (e.g. "title") or under "errors".
    const { error_message, error_code, ...details } = body ?? {};
    const extra = Object.keys(details).length ? ` ${JSON.stringify(details)}` : "";
    super(`${method} ${path} -> ${status}: ${error_message ?? "error"}${error_code ? ` (code ${error_code})` : ""}${extra}`);
    this.status = status;
    this.body = body;
  }
}

export async function api(method, path, body, extraHeaders = {}) {
  for (let attempt = 1; ; attempt++) {
    const res = await fetch(`https://${HOST}/v3${path}`, {
      method,
      headers: { api_key: API_KEY, authorization: TOKEN, "Content-Type": "application/json", ...extraHeaders },
      body: body ? JSON.stringify(body) : undefined,
    });
    if (res.status === 429 && attempt < 6) {
      await new Promise((r) => setTimeout(r, 1000 * attempt));
      continue;
    }
    const text = await res.text();
    let json;
    try {
      json = text ? JSON.parse(text) : {};
    } catch {
      json = { error_message: text.slice(0, 200) };
    }
    if (!res.ok) throw new ApiError(res.status, json, method, path);
    return json;
  }
}

export const isNotFound = (e) =>
  e instanceof ApiError && (e.status === 404 || (e.status === 422 && /not (be )?found|does ?n[o']t exist/i.test(e.body?.error_message ?? "")));

export async function getOrNull(path, key, headers) {
  try {
    return (await api("GET", path, undefined, headers))[key];
  } catch (e) {
    if (isNotFound(e)) return null;
    throw e;
  }
}
