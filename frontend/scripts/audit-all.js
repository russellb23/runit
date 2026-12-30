#!/usr/bin/env node
/**
 * Runs the UI interactivity audit (scripts/ui-audit.js) over every component file under app/.
 *
 *   npm run audit:ui            (from frontend/)
 *
 * Exits 1 if any file has a failure. Files with nothing to report are not listed.
 */
const { spawnSync } = require("child_process");
const fs = require("fs");
const path = require("path");

const root = path.join(__dirname, "..", "app");
const walk = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(dir, e.name)) : [path.join(dir, e.name)]));
const files = walk(root).filter((f) => f.endsWith(".tsx")).sort();

let failures = 0, warnings = 0;
for (const file of files) {
  const rel = path.relative(path.join(__dirname, ".."), file).split(path.sep).join("/");
  const r = spawnSync(process.execPath, [path.join(__dirname, "ui-audit.js"), rel], { cwd: path.join(__dirname, ".."), encoding: "utf8" });
  const out = r.stdout || "";
  const f = Number((out.match(/FAILURES: (\d+)/) || [])[1] || 0), w = Number((out.match(/WARNINGS \(review\): (\d+)/) || [])[1] || 0);
  failures += f; warnings += w;
  if (f || w || r.status > 1) console.log(`--- ${rel}\n${out.trim()}${r.stderr ? "\n" + r.stderr : ""}\n`);
}
console.log(`audited ${files.length} component files`);
console.log(`FAILURES: ${failures}`);
console.log(`WARNINGS (review): ${warnings}`);
process.exit(failures ? 1 : 0);
