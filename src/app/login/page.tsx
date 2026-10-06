/**
 * The sign-in page proper is a server component so it can read the query string.
 * Two routes bounce people here — a sign-in link past its half hour, and an
 * invitation link that cannot be redeemed — and each used to arrive silently.
 *
 * Nothing here loosens who may sign in. An expired token stays unredeemable and
 * a withdrawn invitation stays withdrawn; this only tells the person which of
 * those happened, and whether they can fix it themselves.
 */
import { LoginForm } from "./form";

const NOTICES: Record<string, string> = {
  expired:
    "That sign-in link had already expired — they last 30 minutes. Enter your " +
    "address and we will send a fresh one.",
  invite_expired:
    "That invitation link cannot be used: it has expired, been used already, or " +
    "been withdrawn. If you have signed in here before, ask for a link below and " +
    "it will still reach you. If this would have been your first time, the " +
    "invitation has to be sent again by whoever invited you.",
};

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const q = await searchParams;
  const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

  // Only two known values produce a notice. Anything else is ignored rather than
  // echoed: text from a query string rendered back onto a sign-in page is how
  // somebody else's words end up looking like ours.
  const notice =
    first(q.expired) === "1" ? NOTICES.expired
    : first(q.invite) === "expired" ? NOTICES.invite_expired
    : undefined;

  return <LoginForm notice={notice} />;
}
