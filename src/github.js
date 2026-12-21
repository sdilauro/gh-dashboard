const UA = "tablero";

export class GitHubError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

// Partial errors (e.g. an org restricting OAuth app access) still return data; their messages
// go to `warnings` when given, else to the log.
export async function graphql(token, query, variables, warnings) {
  const res = await fetch("https://api.github.com/graphql", {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "User-Agent": UA, "Content-Type": "application/json" },
    body: JSON.stringify({ query, variables }),
  });
  if (!res.ok) throw new GitHubError(res.status, await res.text());
  const body = await res.json();
  if (body.errors?.length && !body.data) throw new GitHubError(502, body.errors.map((e) => e.message).join("; "));
  for (const message of new Set(body.errors?.map((e) => e.message))) {
    if (warnings) warnings.push(message);
    else console.warn("GraphQL partial error:", message);
  }
  return body.data;
}

async function tokenRequest(params) {
  const res = await fetch("https://github.com/login/oauth/access_token", {
    method: "POST",
    headers: { Accept: "application/json", "Content-Type": "application/json", "User-Agent": UA },
    body: JSON.stringify(params),
  });
  const body = await res.json();
  if (!body.access_token) throw new GitHubError(400, body.error_description ?? "OAuth exchange failed");
  // GitHub Apps can issue expiring tokens (8h) with a refresh token; OAuth Apps' tokens carry neither
  return {
    token: body.access_token,
    refreshToken: body.refresh_token ?? null,
    tokenExp: body.expires_in ? Date.now() + body.expires_in * 1000 : null,
  };
}

export const exchangeCode = (clientId, clientSecret, code) =>
  tokenRequest({ client_id: clientId, client_secret: clientSecret, code });

export const refreshToken = (clientId, clientSecret, refresh) =>
  tokenRequest({ client_id: clientId, client_secret: clientSecret, grant_type: "refresh_token", refresh_token: refresh });

async function rest(token, path, method = "GET") {
  const res = await fetch(`https://api.github.com${path}`, {
    method,
    headers: { Authorization: `Bearer ${token}`, "User-Agent": UA, Accept: "application/vnd.github+json" },
  });
  if (!res.ok) {
    const text = await res.text();
    let message = text;
    try { message = JSON.parse(text).message ?? text; } catch {}
    throw new GitHubError(res.status, message);
  }
  return res.status === 204 || res.status === 201 ? null : res.json();
}

export function viewer(token) {
  return rest(token, "/user");
}

const MAX_PAGES = 6;

// Search is paginated by `pageSize`; `fields` is the selection on `type` (PullRequest or Issue), `map` shapes each node.
async function search(token, q, fields, map, pageSize = 50, type = "PullRequest", warnings) {
  const query = `
    query($q: String!, $after: String) {
      search(query: $q, type: ISSUE, first: ${pageSize}, after: $after) {
        pageInfo { hasNextPage endCursor }
        nodes { ... on ${type} { ${fields} } }
      }
    }`;
  const out = [];
  let after = null;
  for (let page = 0; page < MAX_PAGES; page++) {
    const { search } = await graphql(token, query, { q, after }, warnings);
    for (const n of search.nodes) if (n?.repository) out.push(map(n));
    if (!search.pageInfo.hasNextPage) break;
    after = search.pageInfo.endCursor;
  }
  return out;
}

const BASE_FIELDS = `
  number title url isDraft createdAt updatedAt headRefOid
  additions deletions changedFiles
  repository { nameWithOwner url }
  author { login avatarUrl url }
  commits(last: 1) { nodes { commit { statusCheckRollup { state } } } }`;

const base = (n) => ({
  repo: n.repository.nameWithOwner,
  repoUrl: n.repository.url,
  number: n.number,
  head: n.headRefOid,
  title: n.title,
  url: n.url,
  draft: n.isDraft,
  createdAt: n.createdAt,
  updatedAt: n.updatedAt,
  additions: n.additions,
  deletions: n.deletions,
  changedFiles: n.changedFiles,
  checks: n.commits.nodes[0]?.commit.statusCheckRollup?.state ?? null,
  author: n.author,
});

// Open PRs that request a review from `login` personally (team requests excluded).
// Repo filtering happens client-side: search queries are capped at 256 chars, so
// putting every selected repo in the query doesn't scale.
export function pendingPRs(token, login, cfg) {
  return search(
    token,
    `is:open is:pr archived:false user-review-requested:${login}`,
    `${BASE_FIELDS}${cfg.bot ? BOT_FIELDS : ""}`,
    (n) => ({ ...base(n), bot: botStatus(n, cfg.bot?.login) }),
    20,
  );
}

