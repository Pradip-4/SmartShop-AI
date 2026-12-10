// Run from the project root before deploying:   node check-imports.js
// Windows ignores capital letters in file names, but the hosting servers (Linux) do not.
// This finds imports whose file name does not match EXACTLY, and stray files without an extension.
const fs = require("fs");
const path = require("path");

const ROOTS = ["client/src", "server"];
const SKIP = new Set(["node_modules", "dist", ".git"]);
const EXTENSIONS = ["", ".js", ".jsx", ".json", ".mjs", ".cjs"];
const IMPORT_RE = /(?:require\(\s*|from\s+|import\s*\(\s*|import\s+)(["'])(\.{1,2}\/[^"']*)\1/g;

function walk(dir, all = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (SKIP.has(entry.name)) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, all);
    else all.push(full);
  }
  return all;
}

// True only if every part of the path exists with exactly this letter case
function existsExact(target) {
  const parts = path.resolve(target).split(path.sep);
  let current = parts[0] === "" ? path.sep : parts[0] + path.sep;
  for (const part of parts.slice(1)) {
    if (!part) continue;
    let names;
    try {
      names = fs.readdirSync(current);
    } catch {
      return false;
    }
    if (!names.includes(part)) return false;
    current = path.join(current, part);
  }
  return true;
}

function resolves(fromFile, spec) {
  const base = path.resolve(path.dirname(fromFile), spec);
  const candidates = EXTENSIONS.map((ext) => base + ext);
  [".js", ".jsx"].forEach((ext) => candidates.push(path.join(base, `index${ext}`)));
  return candidates.some((c) => existsExact(c) && fs.statSync(c).isFile());
}

const problems = [];
let checked = 0;

for (const root of ROOTS) {
  if (!fs.existsSync(root)) continue;
  for (const file of walk(root)) {
    const name = path.basename(file);

    // A file like "forecastRoutes" (no .js) is loaded instead of "forecastRoutes.js" and is usually empty
    if (!name.includes(".")) {
      problems.push(`${file}: file has no extension (rename it or delete it)`);
      continue;
    }

    if (!/\.(js|jsx|cjs|mjs)$/.test(name)) continue;
    const text = fs.readFileSync(file, "utf8");
    for (const match of text.matchAll(IMPORT_RE)) {
      checked++;
      if (!resolves(file, match[2])) {
        problems.push(`${file}: cannot find "${match[2]}" (check spelling and capital letters)`);
      }
    }
  }
}

console.log(`Checked ${checked} imports.`);
if (problems.length) {
  console.log(`\n${problems.length} problem(s):`);
  problems.forEach((p) => console.log(" - " + p));
  process.exit(1);
}
console.log("All imports match their file names exactly. Safe to deploy.");