import { Marked } from "marked";

const SAFE_SCHEMES = ["http", "https", "mailto"];

/**
 * True for relative links and the schemes above. An allowlist, because a list of
 * bad schemes is only as good as the last one somebody remembered. Browsers
 * ignore control characters and spaces in a scheme, so they go before the check.
 */
function isSafeTarget(href: string): boolean {
  const scheme = /^([^/?#]*?):/.exec(href.replace(/[\u0000-\u0020]/g, ""));
  return !scheme || SAFE_SCHEMES.includes(scheme[1].toLowerCase());
}

// Its own instance, so these rules do not change marked for anyone else.
const markdown = new Marked({
  renderer: {
    // Returning false hands the token back to marked's own renderer.
    link({ href, tokens }) {
      return isSafeTarget(href) ? false : this.parser.parseInline(tokens);
    },
    image({ href, text }) {
      return isSafeTarget(href) ? false : text;
    },
  },
});

/**
 * Markdown to HTML, with raw HTML deliberately disabled.
 *
 * Contributors are colleagues, but they are still people typing into a box that
 * other people's browsers render. Escaping the angle brackets before parsing
 * means no tag a contributor writes can ever reach another viewer's DOM, which
 * is a stronger guarantee than trying to filter tags afterwards. Descriptions
 * have no legitimate need for raw HTML.
 *
 * Markdown can still write a link without a tag, so a link or image pointing
 * anywhere but the web, an email address or this site is reduced to its words.
 */
export function renderMarkdown(md: string): string {
  const escaped = (md ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  return markdown.parse(escaped, { async: false, gfm: true, breaks: false }) as string;
}
