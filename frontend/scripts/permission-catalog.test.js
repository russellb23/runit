#!/usr/bin/env node
/**
 * Verifies the permission catalog (src/permissions/catalog.json) against the real code.
 *
 *   npm run test:permissions     (from frontend/)
 *
 * It parses the Rust routes and handlers and the frontend navigation, and checks that:
 *  - every route is either governed by exactly one capability or listed as unprotected, and nothing in the
 *    catalog refers to a route that no longer exists;
 *  - each capability's default roles equal what its handlers' require_role calls demand today, so a tenant
 *    that never changes anything sees no change in behaviour (handlers with no role check allow every role);
 *  - capabilities are well formed (owner always allowed, editable roles sensible, requirements exist);
 *  - the navigation items named in the catalog exist in the UI, and every navigation item is accounted for.
 */
const fs = require("fs");
const path = require("path");

const root = path.resolve(__dirname, "..", "..");
const read = (p) => fs.readFileSync(path.join(root, p), "utf8");
const walk = (dir) =>
  fs
    .readdirSync(path.join(root, dir), { withFileTypes: true })
    .flatMap((e) =>
      e.isDirectory() ? walk(path.join(dir, e.name)) : [path.join(dir, e.name)],
    );
const catalog = JSON.parse(read("src/permissions/catalog.json"));
const rustFiles = walk("src").filter((f) => f.endsWith(".rs"));
const rust = Object.fromEntries(rustFiles.map((f) => [f, read(f)]));
const allRust = Object.values(rust).join("\n");

let failures = 0,
  checks = 0;
const check = (ok, message) => {
  checks++;
  if (!ok) {
    failures++;
    console.log("  FAIL", message);
  }
};

// ---- constants such as `const READERS: [&str; 4] = ["owner", ...]`
const consts = {};
for (const m of allRust.matchAll(
  /const\s+(\w+)\s*:\s*\[&str;\s*\d+\]\s*=\s*\[([^\]]*)\]/g,
))
  consts[m[1]] = [...m[2].matchAll(/"(\w+)"/g)].map((x) => x[1]);

// ---- routes: `.route("path", get(a).post(b))`
function balanced(text, open) {
  let depth = 0;
  for (let i = open; i < text.length; i++) {
    if (text[i] === "(") depth++;
    else if (text[i] === ")" && --depth === 0) return text.slice(open + 1, i);
  }
  return "";
}
const routes = [];
for (const file of rustFiles.filter(
  (f) => f.startsWith("src/routes/") || f === "src/main.rs",
)) {
  const text = rust[file];
  for (const m of text.matchAll(/\.route\(/g)) {
    const args = balanced(text, m.index + ".route".length);
    const p = args.match(/^\s*"([^"]+)"\s*,([\s\S]*)$/);
    if (!p) continue;
    for (const h of p[2].matchAll(
      /\b(get|post|put|delete|patch)\(\s*(?:[\w:]*::)?(\w+)\s*\)/g,
    ))
      routes.push({
        method: h[1].toUpperCase(),
        path: p[1],
        handler: h[2],
        file,
      });
  }
}

// ---- roles each handler requires
const DELEGATES = {
  accept_assignment: "decide_assignment",
  decline_assignment: "decide_assignment",
};
function functionBody(name) {
  // top-level functions only (column 0), so an indented test helper with the same name is never mistaken for a handler
  const m = new RegExp(
    `^(?:pub\\(crate\\)\\s+)?(?:async\\s+)?fn\\s+${name}\\s*[<(]`,
    "m",
  ).exec(allRust);
  if (!m) return null;
  const rest = allRust.slice(m.index);
  const end = rest
    .slice(10)
    .search(/\n(?:pub\(crate\) )?(?:async )?fn |\n#\[derive|\n\}\n/);
  return end < 0 ? rest : rest.slice(0, end + 10);
}
function rolesOf(name) {
  let body = functionBody(DELEGATES[name] || name);
  if (body === null) return { found: false, lists: [] };
  const lists = [];
  for (const m of body.matchAll(
    /require_role\(\s*&?headers\s*,\s*(&?\[[^\]]*\]|&\w+)\s*\)/g,
  )) {
    const arg = m[1].replace(/^&/, "");
    lists.push(
      arg.startsWith("[")
        ? [...arg.matchAll(/"(\w+)"/g)].map((x) => x[1])
        : consts[arg] || [`?${arg}`],
    );
  }
  return { found: true, lists };
}

