#!/usr/bin/env node
// Build the cs_ content model catalog in a Contentstack stack from the JSON files in schemas/.
//
//   node scripts/build.mjs --dry-run   read the stack, print the plan, write nothing
//   node scripts/build.mjs             apply the plan
//
// Reads CONTENTSTACK_MANAGEMENT_TOKEN, CONTENTSTACK_API_KEY and CONTENTSTACK_REGION from .env.local
// or .env. The API key and region fall back to the NEXT_PUBLIC_ values the kickstart already uses.
// Use a development stack only.
//
// Safety rules:
//  - Validation (scripts/validate.mjs) must pass first.
//  - Every model is planned before anything is written. If any change would remove a field,
//    remove a block, or change a field's type or shape (single vs multiple), nothing is written:
//    the script prints those changes and exits with code 2. To apply reviewed removals, pass
//    --allow-destructive=<uid>,<uid> (only the named models are let through).
//  - If a model's display title is already used by a different model in the stack, nothing is
//    written and the script exits with code 3.
//  - Only models defined in schemas/ are touched. Anything else in the stack is left alone.
//  - Taxonomy terms that exist in the stack but not in the repo are reported, never deleted.
//  - Running it twice gives the same result: models that already match are skipped.
import { execFileSync } from "node:child_process";
import { join } from "node:path";
import { loadCatalog, buildPlan, stubOf, REPO_ROOT } from "./lib/catalog.mjs";
import { isSubset, leafDiff } from "./lib/compare.mjs";
import { api, getOrNull, fail, GLOBAL_FIELD_API_VERSION, API_KEY, REGION, HOST } from "./lib/cma.mjs";

const DRY_RUN = process.argv.includes("--dry-run");
// --allow-destructive=cs_button,cs_media lets removals and type changes through for the named
// models only, after a person has reviewed and approved them. Never put this in an npm script.
const ALLOW_DESTRUCTIVE = new Set(
  process.argv
    .filter((a) => a.startsWith("--allow-destructive="))
    .flatMap((a) => a.slice("--allow-destructive=".length).split(","))
    .map((s) => s.trim())
    .filter(Boolean)
);

try {
  execFileSync(process.execPath, [join(REPO_ROOT, "scripts/validate.mjs")], { stdio: "pipe" });
} catch (e) {
  console.error(e.stdout?.toString() ?? e.message);
  fail("validation failed; fix the schema files first.");
}

const GF_HEADERS = { api_version: GLOBAL_FIELD_API_VERSION };
const remote = {
  taxonomy: (uid) => getOrNull(`/taxonomies/${uid}`, "taxonomy"),
  terms: async (uid) => (await api("GET", `/taxonomies/${uid}/terms?depth=0`)).terms ?? [],
  globalField: (uid) => getOrNull(`/global_fields/${uid}`, "global_field", GF_HEADERS),
  contentType: (uid) => getOrNull(`/content_types/${uid}`, "content_type"),
};

// ---------- comparing schemas ----------
/** Index every field and block by path, without descending into global fields. */
function fieldIndex(schema, prefix = "", out = new Map()) {
  for (const f of schema ?? []) {
    const p = `${prefix}${f.uid}`;
    out.set(p, {
      data_type: f.data_type,
      multiple: !!f.multiple,
      ref_multiple: !!f.field_metadata?.ref_multiple,
      global_field: f.data_type === "global_field" ? f.reference_to : undefined,
    });
    if (f.data_type === "group") fieldIndex(f.schema, `${p}.`, out);
    if (f.data_type === "blocks") {
      for (const b of f.blocks ?? []) {
        const bp = `${p}.${b.uid}`;
        out.set(bp, { data_type: "block", multiple: false, ref_multiple: false, global_field: b.reference_to ?? undefined });
        if (!b.reference_to) fieldIndex(b.schema, `${bp}.`, out);
      }
    }
  }
  return out;
}

