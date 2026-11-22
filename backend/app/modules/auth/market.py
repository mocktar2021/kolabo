"""Which market an account sells in, and the one way it is allowed to move.

THE COUNTRY ON THE USER ROW IS THE MARKET COUNTRY, and it is the only country
anything searches on. discovery.search_influencers filters on
`user.country_code != country` and reads nothing else, and _result_card beside
it ships that same column as the creator's country. Until this module existed
there was no code path anywhere in the product that could change it: a creator
who arrived in the wrong market was in the wrong market permanently.

WHICH IS NOT HYPOTHETICAL, and the shape of it is worth writing down because
it is invisible from either side on its own. The web signup form opened with
`useState("BJ")`, so anybody who did not touch the country picker registered
in Benin without ever choosing it. That creator then set their city on their
profile and saw "Abidjan, CI" rendered back, because InfluencerProfile.location
is a free-text "City, CC" string they CAN edit. A brand filtering by Cote
d'Ivoire did not find them. Two fields drawn under the word "Country", one
editable and cosmetic, one authoritative and frozen, and no screen said which
was which.

THREE COUNTRY FIELDS, NOT TWO, and each is right about a different question:

  * users.country_code          THE MARKET: where this account sells, which is
                                what discovery filters on and what a brand's
                                country filter means. This module owns it.
  * InfluencerProfile.location  THE CITY, stored as "Abidjan, CI". Where the
                                creator physically is. Free text, no market
                                claim, and no bearing on search.
  * party_details.country       WHERE A PARTY CONTRACTS FROM, which
                                profiles/party_details.py says in as many
                                words is deliberately NOT checked against
                                COUNTRY_CONFIG: a brand may contract from
                                France.

Three fields is the design and it stays. What was missing was any way to
correct the first one, and a screen that said plainly which one a brand reads.

THERE IS NO PAYOUT GUARD HERE, AND THAT IS A DECISION RATHER THAN AN OMISSION.
The obvious fear is that moving somebody's market misroutes their money. It
does not: payments.payouts.disburse resolves the destination as
`method.country if method else _user_country(...)`, so a creator who has saved
a payout method is paid according to THAT row and this column is never
consulted. Refusing the change while a payout method existed would have
blocked precisely the creators most likely to need it, in order to protect
something that was never exposed. A creator with NO method does fall back to
this column, and moving it is then the correct outcome rather than a hazard:
it is where they have just told us they are.

THERE IS NO CURRENCY GUARD HERE EITHER, AND THAT ONE IS A DEBT RATHER THAN A
DECISION. READ THIS BEFORE OPENING A NON-XOF MARKET.

All four open markets are XOF, so no move this function can make today changes
what a package is priced in, and a rule that cannot fire is a rule nobody has
seen work. The day GH, CM or NG opens, it can fire, and it has teeth:
Package.currency is a stored string on every package a creator sells, nothing
in the product rewrites it, and an account sitting in a GHS market behind a
shelf of XOF prices is a storefront whose numbers mean nothing to the brand
reading them. Opening a market is already a deliberate change in four places
(see core/country_config.py, which lists them); this is the fifth, and it
belongs in that commit rather than in this one:

    refuse a move whose new currency differs from any currency this creator
    already has a package priced in, active or not, and tell them to reprice
    first. It needs a new error code, which means a French and an English
    sentence in BOTH web/src/lib/errorMessages.ts and
    mobile/src/lib/errorMessages.ts, because the two errorMessages tests read
    this file and will fail without them.
"""
from fastapi import status
from sqlalchemy.orm import Session

from app.core.country_config import get_enabled_countries
from app.core.errors import AppError
from app.modules.auth.models import User


def apply_country_change(db: Session, user: User, raw: str) -> None:
    """Move this account to another open market, or refuse and say why.

    Assigns to `user` and does NOT commit. The caller is mid-patch with an
    email and a password change possibly beside this one, and two commits in
    one handler is how half a settings form lands.

    CALLED AFTER require_reauth, never before. Nothing refused here discloses
    anything on its own, but the ordering in update_me is a rule about every
    field rather than about each one, and it is cheaper to keep than to
    re-derive each time a field is added.

    A NO-OP IS NOT AN ERROR. A client that posts the whole settings form every
    time, and so sends the country the account already has, is not making a
    mistake and must not be told it is.

    Takes the session although it does not currently use it. That is for the
    currency rule the module docstring describes, which needs to read this
    creator's packages: a signature change on the day a market opens would
    mean editing update_me as well, which is exactly the kind of extra step
    that gets skipped.
    """
    country = raw.strip().upper()

    # THE OPEN MARKETS, not COUNTRY_CONFIG. That table keeps Ghana, Cameroon
    # and Nigeria with `enabled: False`, which is what default_language needs
    # for a party contracting from one of them; get_enabled_countries is the
    # subset Kolabo actually sells in. Registration validates a new account
    # against exactly this list, and a change has to cost the same or the
    # settings screen becomes a way in through the back.
    if country not in get_enabled_countries():
        raise AppError(
            status.HTTP_400_BAD_REQUEST,
            # THE SAME CODE REGISTRATION RAISES for the same rule, and that is
            # this codebase's convention rather than a shortcut:
            # errorMessages.ts says a code names the RULE and not the module,
            # and lists the codes whose prefixes came off when a rule turned
            # out to be enforced in two places. auth.service.register refuses
            # GH, CM, NG and an unknown code with this one. A second code
            # would be a second sentence in two languages saying the same
            # thing, in two catalogues: four things to keep in step where
            # there were two.
            code="auth_country_unavailable",
            detail="Country is not available yet",
        )

    if country == user.country_code:
        return

    user.country_code = country
