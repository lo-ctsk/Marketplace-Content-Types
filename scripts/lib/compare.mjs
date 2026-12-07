// Comparing what the repo wants with what the stack has. Used by build.mjs and seed.mjs.
export const isObj = (v) => v !== null && typeof v === "object";
const keyedByUid = (arr) => arr.length > 0 && arr.every((x) => isObj(x) && "uid" in x);

/** True if every value in `want` is present and equal in `have`. Extra keys in `have` are ignored. */
export function isSubset(want, have) {
  if (Array.isArray(want)) {
    if (!Array.isArray(have) || have.length !== want.length) return false;
    if (keyedByUid(want)) return want.every((w) => isSubset(w, have.find((h) => h?.uid === w.uid)));
    return want.every((w, i) => isSubset(w, have[i]));
  }
  if (isObj(want)) return isObj(have) && Object.keys(want).every((k) => isSubset(want[k], have[k]));
  return want === have;
}

/** List values in `want` that differ from `have`, as readable paths. */
export function leafDiff(want, have, path = "", out = []) {
  if (Array.isArray(want) && keyedByUid(want)) {
    for (const w of want) {
      const h = Array.isArray(have) ? have.find((x) => x?.uid === w.uid) : undefined;
      if (h === undefined) out.push({ path: `${path}${w.uid}`, kind: "added" });
      else leafDiff(w, h, `${path}${w.uid}.`, out);
    }
  } else if (Array.isArray(want) || isObj(want)) {
    if (Array.isArray(want) && (!Array.isArray(have) || have.length !== want.length)) {
      out.push({ path: path.replace(/\.$/, ""), kind: "changed", want, have });
      return out;
    }
    for (const k of Object.keys(want)) {
      if (k === "uid") continue;
      leafDiff(want[k], have?.[k], `${path}${k}.`, out);
    }
  } else if (want !== have) {
    out.push({ path: path.replace(/\.$/, ""), kind: "changed", want, have });
  }
  return out;
}
