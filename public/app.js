const $ = (sel) => document.querySelector(sel);
const REFRESH_MS = 3 * 60 * 1000;
const REPO_RE = /^[\w.-]+\/([\w.-]+|\*)$/;
// the review bot's display name, from the server config ("" when there is none)
let BOT_NAME = "";
const TABS = ["mine", "pending", "tasks"];

/* ---------- i18n ---------- */

const LOCALES = { es: "es-AR", en: "en-US" };

// Every UI string in both languages. {name} takes a param; a [one, other] pair is picked by `n`.
const STRINGS = {
  // index.html
  "login.tagline": { es: "Las PRs que te pidieron revisar, en los proyectos que elijas.", en: "The PRs you've been asked to review, in the projects you choose." },
  "login.button": { es: "Entrar con GitHub", en: "Sign in with GitHub" },
  refresh: { es: "Actualizar", en: "Refresh" },
  projects: { es: "Proyectos", en: "Projects" },
  language: { es: "Idioma", en: "Language" },
  logout: { es: "Salir", en: "Sign out" },
  "tab.mine": { es: "Mis PRs", en: "My PRs" },
  "tab.pending": { es: "A Revisar", en: "Review pending" },
  "tab.tasks": { es: "Tareas pendientes", en: "Pending tasks" },
  close: { es: "Cerrar", en: "Close" },
  "settings.help": {
    es: "Elegí los repos que querés ver: valen para las tres solapas y cada una los muestra separados por repo. Usá <code>org/*</code> para incluir toda una organización.",
    en: "Choose the repos you want to see: they apply to all three tabs, and each one shows them split by repo. Use <code>org/*</code> to include a whole organization.",
  },
  "col.build": { es: "Build", en: "Build" },
  "build.ok": { es: "{p}: build al día", en: "{p}: build up to date" },
  "build.stale": { es: "{p}: build de un commit anterior", en: "{p}: build is from an older commit" },
  "build.missing": { es: "{p}: no hay build", en: "{p}: no build" },
  "build.building": { es: "{p}: build en curso", en: "{p}: build in progress" },
  "settings.install": { es: "¿Falta un repo? Instalá la app en él en GitHub →", en: "Missing a repo? Install the app on it in GitHub →" },
  add: { es: "Agregar", en: "Add" },
  "settings.selected": { es: "Seleccionados", en: "Selected" },
  "settings.candidates": { es: "Repos con tus PRs, reviews o issues", en: "Repos with your PRs, reviews or issues" },

  // shared cells
  "age.days": { es: ["{n} día", "{n} días"], en: ["{n} day", "{n} days"] },
  "age.opened": { es: "Abierta {date}", en: "Opened {date}" },
  "size.files": { es: ["{n} archivo", "{n} archivos"], en: ["{n} file", "{n} files"] },
  draft: { es: "borrador", en: "draft" },
  "ci.none": { es: "Sin CI", en: "No CI" },
  "ci.success": { es: "Pasa", en: "Passing" },
  "ci.failure": { es: "Falla", en: "Failing" },
  "ci.error": { es: "Error", en: "Error" },
  "ci.pending": { es: "Corriendo", en: "Running" },
  "ci.expected": { es: "Esperando", en: "Waiting" },
  "rerun.open": { es: "↻ Relanzar en GitHub", en: "↻ Re-run on GitHub" },
  "rerun.openTitle": { es: "Abre los checks de la PR en GitHub para relanzarlos", en: "Opens the PR checks on GitHub to re-run them" },
  "col.age": { es: "Edad", en: "Age" },
  "col.status": { es: "Estado", en: "Status" },

  // Mis PRs
  "review.pending": { es: "Pendiente", en: "Pending" },
  "review.outdated": { es: "outdated", en: "outdated" },
  "review.changes": { es: "Cambios: {names}", en: "Changes: {names}" },
  "filter.none": { es: "No hay nada en los repos elegidos. Cambialos en Proyectos.", en: "Nothing in the chosen repos. Change them in Projects." },
  "mine.empty": { es: "No tenés PRs abiertas", en: "You have no open PRs" },
  "verdict.ask": { es: "Pedir revisión", en: "Request review" },
  "verdict.findings": { es: "Con hallazgos", en: "Has findings" },
  "verdict.approved": { es: "Aprobado", en: "Approved" },
  "verdict.never": { es: "nunca revisó", en: "never reviewed it" },
  "verdict.older": { es: "revisó un commit anterior", en: "reviewed an older commit" },
  "verdict.dismissed": { es: "su review fue descartada", en: "its review was dismissed" },
  "verdict.answered": { es: "hallazgos contestados, falta otra ronda", en: "findings answered, needs another round" },
  "link.missing": { es: "Falta", en: "Missing" },
  "link.noCommit": { es: "Sin commit", en: "No commit" },
  "link.check": { es: "Revisar", en: "Check" },
  "link.stale": { es: "Desactualizada", en: "Outdated" },
  "link.noVideo": { es: "Sin video", en: "No video" },
  "link.current": { es: "Al día", en: "Up to date" },
  "link.na": { es: "No aplica", en: "N/A" },
  "link.noBlock": { es: "sin bloque de links", en: "no links block" },
  "link.addCommit": { es: "anotar el commit en la descripción", en: "add its commit to the description" },
  "link.cantCompare": { es: "no se pudo comparar {sha} con el último commit", en: "couldn't compare {sha} with the latest commit" },
  "link.staleFiles.demo": {
    es: ["{n} archivo de la app cambió desde {sha}", "{n} archivos de la app cambiaron desde {sha}"],
    en: ["{n} app file changed since {sha}", "{n} app files changed since {sha}"],
  },
  "link.staleFiles.comparison": {
    es: ["{n} archivo de UI cambió desde {sha}", "{n} archivos de UI cambiaron desde {sha}"],
    en: ["{n} UI file changed since {sha}", "{n} UI files changed since {sha}"],
  },
  "link.addVideo": { es: "falta el video en la descripción", en: "the video is missing from the description" },
  "link.withVideo": { es: "{sha} · con video", en: "{sha} · with video" },
  "gap.missing.demo": { es: "Falta demo", en: "Missing demo" },
  "gap.missing.comparison": { es: "Falta comparison", en: "Missing comparison" },
  "gap.noVideo.demo": { es: "Subir el video de la demo", en: "Upload the demo video" },
  "gap.noCommit.demo": { es: "Anotar el commit de la demo", en: "Add the demo's commit" },
  "gap.noCommit.comparison": { es: "Anotar el commit de la comparison", en: "Add the comparison's commit" },
  "gap.check.demo": { es: "Revisar la demo", en: "Check the demo" },
  "gap.check.comparison": { es: "Revisar la comparison", en: "Check the comparison" },
  "gap.stale.demo": { es: "Regrabar la demo", en: "Re-record the demo" },
  "gap.stale.comparison": { es: "Actualizar la comparison", en: "Update the comparison" },
  "gap.askBot": { es: "Pedir revisión a {bot}", en: "Ask {bot} for a review" },
  "gap.botFindings": { es: "Resolver hallazgos de {bot}", en: "Address {bot}'s findings" },
  "need.conflicts": { es: "Resolver conflictos", en: "Resolve conflicts" },
  "need.fixCI": { es: "Arreglar CI", en: "Fix CI" },
  "need.undraft": { es: "Sacar de borrador", en: "Mark ready for review" },
  "need.findings": { es: "Resolver {list} de {bot}", en: "Address {bot}'s {list}" },
  "need.changes": { es: "Cambios pedidos por {logins}", en: "Changes requested by {logins}" },
  "need.approves": { es: ["Falta {n} approve", "Faltan {n} approves"], en: ["Needs {n} more approval", "Needs {n} more approvals"] },
  "need.approve": { es: "Falta approve", en: "Needs approval" },
  "need.behind": { es: "Actualizar con la base", en: "Update from base" },
  "need.waitCI": { es: "Esperando CI", en: "Waiting for CI" },
  "need.blocked": { es: "Bloqueada por reglas del repo", en: "Blocked by repo rules" },
  "need.computing": { es: "GitHub está calculando", en: "GitHub is still checking" },
  "ready.rfr": { es: "Lista para RFR", en: "Ready for RFR" },
  "ready.merge": { es: "Lista para mergear", en: "Ready to merge" },

  // A Revisar
  "col.author": { es: "Autor", en: "Author" },
  "col.size": { es: "Tamaño", en: "Size" },
  "bot.none": { es: "Sin review", en: "No review" },
  "bot.approved": { es: "Aprobó", en: "Approved" },
  "bot.changes": { es: "Pidió cambios", en: "Requested changes" },
  "bot.commented": { es: "Comentó", en: "Commented" },
  "bot.dismissed": { es: "Descartada", en: "Dismissed" },
  "bot.noFindings": { es: "sin hallazgos abiertos", en: "no open findings" },
  "bot.oldCommit": { es: "sobre un commit viejo", en: "on an old commit" },
  "bot.outdated": { es: "{n} en código ya cambiado", en: "{n} on code that has since changed" },
  "bot.unresolved": { es: "{n} {p} sin resolver", en: "{n} unresolved {p}" },
  "bot.answered": { es: "{n} contestados", en: "{n} answered" },
  "pending.pick": { es: "Elegí qué proyectos seguir", en: "Choose which projects to follow" },
  "pending.waiting": {
    es: ["Tenés {n} PR esperando tu review en GitHub.", "Tenés {n} PRs esperando tu review en GitHub."],
    en: ["You have {n} PR waiting for your review on GitHub.", "You have {n} PRs waiting for your review on GitHub."],
  },
  "pending.addRepos": { es: "Agregá los repos que te interesan.", en: "Add the repos you care about." },
  "pick.mine": {
    es: ["Tenés {n} PR abierta, pero no elegiste ningún repo.", "Tenés {n} PRs abiertas, pero no elegiste ningún repo."],
    en: ["You have {n} open PR, but you haven't chosen any repo.", "You have {n} open PRs, but you haven't chosen any repo."],
  },
  "pick.tasks": {
    es: ["Tenés {n} issue asignado, pero no elegiste ningún repo.", "Tenés {n} issues asignados, pero no elegiste ningún repo."],
    en: ["You have {n} assigned issue, but you haven't chosen any repo.", "You have {n} assigned issues, but you haven't chosen any repo."],
  },
  "pending.pickButton": { es: "Elegir proyectos", en: "Choose projects" },
  "pending.done": { es: "Nada pendiente 🎉", en: "All caught up 🎉" },
  "pending.doneText": {
    es: "No hay PRs que pidan tu review en los proyectos seleccionados.",
    en: "No PRs in the selected projects are waiting for your review.",
  },

  // Tareas pendientes
  "col.linkedPR": { es: "PR asociada", en: "Linked PR" },
  "col.since": { es: "Antigüedad", en: "Age" },
  "tasks.noPR": { es: "Ninguna", en: "None" },
  "tasks.empty": { es: "No tenés issues asignados 🎉", en: "No issues assigned to you 🎉" },

  // header, settings and errors
  updated: { es: "Actualizado {time}", en: "Updated {time}" },
  "settings.pending": { es: ["{n} abierto", "{n} abiertos"], en: "{n} open" },
  "settings.remove": { es: "Quitar", en: "Remove" },
  "settings.none": { es: "Todavía no elegiste ninguno.", en: "You haven't chosen any yet." },
  "settings.noCandidates": { es: "No hay otros repos con cosas abiertas.", en: "No other repos have anything open." },
  "repo.format": { es: "Formato: owner/repo u owner/*", en: "Format: owner/repo or owner/*" },
  "repo.private": { es: "privado", en: "private" },
  "error.load": { es: "No se pudieron cargar las PRs: {msg}", en: "Couldn't load the PRs: {msg}" },
  "error.save": { es: "No se pudo guardar: {msg}", en: "Couldn't save: {msg}" },
  // codes the API sends in `error`
  "api.bad_params": { es: "Parámetros inválidos", en: "Invalid parameters" },
};