/** Changes that can lose entry data or break queries: removed fields/blocks, type or shape changes. */
function destructiveChanges(remoteSchema, desiredSchema) {
  const have = fieldIndex(remoteSchema);
  const want = fieldIndex(desiredSchema);
  const out = [];
  for (const [path, h] of have) {
    const w = want.get(path);
    if (!w) {
      out.push(`remove ${h.data_type === "block" ? "block" : "field"} "${path}" (${h.data_type})`);
      continue;
    }
    if (w.data_type !== h.data_type) out.push(`change type of "${path}": ${h.data_type} -> ${w.data_type}`);
    else if (w.global_field !== h.global_field) out.push(`change "${path}" from global field ${h.global_field} to ${w.global_field}`);
    if (w.multiple !== h.multiple) out.push(`change "${path}" from ${h.multiple ? "multiple" : "single"} to ${w.multiple ? "multiple" : "single"}`);
    if (w.ref_multiple !== h.ref_multiple) out.push(`change reference "${path}" from ${h.ref_multiple ? "many" : "one"} to ${w.ref_multiple ? "many" : "one"} entries`);
  }
  return out;
}

const fmt = (v) => (v === undefined ? "(missing)" : JSON.stringify(v).slice(0, 60));
function describeDiff(diff, limit = 8) {
  const lines = diff.slice(0, limit).map((d) => (d.kind === "added" ? `+ ${d.path}` : `~ ${d.path}: ${fmt(d.have)} -> ${fmt(d.want)}`));
  if (diff.length > limit) lines.push(`… and ${diff.length - limit} more`);
  return lines;
}

// ---------- payloads ----------
const gfPayload = (m) => ({ global_field: { title: m.json.title, uid: m.uid, description: m.json.description, schema: m.json.schema } });
const ctPayload = (json) => ({ content_type: { title: json.title, uid: json.uid, description: json.description, options: json.options, schema: json.schema } });
const modelBody = (json) => ({ title: json.title, description: json.description, schema: json.schema, ...(json.options ? { options: json.options } : {}) });

// ---------- plan ----------
const { models } = loadCatalog();
const byUid = new Map(models.map((m) => [m.uid, m]));
const order = buildPlan(models);

console.log(`${DRY_RUN ? "DRY RUN: nothing will be written." : "LIVE RUN: writing to the stack."}`);
console.log(`Target: region ${REGION} (${HOST}), stack api_key ${API_KEY.slice(0, 5)}…${API_KEY.slice(-3)}`);
console.log("Validation: OK\n");

const actions = [];
const blocked = [];

// Display titles must be unique per stack, across content types AND global fields together
// (the API rejects a global field titled like an existing content type). Find clashes before
// writing anything.
const listAll = async (path, key) => {
  const out = [];
  for (let skip = 0; ; skip += 100) {
    const page = (await api("GET", `${path}?limit=100&skip=${skip}`, undefined, path === "/global_fields" ? GF_HEADERS : {}))[key] ?? [];
    out.push(...page);
    if (page.length < 100) return out;
  }
};
const existingModels = [
  ...(await listAll("/content_types", "content_types")).map((e) => ({ ...e, kind: "content_type" })),
  ...(await listAll("/global_fields", "global_fields")).map((e) => ({ ...e, kind: "global_field" })),
];
const sameTitle = (a, b) => a.trim().toLowerCase() === b.trim().toLowerCase();
const titleClashes = [];
for (const m of models.filter((x) => x.kind !== "taxonomy")) {
  const other = existingModels.find((e) => !(e.kind === m.kind && e.uid === m.uid) && sameTitle(e.title, m.json.title));
  if (other) titleClashes.push(`${m.kind.replace("_", " ")} ${m.uid}: title "${m.json.title}" is already used by ${other.kind.replace("_", " ")} "${other.uid}"`);
}
if (titleClashes.length) {
  console.log("STOPPED: these display titles are already taken in the stack, so nothing was written:");
  for (const c of titleClashes) console.log(`  ${c}`);
  process.exit(3);
}