// Inputs for botStatus: the bot's latest review and its inline threads.
const BOT_FIELDS = `
  reviews(last: 40) { nodes { state submittedAt url author { login } commit { oid } } }
  reviewThreads(first: 100) {
    nodes {
      isResolved isOutdated
      first: comments(first: 1) { nodes { author { login } body } }
      last: comments(last: 1) { nodes { author { login } } }
    }
  }`;

// "**P1** · ...", "[P1] ...", "P1: ..." at the start of the bot's inline comment.
const PRIORITY_RE = /^\W*P([0-4])\b/;

// The review bot's verdict on a PR plus its unresolved P0–P4 findings (split into waiting-on-the-author and
// already-answered), or null if it never reviewed.
function botStatus(n, botLogin) {
  if (!botLogin) return null;
  const bot = botLogin.toLowerCase();
  const review = n.reviews.nodes.filter((r) => r.author?.login.toLowerCase() === bot).at(-1);
  if (!review) return null;
  // `findings` are the threads still waiting on the author; `answered` are the ones whose last comment
  // is not the bot's (the author replied or fixed it), which only the bot's next round can close.
  const findings = { P0: 0, P1: 0, P2: 0, P3: 0, P4: 0, outdated: 0 };
  const answered = { P0: 0, P1: 0, P2: 0, P3: 0, P4: 0 };
  for (const t of n.reviewThreads.nodes) {
    const c = t.first.nodes[0];
    if (t.isResolved || c?.author?.login.toLowerCase() !== bot) continue;
    const p = c.body.match(PRIORITY_RE);
    if (!p) continue;
    if (t.isOutdated) findings.outdated++;
    else if (t.last.nodes[0]?.author?.login.toLowerCase() !== bot) answered[`P${p[1]}`]++;
    else findings[`P${p[1]}`]++;
  }
  return {
    state: review.state, // APPROVED | CHANGES_REQUESTED | COMMENTED | DISMISSED
    at: review.submittedAt,
    url: review.url,
    commit: review.commit?.oid ?? null,
    onHead: review.commit?.oid === n.headRefOid,
    findings,
    answered,
  };
}

const LINKS_BLOCK_RE = /<!--\s*artifact-links\s*-->([\s\S]*?)<!--\s*\/artifact-links\s*-->/;
const URL_RE = /https?:\/\/[^\s)<>\]]+/g;
const VIDEO_RE = /github\.com\/user-attachments\/assets\/|\.(mp4|mov|webm)$/i;

// The demo and comparison page from the `<!-- artifact-links -->` block at the top of the PR body,
// or null when the body has no such block.
function artifactLinks(body) {
  const block = body?.match(LINKS_BLOCK_RE)?.[1];
  if (block == null) return null;
  return { comparison: linksSection(block, "Comparison page"), demo: linksSection(block, "Demo") };
}

const SHA_RE = /`([0-9a-f]{7,40})`/i;

// A `**Label:**` entry runs until the next bold label. Without a link it holds an italic note
// ("_Pending._", "_No layout change._") saying why. `commit` is the sha the page or video was made
// from, written next to the link as `` `abc1234` ``.
function linksSection(block, label) {
  const m = block.match(new RegExp(`\\*\\*${label}\\s*:?\\s*\\*\\*\\s*:?([\\s\\S]*?)(?=\\*\\*[^*\\n]+\\*\\*|$)`, "i"));
  if (!m) return null;
  const urls = m[1].match(URL_RE) ?? [];
  return {
    page: urls.find((u) => !VIDEO_RE.test(u)) ?? null,
    video: urls.find((u) => VIDEO_RE.test(u)) ?? null,
    commit: m[1].match(SHA_RE)?.[1].toLowerCase() ?? null,
    note: m[1].replace(URL_RE, "").replace(SHA_RE, "").replace(/\[[^\]]*\]\(\)|[_*·]/g, "").trim(),
  };
}

// Which files change what a comparison page or a demo/build shows (config uiPaths / appPaths; none set: any file),
// leaving out the ones in config notShipped (tests, docs...).
const relevantTo = (prefixes, cfg) => (f) =>
  (!prefixes.length || prefixes.some((p) => f.startsWith(p))) && !cfg.notShippedRes.some((re) => re.test(f));

