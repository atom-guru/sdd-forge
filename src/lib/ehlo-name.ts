/**
 * The name this installation greets a mail server with.
 *
 * Every SMTP conversation opens with `EHLO <name>`, and nodemailer, when it
 * is not told one, asks the operating system. That is right on a server and
 * wrong in a container, where the hostname is the container id — one label,
 * no dot. Nodemailer treats a name that is not fully qualified as no name at
 * all and sends the literal `[127.0.0.1]` instead.
 *
 * Google's SMTP relay refuses that greeting with `421 4.7.0 Try again later`
 * and closes the connection — not every time, about one time in five. The
 * intermittency is what makes it expensive. Mail mostly works, the failures
 * look random, and the rejection arrives before a single one of this
 * installation's settings has been read, so an operator checking the mail
 * configuration finds everything correct and keeps looking. (Measured on one
 * host, 29 December 2026: greeting as `[127.0.0.1]`, 8 connections of 42 were
 * refused; greeting as a real name, none of 42.)
 *
 * So the name is chosen here rather than left to be guessed. Kept pure and
 * apart from the transport, like the login-link rule beside it, so it can be
 * asserted without a mail server.
 */

/**
 * A name a mail server will take at face value: something that looks like a
 * host on the internet, rather than this machine's idea of itself.
 */
function usable(name: string | null | undefined): string | undefined {
  const n = name?.trim();
  if (!n) return undefined;
  // A single label — `465d2ff6a026`, `localhost`, `web-1`. True inside most
  // containers, and the whole reason this module exists.
  if (!n.includes(".")) return undefined;
  // An address literal. Legal SMTP, but in a container it is a private
  // address that means nothing to the server being greeted.
  if (n.startsWith("[")) return undefined;
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(n)) return undefined;
  // Anything that is not a hostname: spaces, colons, a stray angle bracket
  // from a copied MAIL_FROM.
  if (!/^[A-Za-z0-9.-]+$/.test(n)) return undefined;
  return n;
}

/** The domain of `MAIL_FROM`, which accepts `a@b.com` and `Name <a@b.com>`. */
function senderDomain(mailFrom: string | null | undefined): string | undefined {
  const inAngles = mailFrom?.match(/<([^>]*)>/);
  const address = (inAngles ? inAngles[1] : mailFrom ?? "").trim();
  const at = address.lastIndexOf("@");
  if (at < 0) return undefined;
  return address.slice(at + 1).trim().toLowerCase() || undefined;
}

/**
 * What to pass to nodemailer as `name`, or undefined to leave its own guess
 * alone — which is right when the machine already has a real name.
 */
export function ehloName(input: {
  /** SMTP_EHLO_NAME, if the operator set one. */
  configured?: string | null;
  /** os.hostname(), or whatever this machine calls itself. */
  hostname?: string | null;
  /** MAIL_FROM, as the last resort for a domain we can honestly claim. */
  mailFrom?: string | null;
}): string | undefined {
  // Taken as written. An operator who sets this has a reason — a relay that
  // demands a particular name, a host with several — and second-guessing it
  // would be a setting that silently does nothing.
  const configured = input.configured?.trim();
  if (configured) return configured;

  // A machine with a real name of its own: say that, as nodemailer would.
  const hostname = usable(input.hostname);
  if (hostname) return hostname;

  // Otherwise the domain we are sending as. It is not this host's name, but
  // it is a name that exists, that we are entitled to use, and that no relay
  // treats as a machine talking to itself.
  return usable(senderDomain(input.mailFrom));
}
