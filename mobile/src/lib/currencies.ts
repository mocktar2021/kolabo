/* THE CURRENCIES A PRICE CAN BE STATED IN, and the one list the five forms
   that ask for one now read.

   WHY IT EXISTS. Five files each declared their own copy of this array and
   all five still read ["XOF", "XAF", "GHS", "NGN"] a month after the markets
   using the other three were closed: components/board/ApplyForm.tsx,
   components/profile/PackagesSection.tsx,
   components/campaigns/CampaignEditForm.tsx, screens/CampaignNewScreen.tsx
   and screens/InvitationsScreen.tsx. Web was cut to ["XOF"] in PR #219 and
   held there by web/src/lib/currencies.test.ts. Nothing connected the mobile
   copies to anything, so there was no single edit that could have fixed them
   and nothing that noticed they were wrong. See KOL-132.

   WHAT IT COST. A currency offered in a picker is a promise that money can
   move in it. XAF, GHS and NGN sit outside the XOF area the payment
   provider's BCEAO licence covers, so a brand pricing a brief in naira on the
   phone produced a collaboration nobody could be paid for: the campaign saves
   and the escrow cannot be funded.

   ONE ENTRY TODAY, AND THAT IS NOT A MISTAKE. All four open markets, Benin,
   Togo, Cote d'Ivoire and Senegal, use the CFA franc, so the pickers that
   read this render a single choice. A one option picker looks odd and is
   honest, which is the right way round: the alternative is three options that
   cannot be paid. The day a market on another currency opens, this list grows
   and every one of those pickers grows with it.

   EVERY FORM DEFAULTS TO CURRENCIES[0], which is why that matters. Before
   this file each form carried its own hardcoded "XOF" default beside its own
   list, so the default was a second copy of the first element and could
   disagree with it. They read the list now.

   HELD AGAINST THE BACKEND BY tests/currencies.test.ts, which reads
   backend/app/core/country_config.py as text and compares. That guard runs in
   both directions: too many currencies is the bug above, and too few is the
   quieter one, where a market opens and the form silently refuses to let a
   brand there price anything.

   THE REAL FIX IS AN ENDPOINT, as web's copy of this note also says.
   GET /payments/config already reports the enabled countries; the currency
   per country belongs in that payload, and then both clients read it and both
   lists go away. Until then this is a mirror and the test is what notices
   when it drifts. */
export const CURRENCIES = ["XOF"];
