"""Tests for the admin statistics endpoint.

Every assertion here is a statement about a number somebody would make a
decision on. The three that matter most, because getting them wrong produces a
figure that looks reasonable and is false:

  * two currencies stay two numbers and are never added together;
  * commission is counted only where it was actually charged, on a release;
  * an average over no revealed reviews is absent, not zero.

ONE TRAP, WRITTEN DOWN BECAUSE IT CAUGHT THE FIRST VERSION OF THIS FILE. The
conftest fixture that authenticates an admin request does it by inserting a
real User row, because get_current_admin loads the account rather than
trusting the token's subject. Every test here therefore runs against a
database that already contains one business account in BJ, and the user
figures are read as a delta rather than asserted as a total.
"""
import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.core.db import Base, get_db
from app.core.pricing import MIN_LIVE_PACKAGES
from app.modules.admin.router import router as admin_router
from app.modules.auth import models as auth
from app.modules.campaigns import models as campaigns
from app.modules.payments import models as pay
from app.modules.profiles import models as profiles
from app.modules.trust_safety import models as ts_models


@pytest.fixture()
def client():
    engine = create_engine("sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool, future=True)
    ts = sessionmaker(bind=engine, autoflush=False, autocommit=False, future=True)
    Base.metadata.create_all(bind=engine)

    def override_get_db():
        db = ts()
        try:
            yield db
        finally:
            db.close()

    app = FastAPI()
    app.include_router(admin_router, prefix="/admin")
    app.dependency_overrides[get_db] = override_get_db
    c = TestClient(app)
    c.session_factory = ts
    return c


def _user(email: str, role: str, country: str = "BJ", verified: bool = True) -> auth.User:
    return auth.User(
        email=email,
        password_hash="x",
        country_code=country,
        role=role,
        is_verified=verified,
    )


def _escrow(ref: str, amount: int, currency: str, status: str, commission: int | None = None) -> pay.Escrow:
    return pay.Escrow(
        contract_id=f"contract-{ref}",
        campaign_id=f"camp-{ref}",
        business_user_id="b",
        influencer_user_id="i",
        amount=amount,
        currency=currency,
        commission_amount=commission,
        provider="mock",
        provider_fund_ref=ref,
        status=status,
        held_at=pay.utcnow(),
        due_release_at=pay.utcnow(),
    )


def _package(user_id: str, active: bool = True) -> profiles.Package:
    return profiles.Package(
        user_id=user_id,
        platform="instagram",
        deliverable_type="reel",
        title="A reel",
        price_amount=45000,
        currency="XOF",
        is_active=active,
    )


def _proposal(campaign_id: str, expires_at, status: str = campaigns.SUBMITTED) -> campaigns.Proposal:
    return campaigns.Proposal(
        campaign_id=campaign_id,
        influencer_user_id="i",
        version=1,
        rate_amount=60000,
        rate_currency="XOF",
        timeline_days=7,
        status=status,
        expires_at=expires_at,
    )


def test_stats_requires_admin(client):
    assert client.get("/admin/stats").status_code == 401


def test_a_fresh_database_answers_without_inventing_anything(client, admin_headers):
    """Nothing has happened yet, and every block says so honestly.

    NOT CALLED "empty", because it is not. The account that authenticates
    these requests is itself a row in users (conftest.admin_user_id seeds
    one), and a statistics endpoint counts rows. So the user figures are
    deliberately not asserted here; the growth test below reads a baseline
    instead of pretending the table is bare.
    """
    d = client.get("/admin/stats", headers=admin_headers).json()
    # An empty money list rather than a currency with zeros in it: there is no
    # currency, so there is nothing to name.
    assert d["money"] == []
    assert d["funnel"]["campaigns_total"] == 0
    assert d["funnel"]["campaigns_by_status"] == {}
    assert d["funnel"]["escrows_total"] == 0
    assert d["trust"]["disputes_total"] == 0
    assert d["trust"]["reports_total"] == 0
    # The one field that must be absent rather than zero.
    assert d["trust"]["reviews_average_stars"] is None
    assert d["generated_at"]


def test_two_currencies_are_two_blocks_and_are_never_added(client, admin_headers):
    db = client.session_factory()
    db.add_all([
        _escrow("a", 500, "XOF", pay.RELEASED, commission=75),
        _escrow("b", 900000, "GHS", pay.RELEASED, commission=135000),
    ])
    db.commit(); db.close()

    money = client.get("/admin/stats", headers=admin_headers).json()["money"]
    assert len(money) == 2
    # Largest released first, so the market somebody actually trades in leads.
    assert [b["currency"] for b in money] == ["GHS", "XOF"]
    amounts = [b["released"]["amount"] for b in money]
    assert amounts == [900000, 500]
    # The sum would be 900500. Nothing anywhere may report it.
    assert 900500 not in amounts
    assert 900500 not in [b["commission"] for b in money]


def test_commission_is_counted_only_where_it_was_charged(client, admin_headers):
    db = client.session_factory()
    db.add_all([
        _escrow("rel", 500, "XOF", pay.RELEASED, commission=75),
        # Held money has earned the platform nothing yet, and a nullable
        # column full of NULLs is what a naive SUM turns into None.
        _escrow("held", 1000, "XOF", pay.HELD, commission=None),
        _escrow("disp", 200, "XOF", pay.DISPUTED, commission=None),
    ])
    db.commit(); db.close()

    block = client.get("/admin/stats", headers=admin_headers).json()["money"][0]
    assert block["currency"] == "XOF"
    assert block["released"] == {"amount": 500, "count": 1}
    assert block["held"] == {"amount": 1000, "count": 1}
    assert block["disputed"] == {"amount": 200, "count": 1}
    assert block["refunded"] == {"amount": 0, "count": 0}
    assert block["commission"] == 75


def test_a_creator_is_discoverable_only_at_the_real_threshold(client, admin_headers):
    db = client.session_factory()
    for _ in range(MIN_LIVE_PACKAGES):
        db.add(_package("creator-a"))
    # One short of the threshold, plus an inactive one that must not count
    # towards it.
    for _ in range(MIN_LIVE_PACKAGES - 1):
        db.add(_package("creator-b"))
    db.add(_package("creator-b", active=False))
    db.commit(); db.close()

    growth = client.get("/admin/stats", headers=admin_headers).json()["growth"]
    assert growth["creators_discoverable"] == 1
    # The threshold travels with the figure, so a page can say what the 1 is
    # out of without hardcoding a digit of its own.
    assert growth["creators_discoverable_threshold"] == MIN_LIVE_PACKAGES


def test_users_are_counted_by_role_and_by_country(client, admin_headers):
    """Three accounts added, three accounts counted, split the right ways.

    READ AS A DELTA AGAINST A BASELINE, because the admin that authenticates
    the request is a user too. Hardcoding the totals would mean this test
    encoded the role and the country of somebody else's fixture, and would
    break the day conftest seeded its admin in Togo instead.
    """
    def growth():
        return client.get("/admin/stats", headers=admin_headers).json()["growth"]

    before = growth()

    db = client.session_factory()
    db.add_all([
        _user("a@example.com", "influencer", "BJ"),
        _user("b@example.com", "business", "BJ"),
        _user("c@example.com", "influencer", "TG", verified=False),
    ])
    db.commit(); db.close()

    after = growth()

    def added(block: str, key: str) -> int:
        return after[block].get(key, 0) - before[block].get(key, 0)

    assert after["users_total"] - before["users_total"] == 3
    assert added("users_by_role", "influencer") == 2
    assert added("users_by_role", "business") == 1
    assert added("users_by_country", "BJ") == 2
    assert added("users_by_country", "TG") == 1
    # Two of the three are verified; the third is deliberately not.
    assert after["users_verified"] - before["users_verified"] == 2
    assert after["signups"]["last_7_days"] - before["signups"]["last_7_days"] == 3
    assert after["signups"]["last_30_days"] - before["signups"]["last_30_days"] == 3


def test_a_live_order_a_lapsed_one_and_a_brief_are_told_apart(client, admin_headers):
    from datetime import timedelta

    now = campaigns.utcnow()
    db = client.session_factory()
    db.add_all([
        _proposal("camp1", now + timedelta(hours=5)),
        _proposal("camp2", now - timedelta(hours=5)),
        # A brief's proposal carries no clock at all and is neither.
        _proposal("camp3", None),
    ])
    db.commit(); db.close()

    funnel = client.get("/admin/stats", headers=admin_headers).json()["funnel"]
    assert funnel["orders_awaiting_an_answer"] == 1
    # Non-zero only because nothing has run the expiry sweep. See the note in
    # admin/stats.py about why this is an alarm rather than a statistic.
    assert funnel["orders_lapsed_unswept"] == 1
    assert funnel["proposals_total"] == 3


def test_an_average_over_no_revealed_reviews_is_absent_not_zero(client, admin_headers):
    db = client.session_factory()
    db.add(ts_models.Review(escrow_id="e1", campaign_id="c1", reviewer_user_id="r",
                            reviewee_user_id="t", stars=1, revealed=False))
    db.commit(); db.close()

    trust = client.get("/admin/stats", headers=admin_headers).json()["trust"]
    assert trust["reviews_total"] == 1
    assert trust["reviews_revealed"] == 0
    # A 1.0 here would tell the founder their creators are rated badly, when
    # what is true is that nobody's rating has been revealed yet.
    assert trust["reviews_average_stars"] is None


def test_the_average_reads_revealed_reviews_only(client, admin_headers):
    db = client.session_factory()
    db.add_all([
        ts_models.Review(escrow_id="e1", campaign_id="c1", reviewer_user_id="r1",
                         reviewee_user_id="t", stars=5, revealed=True),
        ts_models.Review(escrow_id="e2", campaign_id="c1", reviewer_user_id="r2",
                         reviewee_user_id="t", stars=4, revealed=True),
        ts_models.Review(escrow_id="e3", campaign_id="c1", reviewer_user_id="r3",
                         reviewee_user_id="t", stars=1, revealed=False),
    ])
    db.commit(); db.close()

    trust = client.get("/admin/stats", headers=admin_headers).json()["trust"]
    assert trust["reviews_total"] == 3
    assert trust["reviews_revealed"] == 2
    assert trust["reviews_average_stars"] == 4.5


def test_disputes_arrive_beside_the_number_they_are_out_of(client, admin_headers):
    db = client.session_factory()
    db.add_all([_escrow("a", 500, "XOF", pay.RELEASED, 75), _escrow("b", 500, "XOF", pay.DISPUTED)])
    db.add(pay.Dispute(escrow_id="e-b", opened_by_user_id="u", reason="not_delivered",
                       statement="Nothing arrived", respond_by=pay.utcnow()))
    db.commit(); db.close()

    trust = client.get("/admin/stats", headers=admin_headers).json()["trust"]
    assert trust["disputes_total"] == 1
    # The denominator is repeated into this block on purpose: one dispute
    # means nothing without the two escrows it is out of.
    assert trust["escrows_total"] == 2
    assert trust["disputes_by_reason"] == {"not_delivered": 1}
