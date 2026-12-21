// Per-user preferences, one JSON file per GitHub user id.
import { mkdir, readFile, writeFile, rename } from "node:fs/promises";
import { join, resolve } from "node:path";

const DIR = resolve(process.env.DATA_DIR ?? "./data", "prefs");
const DEFAULTS = { repos: [] };
const REPO_RE = /^[\w.-]+\/([\w.-]+|\*)$/;

const file = (userId) => join(DIR, `${Number(userId)}.json`);

export async function getPrefs(userId) {
  try {
    const { repos } = JSON.parse(await readFile(file(userId), "utf8"));
    return { ...DEFAULTS, repos: repos ?? [] };
  } catch {
    return { ...DEFAULTS };
  }
}

export async function setPrefs(userId, input) {
  const repos = Array.isArray(input.repos) ? input.repos : [];
  const prefs = {
    repos: [...new Set(repos.filter((r) => typeof r === "string" && REPO_RE.test(r)).map((r) => r.toLowerCase()))].slice(0, 200),
  };
  await mkdir(DIR, { recursive: true });
  const tmp = `${file(userId)}.tmp`;
  await writeFile(tmp, JSON.stringify(prefs));
  await rename(tmp, file(userId));
  return prefs;
}
