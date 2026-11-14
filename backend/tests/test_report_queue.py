"""The admin report queue is readable by a human.

WHAT THIS FILE PINS, and why it is separate from test_trust_safety.py: that
file proves a report reaches the queue and can be resolved. This one proves
the queue says enough to act on. They are different failures. A queue that
answers 200 with the right number of rows and shows an admin

    4f3a9c21 reported 8b02de55 for fake_followers

has passed every test that existed before this file and is still unusable:
nobody can tell who was reported, and nobody can tell whether it happened an
hour ago or in August. Apple's guideline 1.2 expects objectionable content
acted on within 24 hours, which is a promise about AGE, so age has to be on
the row or the promise cannot be kept by anybody reading this screen.

Names come from app.core.identity for a creator and from the company name for
a business, through the one resolver both queues share. Nothing else about
either person travels.
"""
import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.core.db import Base, get_db, import_all_models
from app.core.security import create_access_token
from app.modules.auth.models import User
from app.modules.campaigns import models as campaign_models
from app.modules.profiles.models import BusinessProfile, InfluencerProfile
from app.modules.trust_safety import models as ts_models
from app.modules.trust_safety.router import router as ts_router


@pytest.fixture()
def client():
    engine = create_engine(
        "sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool, future=True
    )
    ts = sessionmaker(bind=engine, autoflush=False, autocommit=False, future=True)
    import_all_models()
    Base.metadata.create_all(bind=engine)

    def override_get_db():
        db = ts()
        try:
            yield db
        finally:
            db.close()

    app = FastAPI()
    app.include_router(ts_router, prefix="/trust-safety")
    app.dependency_overrides[get_db] = override_get_db
    c = TestClient(app)
    c.session_factory = ts
    return c


def _headers(uid):
    return {"Authorization": f"Bearer {create_access_token(uid)}"}


def _user(client, suffix, role="influencer", display_name=None, company_name=None):
    """An account, optionally with the one profile row that gives it a name.

    A user with NEITHER profile is a real state, not a broken fixture: an
    account exists from the moment it verifies its phone and may be reported
    before it has filled anything in.
    """
    db = client.session_factory()
    try:
        user = User(
            phone=f"+2299000{suffix}",
            email=f"{suffix}@kolabo.test",
            password_hash="x",
            country_code="BJ",
            role=role,
            is_verified=True,
        )
        db.add(user)
        db.commit()
        db.refresh(user)
        if display_name is not None:
            db.add(InfluencerProfile(user_id=user.id, display_name=display_name))
            db.commit()
        if company_name is not None:
            db.add(BusinessProfile(user_id=user.id, company_name=company_name))
            db.commit()
        return user.id
    finally:
        db.close()


def _campaign(client, owner_id, title):
    db = client.session_factory()
    try:
        campaign = campaign_models.Campaign(
            business_user_id=owner_id,
            title=title,
            budget_amount=100000,
            budget_currency="XOF",
            deliverables=[{"platform": "instagram", "type": "post", "quantity": 1}],
            deadline=None,
            status=campaign_models.PUBLISHED,
            is_direct=False,
            is_open=True,
            target_categories=[],
            target_countries=[],
        )
        db.add(campaign)
        db.commit()
        db.refresh(campaign)
        return campaign.id
    finally:
        db.close()


def _raw_report(client, reporter_id, target_type, target_id, reason="other", details=None):
    """A report row written straight to the table.

    USED ONLY WHERE THE ENDPOINT CANNOT PRODUCE THE CASE. create_report now
    refuses a target that does not exist, which is correct and is tested in
    test_report_guards.py, but it also means two states this projection has to
    handle cannot be reached through the API: a reported MESSAGE, which no
    client can file yet because neither UI offers it, and a target DELETED
    since the report was filed. Both are rows an admin can meet, so both are
    tested, and going around the endpoint is the only way to arrange them.
    """
    db = client.session_factory()
    try:
        report = ts_models.Report(
            reporter_user_id=reporter_id,
            target_type=target_type,
            target_id=target_id,
            reason_code=reason,
            details=details,
        )
        db.add(report)
        db.commit()
        db.refresh(report)
        return report.id
    finally:
        db.close()


def _file(client, reporter_id, target_type, target_id, reason="fake_followers", details=None):
    body = {
        "target_type": target_type,
        "target_id": target_id,
        "reason_code": reason,
        "details": details,
    }
    response = client.post("/trust-safety/reports", json=body, headers=_headers(reporter_id))
    assert response.status_code == 201, response.json()
    return response.json()["id"]


def _queue(client, admin_headers, **params):
    response = client.get("/trust-safety/reports", headers=admin_headers, params=params)
    assert response.status_code == 200, response.json()
    return response.json()


def test_the_queue_names_the_reporter_and_the_target(client, admin_headers):
    reporter = _user(client, "8001", display_name="Adjibade")
    target = _user(client, "8002", display_name="Sika")
    _file(client, reporter, "user", target)

    row = _queue(client, admin_headers)[0]
    assert row["reporter_name"] == "Adjibade"
    assert row["target_name"] == "Sika"
    # The ids travel as well, because the page links to the profile.
    assert row["reporter_user_id"] == reporter
    assert row["target_id"] == target


