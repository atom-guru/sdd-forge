/**
 * Consumer mailboxes and throwaway addresses.
 *
 * Used to tell "somebody at a company" from "somebody with a browser". It is a
 * heuristic and it will never be complete — new disposable services appear
 * weekly — so an installation can extend it with EXTRA_BLOCKED_EMAIL_DOMAINS
 * and, when somebody legitimate is caught by it, an invitation always overrides
 * it.
 *
 * Note what is deliberately NOT here: the very many companies that run Microsoft
 * 365 or Google Workspace on their own domain. Those addresses are corporate and
 * indistinguishable from any other; only the consumer-branded domains below are
 * blocked.
 */

/**
 * Blocked for any country variant: yahoo.co.uk, hotmail.fr, live.com.au.
 *
 * Only brands that are consumer mail and nothing else belong here. Short common
 * words do not: "meta" would take meta.com, "orange" would take orange.com and
 * "web" would take web.com, all of which are companies whose staff have every
 * right to use this. Those live in EXACT below, spelled out.
 */
const FAMILIES = [
  "gmail", "googlemail", "yahoo", "ymail", "rocketmail", "hotmail", "outlook", "live",
  "msn", "aol", "gmx", "t-online", "laposte", "libero", "virgilio", "seznam",
  "interia", "onet", "naver", "daum", "hanmail", "rediffmail", "sify",
  "qq", "sina", "sohu", "yandex", "rambler",
];

/** Exact matches that do not generalise to a family. */
const EXACT = new Set([
  "icloud.com", "me.com", "mac.com",
  "proton.me", "protonmail.com", "pm.me",
  "zoho.com", "zohomail.com",
  "fastmail.com", "fastmail.fm", "hushmail.com", "tutanota.com", "tuta.io",
  "hey.com", "duck.com", "simplelogin.io", "anonaddy.com", "addy.io",
  "comcast.net", "verizon.net", "att.net", "sbcglobal.net", "bellsouth.net",
  "cox.net", "charter.net", "earthlink.net", "juno.com", "optonline.net",
  "btinternet.com", "sky.com", "talktalk.net", "virginmedia.com", "ntlworld.com",
  "bigpond.com", "optusnet.com.au", "xtra.co.nz", "shaw.ca", "rogers.com", "sympatico.ca",
  "free.fr", "wanadoo.fr", "sfr.fr", "neuf.fr", "bbox.fr", "gmx.net",
  "arcor.de", "freenet.de", "posteo.de", "mailbox.org",
  "email.com", "usa.com", "consultant.com", "post.com", "writeme.com",
  // Spelled out rather than matched as families, so the company that happens to
  // own the same word keeps its address.
  "mail.com", "mail.ru", "web.de", "list.ru", "inbox.ru", "inbox.lv", "meta.ua",
  "o2.pl", "orange.fr", "bk.ru", "163.com", "126.com", "wp.pl", "abv.bg",
  "terra.com.br", "terra.es", "uol.com.br", "bol.com.br", "sapo.pt", "ukr.net",
]);

/** Throwaway and temporary mailbox services. */
const DISPOSABLE = new Set([
  "mailinator.com", "guerrillamail.com", "guerrillamail.info", "sharklasers.com",
  "grr.la", "spam4.me", "10minutemail.com", "10minutemail.net", "tempmail.com",
  "temp-mail.org", "tempmail.net", "tempr.email", "discard.email", "throwawaymail.com",
  "yopmail.com", "yopmail.fr", "trashmail.com", "trashmail.de", "getnada.com",
  "nada.email", "dispostable.com", "maildrop.cc", "fakeinbox.com", "mailnesia.com",
  "spamgourmet.com", "mohmal.com", "emailondeck.com", "moakt.com", "mintemail.com",
  "mytemp.email", "burnermail.io", "33mail.com", "einrot.com", "armyspy.com",
  "cuvox.de", "dayrep.com", "fleckens.hu", "gustr.com", "jourrapide.com",
  "rhyta.com", "superrito.com", "teleworm.us", "mailcatch.com", "inboxkitten.com",
  "linshiyouxiang.net", "tmpmail.org", "mailsac.com", "harakirimail.com",
]);

/**
 * Is this a mailbox anyone could have made this morning, rather than an address
 * at a company?
 */
export function isConsumerEmailDomain(domain: string, extra: string[] = []): boolean {
  const d = domain.trim().toLowerCase().replace(/\.$/, "");
  if (!d || !d.includes(".")) return true;

  if (extra.includes(d)) return true;
  if (EXACT.has(d) || DISPOSABLE.has(d)) return true;

  // yahoo.co.uk, hotmail.fr, live.com.au — one family, many country variants.
  const first = d.split(".")[0];
  if (FAMILIES.includes(first)) return true;

  return false;
}
