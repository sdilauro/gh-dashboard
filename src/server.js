import http from "node:http";
import { readFile } from "node:fs/promises";
import { join, extname, normalize } from "node:path";
import { exchangeCode, refreshToken, viewer, pendingPRs, myPRs, assignedIssues, searchRepos, GitHubError } from "./github.js";
import { sealSession, readSession, clearSession, getCookie, cookie } from "./session.js";
import { config, publicConfig } from "./config.js";
import { getPrefs, setPrefs } from "./prefs.js";

const { PORT = "3400", BASE_URL, GITHUB_CLIENT_ID, GITHUB_CLIENT_SECRET, SESSION_SECRET, GITHUB_APP_SLUG } = process.env;
for (const [k, v] of Object.entries({ BASE_URL, GITHUB_CLIENT_ID, GITHUB_CLIENT_SECRET, SESSION_SECRET })) {
  if (!v) throw new Error(`Missing env var ${k}`);
}

const PUBLIC_DIR = new URL("../public/", import.meta.url).pathname;
// Only for a classic OAuth App (repo: private repos; read:org: org membership). A GitHub App
// (GITHUB_APP_SLUG set) has fixed read-only permissions and limits access to the repos it's installed on.
const SCOPES = "repo read:org";
const REFRESH_MARGIN_MS = 60_000;
const PR_CACHE_MS = 30_000;
const prCache = new Map(); // "kind:login" -> { at, prs }

async function cachedPRs(kind, login, fresh, load) {
  const key = `${kind}:${login}`;
  const cached = prCache.get(key);
  if (!fresh && cached && Date.now() - cached.at < PR_CACHE_MS) return cached;
  const entry = { at: Date.now(), prs: await load() };
  prCache.set(key, entry);
  return entry;
}

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".ico": "image/x-icon",
  ".json": "application/json",
};

function send(res, status, body, headers = {}) {
  res.writeHead(status, headers);
  res.end(body);
}

function json(res, status, data, headers = {}) {
  send(res, status, JSON.stringify(data), { "Content-Type": "application/json", "Cache-Control": "no-store", ...headers });
}

function redirect(res, location, cookies = []) {
  send(res, 302, "", { Location: location, "Set-Cookie": cookies });
}

async function readJson(req) {
  let body = "";
  for await (const chunk of req) {
    body += chunk;
    if (body.length > 64_000) throw new GitHubError(413, "Body too large");
  }
  return JSON.parse(body || "{}");
}

async function serveStatic(req, res, pathname) {
  const rel = normalize(pathname === "/" ? "/index.html" : pathname).replace(/^(\.\.[/\\])+/, "");
  try {
    const data = await readFile(join(PUBLIC_DIR, rel));
    const ext = extname(rel);
    send(res, 200, data, {
      "Content-Type": MIME[ext] ?? "application/octet-stream",
      // small files; always fresh so a deploy never mixes new HTML with stale JS
      "Cache-Control": "no-cache",
    });
  } catch {
    send(res, 404, "Not found", { "Content-Type": "text/plain" });
  }
}

async function handle(req, res) {
  const url = new URL(req.url, BASE_URL);
  const { pathname } = url;

  if (pathname === "/auth/login") {
    const state = crypto.randomUUID();
    const gh = new URL("https://github.com/login/oauth/authorize");
    gh.searchParams.set("client_id", GITHUB_CLIENT_ID);
    gh.searchParams.set("redirect_uri", `${BASE_URL}/auth/callback`);
    if (!GITHUB_APP_SLUG) gh.searchParams.set("scope", SCOPES);
    gh.searchParams.set("state", state);
    return redirect(res, gh.toString(), [cookie("oauth_state", state, 600)]);
  }

  if (pathname === "/auth/callback") {
    const code = url.searchParams.get("code");
    const state = url.searchParams.get("state");
    if (!code || !state || state !== getCookie(req, "oauth_state")) {
      const es = req.headers["accept-language"]?.toLowerCase().startsWith("es");
      const message = es ? "Estado de OAuth inválido. Volvé a intentar." : "Invalid OAuth state. Please try again.";
      return send(res, 400, message, { "Content-Type": "text/plain; charset=utf-8" });
    }
    const { token, refreshToken: refresh, tokenExp } = await exchangeCode(GITHUB_CLIENT_ID, GITHUB_CLIENT_SECRET, code);
    const me = await viewer(token);
    const session = await sealSession(
      { token, refreshToken: refresh, tokenExp, login: me.login, id: me.id, name: me.name, avatarUrl: me.avatar_url },
      SESSION_SECRET,
    );
    return redirect(res, "/", [session, cookie("oauth_state", "", 0)]);
  }

  if (pathname === "/auth/logout") {
    return redirect(res, "/", [clearSession()]);
  }

  if (pathname.startsWith("/api/")) {
    const s = await readSession(req, SESSION_SECRET);
    if (!s) return json(res, 401, { error: "unauthenticated" });

    if (s.tokenExp && s.tokenExp - Date.now() < REFRESH_MARGIN_MS) {
      if (!s.refreshToken) throw new GitHubError(401, "token expired");
      const fresh = await refreshToken(GITHUB_CLIENT_ID, GITHUB_CLIENT_SECRET, s.refreshToken);
      Object.assign(s, fresh);
      // writeHead merges this with the headers of whichever response follows
      res.setHeader("Set-Cookie", await sealSession(s, SESSION_SECRET));
    }

    if (pathname === "/api/me") {
      const installUrl = GITHUB_APP_SLUG ? `https://github.com/apps/${GITHUB_APP_SLUG}/installations/new` : null;
      return json(res, 200, { login: s.login, name: s.name, avatarUrl: s.avatarUrl, installUrl });
    }

    if (pathname === "/api/config") return json(res, 200, publicConfig);

    if (pathname === "/api/prefs" && req.method === "GET") {
      return json(res, 200, await getPrefs(s.id));
    }

    if (pathname === "/api/prefs" && req.method === "PUT") {
      return json(res, 200, await setPrefs(s.id, await readJson(req)));
    }

    const lists = {
      "/api/mine": () => myPRs(s.token, s.login, config),
      "/api/pending": () => pendingPRs(s.token, s.login, config),
      "/api/tasks": () => assignedIssues(s.token, s.login),
    };
    if (lists[pathname]) {
      const kind = pathname.slice("/api/".length);
      const { at, prs } = await cachedPRs(kind, s.login, url.searchParams.has("fresh"), lists[pathname]);
      return json(res, 200, { prs, fetchedAt: at });
    }

    if (pathname === "/api/repos/search") {
      const q = (url.searchParams.get("q") ?? "").trim();
      if (q.length < 2) return json(res, 200, []);
      return json(res, 200, await searchRepos(s.token, s.login, q));
    }

    return json(res, 404, { error: "not_found" });
  }

  if (req.method !== "GET" && req.method !== "HEAD") return send(res, 405, "");
  return serveStatic(req, res, pathname);
}

http
  .createServer((req, res) => {
    handle(req, res).catch((err) => {
      const status = err instanceof GitHubError ? err.status : 500;
      console.error(req.method, req.url, status, err.message);
      // A revoked/expired GitHub token surfaces as 401: drop the session so the UI asks to log in again.
      const headers = status === 401 ? { "Set-Cookie": clearSession() } : {};
      if (!res.headersSent) json(res, status, { error: err.message }, headers);
    });
  })
  .listen(Number(PORT), "127.0.0.1", () => console.log(`tablero listening on 127.0.0.1:${PORT}`));