const protectedRoutes = {};
for (const c of catalog.capabilities)
  for (const r of c.api) {
    (protectedRoutes[r] = protectedRoutes[r] || []).push(c.id);
  }
const unprotected = new Set(catalog.unprotected);
const routeKeys = new Set(routes.map((r) => `${r.method} ${r.path}`));

console.log(
  `routes found in the Rust source: ${routes.length}; catalog: ${catalog.capabilities.length} capabilities, ${Object.keys(protectedRoutes).length} governed routes, ${unprotected.size} unprotected`,
);
for (const r of routes) {
  const key = `${r.method} ${r.path}`;
  const owners = protectedRoutes[key] || [];
  check(
    owners.length + (unprotected.has(key) ? 1 : 0) === 1,
    `route ${key} (${r.handler}) must be governed by exactly one capability or be listed as unprotected (found ${owners.length} capability, unprotected=${unprotected.has(key)})`,
  );
}
for (const key of Object.keys(protectedRoutes))
  check(
    routeKeys.has(key),
    `catalog route ${key} does not exist in the Rust routes`,
  );
for (const key of unprotected)
  check(
    routeKeys.has(key),
    `unprotected route ${key} does not exist in the Rust routes`,
  );
for (const key of Object.keys(protectedRoutes))
  check(
    protectedRoutes[key].length === 1,
    `route ${key} is governed by more than one capability`,
  );

// ---- default roles must equal what handlers require today
const ALL = catalog.roles;
for (const r of routes) {
  const key = `${r.method} ${r.path}`;
  const [capId] = protectedRoutes[key] || [];
  if (!capId) continue;
  const cap = catalog.capabilities.find((c) => c.id === capId);
  const { found, lists } = rolesOf(r.handler);
  check(found, `handler ${r.handler} for ${key} was not found in the source`);
  const want = [...cap.default_roles].sort().join(",");
  if (lists.length === 0) {
    check(
      want === [...ALL].sort().join(","),
      `${key}: ${r.handler} has no role check, so every authenticated role can call it today, but ${capId} defaults to ${want}`,
    );
  } else {
    for (const list of lists)
      check(
        [...list].sort().join(",") === want,
        `${key}: ${r.handler} requires [${list}] but ${capId} defaults to [${cap.default_roles}]`,
      );
  }
}