// The string `key` in the current language. Unknown keys come back as they are (e.g. a state GitHub adds later).
function t(key, params = {}) {
  let s = STRINGS[key]?.[state.lang] ?? key;
  if (Array.isArray(s)) s = s[params.n === 1 ? 0 : 1];
  return s.replace(/\{(\w+)\}/g, (m, k) => (k in params ? params[k] : m));
}

const locale = () => LOCALES[state.lang];

// The language picked with the ES / EN switch, else the browser's: Spanish for es-*, English otherwise.
function initialLang() {
  try {
    const saved = localStorage.getItem("lang");
    if (Object.hasOwn(LOCALES, saved)) return saved;
  } catch {}
  return navigator.language?.toLowerCase().startsWith("es") ? "es" : "en";
}

const state = {
  me: null,
  lang: initialLang(),
  prefs: { repos: [] },
  tab: TABS.includes(location.hash.slice(1)) ? location.hash.slice(1) : "mine",
  data: { mine: null, pending: null, tasks: null }, // { prs, fetchedAt }
  repoFilter: null,
  config: { bot: null, reviewers: {}, artifacts: false, builds: false },
  error: null, // [error, key] of the banner
};

class AuthError extends Error {}

async function api(path, opts = {}) {
  const res = await fetch(path, { ...opts, headers: { "Content-Type": "application/json", ...opts.headers } });
  if (res.status === 401) throw new AuthError();
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body.error || `Error ${res.status}`);
  return body;
}

