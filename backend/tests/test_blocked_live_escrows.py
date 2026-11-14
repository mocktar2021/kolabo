"""The queue of jobs that stalled because one party blocked the other.

THE PROMISE THIS KEEPS. Section 3 of the block and report specification said
blocking during a live contract would raise a flag, so an admin sees "a party
blocked the other while contract X was live" rather than finding a stalled job
three weeks later. The block series shipped without it, and both clients'
block confirmations were written not to promise it. This is that gap closed,
and these are the cases that make it true rather than nearly true.

IT IS A QUERY AND NOT A STORED FLAG, which changes what has to be tested. A
flag would be tested by checking that blocking writes a row. A query has to be
tested on the states it is read in: money still held, money already settled,
one direction, both directions, the pair unblocked again, and the pair that
look like parties but are not. Several of those are the ones a flag would get
wrong, which is why the shape was chosen; see admin/blocked_escrows.py.

WHY IT CALLS THE FUNCTION RATHER THAN THE ENDPOINT. The route is three lines
wrapping this call, and mounting the admin router drags in the verification
queue, the config module, the campaign order jobs and the payments service,
none of which this file has anything to say about. The two things worth
asserting about the route itself are asserted against its source at the
bottom: that it exists, and that it is behind get_current_admin. How that gate
behaves is tests/test_admin_auth.py and tests/test_admin_dashboard.py.
"""
from datetime import timedelta
from pathlib import Path

import pytest
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.core.db import Base, import_all_models
from app.modules.admin.blocked_escrows import BOTH, BUSINESS, CREATOR, list_blocked_live_escrows
from app.modules.auth.models import User
from app.modules.payments import models as pay
from app.modules.profiles.models import BusinessProfile, InfluencerProfile
from app.modules.trust_safety import models as ts_models


@pytest.fixture()
def db():
    engine = create_engine(
        "sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool, future=True
    )
    import_all_models()
    Base.metadata.create_all(bind=engine)
    session = sessionmaker(bind=engine, autoflush=False, autocommit=False, future=True)()
    try:
        yield session
    finally:
        session.close()


