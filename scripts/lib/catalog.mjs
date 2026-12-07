// Shared helpers for reading the schema catalog in schemas/.
// Used by scripts/validate.mjs and scripts/build.mjs.
import { readdirSync, readFileSync } from "node:fs";
import { join, dirname, basename } from "node:path";
import { fileURLToPath } from "node:url";

export const REPO_ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
// SCHEMA_DIR can be overridden so the validator can be tested against a copy.
export const SCHEMA_DIR = process.env.SCHEMA_DIR ?? join(REPO_ROOT, "schemas");

export const KINDS = {
  taxonomy: "taxonomies",
  global_field: "global-fields",
  content_type: "content-types",
};

/**
 * Load every JSON file under schemas/. Parse errors are collected rather than thrown
 * so the validator can report all of them at once.
 */
export function loadCatalog() {
  const models = [];
  const parseErrors = [];
  for (const [kind, dir] of Object.entries(KINDS)) {
    const full = join(SCHEMA_DIR, dir);
    let files = [];
    try {
      files = readdirSync(full).filter((f) => f.endsWith(".json")).sort();
    } catch {
      continue;
    }
    for (const file of files) {
      const path = join(full, file);
      const rel = `schemas/${dir}/${file}`;
      try {
        const json = JSON.parse(readFileSync(path, "utf8"));
        const uid = kind === "taxonomy" ? json?.taxonomy?.uid : json?.uid;
        models.push({ kind, uid, file: rel, fileUid: basename(file, ".json"), json });
      } catch (err) {
        parseErrors.push({ file: rel, message: err.message });
      }
    }
  }
  return { models, parseErrors };
}

/**
 * Visit every field in a schema, including fields inside groups and inline modular blocks.
 * Global fields are NOT expanded here; use expandedFieldCount for that.
 * visitor(field, ctx) where ctx = { path, blocksDepth, inGroup }
 */
export function walkFields(schema, visitor, ctx = { path: "", blocksDepth: 0 }) {
  for (const field of schema ?? []) {
    const path = ctx.path ? `${ctx.path}.${field.uid}` : field.uid;
    visitor(field, { ...ctx, path });
    if (field.data_type === "group") {
      walkFields(field.schema, visitor, { ...ctx, path });
    }
    if (field.data_type === "blocks") {
      for (const block of field.blocks ?? []) {
        if (block.schema) {
          walkFields(block.schema, visitor, { ...ctx, path: `${path}.${block.uid}`, blocksDepth: ctx.blocksDepth + 1 });
        }
      }
    }
  }
}

/** UIDs of global fields used by a schema (as fields or as modular blocks). */
export function globalFieldDeps(schema) {
  const deps = new Set();
  walkFields(schema, (f) => {
    if (f.data_type === "global_field") deps.add(f.reference_to);
    if (f.data_type === "blocks") for (const b of f.blocks ?? []) if (b.reference_to) deps.add(b.reference_to);
  });
  return deps;
}

/** UIDs of content types referenced by reference fields or JSON RTE embeds in a schema. */
export function contentTypeDeps(schema) {
  const deps = new Set();
  walkFields(schema, (f) => {
    if (f.data_type === "reference" || f.data_type === "json") {
      for (const t of [].concat(f.reference_to ?? [])) if (t !== "sys_assets") deps.add(t);
    }
  });
  return deps;
}

/** Topological sort. deps: Map<uid, Set<uid>>. Throws on a cycle. */
export function topoSort(uids, deps) {
  const order = [];
  const state = new Map();
  const visit = (uid, trail) => {
    if (state.get(uid) === "done") return;
    if (state.get(uid) === "visiting") throw new Error(`dependency cycle: ${[...trail, uid].join(" -> ")}`);
    state.set(uid, "visiting");
    for (const d of [...(deps.get(uid) ?? [])].sort()) if (uids.includes(d)) visit(d, [...trail, uid]);
    state.set(uid, "done");
    order.push(uid);
  };
  for (const uid of [...uids].sort()) visit(uid, []);
  return order;
}

/**
 * Work out the build plan:
 *  1. taxonomies
 *  2. placeholder ("stub") content types for every content type a global field points at,
 *     because the API rejects a reference to a content type that does not exist yet
 *  3. global fields, children before parents
 *  4. full content types, referenced types first
 */
export function buildPlan(models) {
  const gfs = models.filter((m) => m.kind === "global_field");
  const cts = models.filter((m) => m.kind === "content_type");
  const taxonomies = models.filter((m) => m.kind === "taxonomy").map((m) => m.uid);

  const gfDeps = new Map(gfs.map((m) => [m.uid, globalFieldDeps(m.json.schema)]));
  const globalFields = topoSort(gfs.map((m) => m.uid), gfDeps);

  const stubs = new Set();
  for (const m of gfs) for (const ct of contentTypeDeps(m.json.schema)) stubs.add(ct);

  // A content type must come after the content types it references, unless that target
  // already exists as a stub.
  const ctDeps = new Map(
    cts.map((m) => [m.uid, new Set([...contentTypeDeps(m.json.schema)].filter((d) => d !== m.uid && !stubs.has(d)))])
  );
  const contentTypes = topoSort(cts.map((m) => m.uid), ctDeps);

  return { taxonomies, stubs: [...stubs].sort(), globalFields, contentTypes };
}

/** Minimal version of a content type: just its title and URL fields. */
export function stubOf(ct) {
  return {
    ...ct,
    schema: ct.schema.filter((f) => f.uid === "title" || f.uid === "url"),
  };
}

/**
 * Count fields after expanding global fields. The stack counts global field contents toward
 * its 100-field limit (confirmed: a 106-field cs_page was rejected). Whether each block
 * definition also counts is unknown, so countBlockDefinitions gives the stricter count.
 * gfByUid: Map<global field uid, schema array>
 */
export function expandedFieldCount(schema, gfByUid, { countBlockDefinitions = false } = {}) {
  const seen = [];
  let count = 0;
  const countIn = (s, trail) => {
    for (const f of s ?? []) {
      count++;
      if (f.data_type === "group") countIn(f.schema, trail);
      if (f.data_type === "global_field") expand(f.reference_to, trail);
      if (f.data_type === "blocks") {
        for (const b of f.blocks ?? []) {
          if (countBlockDefinitions) count++;
          if (b.schema) countIn(b.schema, trail);
          if (b.reference_to) expand(b.reference_to, trail);
        }
      }
    }
  };
  const expand = (uid, trail) => {
    if (trail.includes(uid)) return; // cycle; reported elsewhere
    const schema = gfByUid.get(uid);
    if (schema) countIn(schema, [...trail, uid]);
  };
  countIn(schema, seen);
  return count;
}