// API errors that are a known code read in the current language; GitHub's own messages stay as they come.
const errorText = (err) => (Object.hasOwn(STRINGS, `api.${err.message}`) ? t(`api.${err.message}`) : err.message);

const esc = (s) =>
  String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

function matches(repo, pattern) {
  repo = repo.toLowerCase();
  return pattern.endsWith("/*") ? repo.startsWith(pattern.slice(0, -1)) : repo === pattern;
}

const isSelected = (repo) => state.prefs.repos.some((p) => matches(repo, p));

const ageDays = (iso) => Math.floor((Date.now() - new Date(iso)) / 86400000);

function age(iso) {
  const d = ageDays(iso);
  const cls = d >= 7 ? "old" : d >= 2 ? "mid" : "";
  const opened = t("age.opened", { date: new Date(iso).toLocaleString(locale()) });
  return `<span class="age ${cls}" title="${esc(opened)}">${t("age.days", { n: d })}</span>`;
}

function author(a) {
  if (!a) return `<span class="muted">ghost</span>`;
  return `<a class="author" href="${esc(a.url)}" target="_blank" rel="noopener"><img src="${esc(a.avatarUrl)}&s=40" alt="">${esc(a.login)}</a>`;
}

const CHECKS = {
  SUCCESS: ["ok", "ci.success"],
  FAILURE: ["bad", "ci.failure"],
  ERROR: ["bad", "ci.error"],
  PENDING: ["warn", "ci.pending"],
  EXPECTED: ["warn", "ci.expected"],
};

function checks(pr) {
  if (!pr.checks) return `<span class="muted small">${t("ci.none")}</span>`;
  const [cls, label] = CHECKS[pr.checks] ?? ["", pr.checks];
  const pill = `<span class="pill ${cls}">${t(label)}</span>`;
  if (cls !== "bad") return pill;
  return `${pill}
    <div class="rerun">
      <a class="btn btn-xs" href="${esc(pr.url)}/checks" target="_blank" rel="noopener" title="${t("rerun.openTitle")}">${t("rerun.open")}</a>
    </div>`;
}

const size = (pr) =>
  `<span class="diff" title="${t("size.files", { n: pr.changedFiles })}"><span class="add">+${pr.additions}</span> <span class="del">−${pr.deletions}</span></span>`;

// First column: the PR / issue number, linking to it.
const idCell = (item) => `<td class="id"><a href="${esc(item.url)}" target="_blank" rel="noopener">#${item.number}</a></td>`;

