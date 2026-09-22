import { marked } from "marked";

/**
 * Markdown to HTML, with raw HTML deliberately disabled.
 *
 * Contributors are colleagues, but they are still people typing into a box that
 * other people's browsers render. Escaping the angle brackets before parsing
 * means no tag a contributor writes can ever reach another viewer's DOM, which
 * is a stronger guarantee than trying to filter tags afterwards. Descriptions
 * have no legitimate need for raw HTML.
 */
export function renderMarkdown(md: string): string {
  const escaped = (md ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  return marked.parse(escaped, { async: false, gfm: true, breaks: false }) as string;
}