const compareCache = new Map(); // "repo:base...head" -> files changed between them (immutable)

async function changedFiles(token, repo, base, head) {
  const key = `${repo}:${base}...${head}`;
  if (!compareCache.has(key)) {
    const c = await rest(token, `/repos/${repo}/compare/${base}...${head}`);
    if (compareCache.size > 500) compareCache.clear();
    compareCache.set(key, (c.files ?? []).map((f) => f.filename));
  }
  return compareCache.get(key);
}

// Whether a demo or comparison page still matches the PR's head: "current" when it was made from
// the head or nothing it shows changed since, "stale" (with the files) otherwise, "nocommit" when
// the body doesn't say which commit it was made from, "unknown" when GitHub can't compare them.
async function freshness(token, pr, entry, isRelevant) {
  if (!entry?.page && !entry?.video) return null;
  if (!entry.commit) return { state: "nocommit" };
  if (pr.head.startsWith(entry.commit)) return { state: "current", commit: entry.commit };
  try {
    const files = (await changedFiles(token, pr.repo, entry.commit, pr.head)).filter(isRelevant);
    return files.length
      ? { state: "stale", commit: entry.commit, files: files.slice(0, 8), count: files.length }
      : { state: "current", commit: entry.commit };
  } catch (err) {
    return { state: "unknown", commit: entry.commit, error: err.message };
  }
}

const BUILD_CARD_RE = /<!--\s*mobile-build-card:state\s+(\{[\s\S]*?\})\s*-->/;

// The newest "mobile build pipeline" card the CI bot left on the PR, or null when there is none.
function buildCard(comments) {
  const card = comments
    .filter((c) => BUILD_CARD_RE.test(c.body))
    .sort((a, b) => a.updatedAt.localeCompare(b.updatedAt))
    .at(-1);
  if (!card) return null;
  try {
    return JSON.parse(card.body.match(BUILD_CARD_RE)[1]);
  } catch {
    return null;
  }
}

// One platform's build from the card's status line ("✅ APK ready", "⏳ …", "❌ …"):
// "missing" (none or failed), "building", "stale" (made from an older commit) or "ok".
function platformBuild(line, url, number, fresh) {
  if (!line || /^\s*[❌⚠🚫]/u.test(line)) return { state: "missing" };
  if (!/^\s*✅/u.test(line)) return { state: "building", line };
  return { state: fresh?.state === "current" ? "ok" : "stale", url: url ?? null, number: number ?? null, line };
}

async function withBuilds(token, pr, cfg) {
  const card = buildCard(pr.buildComments);
  delete pr.buildComments;
  if (!card) return (pr.builds = { ios: { state: "missing" }, android: { state: "missing" } });
  const fresh = card.commit ? await freshness(token, pr, { page: "build", commit: card.commit }, relevantTo(cfg.appPaths, cfg)) : null;
  pr.builds = {
    commit: card.commit ?? null,
    ios: platformBuild(card.ios_line, card.testflight_url, card.build_number, fresh),
    android: platformBuild(card.android_line, card.apk_url, card.build_number, fresh),
  };
}

async function withFreshness(token, pr, cfg) {
  if (cfg.builds) await withBuilds(token, pr, cfg);
  if (!pr.links) return pr;
  const [comparison, demo] = await Promise.all([
    freshness(token, pr, pr.links.comparison, relevantTo(cfg.uiPaths, cfg)),
    freshness(token, pr, pr.links.demo, relevantTo(cfg.appPaths, cfg)),
  ]);
  if (pr.links.comparison) pr.links.comparison.fresh = comparison;
  if (pr.links.demo) pr.links.demo.fresh = demo;
  return pr;
}

const mineFields = (cfg) => `${BASE_FIELDS}${cfg.bot ? BOT_FIELDS : ""}
  ${cfg.artifacts ? "body" : ""}
  ${cfg.builds ? "comments(last: 30) { nodes { body updatedAt } }" : ""}
  mergeable mergeStateStatus reviewDecision
  baseRef {
    branchProtectionRule { requiredApprovingReviewCount }
    rules(first: 30) { nodes { type parameters { ... on PullRequestParameters { requiredApprovingReviewCount } } } }
  }
  latestOpinionatedReviews(first: 30) { nodes { state author { login avatarUrl } commit { oid } } }
`;