// Step 1: taxonomies
for (const uid of order.taxonomies) {
  const m = byUid.get(uid);
  const existing = await remote.taxonomy(uid);
  const existingTerms = existing ? await remote.terms(uid) : [];
  const want = m.json.taxonomy;
  const termOps = [];
  for (const t of m.json.terms ?? []) {
    const have = existingTerms.find((x) => x.uid === t.uid);
    if (!have) termOps.push({ op: "create", term: t });
    else if (have.name !== t.name || (have.parent_uid ?? null) !== (t.parent_uid ?? null)) termOps.push({ op: "update", term: t });
  }
  const extraTerms = existingTerms.filter((x) => !(m.json.terms ?? []).some((t) => t.uid === x.uid)).map((x) => x.uid);
  const taxChanged = existing && (existing.name !== want.name || (existing.description ?? "") !== (want.description ?? ""));
  actions.push({
    step: 1,
    kind: "taxonomy",
    uid,
    op: !existing ? "create" : taxChanged || termOps.length ? "update" : "unchanged",
    notes: [
      ...termOps.map((o) => `${o.op === "create" ? "+" : "~"} term ${o.term.uid}`),
      ...(extraTerms.length ? [`! terms in stack but not in repo (left alone): ${extraTerms.join(", ")}`] : []),
    ],
    run: async () => {
      if (!existing) await api("POST", "/taxonomies", { taxonomy: want });
      else if (taxChanged) await api("PUT", `/taxonomies/${uid}`, { taxonomy: { name: want.name, description: want.description } });
      for (const o of termOps) {
        if (o.op === "create") await api("POST", `/taxonomies/${uid}/terms`, { term: { uid: o.term.uid, name: o.term.name, parent_uid: o.term.parent_uid ?? null } });
        else await api("PUT", `/taxonomies/${uid}/terms/${o.term.uid}`, { term: { name: o.term.name, parent_uid: o.term.parent_uid ?? null } });
      }
    },
    verify: async () => {
      const t = await remote.taxonomy(uid);
      const terms = await remote.terms(uid);
      const missing = (m.json.terms ?? []).filter((x) => !terms.some((y) => y.uid === x.uid)).map((x) => `term ${x.uid}`);
      return [...leafDiff(want, t), ...missing.map((p) => ({ path: p, kind: "changed", want: "present", have: undefined }))];
    },
  });
}

// Step 2: placeholder content types (only when missing; an existing type is never cut back to a stub)
const ctRemote = new Map();
for (const uid of order.contentTypes) ctRemote.set(uid, await remote.contentType(uid));
const stubbed = new Set();
for (const uid of order.stubs) {
  const existing = ctRemote.get(uid);
  const stub = stubOf(byUid.get(uid).json);
  if (!existing) stubbed.add(uid);
  actions.push({
    step: 2,
    kind: "placeholder",
    uid,
    op: existing ? "unchanged" : "create",
    notes: existing ? ["already exists; no placeholder needed"] : [`fields: ${stub.schema.map((f) => f.uid).join(", ")}`],
    run: async () => api("POST", "/content_types", ctPayload(stub)),
    verify: async () => leafDiff(modelBody(stub), await remote.contentType(uid)),
  });
}

