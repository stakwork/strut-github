/**
 * Where Connect with GitHub sends a person: the box's connect seam. A plain
 * function, so the package's test reads it as the page does.
 */

/** The box's connect seam for GitHub, stadeum's route (its plans/software.md §2.1). */
const SEAM = "/api/connect/github";
/** Stadeum's own page for this app, used as the return URL when opened without a host page. */
const APP_PAGE = "/apps/stadeum%2Fgithub%2Fgithub";

/**
 * The box's connect seam, on the box's origin, coming back to `page` (or
 * Stadeum's page for this app when no host page was handed in):
 * `https://<box>/api/connect/github?return=<return>`, with `install=1` to
 * start from GitHub's install page (Add a GitHub org). Or none, when this
 * strut cannot be shown to belong to a Stadeum box or `page` names another
 * origin.
 *
 * `strut` is the address strut's own page was loaded from: the app's
 * document is a `srcdoc` inside it, whose base URL is that page's
 * (`document.baseURI`), set by the browser, never by a URL's parameters. A
 * box serves strut at `strut.<box>` and Stadeum, with its seam, at `<box>`
 * (stadeum's compose; the seam's own `return` rule accepts both origins).
 *
 * - Framed by Stadeum on `<box>` (`page` on `<box>`): uses `page`'s origin
 *   (ports may differ on a developer's machine) and returns to `page`.
 * - Opened in Strut's own UI on `strut.<box>` (`page` on `strut.<box>`), or
 *   without a host page (Jamie's side panel, a version preview `@vN`, or a
 *   solo tab on `strut.<box>`): derives `https://<box>` directly from
 *   `document.baseURI` when on the default port, returning to `page` (when
 *   on `strut.<box>`) or Stadeum's page for this app.
 * - Any `page` on another origin (e.g. a forged `embed_page`) is refused.
 * - Anywhere else (a strut not served at `strut.<box>`, a dev port with no
 *   Stadeum `page`, `about:srcdoc`) there is none, and the app offers Paste.
 */
export function seamLink(page: string | undefined, strut: string | undefined, opts: { install?: boolean } = {}): string | undefined {
  const self = parse(strut);
  if (!self) return undefined;
  if (!self.hostname.startsWith("strut.")) return undefined;
  const box = self.hostname.slice("strut.".length);
  if (!box.includes(".")) return undefined;

  let origin: string;
  let ret: string;
  if (page !== undefined) {
    const at = parse(page);
    if (!at || at.protocol !== self.protocol) return undefined;
    if (at.hostname === box) {
      origin = at.origin;
      ret = at.href;
    } else if (at.hostname === self.hostname && at.port === self.port && !self.port) {
      origin = `${self.protocol}//${box}`;
      ret = at.href;
    } else {
      return undefined;
    }
  } else {
    if (self.port) return undefined;
    origin = `${self.protocol}//${box}`;
    ret = new URL(APP_PAGE, origin).href;
  }

  const seam = new URL(SEAM, origin);
  seam.searchParams.set("return", ret);
  if (opts.install) seam.searchParams.set("install", "1");
  return seam.href;
}

const parse = (raw: string | undefined): URL | undefined => {
  if (!raw) return undefined;
  try {
    const url = new URL(raw);
    return url.protocol === "https:" || url.protocol === "http:" ? url : undefined;
  } catch {
    return undefined;
  }
};
