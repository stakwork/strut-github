import { z, defineStep } from "strut";
import { API, asCtx, github, said, tokenOf } from "./_github.js";

/** A longer answer is written to a file: a list of workflow runs is
 *  hundreds of kilobytes of URLs, and the agent reads what it needs. */
export const INLINE_CHARS = 20_000;

type Query = Record<string, string | number | boolean>;

/** A path of GitHub's API (or a URL on it an answer gave) with `query`
 *  added, as a path: never another host, so the token goes nowhere else. */
export function apiPath(raw: string, query?: Query): string {
  let p = raw.trim();
  if (/^https?:\/\//i.test(p)) {
    const u = new URL(p);
    if (u.origin !== API) throw new Error(`${raw} is not on ${API}: name a path of GitHub's API, "/repos/owner/repo/…"`);
    p = u.pathname + u.search;
  }
  const u = new URL("/" + p.replace(/^\/+/, ""), API);
  for (const [k, v] of Object.entries(query ?? {})) u.searchParams.set(k, String(v));
  return u.pathname + u.search;
}

/** The `rel="next"` page of a Link header, as a path to pass back. */
export function nextPage(link: string | undefined): string | undefined {
  const m = /<([^>]+)>\s*;\s*rel="next"/.exec(link ?? "");
  if (!m) return undefined;
  try {
    const u = new URL(m[1]!);
    return u.origin === API ? u.pathname + u.search : undefined;
  } catch {
    return undefined;
  }
}

export default defineStep({
  type: "stadeum/github/api",
  description:
    "Read GitHub's REST API as the person this run is: a GET of any path with their own GitHub token, which stays in strut (the shell never holds one). " +
    "For what no other step reads: a repository's Actions runs and their jobs, a workflow's runs on a branch, issues, releases, commits. " +
    '`path` is the API path ("/repos/owner/repo/actions/runs"), `query` its parameters (branch, status, per_page, …). ' +
    `Answers { status, body }; a body over ${INLINE_CHARS.toLocaleString("en-US")} characters is written to a file instead, { status, path, bytes }, to read with jq or rg. ` +
    "`next` is the next page's path, when there is one. A pull request has strut's github/pr-status (its checks) and github/fetch-pr (its conversation).",
  effect: "read",
  input: z.object({
    path: z.string().min(1).describe('The API path, "/repos/owner/repo/actions/runs", or a `next` path or a URL on https://api.github.com an answer gave'),
    query: z.record(z.string(), z.union([z.string(), z.number(), z.boolean()])).optional().describe("Query parameters, by name"),
  }),
  output: z.object({
    status: z.number(),
    body: z.any().optional(),
    path: z.string().optional().describe("The file the body was written to, when it was long"),
    bytes: z.number().optional(),
    next: z.string().optional().describe("The next page's path: pass it as `path`"),
  }),
  async run(cfg, ctx) {
    const c = asCtx(ctx);
    const path = apiPath(cfg.path, cfg.query);
    const token = await tokenOf(c);
    if (!token) throw new Error("connect GitHub first, in Connect with GitHub: GitHub is read with your own account");
    const res = await github(c, path, { token });
    if (res.status === 401) throw new Error("GitHub no longer accepts your token (it was revoked or it expired): disconnect, then connect again");
    if (res.status >= 400) throw new Error(`GitHub answered ${res.status} to GET ${path.split("?")[0]}: ${said(res, token)}`);
    const next = nextPage(res.headers["link"]);
    const text = typeof res.body === "string" ? res.body : (JSON.stringify(res.body, null, 2) ?? "");
    const artifacts = c.services?.artifacts;
    if (text.length <= INLINE_CHARS || !artifacts || !c.runId) return { status: res.status, body: res.body, ...(next ? { next } : {}) };
    const name = path.replace(/[^A-Za-z0-9._-]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 120) || "root";
    const file = await artifacts.write(c.runId, `github-api/${name}.${typeof res.body === "string" ? "txt" : "json"}`, text);
    return { status: res.status, path: file, bytes: Buffer.byteLength(text), ...(next ? { next } : {}) };
  },
});
