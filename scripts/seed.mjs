#!/usr/bin/env node
// Create or update the sample entries in samples/content.mjs and publish them.
//
//   node scripts/seed.mjs --dry-run   show what would change
//   node scripts/seed.mjs             create/update and publish
//
// Entries are matched by title (or, for single-entry types, by being the only entry), so running
// it twice changes nothing. Entries are published to the environment in
// NEXT_PUBLIC_CONTENTSTACK_ENVIRONMENT (or CONTENTSTACK_ENVIRONMENT), locale en-us.
// Run scripts/build.mjs first: the content types must exist.
import { entries } from "../samples/content.mjs";
import { isSubset, leafDiff } from "./lib/compare.mjs";
import { api, fail, ENVIRONMENT, API_KEY, REGION } from "./lib/cma.mjs";

const DRY_RUN = process.argv.includes("--dry-run");
const LOCALE = "en-us";
if (!ENVIRONMENT) fail("set NEXT_PUBLIC_CONTENTSTACK_ENVIRONMENT (or CONTENTSTACK_ENVIRONMENT) to the environment to publish to");

console.log(`${DRY_RUN ? "DRY RUN: nothing will be written." : "LIVE RUN: writing entries."}`);
console.log(`Target: region ${REGION}, stack api_key ${API_KEY.slice(0, 5)}…${API_KEY.slice(-3)}, publish to "${ENVIRONMENT}" (${LOCALE})\n`);

const resolved = new Map(); // key -> { uid, _content_type_uid }
const ref = (key) => {
  const r = resolved.get(key);
  if (!r) throw new Error(`sample "${key}" is referenced before it is created; move it earlier in samples/content.mjs`);
  return r;
};

async function findExisting(e, title) {
  const base = `/content_types/${e.content_type}/entries?locale=${LOCALE}&include_publish_details=true`;
  const query = e.singleton ? "&limit=2" : `&query=${encodeURIComponent(JSON.stringify({ title }))}`;
  const found = (await api("GET", base + query)).entries ?? [];
  if (found.length > 1) fail(`${e.content_type} "${title}": ${found.length} entries match; expected at most one`);
  return found[0] ?? null;
}

// The Management API returns file fields as full asset objects, but entries are written with the
// asset uid. Reduce assets to their uid so an unchanged entry compares as unchanged.
const isAsset = (v) => v && typeof v === "object" && !Array.isArray(v) && typeof v.uid === "string" && "filename" in v && "content_type" in v;
function assetsToUids(v) {
  if (Array.isArray(v)) return v.map(assetsToUids);
  if (isAsset(v)) return v.uid;
  if (v && typeof v === "object") return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, assetsToUids(x)]));
  return v;
}
const matches = (data, existing) => isSubset(data, assetsToUids(existing));

const isPublished = (entry) => (entry.publish_details ?? []).some((p) => p.locale === LOCALE && p.version === entry._version);

let tally = { created: 0, updated: 0, unchanged: 0, published: 0 };
for (const e of entries) {
  let data;
  try {
    data = e.data(ref);
  } catch (err) {
    fail(err.message);
  }
  const existing = await findExisting(e, data.title);
  const label = `${e.content_type} "${data.title}"`;

  if (DRY_RUN) {
    const op = !existing ? "CREATE" : matches(data, existing) ? "UNCHANGED" : "UPDATE";
    console.log(`  ${op.padEnd(10)} ${label}`);
    if (op === "UPDATE") for (const d of leafDiff(data, assetsToUids(existing)).slice(0, 5)) console.log(`               ~ ${d.path}`);
    // Later samples reference this one; use a placeholder uid so the plan can continue.
    resolved.set(e.key, { uid: existing?.uid ?? `new:${e.key}`, _content_type_uid: e.content_type });
    continue;
  }

  let entry = existing;
  try {
    if (!existing) {
      entry = (await api("POST", `/content_types/${e.content_type}/entries?locale=${LOCALE}`, { entry: data })).entry;
      tally.created++;
      console.log(`  created    ${label}`);
    } else if (!matches(data, existing)) {
      entry = (await api("PUT", `/content_types/${e.content_type}/entries/${existing.uid}?locale=${LOCALE}`, { entry: data })).entry;
      tally.updated++;
      console.log(`  updated    ${label}`);
    } else {
      tally.unchanged++;
      console.log(`  unchanged  ${label}`);
    }
    if (entry !== existing || !isPublished(existing)) {
      await api("POST", `/content_types/${e.content_type}/entries/${entry.uid}/publish`, {
        entry: { environments: [ENVIRONMENT], locales: [LOCALE] },
        locale: LOCALE,
        version: entry._version,
      });
      tally.published++;
      console.log(`  published  ${label} (version ${entry._version})`);
    }
  } catch (err) {
    fail(`${label}: ${err.message}\nStopped here. Entries above were saved; re-running is safe.`);
  }
  resolved.set(e.key, { uid: entry.uid, _content_type_uid: e.content_type });
}

console.log(DRY_RUN ? "\nDry run complete." : `\nDone: ${tally.created} created, ${tally.updated} updated, ${tally.unchanged} unchanged, ${tally.published} published.`);
