#!/usr/bin/env node
// Validate every schema file in schemas/ before anything touches a stack.
// Usage: node scripts/validate.mjs        (exit code 1 if any error)
import { loadCatalog, walkFields, globalFieldDeps, buildPlan, expandedFieldCount, topoSort } from "./lib/catalog.mjs";

// Documented limits (Contentstack docs, checked 2026-12-07):
//  - modular-blocks: max 5 Modular Blocks fields per content type; nesting max 2 levels
//  - global-fields-as-blocks-within-modular-blocks: max 25 global fields in a content type
//  - limitations-of-content-types: 100 fields per content type by default (500 on request).
//    Verified 2026-12-07: fields inside global fields count toward it.
//  - non-localizable: inside global fields, groups and modular blocks it is plan-dependent.
//    Verified 2026-12-07: a plan without it silently stores false.
const MAX_BLOCKS_FIELDS = 5;
const MAX_BLOCKS_NESTING = 2;
const MAX_GLOBAL_FIELDS_PER_CT = 25;
const DEFAULT_FIELD_LIMIT = 100;

const SNAKE = /^[a-z][a-z0-9_]*$/;
const MODEL_UID = /^cs_[a-z0-9_]+$/;
// Rule 3: model meaning, not presentation.
const PRESENTATION = /(^|_|\b)(colou?r|hex|px|pixels?|font|fonts|font_size)(_|\b|$)/i;
// Rule 5: short-text fields that need a character limit.
const NEEDS_LIMIT = /^(title|heading|subheading|eyebrow|label|summary|meta_title|meta_description|og_title|og_description|alt_text|caption|question|message)$/;

const errors = [];
const warnings = [];
const err = (file, path, msg) => errors.push(`${file}${path ? ` [${path}]` : ""}: ${msg}`);
const warn = (file, path, msg) => warnings.push(`${file}${path ? ` [${path}]` : ""}: ${msg}`);

const { models, parseErrors } = loadCatalog();
for (const p of parseErrors) err(p.file, "", `invalid JSON: ${p.message}`);

// ---------- 1. model UIDs ----------
const seenUids = new Map();
for (const m of models) {
  if (!m.uid) {
    err(m.file, "", "missing uid");
    continue;
  }
  if (!MODEL_UID.test(m.uid)) err(m.file, "", `uid "${m.uid}" must be snake_case with the cs_ prefix`);
  if (m.uid !== m.fileUid) err(m.file, "", `uid "${m.uid}" does not match file name`);
  if (seenUids.has(m.uid)) err(m.file, "", `uid "${m.uid}" also used in ${seenUids.get(m.uid)}`);
  seenUids.set(m.uid, m.file);
  if (m.kind !== "taxonomy") {
    if (!m.json.title) err(m.file, "", "missing title");
    if (!m.json.description) err(m.file, "", "missing description (shown to editors in the UI)");
    if (!Array.isArray(m.json.schema)) err(m.file, "", "schema must be an array");
  }
}

// Titles must be unique across content types and global fields together (the API enforces this).
const seenTitles = new Map();
for (const m of models.filter((x) => x.kind !== "taxonomy" && x.json.title)) {
  const t = m.json.title.trim().toLowerCase();
  if (seenTitles.has(t)) err(m.file, "", `title "${m.json.title}" also used by ${seenTitles.get(t)}; titles must be unique across content types and global fields`);
  else seenTitles.set(t, m.file);
}

const byKind = (k) => new Map(models.filter((m) => m.kind === k).map((m) => [m.uid, m]));
const taxonomies = byKind("taxonomy");
const globalFields = byKind("global_field");
const contentTypes = byKind("content_type");
const gfSchemas = new Map([...globalFields].map(([uid, m]) => [uid, m.json.schema]));

// ---------- taxonomy files ----------
for (const m of taxonomies.values()) {
  if (!m.json.taxonomy?.name) err(m.file, "", "taxonomy.name is required");
  const termUids = new Set();
  for (const t of m.json.terms ?? []) {
    if (!SNAKE.test(t.uid ?? "")) err(m.file, `terms.${t.uid}`, "term uid must be snake_case");
    if (termUids.has(t.uid)) err(m.file, `terms.${t.uid}`, "duplicate term uid");
    termUids.add(t.uid);
    if (t.parent_uid && !(m.json.terms ?? []).some((x) => x.uid === t.parent_uid)) err(m.file, `terms.${t.uid}`, `parent_uid "${t.parent_uid}" not found`);
  }
}