const titleCell = (pr) => `
  <a class="pr-title" href="${esc(pr.url)}" target="_blank" rel="noopener">${esc(pr.title)}</a>
  <div class="pr-sub">${esc(pr.repo)}${pr.draft ? ` · ${t("draft")}` : ""}</div>`;

/* ---------- Mis PRs ---------- */

// The bot's verdict on the PR's current commit: [class, verdict, why] ("verdict.*" keys). A review of an
// older commit counts as none; being listed as a requested reviewer means nothing (it ignores drafts).
function botVerdict(b) {
  if (!b) return ["warn", "ask", "never"];
  if (!b.onHead) return ["warn", "ask", "older"];
  if (b.state === "DISMISSED") return ["warn", "ask", "dismissed"];
  if (b.state === "APPROVED") return ["ok", "approved", ""];
  // every open finding already has the author's reply: the ball is with the bot's next round
  const open = ["P0", "P1", "P2", "P3", "P4"].some((p) => b.findings[p]);
  if (!open && Object.values(b.answered).some(Boolean)) return ["warn", "ask", "answered"];
  return ["bad", "findings", ""];
}

const NOT_APPLICABLE_RE = /^(no|not|none|n\/a)\b|does(n't| not) apply/i;

const short = (sha) => sha?.slice(0, 7) ?? "";

// A Demo or Comparison entry of the PR body's links block: [class, state ("link.*" key), href, subtext].
// "current" means it was made from the head, or nothing it shows changed since (see `fresh`).
function linkState(entry, isDemo) {
  if (!entry) return ["bad", "missing", null, t("link.noBlock")];
  if (entry.page || entry.video) {
    const href = entry.page ?? entry.video;
    const f = entry.fresh;
    if (f?.state === "nocommit") return ["warn", "noCommit", href, t("link.addCommit")];
    if (f?.state === "unknown") return ["warn", "check", href, t("link.cantCompare", { sha: short(f.commit) })];
    if (f?.state === "stale") {
      const files = t(`link.staleFiles.${isDemo ? "demo" : "comparison"}`, { n: f.count, sha: short(f.commit) });
      return ["warn", "stale", href, files];
    }
    if (isDemo && !entry.video) return ["warn", "noVideo", href, t("link.addVideo")];
    return ["ok", "current", href, isDemo ? t("link.withVideo", { sha: short(f?.commit) }) : short(f?.commit)];
  }
  if (NOT_APPLICABLE_RE.test(entry.note)) return ["", "na", null, entry.note];
  return ["bad", "missing", null, entry.note];
}

const demoState = (pr) => linkState(pr.links?.demo, true);
const comparisonState = (pr) => linkState(pr.links?.comparison, false);

// link states that keep a draft from RFR, each with a "gap.<state>.<demo|comparison>" text
const GAPS = ["missing", "noVideo", "noCommit", "check", "stale"];

// What a draft still needs before going to ready for review: an up-to-date demo and comparison
// page, and a clean approve from the bot on the current commit.
function rfrGaps(pr) {
  const out = [];
  for (const [what, [, link]] of [["demo", demoState(pr)], ["comparison", comparisonState(pr)]]) {
    if (GAPS.includes(link)) out.push([link === "missing" ? "bad" : "warn", t(`gap.${link}.${what}`)]);
  }
  const [, verdict] = BOT_NAME ? botVerdict(pr.bot) : [];
  if (verdict === "ask") out.push(["warn", t("gap.askBot", { bot: BOT_NAME })]);
  else if (verdict === "findings") out.push(["bad", t("gap.botFindings", { bot: BOT_NAME })]);
  return out;
}

// What still stands between the PR and a merge (or, for a draft, ready for review). Each entry: [severity, text].
function needs(pr) {
  const out = [];
  const f = pr.bot?.findings;
  if (pr.mergeable === "CONFLICTING") out.push(["bad", t("need.conflicts")]);
  if (pr.checks === "FAILURE" || pr.checks === "ERROR") out.push(["bad", t("need.fixCI")]);
  // PRs whose body has the links block follow the demo/comparison/bot workflow before leaving draft
  if (pr.draft && pr.links) return [...out, ...rfrGaps(pr)];
  if (pr.draft) out.push(["warn", t("need.undraft")]);
  if (f && f.P0 + f.P1) {
    const list = new Intl.ListFormat(locale()).format([f.P0 && `${f.P0} P0`, f.P1 && `${f.P1} P1`].filter(Boolean));
    out.push(["bad", t("need.findings", { list, bot: BOT_NAME })]);
  }
  if (pr.changesRequested.length) out.push(["bad", t("need.changes", { logins: pr.changesRequested.map((a) => a.login).join(", ") })]);
  const missing = Math.max(pr.requiredApprovals - pr.approvals.length, 0);
  if (missing) out.push(["warn", t("need.approves", { n: missing })]);
  else if (pr.reviewDecision === "REVIEW_REQUIRED") out.push(["warn", t("need.approve")]);
  if (pr.mergeState === "BEHIND") out.push(["warn", t("need.behind")]);
  if (pr.checks === "PENDING" || pr.checks === "EXPECTED") out.push(["warn", t("need.waitCI")]);
  if (!out.length && pr.mergeState === "BLOCKED") out.push(["warn", t("need.blocked")]);
  if (!out.length && (pr.mergeable === "UNKNOWN" || pr.mergeState === "UNKNOWN")) out.push(["", t("need.computing")]);
  return out;
}

// One review column: the reviewers' names when one of them approved the current commit, "Pending" when none did.
// Someone whose approve predates the last commit shows up too, marked "outdated"; a changes request always shows.
function reviewCell(pr, label) {
  const mine = pr.reviews.filter((r) => state.config.reviewers[label].includes(r.login.toLowerCase()));
  const names = (rs) => rs.map((r) => r.login).join(", ");
  const changes = mine.filter((r) => r.state === "CHANGES_REQUESTED");
  if (changes.length) return `<span class="pill bad">${esc(t("review.changes", { names: names(changes) }))}</span>`;
  const approved = mine.filter((r) => r.state === "APPROVED");
  const current = approved.filter((r) => r.onHead);
  if (current.length) return `<span class="pill ok">${esc(names(current))}</span>`;
  if (approved.length) {
    return `<span class="pill warn">${esc(names(approved))}</span><div class="pr-sub">${t("review.outdated")}</div>`;
  }
  return `<span class="pill warn">${t("review.pending")}</span>`;
}

const BOT_STATES = {
  APPROVED: ["ok", "bot.approved"],
  CHANGES_REQUESTED: ["bad", "bot.changes"],
  COMMENTED: ["", "bot.commented"],
  DISMISSED: ["", "bot.dismissed"],
};

function botCell(pr) {
  const b = pr.bot;
  if (!b) return `<span class="muted small">${t("bot.none")}</span>`;
  const [cls, label] = BOT_STATES[b.state] ?? ["", b.state];
  const prios = findingBadges(b);
  const answered = Object.values(b.answered).reduce((a, n) => a + n, 0);
  const notes = [
    !b.onHead && t("bot.oldCommit"),
    answered && t("bot.answered", { n: answered }),
    b.findings.outdated && t("bot.outdated", { n: b.findings.outdated }),
  ].filter(Boolean);
  return `
    <div class="stack"><span class="pill ${cls}">${t(label)}</span>${prios || `<span class="muted small">${t("bot.noFindings")}</span>`}</div>
    ${notes.length ? `<div class="pr-sub">${esc(notes.join(" · "))}</div>` : ""}`;
}

const findingBadges = (b) =>
  ["P0", "P1", "P2", "P3", "P4"]
    .filter((p) => b.findings[p])
    .map((p) => `<span class="prio ${p}" title="${t("bot.unresolved", { n: b.findings[p], p })}">${b.findings[p]} ${p}</span>`)
    .join("");

function botVerdictCell(pr) {
  const [cls, verdict, why] = botVerdict(pr.bot);
  const label = t(`verdict.${verdict}`);
  const pill = pr.bot?.url
    ? `<a class="pill ${cls}" href="${esc(pr.bot.url)}" target="_blank" rel="noopener">${label}</a>`
    : `<span class="pill ${cls}">${label}</span>`;
  const badges = pr.bot ? findingBadges(pr.bot) : "";
  return `<div class="stack">${pill}${badges}</div>${why ? `<div class="pr-sub">${esc(t(`verdict.${why}`))}</div>` : ""}`;
}

function linkCell([cls, link, href, sub]) {
  const label = t(`link.${link}`);
  const pill = href
    ? `<a class="pill ${cls}" href="${esc(href)}" target="_blank" rel="noopener">${label}</a>`
    : `<span class="pill ${cls}">${label}</span>`;
  return `${pill}${sub ? `<div class="pr-sub">${esc(sub)}</div>` : ""}`;
}

const BUILD_CLS = { ok: "ok", stale: "warn", missing: "bad", building: "warn" };

// iOS and Android builds from the CI bot's card: green when made from the head, yellow when outdated or
// still building, red when there is none.
function buildCell(pr) {
  const chip = (name, b) => {
    const title = esc(t(`build.${b.state}`, { p: name }));
    const cls = `pill ${BUILD_CLS[b.state]}`;
    return b.url
      ? `<a class="${cls}" href="${esc(b.url)}" target="_blank" rel="noopener" title="${title}">${name}</a>`
      : `<span class="${cls}" title="${title}">${name}</span>`;
  };
  return `<div class="stack">${chip("iOS", pr.builds.ios)}${chip("Android", pr.builds.android)}</div>`;
}

function statusCell(pr) {
  const n = needs(pr);
  if (!n.length) return `<span class="pill ready">${t(pr.draft && pr.links ? "ready.rfr" : "ready.merge")}</span>`;
  return `<div class="stack">${n.map(([cls, text]) => `<span class="pill ${cls}">${esc(text)}</span>`).join("")}</div>`;
}

// Shown in place of a list while no repo is chosen in Proyectos.
function pickRepos(waiting) {
  return `
    <div class="empty">
      <h3>${t("pending.pick")}</h3>
      <p>${waiting}</p>
      <button class="btn btn-primary" data-open-settings>${t("pending.pickButton")}</button>
    </div>`;
}

function renderMine(all) {
  if (!state.prefs.repos.length) {
    return pickRepos(all.length ? t("pick.mine", { n: all.length }) : t("pending.addRepos"));
  }
  const prs = all.filter((pr) => isSelected(pr.repo) && (!state.repoFilter || pr.repo === state.repoFilter));
  if (!prs.length) return `<div class="empty"><h3>${t(all.length ? "filter.none" : "mine.empty")}</h3></div>`;
  // ready ones first, then the ones that have been open the longest
  const sorted = [...prs].sort((a, b) => needs(a).length - needs(b).length || a.createdAt.localeCompare(b.createdAt));
  // columns that depend on the server config: the review bot, extra reviewer groups, demo/comparison links, builds
  const cfg = state.config;
  const cols = [
    ...(cfg.bot ? [{ head: BOT_NAME, cell: botVerdictCell }] : []),
    ...Object.keys(cfg.reviewers).map((label) => ({ head: label, cell: (pr) => reviewCell(pr, label) })),
    ...(cfg.artifacts
      ? [
          { head: "Demo", cell: (pr) => linkCell(demoState(pr)) },
          { head: "Comparison", cell: (pr) => linkCell(comparisonState(pr)) },
        ]
      : []),
    ...(cfg.builds ? [{ head: t("col.build"), cell: buildCell }] : []),
  ];
  return `
    <table class="table mine">
      <thead><tr><th class="id">#</th><th>PR</th><th>${t("col.age")}</th><th>CI</th>${cols.map((c) => `<th>${esc(c.head)}</th>`).join("")}<th>${t("col.status")}</th></tr></thead>
      <tbody>${sorted
        .map(
          (pr) => `
        <tr>
          ${idCell(pr)}
          <td>${titleCell(pr)}</td>
          <td class="num" data-label="${t("col.age")}">${age(pr.createdAt)}</td>
          <td data-label="CI">${checks(pr)}</td>
          ${cols.map((c) => `<td data-label="${esc(c.head)}">${c.cell(pr)}</td>`).join("")}
          <td data-label="${t("col.status")}">${statusCell(pr)}</td>
        </tr>`,
        )
        .join("")}</tbody>
    </table>`;
}

/* ---------- A Revisar ---------- */

function renderPending(all) {
  if (!state.prefs.repos.length) {
    return pickRepos(all.length ? t("pending.waiting", { n: all.length }) : t("pending.addRepos"));
  }
  const prs = all.filter((pr) => isSelected(pr.repo) && (!state.repoFilter || pr.repo === state.repoFilter));
  if (!prs.length) {
    return `<div class="empty"><h3>${t("pending.done")}</h3><p>${t("pending.doneText")}</p></div>`;
  }
  // oldest first: whatever has been waiting longest goes on top
  const sorted = [...prs].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  return `
    <table class="table">
      <thead><tr><th class="id">#</th><th>PR</th><th>${t("col.author")}</th><th>CI</th>${BOT_NAME ? `<th>${BOT_NAME}</th>` : ""}<th class="num">${t("col.size")}</th><th class="num">${t("col.age")}</th></tr></thead>
      <tbody>${sorted
        .map(
          (pr) => `
        <tr>
          ${idCell(pr)}
          <td>${titleCell(pr)}</td>
          <td data-label="${t("col.author")}">${author(pr.author)}</td>
          <td data-label="CI">${checks(pr)}</td>
          ${BOT_NAME ? `<td data-label="${BOT_NAME}">${botCell(pr)}</td>` : ""}
          <td class="num" data-label="${t("col.size")}">${size(pr)}</td>
          <td class="num" data-label="${t("col.age")}">${age(pr.createdAt)}</td>
        </tr>`,
        )
        .join("")}</tbody>
    </table>`;
}

/* ---------- Tareas pendientes ---------- */

function closingPRs(issue) {
  if (!issue.prs.length) return `<span class="muted small">${t("tasks.noPR")}</span>`;
  return `<div class="stack">${issue.prs
    .map((p) => {
      const ref = p.repo === issue.repo ? `#${p.number}` : `${p.repo}#${p.number}`;
      return `<a class="pill ${p.draft ? "" : "ok"}" href="${esc(p.url)}" target="_blank" rel="noopener">${esc(ref)}${p.draft ? ` · ${t("draft")}` : ""}</a>`;
    })
    .join("")}</div>`;
}

function labels(list) {
  return list.map((l) => `<span class="label" style="${labelStyle(l.color)}">${esc(l.name)}</span>`).join("");
}

function labelStyle(hex) {
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16));
  return `background:#${hex};color:${(r * 299 + g * 587 + b * 114) / 1000 > 150 ? "#1f2328" : "#fff"}`;
}

