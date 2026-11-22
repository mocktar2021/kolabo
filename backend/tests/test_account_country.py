"""A creator can correct the market they sell in, and cannot break it.

THE BUG THIS CLOSES was not that the rule was wrong. There was no rule and no
route: users.country_code is the only country discovery searches on, and
nothing in the product could change it. The web signup form opened on "BJ", so
anybody who never touched the picker was filed in Benin, their profile showed
them the city they had typed, and a brand filtering by Cote d'Ivoire did not
find them. See app.modules.auth.market.

Tested against account.update_me rather than through the router, like
test_me_is_admin beside it: the rule lives in the service and nothing about
HTTP changes which refusals it makes.

THE CURRENCY GUARD IS TESTED WITH GHANA SWITCHED ON, because it cannot fire
otherwise: all four open markets are XOF, so no move between any two of them
changes a package's currency. Opening GH for the length of one test is the
only honest way to exercise a rule that is dormant until a market with
another currency opens, and a rule that has never been seen to work is a rule
nobody should trust on the day it finally runs.
"""
import pytest
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.core import country_config
from app.core.db import Base
from app.core.errors import AppError
from app.core.security import hash_password
from app.modules.auth import account
from app.modules.auth.models import User
from app.modules.auth.schemas import AccountPatch, MeOut
from app.modules.payments import gateway_models as gmodels
from app.modules.profiles import models as pmodels

PASSWORD = "correct-horse-battery"


@pytest.fixture()
def db():
    engine = create_engine(
        "sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool, future=True
    )
    factory = sessionmaker(bind=engine, autoflush=False, autocommit=False, future=True)
    from app.core.db import import_all_models

    import_all_models()
    Base.metadata.create_all(bind=engine)
    session = factory()
    try:
        yield session
    finally:
        session.close()