// ---------- 2. field checks for global fields and content types ----------
for (const m of [...globalFields.values(), ...contentTypes.values()]) {
  const isGF = m.kind === "global_field";
  let blocksFields = 0;

  // Unique field uids per schema level.
  const checkLevel = (schema, path) => {
    const seen = new Set();
    for (const f of schema ?? []) {
      if (seen.has(f.uid)) err(m.file, path, `duplicate field uid "${f.uid}"`);
      seen.add(f.uid);
      if (f.data_type === "group") checkLevel(f.schema, path ? `${path}.${f.uid}` : f.uid);
      if (f.data_type === "blocks") {
        const blockUids = new Set();
        for (const b of f.blocks ?? []) {
          if (blockUids.has(b.uid)) err(m.file, `${path}${f.uid}`, `duplicate block uid "${b.uid}"`);
          blockUids.add(b.uid);
          if (!SNAKE.test(b.uid ?? "")) err(m.file, `${f.uid}.${b.uid}`, "block uid must be snake_case");
          if (!b.title) err(m.file, `${f.uid}.${b.uid}`, "block needs a title");
          if (b.schema && b.reference_to) err(m.file, `${f.uid}.${b.uid}`, "block has both schema and reference_to");
          if (!b.schema && !b.reference_to) err(m.file, `${f.uid}.${b.uid}`, "block needs a schema or a reference_to");
          if (b.schema) checkLevel(b.schema, `${f.uid}.${b.uid}`);
        }
      }
    }
  };
  checkLevel(m.json.schema, "");

  walkFields(m.json.schema, (f, { path, blocksDepth }) => {
    const fm = f.field_metadata ?? {};

    // Naming (system fields title/url/taxonomies are fixed by Contentstack).
    if (!SNAKE.test(f.uid ?? "")) err(m.file, path, "field uid must be snake_case");
    if (/^cs_/.test(f.uid ?? "")) err(m.file, path, "field uids are not prefixed; only model uids use cs_");
    if (!f.display_name) err(m.file, path, "missing display_name");
    if (/^cs_/i.test(f.display_name ?? "")) err(m.file, path, "display names are plain English without a prefix");

    // Rule 5: help text on every field.
    if (!fm.instruction || !String(fm.instruction).trim()) err(m.file, path, "missing help text (field_metadata.instruction)");

    // Rule 3: no presentation fields.
    if (PRESENTATION.test(f.uid) || PRESENTATION.test(f.display_name ?? "")) err(m.file, path, "looks like a presentation field (color/hex/px/font); model meaning instead");

    // Rule 5: character limits on short text.
    const isPlainText = f.data_type === "text" && !f.enum && !fm.allow_rich_text && !fm.markdown;
    if (isPlainText && NEEDS_LIMIT.test(f.uid) && !(f.max > 0)) err(m.file, path, "short text field needs a character limit (max)");

    // Rule 5: enums need a valid default.
    if (f.enum) {
      const values = (f.enum.choices ?? []).map((c) => c.value);
      if (new Set(values).size !== values.length) err(m.file, path, "duplicate choice values");
      if (fm.default_value === undefined || fm.default_value === "") err(m.file, path, "select field needs a default value");
      else if (!values.includes(fm.default_value)) err(m.file, path, `default "${fm.default_value}" is not one of the choices`);
    }

    // Non-localizable inside a global field is plan-dependent; a Marketplace model can't rely on it.
    if (isGF && f.non_localizable) err(m.file, path, "non_localizable inside a global field depends on the customer's plan; leave it false");

    // max_instance only makes sense on multiple fields.
    if (f.max_instance && !f.multiple) err(m.file, path, "max_instance set but multiple is false");

    // Rule 6: every image goes through cs_media, which requires alt text.
    if (f.data_type === "file" && m.uid !== "cs_media") err(m.file, path, "use the cs_media global field instead of a bare file field, so alt text is required");

    // Rule 8: no taxonomy inside a global field.
    if (f.data_type === "taxonomy") {
      if (isGF) err(m.file, path, "global fields cannot contain a taxonomy field; put it on the content type");
      if (f.uid !== "taxonomies") err(m.file, path, 'the taxonomy field uid must be "taxonomies"');
      for (const t of f.taxonomies ?? []) if (!taxonomies.has(t.taxonomy_uid)) err(m.file, path, `taxonomy "${t.taxonomy_uid}" not found in schemas/taxonomies`);
    }

    // References must point at models in this repo.
    if (f.data_type === "reference" || f.data_type === "json") {
      for (const t of [].concat(f.reference_to ?? [])) {
        if (t === "sys_assets") continue;
        if (!contentTypes.has(t)) err(m.file, path, `reference_to "${t}" is not a content type in schemas/content-types`);
      }
      if (f.data_type === "reference" && ![].concat(f.reference_to ?? []).length) err(m.file, path, "reference field has no reference_to");
    }
    if (f.data_type === "global_field" && !globalFields.has(f.reference_to)) err(m.file, path, `global field "${f.reference_to}" not found in schemas/global-fields`);

    if (f.data_type === "blocks") {
      if (!isGF) blocksFields++;
      if (blocksDepth + 1 > MAX_BLOCKS_NESTING) err(m.file, path, `modular blocks nested deeper than ${MAX_BLOCKS_NESTING} levels`);
      for (const b of f.blocks ?? []) {
        if (b.reference_to && !globalFields.has(b.reference_to)) err(m.file, `${path}.${b.uid}`, `block global field "${b.reference_to}" not found`);
      }
    }
  });

  if (!isGF && blocksFields > MAX_BLOCKS_FIELDS) err(m.file, "", `${blocksFields} modular blocks fields; the limit is ${MAX_BLOCKS_FIELDS}`);
}

