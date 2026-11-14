/* The support address, on the phone.

   A SECOND COPY OF ONE FACT, WHICH IS THE THING web/src/lib/support.ts EXISTS
   TO PREVENT, so it is pinned rather than trusted. That file's own header
   records what happened when the address was written out four times:
   hello@kolaboafrica.com was published on every page of the site and in the
   guide, with no mailbox behind it being read, for as long as it took somebody
   to notice. The guide tells a creator whose payout has not arrived to write
   to this address, so a wrong value is a user with a money problem writing
   into a void.

   There is no module the two apps share, so the choice is a copy that is
   tested or a phone that publishes no way to reach a human. The block
   confirmation has to offer one: it tells somebody with a live contract to
   write to support before they block, and advice with nowhere to go costs the
   reader a search at the worst moment.

   mobile/tests/safety.test.ts reads the web file and fails if the two
   addresses differ. Change it in both or the build goes red. */
export const SUPPORT_EMAIL = "kolabo.africa@mocktar.com";

/* The href, so no caller writes the scheme out itself. On web three call
   sites did, and a `mailto:` typed by hand silently does nothing when the
   colon is missed. */
export const SUPPORT_MAILTO = `mailto:${SUPPORT_EMAIL}`;