// Steps 3 and 4: global fields, then full content types
async function planModel(step, kind, uid) {
  const m = byUid.get(uid);
  const isGF = kind === "global field";
  let existing = isGF ? await remote.globalField(uid) : ctRemote.get(uid);
  // A content type created as a placeholder in step 2 is the starting point for step 4.
  if (!isGF && !existing && stubbed.has(uid)) existing = stubOf(m.json);
  const want = modelBody(m.json);
  const path = isGF ? `/global_fields/${uid}` : `/content_types/${uid}`;
  const payload = isGF ? gfPayload(m) : ctPayload(m.json);
  const headers = isGF ? GF_HEADERS : {};
  const fetchBack = isGF ? () => remote.globalField(uid) : () => remote.contentType(uid);

  if (!existing) {
    actions.push({
      step, kind, uid, op: "create",
      notes: [`${m.json.schema.length} top-level fields`],
      run: () => api("POST", isGF ? "/global_fields" : "/content_types", payload, headers),
      verify: async () => leafDiff(want, await fetchBack()),
    });
    return;
  }
  const destructive = destructiveChanges(existing.schema, m.json.schema);
  const approved = destructive.length && ALLOW_DESTRUCTIVE.has(uid);
  if (destructive.length && !approved) {
    blocked.push({ uid, kind, changes: destructive });
    actions.push({ step, kind, uid, op: "BLOCKED", notes: destructive });
    return;
  }
  const same = isSubset(want, existing) && fieldIndex(existing.schema).size === fieldIndex(m.json.schema).size;
  actions.push({
    step, kind, uid,
    op: same ? "unchanged" : stubbed.has(uid) ? "fill in" : "update",
    notes: same ? [] : [...destructive.map((c) => `APPROVED: ${c}`), ...describeDiff(leafDiff(want, existing))],
    run: () => api("PUT", path, payload, headers),
    verify: async () => leafDiff(want, await fetchBack()),
  });
}
for (const uid of order.globalFields) await planModel(3, "global field", uid);
for (const uid of order.contentTypes) await planModel(4, "content type", uid);

// ---------- print plan ----------
const STEP_NAMES = { 1: "Taxonomies", 2: "Placeholder content types", 3: "Global fields", 4: "Content types" };
for (const step of [1, 2, 3, 4]) {
  console.log(`Step ${step}: ${STEP_NAMES[step]}`);
  for (const a of actions.filter((x) => x.step === step)) {
    console.log(`  ${a.op.toUpperCase().padEnd(10)} ${a.uid}`);
    for (const n of a.notes) console.log(`               ${n}`);
  }
  console.log("");
}
const tally = actions.reduce((acc, a) => ((acc[a.op] = (acc[a.op] ?? 0) + 1), acc), {});
console.log(`Plan: ${Object.entries(tally).map(([k, v]) => `${v} ${k}`).join(", ")}`);

if (blocked.length) {
  console.log("\nSTOPPED: these changes could lose entry data or break GraphQL queries, so nothing was written:");
  for (const b of blocked) for (const c of b.changes) console.log(`  ${b.kind} ${b.uid}: ${c}`);
  console.log(`Get approval, then re-run with --allow-destructive=${[...new Set(blocked.map((b) => b.uid))].join(",")}`);
  process.exit(2);
}
if (DRY_RUN) {
  console.log("\nDry run complete. Run without --dry-run to apply.");
  process.exit(0);
}

// ---------- apply ----------
console.log("\nApplying…");
const readBack = [];
function printReadBack() {
  if (!readBack.length) return;
  console.log("\nRead-back differences (sent one value, the stack stored another or dropped it):");
  for (const { a, diff } of readBack) {
    console.log(`  ${a.kind} ${a.uid}`);
    for (const line of describeDiff(diff, 20)) console.log(`    ${line.replace(/^~ (.*): (.*) -> (.*)$/, "~ $1: sent $3, stored $2")}`);
  }
}
for (const a of actions) {
  if (a.op === "unchanged") continue;
  try {
    await a.run();
  } catch (e) {
    printReadBack();
    fail(`${a.kind} ${a.uid} (${a.op}) failed: ${e.message}\nStopped here. Steps before this one were applied; re-running is safe.`);
  }
  const diff = await a.verify();
  console.log(`  done  ${a.op.padEnd(9)} ${a.kind} ${a.uid}${diff.length ? `  (${diff.length} read-back difference${diff.length > 1 ? "s" : ""})` : ""}`);
  if (diff.length) readBack.push({ a, diff });
}
printReadBack();
console.log("\nBuild complete.");