def _brand(db, suffix, company="Fastanow SARL"):
    user = User(
        phone=f"+2299100{suffix}",
        email=f"brand{suffix}@kolabo.test",
        password_hash="x",
        country_code="BJ",
        role="business",
        is_verified=True,
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    if company is not None:
        db.add(BusinessProfile(user_id=user.id, company_name=company))
        db.commit()
    return user.id


def _creator(db, suffix, display_name="Adjibade"):
    user = User(
        phone=f"+2299200{suffix}",
        email=f"creator{suffix}@kolabo.test",
        password_hash="x",
        country_code="BJ",
        role="influencer",
        is_verified=True,
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    if display_name is not None:
        db.add(InfluencerProfile(user_id=user.id, display_name=display_name))
        db.commit()
    return user.id


def _escrow(db, brand, creator, suffix, status=pay.HELD, amount=25000):
    escrow = pay.Escrow(
        contract_id=f"contract-{suffix}",
        campaign_id=f"campaign-{suffix}",
        business_user_id=brand,
        influencer_user_id=creator,
        amount=amount,
        currency="XOF",
        provider="mock",
        provider_fund_ref=f"fund-{suffix}",
        status=status,
        held_at=pay.utcnow(),
        due_release_at=pay.utcnow(),
    )
    db.add(escrow)
    db.commit()
    db.refresh(escrow)
    return escrow.id


def _block(db, blocker, blocked, reason_code=None, minutes_ago=0):
    block = ts_models.Block(
        blocker_user_id=blocker,
        blocked_user_id=blocked,
        reason_code=reason_code,
        created_at=ts_models.utcnow() - timedelta(minutes=minutes_ago),
    )
    db.add(block)
    db.commit()
    db.refresh(block)
    return block.id


def test_nothing_at_all_is_an_empty_queue(db):
    assert list_blocked_live_escrows(db) == []


def test_a_live_escrow_with_no_block_is_not_in_the_queue(db):
    brand, creator = _brand(db, "01"), _creator(db, "01")
    _escrow(db, brand, creator, "1")
    assert list_blocked_live_escrows(db) == []


def test_a_block_with_no_live_escrow_is_not_in_the_queue(db):
    """A block between two people with no money between them is their own
    business. The queue is about stalled jobs, not about who dislikes whom."""
    brand, creator = _brand(db, "02"), _creator(db, "02")
    _block(db, brand, creator)
    assert list_blocked_live_escrows(db) == []


def test_the_brand_blocking_the_creator_shows_up_named(db):
    brand = _brand(db, "03", company="Fastanow SARL")
    creator = _creator(db, "03", display_name="Adjibade")
    escrow_id = _escrow(db, brand, creator, "3", amount=25000)
    _block(db, brand, creator)

    rows = list_blocked_live_escrows(db)
    assert len(rows) == 1
    row = rows[0]
    assert row["escrow_id"] == escrow_id
    assert row["blocked_by"] == BUSINESS
    assert row["business_name"] == "Fastanow SARL"
    assert row["creator_name"] == "Adjibade"
    assert row["amount"] == 25000
    assert row["currency"] == "XOF"
    assert row["escrow_status"] == pay.HELD
    assert row["contract_id"] == "contract-3"
    assert row["blocked_at"]


def test_the_creator_blocking_the_brand_shows_up_too(db):
    """The direction is read off the row and not assumed. The creator is the
    party with less leverage, and a creator who blocks a brand mid-contract is
    the case most likely to need somebody to step in."""
    brand, creator = _brand(db, "04"), _creator(db, "04")
    _escrow(db, brand, creator, "4")
    _block(db, creator, brand)

    rows = list_blocked_live_escrows(db)
    assert len(rows) == 1
    assert rows[0]["blocked_by"] == CREATOR


def test_both_directions_are_one_row_dated_from_the_first_block(db):
    """Two blocks, one stalled job. Showing it twice would have an admin chase
    the same two people twice, and the question the date answers is how long
    this has been stuck."""
    brand, creator = _brand(db, "05"), _creator(db, "05")
    _escrow(db, brand, creator, "5")
    _block(db, brand, creator, minutes_ago=10)
    _block(db, creator, brand, minutes_ago=90)

    rows = list_blocked_live_escrows(db)
    assert len(rows) == 1
    assert rows[0]["blocked_by"] == BOTH
    earliest = min(b.created_at for b in db.query(ts_models.Block).all())
    assert rows[0]["blocked_at"] == earliest.isoformat()


def test_a_disputed_escrow_counts_and_says_so(db):
    """Still Kolabo's money, and the fact that one party has also blocked the
    other is new information even in a case that already has a human on it.
    The status travels so an admin can tell it is already in the other queue."""
    brand, creator = _brand(db, "06"), _creator(db, "06")
    _escrow(db, brand, creator, "6", status=pay.DISPUTED)
    _block(db, brand, creator)

    rows = list_blocked_live_escrows(db)
    assert len(rows) == 1
    assert rows[0]["escrow_status"] == pay.DISPUTED


@pytest.mark.parametrize("status", [pay.RELEASED, pay.REFUNDED])
def test_settled_money_leaves_the_queue(db, status):
    """The whole point of the shape. A flag written at the moment of blocking
    would still be sitting there after the job was paid out."""
    brand, creator = _brand(db, "07"), _creator(db, "07")
    _escrow(db, brand, creator, "7", status=status)
    _block(db, brand, creator)
    assert list_blocked_live_escrows(db) == []


def test_unblocking_empties_the_queue(db):
    """The other half of the same point: unblocking deletes the row, so the
    stalled job stops being one. A stored flag would need a second rule to
    unwrite itself, and would be wrong until somebody wrote it."""
    brand, creator = _brand(db, "08"), _creator(db, "08")
    _escrow(db, brand, creator, "8")
    _block(db, brand, creator)
    assert len(list_blocked_live_escrows(db)) == 1

    db.query(ts_models.Block).delete()
    db.commit()
    assert list_blocked_live_escrows(db) == []


def test_a_block_between_people_who_are_not_counterparties_is_ignored(db):
    """THE FALSE POSITIVE THIS QUERY COULD EASILY HAVE HAD. The block lookup
    is prefiltered by "is either side a party to any live escrow", which is
    one query instead of one per escrow and is deliberately too wide. A brand
    who blocked some other creator, while having a live job with this one, must
    not make this job look stalled."""
    brand = _brand(db, "09")
    hired = _creator(db, "09", display_name="Hired")
    stranger = _creator(db, "10", display_name="Stranger")
    _escrow(db, brand, hired, "9")
    _block(db, brand, stranger)

    assert list_blocked_live_escrows(db) == []


def test_oldest_block_first(db):
    """Same ordering argument as the dispute queue: frozen money is somebody
    not being paid, and the fair order is how long they have waited."""
    brand = _brand(db, "11")
    recent = _creator(db, "11", display_name="Recent")
    older = _creator(db, "12", display_name="Older")
    _escrow(db, brand, recent, "11")
    _escrow(db, brand, older, "12")
    _block(db, brand, recent, minutes_ago=5)
    _block(db, brand, older, minutes_ago=5000)

    rows = list_blocked_live_escrows(db)
    assert [r["creator_name"] for r in rows] == ["Older", "Recent"]


def test_a_party_with_no_profile_yet_is_unnamed_rather_than_missing(db):
    """An account exists from the moment it verifies. A row with a blank name
    is still a row an admin has to act on, so it is returned with the ids."""
    brand = _brand(db, "13", company=None)
    creator = _creator(db, "13", display_name=None)
    _escrow(db, brand, creator, "13")
    _block(db, brand, creator)

    rows = list_blocked_live_escrows(db)
    assert len(rows) == 1
    assert rows[0]["business_name"] is None
    assert rows[0]["creator_name"] is None
    assert rows[0]["business_user_id"] == brand
    assert rows[0]["creator_user_id"] == creator


def test_the_reason_travels_when_the_block_came_from_a_report(db):
    """Only the combined block and report action sets one, so most rows carry
    null. When it is there it is the single most useful word on the row."""
    brand, creator = _brand(db, "14"), _creator(db, "14")
    _escrow(db, brand, creator, "14")
    _block(db, brand, creator, reason_code="fraud")

    assert list_blocked_live_escrows(db)[0]["reason_code"] == "fraud"


def test_a_plain_block_carries_no_reason(db):
    brand, creator = _brand(db, "15"), _creator(db, "15")
    _escrow(db, brand, creator, "15")
    _block(db, brand, creator)

    assert list_blocked_live_escrows(db)[0]["reason_code"] is None


def test_nothing_about_the_parties_travels_beyond_a_name(db):
    """A queue row is not a dossier. Phone numbers and addresses are not on it,
    and a field added here later would reach an admin screen without anybody
    deciding it should."""
    brand, creator = _brand(db, "16"), _creator(db, "16")
    _escrow(db, brand, creator, "16")
    _block(db, brand, creator)

    assert set(list_blocked_live_escrows(db)[0]) == {
        "escrow_id",
        "contract_id",
        "campaign_id",
        "escrow_status",
        "amount",
        "currency",
        "business_user_id",
        "business_name",
        "creator_user_id",
        "creator_name",
        "blocked_by",
        "blocked_at",
        "reason_code",
    }


# ---------------------------------------------------------------------------
# The route, read as source. See the module docstring for why.
# ---------------------------------------------------------------------------

ADMIN_ROUTER = (
    Path(__file__).resolve().parents[1] / "app" / "modules" / "admin" / "router.py"
).read_text(encoding="utf-8")


def test_the_route_exists():
    assert '@router.get("/blocked-live-escrows")' in ADMIN_ROUTER


def test_the_route_is_behind_the_admin_gate():
    """THE ONE MISTAKE THAT WOULD MATTER. The rows carry two parties' names
    and the amount of money between them. A route that forgot the dependency
    would publish that to anybody with any login."""
    at = ADMIN_ROUTER.index('@router.get("/blocked-live-escrows")')
    # The decorator, the def and its parameters, stopping at the docstring.
    # Slicing to the first colon instead would stop inside the parameter list
    # on "db: Session", which is how the first version of this test passed
    # nothing and failed anyway.
    signature = ADMIN_ROUTER[at : ADMIN_ROUTER.index('"""', at)]
    assert "Depends(get_current_admin)" in signature