def _creator(db, email="creator@example.com", country="BJ"):
    user = User(
        email=email,
        password_hash=hash_password(PASSWORD),
        country_code=country,
        role="influencer",
        is_verified=True,
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    return user


def _package(db, user_id, currency="XOF", is_active=True):
    db.add(
        pmodels.Package(
            user_id=user_id,
            platform="instagram",
            deliverable_type="post",
            title="1 IG post",
            price_amount=30000,
            currency=currency,
            is_active=is_active,
        )
    )
    db.commit()


def _patch(**fields):
    return AccountPatch.model_validate({"current_password": PASSWORD, **fields})


# ----------------------------------------------------------------- it works


def test_a_creator_can_move_to_another_open_market(db):
    user = _creator(db, country="BJ")
    body = account.update_me(db, user.id, _patch(country_code="SN"))
    assert body["country_code"] == "SN"
    db.refresh(user)
    assert user.country_code == "SN"


def test_the_new_country_survives_the_response_model(db):
    """A field the schema drops is a settings screen that cannot show the
    change it just made."""
    user = _creator(db, country="BJ")
    body = account.update_me(db, user.id, _patch(country_code="CI"))
    assert MeOut(**body).country_code == "CI"


def test_a_lowercase_country_is_accepted(db):
    """Clients send what their picker holds and casing is not the user's
    problem. apply_country_change upper-cases before it compares."""
    user = _creator(db, country="BJ")
    assert account.update_me(db, user.id, _patch(country_code="sn"))["country_code"] == "SN"


def test_the_country_alone_is_enough_to_change_something(db):
    """auth_account_nothing_to_change counts the country too. Without that,
    a request carrying only a country would be refused as empty, which is
    precisely the request this whole change exists to serve."""
    user = _creator(db, country="BJ")
    assert account.update_me(db, user.id, _patch(country_code="TG"))["country_code"] == "TG"


def test_sending_the_country_the_account_already_has_is_not_an_error(db):
    """A client that posts the whole settings form every time is not making a
    mistake."""
    user = _creator(db, country="BJ")
    assert account.update_me(db, user.id, _patch(country_code="BJ"))["country_code"] == "BJ"


# ------------------------------------------------------------- it refuses


def test_a_closed_market_is_refused(db):
    """Ghana is in COUNTRY_CONFIG with enabled: False, because
    default_language needs it for a party contracting from there. It is not a
    market anybody may move into through the settings screen."""
    user = _creator(db, country="BJ")
    with pytest.raises(AppError) as refused:
        account.update_me(db, user.id, _patch(country_code="GH"))
    assert refused.value.code == "auth_country_not_open"
    db.refresh(user)
    assert user.country_code == "BJ"


def test_a_country_nobody_has_heard_of_is_refused(db):
    user = _creator(db, country="BJ")
    with pytest.raises(AppError) as refused:
        account.update_me(db, user.id, _patch(country_code="ZZ"))
    assert refused.value.code == "auth_country_not_open"


def test_a_wrong_password_moves_nothing(db):
    """Reauth runs before any field is written, so a caller who cannot prove
    they own the account cannot move its market."""
    user = _creator(db, country="BJ")
    patch = AccountPatch.model_validate(
        {"current_password": "not-the-password", "country_code": "SN"}
    )
    with pytest.raises(AppError) as refused:
        account.update_me(db, user.id, patch)
    assert refused.value.code == "auth_password_incorrect"
    db.refresh(user)
    assert user.country_code == "BJ"


def test_no_proof_at_all_moves_nothing(db):
    user = _creator(db, country="BJ")
    patch = AccountPatch.model_validate({"country_code": "SN"})
    with pytest.raises(AppError) as refused:
        account.update_me(db, user.id, patch)
    assert refused.value.code == "auth_reauth_required"
    db.refresh(user)
    assert user.country_code == "BJ"


# ------------------------------------------------------- the currency guard


@pytest.fixture()
def ghana_open(monkeypatch):
    """Ghana, for the length of one test.

    The guard below is unreachable while every open market is XOF, and that
    is the whole reason it needs a fixture rather than a comment: the day GH
    opens this becomes a live rule, and it should already have been seen to
    work. monkeypatch.setitem on the dict rather than on the function,
    because get_enabled_countries and get_country_config both read
    COUNTRY_CONFIG at call time.
    """
    monkeypatch.setitem(country_config.COUNTRY_CONFIG["GH"], "enabled", True)
    assert "GH" in country_config.get_enabled_countries()


def test_a_move_that_would_strand_the_prices_is_refused(db, ghana_open):
    """XOF packages and a GHS market is a storefront whose numbers mean
    nothing to the brand reading them. The creator reprices first."""
    user = _creator(db, country="BJ")
    _package(db, user.id, currency="XOF")
    with pytest.raises(AppError) as refused:
        account.update_me(db, user.id, _patch(country_code="GH"))
    assert refused.value.code == "auth_country_currency_mismatch"
    assert refused.value.values["currency"] == "GHS"
    db.refresh(user)
    assert user.country_code == "BJ"


def test_an_inactive_package_still_counts(db, ghana_open):
    """A package switched off is one tap from being switched back on, so a
    price that would be wrong the moment it was is wrong now."""
    user = _creator(db, country="BJ")
    _package(db, user.id, currency="XOF", is_active=False)
    with pytest.raises(AppError) as refused:
        account.update_me(db, user.id, _patch(country_code="GH"))
    assert refused.value.code == "auth_country_currency_mismatch"


def test_a_creator_with_no_packages_can_move_anywhere_open(db, ghana_open):
    """Nothing to strand. A business account is this case permanently."""
    user = _creator(db, country="BJ")
    assert account.update_me(db, user.id, _patch(country_code="GH"))["country_code"] == "GH"


def test_a_move_within_one_currency_is_never_blocked_by_the_guard(db):
    """The four open markets today. All XOF, so the guard is silent."""
    user = _creator(db, country="BJ")
    _package(db, user.id, currency="XOF")
    for code in ("TG", "CI", "SN", "BJ"):
        assert account.update_me(db, user.id, _patch(country_code=code))["country_code"] == code


# ------------------------------------------------- the guard that is absent


def test_a_saved_payout_method_does_not_block_the_change(db):
    """THE DECISION, PINNED SO NOBODY HELPFULLY REVERSES IT.

    Refusing this looks prudent and is not. payments.payouts.disburse resolves
    the destination as `method.country if method else _user_country(...)`, so
    a creator who has saved a payout method is paid according to THAT row and
    users.country_code is never consulted. Blocking the change here would stop
    exactly the creators most likely to need it, to protect money that was
    never routed through this column.
    """
    user = _creator(db, country="BJ")
    db.add(
        gmodels.PayoutMethod(
            user_id=user.id, country="BJ", mode="mtn_open", phone="22990000000"
        )
    )
    db.commit()

    assert account.update_me(db, user.id, _patch(country_code="SN"))["country_code"] == "SN"

    # And the payout row is untouched: it is a separate statement of where the
    # money goes, and moving a market is not a claim about a wallet.
    method = (
        db.query(gmodels.PayoutMethod)
        .filter(gmodels.PayoutMethod.user_id == user.id)
        .first()
    )
    assert method.country == "BJ"