// ---------- 3. cs_media must require alt text ----------
const media = globalFields.get("cs_media");
if (!media) err("schemas/global-fields", "", "cs_media is missing");
else {
  const alt = media.json.schema.find((f) => f.uid === "alt_text");
  if (!alt || !alt.mandatory) err(media.file, "alt_text", "alt text must exist and be mandatory");
  const asset = media.json.schema.find((f) => f.data_type === "file");
  if (!asset) err(media.file, "", "cs_media needs a file field");
}

// ---------- 4. global field nesting must not loop ----------
try {
  topoSort([...globalFields.keys()], new Map([...globalFields].map(([u, m]) => [u, globalFieldDeps(m.json.schema)])));
} catch (e) {
  err("schemas/global-fields", "", e.message);
}

// ---------- 5. per content type limits ----------
const report = [];
for (const m of contentTypes.values()) {
  const direct = globalFieldDeps(m.json.schema).size;
  const all = new Set();
  const collect = (uid) => {
    if (all.has(uid)) return;
    all.add(uid);
    for (const d of globalFieldDeps(gfSchemas.get(uid) ?? [])) collect(d);
  };
  for (const d of globalFieldDeps(m.json.schema)) collect(d);
  const fields = expandedFieldCount(m.json.schema, gfSchemas);
  const strict = expandedFieldCount(m.json.schema, gfSchemas, { countBlockDefinitions: true });
  report.push({ uid: m.uid, direct, nested: all.size, fields, strict });
  if (direct > MAX_GLOBAL_FIELDS_PER_CT) err(m.file, "", `${direct} global fields used directly; the limit is ${MAX_GLOBAL_FIELDS_PER_CT}`);
  if (all.size > MAX_GLOBAL_FIELDS_PER_CT) warn(m.file, "", `${all.size} distinct global fields including nested ones; the documented limit is ${MAX_GLOBAL_FIELDS_PER_CT} (unclear whether nested ones count)`);
  if (strict > DEFAULT_FIELD_LIMIT) err(m.file, "", `${fields} fields after expanding global fields (${strict} counting block types); the default limit is ${DEFAULT_FIELD_LIMIT}, and Marketplace installs can't assume a raised limit`);
}

// ---------- output ----------
const counts = { taxonomy: taxonomies.size, global_field: globalFields.size, content_type: contentTypes.size };
console.log(`Checked ${models.length + parseErrors.length} files: ${counts.taxonomy} taxonomies, ${counts.global_field} global fields, ${counts.content_type} content types\n`);

console.log("Content type size:");
for (const r of report) console.log(`  ${r.uid.padEnd(18)} ${String(r.fields).padStart(4)} fields (${String(r.strict).padStart(3)} counting block types) of ${DEFAULT_FIELD_LIMIT}   ${String(r.direct).padStart(2)} global fields direct, ${String(r.nested).padStart(2)} incl. nested`);

if (!errors.length) {
  const plan = buildPlan(models);
  console.log("\nBuild order:");
  console.log(`  1. taxonomies:            ${plan.taxonomies.join(", ")}`);
  console.log(`  2. placeholder types:     ${plan.stubs.join(", ")}`);
  console.log(`  3. global fields:         ${plan.globalFields.join(", ")}`);
  console.log(`  4. full content types:    ${plan.contentTypes.join(", ")}`);
}

if (warnings.length) {
  console.log(`\n${warnings.length} warning(s):`);
  for (const w of warnings) console.log(`  ! ${w}`);
}
if (errors.length) {
  console.log(`\n${errors.length} error(s):`);
  for (const e of errors) console.log(`  x ${e}`);
  process.exit(1);
}
console.log("\nOK: all checks passed.");
