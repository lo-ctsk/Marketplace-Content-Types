#!/usr/bin/env node
// Fetch a published cs_page through the Content Delivery API, with references resolved,
// the way a front end would.
//
//   node scripts/fetch-page.mjs /            print the JSON shape (long text shortened)
//   node scripts/fetch-page.mjs /about --raw print the full JSON
//
// Uses the kickstart's delivery token and environment (NEXT_PUBLIC_CONTENTSTACK_*).
import { fail, API_KEY, CDN_HOST, ENVIRONMENT, DELIVERY_TOKEN } from "./lib/cma.mjs";

const url = process.argv.slice(2).find((a) => !a.startsWith("--")) ?? "/";
const RAW = process.argv.includes("--raw");
if (!DELIVERY_TOKEN || !ENVIRONMENT) fail("set NEXT_PUBLIC_CONTENTSTACK_DELIVERY_TOKEN and NEXT_PUBLIC_CONTENTSTACK_ENVIRONMENT");

// Reference fields to resolve. Paths go through modular block uids and global field uids.
// Links only need the target's title and url, so those are trimmed with only[]; without it the
// whole linked page or article comes back. Shared sections and feed items are fetched in full.
const LINKS = [
  "sections.hero.buttons.link.internal",
  "sections.card_grid.cards.link.internal",
  "sections.cta.buttons.link.internal",
  "sections.shared_section_ref.section.content.hero.buttons.link.internal",
  "sections.shared_section_ref.section.content.cta.buttons.link.internal",
];
const FULL = ["sections.content_feed.manual_items", "sections.shared_section_ref.section"];
const INCLUDE = [...LINKS, ...FULL];
const ONLY = LINKS.flatMap((path) => [[`only[${path}][]`, "title"], [`only[${path}][]`, "url"]]);

async function cda(path, params) {
  const qs = new URLSearchParams({ environment: ENVIRONMENT, ...params });
  qs.delete("include");
  qs.delete("only");
  for (const r of params.include ?? []) qs.append("include[]", r);
  for (const [k, v] of params.only ?? []) qs.append(k, v);
  const res = await fetch(`https://${CDN_HOST}/v3${path}?${qs}`, { headers: { api_key: API_KEY, access_token: DELIVERY_TOKEN } });
  const json = await res.json();
  if (!res.ok) fail(`${path}: ${res.status} ${json.error_message ?? ""} ${JSON.stringify(json.errors ?? {})}`);
  return json;
}

const { entries } = await cda("/content_types/cs_page/entries", { query: JSON.stringify({ url }), include: INCLUDE, only: ONLY });
const page = entries?.[0];
if (!page) fail(`no published cs_page with url "${url}" in environment "${ENVIRONMENT}"`);

// Shorten values so the structure is readable. System fields are summarized.
const SYSTEM = new Set(["ACL", "_in_progress", "created_at", "created_by", "updated_at", "updated_by", "publish_details", "_version", "locale", "tags", "parent_uid", "is_dir", "_metadata"]);
function shape(v, depth = 0) {
  if (Array.isArray(v)) return v.map((x) => shape(x, depth + 1));
  if (v && typeof v === "object") {
    if (v.type === "doc") return `<JSON RTE: ${v.children?.length ?? 0} blocks>`;
    if (v.filename && v.url) return { uid: v.uid, url: "https://images.contentstack.io/…", filename: v.filename, content_type: v.content_type };
    return Object.fromEntries(Object.entries(v).filter(([k]) => !SYSTEM.has(k)).map(([k, x]) => [k, shape(x, depth + 1)]));
  }
  if (typeof v === "string" && v.length > 70) return `${v.slice(0, 67)}…`;
  return v;
}

console.log(JSON.stringify(RAW ? page : shape(page), null, 2));