// ---- structure
const ids = catalog.capabilities.map((c) => c.id);
check(new Set(ids).size === ids.length, "capability ids are unique");
check(catalog.roles[0] === "owner", "owner is the first role");
const EDITABLE_OK = ["admin", "responder", "viewer", "integration"];
const READ_ONLY_FOR_INTEGRATION = new Set([
  "relays.view",
  "relays.create",
  "analytics.counts",
  "routes.view",
  "schedules.view",
]);
for (const c of catalog.capabilities) {
  const at = `[${c.id}]`;
  check(/^[a-z]+\.[a-z]+$/.test(c.id), `${at} id looks like group.action`);
  check(
    c.label && c.description && c.group,
    `${at} has a label, description, and group`,
  );
  check(
    c.api.length > 0 && c.ui.length > 0,
    `${at} lists API routes and UI elements`,
  );
  check(
    c.default_roles.includes("owner"),
    `${at} the owner always has it by default`,
  );
  check(
    c.default_roles.every((r) => ALL.includes(r)),
    `${at} default roles are known roles`,
  );
  check(
    c.editable_roles.every((r) => EDITABLE_OK.includes(r)),
    `${at} only admin, responder, viewer, or integration can be edited (never owner)`,
  );
  check(
    !c.editable_roles.includes("integration") ||
      READ_ONLY_FOR_INTEGRATION.has(c.id),
    `${at} integration keys may only be given alert creation and read access`,
  );
  check(
    !c.sensitive || c.editable_roles.every((r) => r === "admin"),
    `${at} sensitive capabilities can only be revoked from admins, never granted further`,
  );
  for (const q of c.requires)
    check(ids.includes(q) && q !== c.id, `${at} requirement ${q} exists`);
  check(
    !c.default_roles.includes("integration") ||
      c.editable_roles.includes("integration"),
    `${at} integration's default access can be switched off`,
  );
}
check(
  catalog.capabilities.find((c) => c.id === "permissions.manage").editable_roles
    .length === 0,
  "permissions.manage cannot be delegated",
);
// requirements: a role holding a capability by default also holds what it requires, so defaults never start out half-working
for (const c of catalog.capabilities)
  for (const q of c.requires) {
    const need = catalog.capabilities.find((x) => x.id === q);
    for (const role of c.default_roles)
      check(
        need.default_roles.includes(role),
        `[${c.id}] default role ${role} lacks required capability ${q}`,
      );
  }

// ---- navigation in the UI
const page = read("frontend/app/page.tsx");
const nav = page.slice(
  page.indexOf('<nav className="navigation"'),
  page.indexOf("</nav>"),
);
const navLabels = [...nav.matchAll(/<span>([^<]{3,40})<\/span><\/button>/g)]
  .map((m) => m[1])
  .filter(
    (l) => !/^(Operations|Insights|People|Routing|Administration)$/.test(l),
  );
const named = new Set(
  catalog.capabilities.flatMap((c) =>
    c.ui.filter((u) => u.startsWith("nav:")).map((u) => u.slice(4)),
  ),
);
const ALWAYS = new Set(["Account & sessions", "Settings", "Sign out"]);
for (const label of named)
  check(
    navLabels.includes(label),
    `the catalog names navigation item "${label}" but the UI has no such item`,
  );
for (const label of navLabels)
  check(
    named.has(label) || ALWAYS.has(label),
    `navigation item "${label}" is not governed by any capability (and is not on the always-visible list)`,
  );

// ---- the UI gates each navigation item with the capability the catalog says governs it, and only uses real capability ids
for (const c of catalog.capabilities)
  for (const u of c.ui.filter((x) => x.startsWith("nav:"))) {
    const label = u.slice(4);
    const spanAt = nav.indexOf(`<span>${label}</span></button>`);
    if (spanAt < 0) continue; // already reported above
    const buttonAt = nav.lastIndexOf("<button", spanAt);
    const before = nav.slice(Math.max(0, buttonAt - 60), buttonAt);
    const gate = [...before.matchAll(/\{can\("([a-z.]+)"\)&&/g)].pop();
    check(
      gate && gate[1] === c.id,
      `navigation item "${label}" must be shown only with ${c.id}, but the UI gates it with ${gate ? gate[1] : "nothing"}`,
    );
  }
const usedInUi = new Set(
  [...page.matchAll(/\bcan\("([^"]+)"\)/g)].map((m) => m[1]),
);
for (const id of usedInUi)
  check(
    ids.includes(id),
    `the UI checks can("${id}"), which is not a capability in the catalog (it would always be false)`,
  );
const NEVER_USED_IN_UI = new Set(["relays.view"]); // placeholder for capabilities that legitimately have no UI check
for (const c of catalog.capabilities)
  check(
    usedInUi.has(c.id) ||
      c.ui.every((u) => !u.startsWith("nav:")) ||
      NEVER_USED_IN_UI.has(c.id),
    `${c.id} names a menu item but the UI never checks it`,
  );
console.log(`UI checks reference ${usedInUi.size} distinct capabilities`);

console.log(`${checks} checks, ${failures} failure(s)`);
process.exit(failures ? 1 : 0);