function taskRow(i) {
  return `
    <tr>
      ${idCell(i)}
      <td>
        <a class="pr-title" href="${esc(i.url)}" target="_blank" rel="noopener">${esc(i.title)}</a>
        <div class="pr-sub">${esc(i.repo)}${i.milestone ? ` · ${esc(i.milestone.title)}` : ""}${i.comments ? ` · 💬 ${i.comments}` : ""}</div>
        ${i.labels.length ? `<div class="labels">${labels(i.labels)}</div>` : ""}
      </td>
      <td data-label="${t("col.linkedPR")}">${closingPRs(i)}</td>
      <td class="num" data-label="${t("col.since")}">${age(i.createdAt)}</td>
    </tr>`;
}

function renderTasks(all) {
  if (!state.prefs.repos.length) {
    return pickRepos(all.length ? t("pick.tasks", { n: all.length }) : t("pending.addRepos"));
  }
  const issues = all.filter((i) => isSelected(i.repo) && (!state.repoFilter || i.repo === state.repoFilter));
  if (!issues.length) return `<div class="empty"><h3>${t(all.some((i) => isSelected(i.repo)) ? "tasks.empty" : "filter.none")}</h3></div>`;
  // oldest first, like A Revisar
  const sorted = [...issues].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  return `
    <table class="table tasks">
      <thead><tr><th class="id">#</th><th>Issue</th><th>${t("col.linkedPR")}</th><th class="num">${t("col.since")}</th></tr></thead>
      <tbody>${sorted.map(taskRow).join("")}</tbody>
    </table>`;
}

