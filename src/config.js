// Optional team settings from DATA_DIR/config.json (see config.example.json). Without the file the
// dashboard is generic: no review bot, no extra reviewer columns, no demo/comparison/build columns.
import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";

const FILE = join(resolve(process.env.DATA_DIR ?? "./data"), "config.json");

const DEFAULTS = {
  // GitHub login of a review bot whose findings are tracked ({ login, name }), or null
  bot: null,
  // extra review columns on "My PRs": column label -> GitHub logins whose approve counts for it
  reviewers: {},
  // demo / comparison page links read from an `<!-- artifact-links -->` block in the PR body
  artifacts: false,
  // iOS / Android build chips read from a `<!-- mobile-build-card:state {...} -->` bot comment
  builds: false,
  // path prefixes that make a comparison page / a demo or build stale when they change (empty: any file)
  uiPaths: [],
  appPaths: [],
  // regexes for files that never make a demo, comparison or build stale
  notShipped: ["__tests__/", "\\.test\\.[jt]sx?$", "\\.md$", "^docs/"],
};

const isStrings = (v) => Array.isArray(v) && v.every((x) => typeof x === "string");

function load() {
  let raw = {};
  try {
    raw = JSON.parse(readFileSync(FILE, "utf8"));
  } catch (err) {
    if (err.code !== "ENOENT") throw new Error(`Can't read ${FILE}: ${err.message}`);
  }
  const c = { ...DEFAULTS, ...raw };
  const bad = (k) => new Error(`${FILE}: invalid "${k}"`);
  if (c.bot && !(typeof c.bot.login === "string" && c.bot.login)) throw bad("bot");
  if (c.bot) c.bot = { login: c.bot.login, name: c.bot.name || c.bot.login };
  if (typeof c.reviewers !== "object" || c.reviewers === null || !Object.values(c.reviewers).every(isStrings)) throw bad("reviewers");
  c.reviewers = Object.fromEntries(Object.entries(c.reviewers).map(([k, v]) => [k, v.map((l) => l.toLowerCase())]));
  for (const k of ["uiPaths", "appPaths", "notShipped"]) if (!isStrings(c[k])) throw bad(k);
  c.notShippedRes = c.notShipped.map((s) => new RegExp(s));
  return c;
}

export const config = load();

// What the browser needs to lay out its columns
export const publicConfig = {
  bot: config.bot ? { name: config.bot.name } : null,
  reviewers: config.reviewers,
  artifacts: Boolean(config.artifacts),
  builds: Boolean(config.builds),
};
