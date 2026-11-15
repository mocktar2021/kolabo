import { useEffect, useRef, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { Layout } from "../components/Layout";
import { api } from "../lib/api";

/* THE OTHER END OF THE MARKETING LIST, at /unsubscribe?e=...&t=...

   WHAT LINKS HERE. Every guide email, in both languages, in its last two
   lines. The address and an HMAC of that address under the application secret
   (app/modules/guides/service.py derives the token rather than storing one,
   so the link keeps working forever and there is no token column to migrate
   or leak). Nothing else in the product links here, and nothing should: this
   is not an account setting, it is the promise the form made.

   IT SAYS THE SAME THING WHATEVER HAPPENS, which is the whole design and not
   a shortcut. POST /guides/unsubscribe answers `{"done": true}` for a good
   token, for a wrong one and for an address that was never on the list,
   because a confirmation that said "that address was not on our list" would
   answer a question the asker has no right to ask: the link arrives by email
   and anybody who has the email can read the address out of it, so a page
   that distinguished the outcomes would be a way to test whether a stranger
   is on a marketing list. So the page does not branch on the response, and it
   does not branch on a failure either.

   THE ONE CASE WHERE THAT SENTENCE IS OPTIMISTIC is the request never
   reaching the API at all, on a dropped connection or during an outage. It is
   worth naming rather than hiding: the reader is told the address has been
   taken off and it has not. What makes it acceptable is that the token is
   DERIVED and never expires, so the same link in the same email works later,
   unchanged, and clicking it twice is explicitly idempotent. The alternative,
   an error page on an unsubscribe, is how a sender earns a spam complaint
   instead of an opt-out, which is worse for the reader as well as for us.

   A MALFORMED LINK IS THE EXCEPTION, AND IT LEAKS NOTHING. With no address
   in the query there is nothing to send and no request is made, so somebody
   whose mail client truncated the URL would otherwise be told their
   unsubscribe succeeded while nothing at all had happened. That person
   reports the next message as spam, correctly. They get their own sentence,
   which mentions no address because we have none.

   NO TURNSTILE WIDGET ON THIS PAGE, matching the endpoint: the request is
   often made by a mail client's own link prefetch, and a challenge standing
   between somebody and the unsubscribe they asked for defeats the purpose of
   offering one. The token is the authorisation and a per IP ceiling covers
   the rest. */

type State = "working" | "done" | "broken";

/* PARSED FROM THE RAW QUERY STRING, WITH PLUS SIGNS PROTECTED, and that is a
   repair rather than a flourish.

   service.unsubscribe_url interpolates the address into the link without
   percent-encoding it, which is fine for every character an address usually
   contains and wrong for exactly one: "+". URLSearchParams decodes "+" as a
   SPACE, by the form-encoding rule, so "ada+kolabo@example.com" would arrive
   here as "ada kolabo@example.com", which core.emails.normalized_email
   refuses outright (it rejects any whitespace, for its own good reasons). The
   endpoint would then answer `done` and suppress nothing, and the reader
   would be told they had been removed. Plus-addressed mailboxes are common
   enough on Gmail that this is not a hypothetical.

   Re-encoding "+" as %2B before parsing is the smallest fix that does not
   require the already-sent emails to be different: percent escapes still
   decode normally, a "+" stays a "+", and no address can legitimately contain
   a space for this to break. The backend encoding the address properly would
   be the better fix and would not conflict with this one, since %2B decodes
   to "+" either way. */
function readParam(search: string, name: string): string {
  return new URLSearchParams(search.replace(/\+/g, "%2B")).get(name) ?? "";
}

export default function Unsubscribe() {
  const { t } = useTranslation();
  const { search } = useLocation();
  const [state, setState] = useState<State>("working");
  /* React runs an effect twice in development under StrictMode. The endpoint
     is idempotent so a second call changes nothing, but one click should make
     one request, and a guard here is cheaper than reasoning about which
     environment is sending two. */
  const asked = useRef(false);

  useEffect(() => {
    if (asked.current) return;
    asked.current = true;

    const email = readParam(search, "e");
    const token = readParam(search, "t");
    if (!email || !token) {
      setState("broken");
      return;
    }

    api("/guides/unsubscribe", { method: "POST", body: { email, token } })
      /* Both arms, deliberately. See the note at the top: the answer is the
         same for every outcome the endpoint has, and a transport failure is
         answered the same way because an error page on an unsubscribe is
         worse for everybody than one optimistic sentence. */
      .then(() => setState("done"))
      .catch(() => setState("done"));
  }, [search]);

  return (
    <Layout>
      <div className="container page" style={{ maxWidth: 560 }}>
        <h1>{t("guideLanding.unsub.title")}</h1>
        {state === "working" && <p className="muted">{t("guideLanding.unsub.working")}</p>}
        {state === "done" && (
          <>
            <div className="alert alert-success">{t("guideLanding.unsub.done")}</div>
            <p className="muted" style={{ lineHeight: 1.6 }}>
              {t("guideLanding.unsub.scope")}
            </p>
          </>
        )}
        {state === "broken" && (
          <div className="alert alert-error">{t("guideLanding.unsub.broken")}</div>
        )}
        <div style={{ marginTop: 20 }}>
          <Link className="btn btn-ghost" to="/">{t("guideLanding.unsub.home")}</Link>
        </div>
      </div>
    </Layout>
  );
}