function renderChips(all) {
  const byRepo = Map.groupBy(all.filter((pr) => isSelected(pr.repo)), (pr) => pr.repo);
  if (byRepo.size < 2) return "";
  return [...byRepo]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(
      ([r, prs]) =>
        `<button class="chip" data-repo="${esc(r)}" aria-pressed="${state.repoFilter === r}">${esc(r)}<span class="n">${prs.length}</span></button>`,
    )
    .join("");
}

/* ---------- Render ---------- */

function render() {
  for (const tab of TABS) {
    $(`[data-tab="${tab}"]`).setAttribute("aria-selected", state.tab === tab);
    const prs = state.data[tab]?.prs;
    const count = prs?.filter((pr) => isSelected(pr.repo)).length;
    $(`#count-${tab}`).textContent = count ?? "";
  }
  const current = state.data[state.tab];
  $("#updated").textContent = current
    ? t("updated", { time: new Date(current.fetchedAt).toLocaleTimeString(locale(), { hour: "2-digit", minute: "2-digit" }) })
    : "";
  if (!current) {
    $("#chips").innerHTML = "";
    $("#list").innerHTML = `<div class="skeleton"></div>`.repeat(3);
    return;
  }
  $("#chips").innerHTML = renderChips(current.prs);
  $("#list").innerHTML =
    state.tab === "mine"
      ? renderMine(current.prs)
      : state.tab === "pending"
        ? renderPending(current.prs)
        : renderTasks(current.prs);
}