// The user's own open PRs, with what each still needs before merging.
export async function myPRs(token, login, cfg) {
  const prs = await search(
    token,
    `is:open is:pr archived:false author:${login}`,
    mineFields(cfg),
    (n) => {
      const rules = n.baseRef?.rules.nodes ?? [];
      const required = Math.max(
        n.baseRef?.branchProtectionRule?.requiredApprovingReviewCount ?? 0,
        ...rules.map((r) => r.parameters?.requiredApprovingReviewCount ?? 0),
      );
      const opinions = n.latestOpinionatedReviews.nodes.filter((r) => r.author);
      return {
        ...base(n),
        mergeable: n.mergeable, // MERGEABLE | CONFLICTING | UNKNOWN
        mergeState: n.mergeStateStatus, // CLEAN | BLOCKED | BEHIND | DIRTY | UNSTABLE | HAS_HOOKS | DRAFT | UNKNOWN
        reviewDecision: n.reviewDecision,
        requiredApprovals: required,
        approvals: opinions.filter((r) => r.state === "APPROVED").map((r) => r.author),
        changesRequested: opinions.filter((r) => r.state === "CHANGES_REQUESTED").map((r) => r.author),
        // each reviewer's latest approve / changes request, and whether it was made on the current commit
        reviews: opinions.map((r) => ({ login: r.author.login, state: r.state, onHead: r.commit?.oid === n.headRefOid })),
        bot: botStatus(n, cfg.bot?.login),
        links: cfg.artifacts ? artifactLinks(n.body) : null,
        buildComments: n.comments?.nodes ?? [],
      };
    },
    20,
  );
  return Promise.all(prs.map((pr) => withFreshness(token, pr, cfg)));
}

const ISSUE_FIELDS = `
  number title url createdAt updatedAt
  repository { nameWithOwner }
  author { login avatarUrl url }
  labels(first: 8) { nodes { name color } }
  comments { totalCount }
  milestone { title dueOn url }
  closedByPullRequestsReferences(first: 5, includeClosedPrs: false) {
    nodes { number url isDraft repository { nameWithOwner } }
  }`;

// Open issues assigned to `login`, with the open PRs that would close them.
export function assignedIssues(token, login) {
  return assignedIssuesWith(token, login, ISSUE_FIELDS);
}

function assignedIssuesWith(token, login, fields) {
  return search(
    token,
    `is:open is:issue archived:false assignee:${login}`,
    fields,
    (n) => ({
      repo: n.repository.nameWithOwner,
      number: n.number,
      title: n.title,
      url: n.url,
      createdAt: n.createdAt,
      updatedAt: n.updatedAt,
      author: n.author,
      labels: n.labels.nodes,
      comments: n.comments.totalCount,
      milestone: n.milestone,
      prs: n.closedByPullRequestsReferences.nodes.map((p) => ({
        number: p.number,
        url: p.url,
        draft: p.isDraft,
        repo: p.repository.nameWithOwner,
      })),
    }),
    25,
    "Issue",
  );
}

const REPO_SEARCH = `
query($q: String!) {
  search(query: $q, type: REPOSITORY, first: 10) {
    nodes { ... on Repository { nameWithOwner isPrivate description } }
  }
}`;

const VIEWER_ORGS = `query { viewer { organizations(first: 50) { nodes { login } } } }`;
const orgsCache = new Map(); // login -> { at, orgs }
const ORGS_TTL_MS = 60 * 60 * 1000;

async function viewerOrgs(token, login) {
  const cached = orgsCache.get(login);
  if (cached && Date.now() - cached.at < ORGS_TTL_MS) return cached.orgs;
  const { viewer } = await graphql(token, VIEWER_ORGS, {});
  const orgs = viewer.organizations.nodes.map((o) => o.login);
  orgsCache.set(login, { at: Date.now(), orgs });
  return orgs;
}

// Repo autocomplete scoped to the user's account and orgs (or to the owner typed before "/").
export async function searchRepos(token, login, term) {
  let owners, name;
  if (term.includes("/")) {
    [owners, name] = [[term.split("/")[0]], term.split("/")[1]];
  } else {
    owners = [login, ...(await viewerOrgs(token, login))];
    name = term;
  }
  let q = `${name} in:name fork:true sort:updated`.trim();
  // search queries are capped at 256 chars
  for (const o of owners) {
    const next = `${q} user:${o}`;
    if (next.length > 250) break;
    q = next;
  }
  const { search } = await graphql(token, REPO_SEARCH, { q });
  return search.nodes.filter((n) => n?.nameWithOwner);
}

