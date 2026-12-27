/**
 * A link in a description must never run script in the reader's browser.
 *
 * renderMarkdown escapes angle brackets, so no raw tag gets through, but
 * markdown has its own way to write a link and marked does not look at where it
 * points. "[report](javascript:...)" came out as a working script link.
 *
 * Each rendered href is read with URL, which drops tabs and newlines and folds
 * case the way a browser does, so this tests what a click would do.
 *
 *   npm run check:markdown-links
 */
import { renderMarkdown } from "../src/lib/markdown";

const ALLOWED = ["http:", "https:", "mailto:"];

const UNSAFE = [
  "[report](javascript:alert(1))",
  "[report](JaVaScRiPt:alert(1))",
  "[report](<java\tscript:alert(1)>)",
  "[report](<\u0001javascript:alert(1)>)",
  "[report](java&#115;cript:alert(1))",
  "[report](javascript&colon;alert(1))",
  "[report](vbscript:msgbox(1))",
  "[report](data:text/html;base64,PHNjcmlwdD4=)",
  "[report](file:///etc/passwd)",
  "[report][r]\n\n[r]: javascript:alert(1)",
  "[**report**](javascript:alert(1))",
  "![report](javascript:alert(1))",
];

const SAFE: [string, string][] = [
  ["[report](https://example.com/a?b=1&c=2)", "https://example.com/a?b=1&c=2"],
  ["[report](http://example.com)", "http://example.com"],
  ["[report](mailto:a@example.com)", "mailto:a@example.com"],
  ["[report](/o/acme)", "/o/acme"],
  ["[report](notes/a:b)", "notes/a:b"],
  ["[report](#section-3)", "#section-3"],
  ["see https://example.com/x", "https://example.com/x"],
];

const targets = (html: string) =>
  [...html.matchAll(/(?:href|src)="([^"]*)"/g)].map((m) =>
    m[1].replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, "&"));

let failures = 0;
function report(ok: boolean, name: string, html: string) {
  if (!ok) failures++;
  console.log(`  ${ok ? "ok  " : "FAIL"}  ${name}${ok ? "" : `  ->  ${html.trim()}`}`);
}

for (const md of UNSAFE) {
  const html = renderMarkdown(md);
  const harmless = targets(html).every((t) => ALLOWED.includes(new URL(t, "https://sdd.example").protocol));
  report(harmless && html.includes("report"), `blocked, words kept: ${JSON.stringify(md)}`, html);
}
for (const [md, want] of SAFE) {
  const html = renderMarkdown(md);
  report(targets(html).join() === want, `still a link: ${JSON.stringify(md)}`, html);
}
const bold = renderMarkdown("[**report**](javascript:alert(1))");
report(bold.includes("<strong>report</strong>"), "formatting inside a blocked link survives", bold);
const raw = renderMarkdown("<img src=x onerror=1>");
report(!raw.includes("<img"), "raw HTML is still shown as text", raw);

console.log(failures ? `\n${failures} case(s) FAILED` : "\nNo rendered link can run script.");
process.exit(failures ? 1 : 0);