// `key` wraps the error's text; both are kept so a language switch can redraw the banner.
function showError(err, key) {
  state.error = err ? [err, key] : null;
  renderError();
}

function renderError() {
  const [err, key] = state.error ?? [];
  $("#error").hidden = !err;
  $("#error").textContent = !err ? "" : key ? t(key, { msg: errorText(err) }) : errorText(err);
}

async function load(tab, fresh = false) {
  const { prs, fetchedAt } = await api(`/api/${tab}${fresh ? "?fresh=1" : ""}`);
  state.data[tab] = { prs, fetchedAt };
}

async function loadAll(fresh = false) {
  $("#refresh").classList.add("spin");
  try {
    await Promise.all(TABS.map((t) => load(t, fresh)));
    showError(null);
  } catch (err) {
    if (err instanceof AuthError) return showLogin();
    showError(err, "error.load");
  } finally {
    $("#refresh").classList.remove("spin");
    render();
    renderSettings();
  }
}

/* ---------- Settings ---------- */

async function savePrefs(patch) {
  state.prefs = { ...state.prefs, ...patch };
  render();
  renderSettings();
  try {
    state.prefs = await api("/api/prefs", { method: "PUT", body: JSON.stringify(state.prefs) });
  } catch (err) {
    if (err instanceof AuthError) return showLogin();
    showError(err, "error.save");
  }
}

