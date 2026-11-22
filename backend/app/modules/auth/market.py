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

THE CURRENCY IS GUARDED, AND TODAY THE GUARD CANNOT FIRE. All four open
markets are XOF, so a move between any two of them cannot change what a
package is priced in. It is here for the day Ghana, Cameroon or Nigeria opens,
when it would: Package.currency is a stored string on every package a creator
sells, nothing in the product rewrites it, and an account sitting in a GHS
market behind a shelf of XOF prices is a storefront whose numbers mean
nothing to the brand reading them. The creator is asked to reprice first
instead of being moved into that state quietly. There is a test for it rather
than a hope, because a rule that has never run in production is a rule nobody
has seen work.
"""
from fastapi import status
from sqlalchemy.orm import Session

from app.core.country_config import get_country_config, get_enabled_countries
from app.core.errors import AppError
from app.modules.auth.models import User
from app.modules.profiles.models import Package


def _package_currencies(db: Session, user_id: str) -> set[str]:
    """Every currency this account has a package priced in.

    ALL packages, not only the active ones. An inactive package is one the
    creator switched off, not one they threw away, and switching it back on is
    a single tap: a price that would be wrong the moment they did is wrong
    now. Reading only the active ones would let somebody move markets and then
    reactivate a shelf of prices in a currency nobody there pays in.
    """
    rows = db.query(Package.currency).filter(Package.user_id == user_id).distinct().all()
    return {currency for (currency,) in rows if currency}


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
    mistake and must not be told it is. That check sits before the currency
    read as well as before the write, so an unchanged country costs no query.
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
            code="auth_country_not_open",
            detail="Kolabo is not open in that country yet. Choose a country from the list.",
        )

    if country == user.country_code:
        return

    currency = get_country_config(country)["currency"]
    priced_in = _package_currencies(db, user.id)
    wrong = sorted(priced_in - {currency})
    if wrong:
        raise AppError(
            status.HTTP_409_CONFLICT,
            code="auth_country_currency_mismatch",
            detail=(
                f"Your packages are priced in {', '.join(wrong)} and that country pays in "
                f"{currency}. Change your package prices first, then change your country."
            ),
            values={"currency": currency, "package_currency": ", ".join(wrong)},
        )

    user.country_code = country