def test_a_business_reporter_is_named_by_its_company(client, admin_headers):
    """A brand has no display_name anywhere. Its company name is its name."""
    reporter = _user(client, "8011", role="business", company_name="Fastanow SARL")
    target = _user(client, "8012", display_name="Sika")
    _file(client, reporter, "user", target)

    assert _queue(client, admin_headers)[0]["reporter_name"] == "Fastanow SARL"


def test_a_reported_campaign_is_named_by_its_title(client, admin_headers):
    reporter = _user(client, "8021", display_name="Adjibade")
    owner = _user(client, "8022", role="business", company_name="Brand")
    campaign = _campaign(client, owner, "Lancement Noel")
    _file(client, reporter, "campaign", campaign, reason="inappropriate_content")

    row = _queue(client, admin_headers)[0]
    assert row["target_type"] == "campaign"
    assert row["target_name"] == "Lancement Noel"


def test_a_reported_message_has_no_name_and_that_is_a_real_answer(client, admin_headers):
    """Null rather than an invented label. The admin reads it in the thread."""
    reporter = _user(client, "8031", display_name="Adjibade")
    _raw_report(client, reporter, "message", "m-1", details="He asked me to pay him first")

    row = _queue(client, admin_headers)[0]
    assert row["target_type"] == "message"
    assert row["target_name"] is None
    assert row["details"] == "He asked me to pay him first"


def test_a_target_that_no_longer_exists_comes_back_unnamed(client, admin_headers):
    """The row survives the account. Deleting it does not erase the report."""
    reporter = _user(client, "8041", display_name="Adjibade")
    _raw_report(client, reporter, "user", "gone-for-good")

    row = _queue(client, admin_headers)[0]
    assert row["target_id"] == "gone-for-good"
    assert row["target_name"] is None


def test_an_account_with_no_profile_yet_is_unnamed_rather_than_absent(client, admin_headers):
    """A verified account with nothing filled in is still a reportable account."""
    reporter = _user(client, "8051", display_name="Adjibade")
    target = _user(client, "8052")
    _file(client, reporter, "user", target)

    row = _queue(client, admin_headers)[0]
    assert row["target_id"] == target
    assert row["target_name"] is None


def test_every_row_carries_when_it_arrived(client, admin_headers):
    """Without this the 24 hour expectation cannot be met from this screen."""
    reporter = _user(client, "8061", display_name="Adjibade")
    target = _user(client, "8062", display_name="Sika")
    _file(client, reporter, "user", target)

    assert _queue(client, admin_headers)[0]["created_at"]


def test_newest_first(client, admin_headers):
    """The opposite of the dispute queue, deliberately. See list_reports."""
    reporter = _user(client, "8071", display_name="Adjibade")
    first = _user(client, "8072", display_name="One")
    second = _user(client, "8073", display_name="Two")
    _file(client, reporter, "user", first)
    _file(client, reporter, "user", second)

    rows = _queue(client, admin_headers)
    assert [r["target_name"] for r in rows] == ["Two", "One"]


def test_the_status_filter_narrows_the_queue(client, admin_headers):
    reporter = _user(client, "8081", display_name="Adjibade")
    target = _user(client, "8082", display_name="Sika")
    other = _user(client, "8083", display_name="Kofi")
    closed = _file(client, reporter, "user", target)
    _file(client, reporter, "user", other)
    client.post(
        f"/trust-safety/reports/{closed}/resolve",
        json={"decision": "reviewed"},
        headers=admin_headers,
    )

    assert len(_queue(client, admin_headers)) == 2
    open_rows = _queue(client, admin_headers, report_status="open")
    assert [r["target_name"] for r in open_rows] == ["Kofi"]
    reviewed_rows = _queue(client, admin_headers, report_status="reviewed")
    assert [r["target_name"] for r in reviewed_rows] == ["Sika"]


def test_the_queue_still_refuses_anybody_who_is_not_an_admin(client, admin_headers):
    """Belt and braces: the shape changed, the gate did not."""
    somebody = _user(client, "8091", display_name="Adjibade")
    assert client.get("/trust-safety/reports").status_code == 401
    assert client.get("/trust-safety/reports", headers=_headers(somebody)).status_code == 403


def test_nothing_about_the_people_travels_beyond_a_name(client, admin_headers):
    """A queue row is not a dossier.

    The reporter and the target are named so an admin can act. Their phone
    numbers and addresses are not on the row, and a field added here later
    would reach every admin screen without anybody deciding it should.
    """
    reporter = _user(client, "8101", display_name="Adjibade")
    target = _user(client, "8102", display_name="Sika")
    _file(client, reporter, "user", target, details="Bought followers")

    row = _queue(client, admin_headers)[0]
    assert set(row) == {
        "id",
        "reporter_user_id",
        "reporter_name",
        "target_type",
        "target_id",
        "target_name",
        "reason_code",
        "details",
        "status",
        "created_at",
    }