function addRepo(name) {
  const repo = name.trim().toLowerCase().replace(/^https?:\/\/github\.com\//, "").replace(/\/$/, "");
  if (!REPO_RE.test(repo)) {
    $("#repo-input").setCustomValidity(t("repo.format"));
    $("#repo-input").reportValidity();
    return;
  }
  $("#repo-input").value = "";
  hideSuggest();
  if (!state.prefs.repos.includes(repo)) savePrefs({ repos: [...state.prefs.repos, repo] });
}

function removeRepo(repo) {
  savePrefs({ repos: state.prefs.repos.filter((r) => r !== repo) });
}

function renderSettings() {
  // every repo with something of yours open: PRs, review requests and assigned issues
  const counts = Map.groupBy(TABS.flatMap((tab) => state.data[tab]?.prs ?? []), (x) => x.repo);
  const selected = [...state.prefs.repos].sort();
  $("#selected").innerHTML = selected.length
    ? selected
        .map((r) => {
          const n = [...counts].filter(([repo]) => matches(repo, r)).reduce((acc, [, prs]) => acc + prs.length, 0);
          return `<li><span class="name">${esc(r)} ${n ? `<span class="muted small">· ${t("settings.pending", { n })}</span>` : ""}</span><button class="btn btn-ghost small" data-remove="${esc(r)}">${t("settings.remove")}</button></li>`;
        })
        .join("")
    : `<li class="empty-row">${t("settings.none")}</li>`;

  const candidates = [...counts].filter(([repo]) => !isSelected(repo)).sort((a, b) => b[1].length - a[1].length);
  $("#candidates").innerHTML = candidates.length
    ? candidates
        .map(
          ([repo, prs]) =>
            `<li><span class="name">${esc(repo)} <span class="muted small">· ${prs.length}</span></span><button class="btn small" data-add="${esc(repo)}">${t("add")}</button></li>`,
        )
        .join("")
    : `<li class="empty-row">${t("settings.noCandidates")}</li>`;
}

function openSettings() {
  renderSettings();
  $("#settings").hidden = false;
  $("#repo-input").focus();
}

function closeSettings() {
  $("#settings").hidden = true;
  hideSuggest();
}

let suggestTimer;
let suggestSeq = 0;
let activeIdx = -1;

function hideSuggest() {
  $("#repo-suggest").hidden = true;
  activeIdx = -1;
}

async function suggest(q) {
  const seq = ++suggestSeq;
  try {
    const items = await api(`/api/repos/search?q=${encodeURIComponent(q)}`);
    if (seq !== suggestSeq) return;
    const list = items.filter((i) => !state.prefs.repos.includes(i.nameWithOwner.toLowerCase()));
    activeIdx = -1;
    $("#repo-suggest").innerHTML = list
      .map(
        (i) =>
          `<li data-add="${esc(i.nameWithOwner)}">${esc(i.nameWithOwner)}${i.isPrivate ? ` <span class="pill">${t("repo.private")}</span>` : ""}${i.description ? `<span class="desc">${esc(i.description)}</span>` : ""}</li>`,
      )
      .join("");
    $("#repo-suggest").hidden = !list.length;
  } catch {
    hideSuggest();
  }
}

function moveActive(delta) {
  const items = [...$("#repo-suggest").children];
  if ($("#repo-suggest").hidden || !items.length) return;
  activeIdx = (activeIdx + delta + items.length) % items.length;
  items.forEach((li, i) => li.classList.toggle("active", i === activeIdx));
}

/* ---------- Boot ---------- */

// index.html's text: `data-i18n` names the key, `data-i18n-attr` the attribute it fills (else the content).
function translatePage() {
  document.documentElement.lang = state.lang;
  for (const el of document.querySelectorAll("[data-i18n]")) {
    if (el.dataset.i18nAttr) el.setAttribute(el.dataset.i18nAttr, t(el.dataset.i18n));
    else el.innerHTML = t(el.dataset.i18n);
  }
  for (const b of document.querySelectorAll("[data-lang]")) b.setAttribute("aria-pressed", b.dataset.lang === state.lang);
}

function setLang(lang) {
  state.lang = lang;
  try {
    localStorage.setItem("lang", lang);
  } catch {}
  translatePage();
  render();
  renderSettings();
  renderError();
}

function showLogin() {
  $("#app").hidden = true;
  $("#settings").hidden = true;
  $("#login").hidden = false;
}

async function boot() {
  try {
    const [me, prefs, config] = await Promise.all([api("/api/me"), api("/api/prefs"), api("/api/config")]);
    state.me = me;
    state.config = config;
    BOT_NAME = config.bot?.name ?? "";
    state.prefs = prefs;
  } catch (err) {
    if (err instanceof AuthError) return showLogin();
    $("#app").hidden = false;
    return showError(err);
  }
  $("#avatar").src = `${state.me.avatarUrl}&s=52`;
  $("#avatar").title = state.me.login;
  $("#install-link").href = state.me.installUrl ?? "";
  $("#install-link").hidden = !state.me.installUrl;
  $("#app").hidden = false;
  render();
  await loadAll();
  setInterval(() => document.visibilityState === "visible" && loadAll(), REFRESH_MS);
  document.addEventListener("visibilitychange", () => {
    const last = Math.min(...TABS.map((t) => state.data[t]?.fetchedAt ?? 0));
    if (document.visibilityState === "visible" && Date.now() - last > 60_000) loadAll();
  });
}

window.addEventListener("hashchange", () => {
  const tab = location.hash.slice(1);
  if (!TABS.includes(tab)) return;
  state.tab = tab;
  state.repoFilter = null;
  render();
});

document.addEventListener("click", (e) => {
  const t = e.target.closest("[data-add],[data-remove],[data-close],[data-open-settings],[data-repo]");
  if (!t) return;
  if (t.dataset.add) addRepo(t.dataset.add);
  else if (t.dataset.remove) removeRepo(t.dataset.remove);
  else if ("close" in t.dataset) closeSettings();
  else if ("openSettings" in t.dataset) openSettings();
  else if (t.dataset.repo) {
    state.repoFilter = state.repoFilter === t.dataset.repo ? null : t.dataset.repo;
    render();
  }
});

$("#open-settings").addEventListener("click", openSettings);
$("#lang").addEventListener("click", (e) => {
  const lang = e.target.closest("[data-lang]")?.dataset.lang;
  if (lang && lang !== state.lang) setLang(lang);
});
$("#refresh").addEventListener("click", () => loadAll(true));
$("#repo-add").addEventListener("click", () => addRepo($("#repo-input").value));

$("#repo-input").addEventListener("input", (e) => {
  e.target.setCustomValidity("");
  clearTimeout(suggestTimer);
  const q = e.target.value.trim();
  if (q.length < 2) return hideSuggest();
  suggestTimer = setTimeout(() => suggest(q), 250);
});

$("#repo-input").addEventListener("keydown", (e) => {
  if (e.key === "ArrowDown") { e.preventDefault(); moveActive(1); }
  else if (e.key === "ArrowUp") { e.preventDefault(); moveActive(-1); }
  else if (e.key === "Enter") {
    const active = $("#repo-suggest").children[activeIdx];
    addRepo(active && !$("#repo-suggest").hidden ? active.dataset.add : e.target.value);
  } else if (e.key === "Escape") {
    $("#repo-suggest").hidden ? closeSettings() : hideSuggest();
  }
});

document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && !$("#settings").hidden && document.activeElement !== $("#repo-input")) closeSettings();
});

translatePage();
boot();
