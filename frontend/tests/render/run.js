#!/usr/bin/env node
/**
 * Render regression test: does the console still show the same screens and make the same API requests?
 *
 *   npm install --no-save esbuild jsdom     # once: test-only tools, deliberately not in package.json
 *   npm run test:render                     # compare with the recorded fingerprints (about 3 minutes)
 *   npm run test:render -- --update         # accept the current behaviour as the new reference
 *
 * It bundles app/page.tsx, runs it in a simulated browser (jsdom, real React) against a scripted fake server
 * (fixtures.js), and for five sessions (owner, admin, responder, viewer, and sign-in with a forced password
 * change) clicks through every page, opens every dialog, fills in and submits its forms and presses its buttons.
 * Time is virtual, so the result does not depend on how fast the machine is. After every step it fingerprints the
 * page (a hash of its HTML), and it records the sequence of API requests. golden.json holds those fingerprints.
 *
 * A failure names the steps whose screens changed. If the change is intended (you changed the UI on purpose),
 * review it and run with --update. If it is not, you have found an unintended change.
 */
const fs = require("fs");
const os = require("os");
const path = require("path");
const crypto = require("crypto");
const { spawnSync } = require("child_process");

const frontend = path.join(__dirname, "..", "..");
const goldenFile = path.join(__dirname, "golden.json");
const update = process.argv.includes("--update");

let esbuild;
try {
  esbuild = require("esbuild");
  require("jsdom");
} catch {
  console.error("The render test needs esbuild and jsdom (test-only, so not in package.json).\nInstall them with:  npm install --no-save esbuild jsdom");
  process.exit(2);
}

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "relayops-render-"));
const bundle = path.join(tmp, "app.cjs");
esbuild.buildSync({
  entryPoints: [path.join(frontend, "app", "page.tsx")], outfile: bundle, bundle: true, platform: "node", format: "cjs", jsx: "automatic", target: "node22",
  external: ["react", "react-dom", "react/jsx-runtime", "react/jsx-dev-runtime", "react-dom/client"], loader: { ".css": "empty" }, logLevel: "error",
});

const SCENARIOS = { A: "owner", E: "admin", D: "responder", C: "viewer", B: "sign-in and forced password change" };
const sha = (s) => crypto.createHash("sha256").update(s).digest("hex").slice(0, 16);
const current = {};
for (const [id, label] of Object.entries(SCENARIOS)) {
  const out = path.join(tmp, `${id}.json`);
  const started = Date.now();
  const r = spawnSync(process.execPath, [path.join(__dirname, "harness.js"), bundle, id, out], { cwd: frontend, encoding: "utf8", env: { ...process.env, NODE_PATH: path.join(frontend, "node_modules"), TZ: "UTC" }, timeout: 280000 });
  if (r.status !== 0 || !fs.existsSync(out)) { console.error(`scenario ${id} (${label}) failed to run:\n${(r.stdout || "") + (r.stderr || "")}`); process.exit(2); }
  const rec = JSON.parse(fs.readFileSync(out, "utf8"));
  current[id] = { label, steps: rec.order.map((n) => [n, sha(rec.snaps[n] || "")]), requests: sha(JSON.stringify(rec.calls)), request_count: rec.calls.length, console_errors: rec.errors };
  console.log(`  ${id} ${label.padEnd(36)} ${String(rec.order.length).padStart(4)} screens, ${String(rec.calls.length).padStart(4)} requests  (${((Date.now() - started) / 1000).toFixed(0)}s)`);
}

if (update || !fs.existsSync(goldenFile)) {
  fs.writeFileSync(goldenFile, JSON.stringify(current) + "\n");
  console.log(`recorded ${Object.values(current).reduce((n, s) => n + s.steps.length, 0)} screen fingerprints in tests/render/golden.json`);
  process.exit(0);
}

const golden = JSON.parse(fs.readFileSync(goldenFile, "utf8"));
let problems = 0;
for (const id of Object.keys(SCENARIOS)) {
  const g = golden[id], c = current[id];
  if (!g) { console.log(`DIFF ${id}: no recorded reference (run with --update)`); problems++; continue; }
  const gm = new Map(g.steps), cm = new Map(c.steps);
  const changed = [...cm].filter(([n, h]) => gm.has(n) && gm.get(n) !== h).map(([n]) => n);
  const added = [...cm.keys()].filter((n) => !gm.has(n)), removed = [...gm.keys()].filter((n) => !cm.has(n));
  if (changed.length || added.length || removed.length) {
    problems++;
    console.log(`DIFF ${id} (${c.label}): ${changed.length} screens changed, ${added.length} new, ${removed.length} gone`);
    for (const n of changed.slice(0, 8)) console.log(`     changed: ${n}`);
    for (const n of added.slice(0, 4)) console.log(`     new:     ${n}`);
    for (const n of removed.slice(0, 4)) console.log(`     gone:    ${n}`);
  }
  if (g.requests !== c.requests) { problems++; console.log(`DIFF ${id}: the sequence of API requests changed (${g.request_count} before, ${c.request_count} now)`); }
  if (JSON.stringify(g.console_errors) !== JSON.stringify(c.console_errors)) { problems++; console.log(`DIFF ${id}: console errors changed: ${JSON.stringify(c.console_errors)}`); }
}
console.log(problems ? `${problems} difference${problems > 1 ? "s" : ""}. If intended, review and run: npm run test:render -- --update` : "render test passed: every screen and API request matches the recorded reference");
process.exit(problems ? 1 : 0);
