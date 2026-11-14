"""Reading the message a report is about.

THE HOLE THIS CLOSES. The report queue could say a message had been reported
and nothing in the product could say what it said. A creator reports the
message where a stranger asked them to pay a fee up front, an admin sees a
row with an id on it, and the content is unreachable. A queue that cannot show
what it is a queue about cannot be acted on, and acting is what Apple's
guideline 1.2 asks for.

WHAT IS WORTH TESTING HERE IS MOSTLY WHAT IS *NOT* RETURNED. Reading two
people's private conversation is the most invasive thing an administrator can
do in this product, so the window bounds, the pair isolation, the campaign
isolation and the access log are the point of the file, not the happy path.
Each of them is a way this could quietly have become a transcript of a
relationship instead of a look at one message.
"""
import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.core.db import Base, get_db, import_all_models
from app.core.errors import AppError, app_error_handler
from app.core.security import create_access_token
from app.modules.admin.models import AdminActionLog
from app.modules.auth.models import User
from app.modules.messaging.models import Message
from app.modules.profiles.models import BusinessProfile, InfluencerProfile
from app.modules.trust_safety import models as ts_models
from app.modules.trust_safety.reported_messages import AFTER, BEFORE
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
    # The same handler main.py installs. Registered here because three tests
    # below read the `code` off a refusal, and the code is the thing both
    # clients translate: without the handler FastAPI serialises an AppError as
    # a bare detail, the assertions would have to settle for a status, and the
    # one field errorMessages.ts actually reads would go untested.
    app.add_exception_handler(AppError, app_error_handler)
    app.dependency_overrides[get_db] = override_get_db
    c = TestClient(app)
    c.session_factory = ts
    return c


def _headers(uid):
    return {"Authorization": f"Bearer {create_access_token(uid)}"}


def _creator(client, suffix, display_name="Adjibade"):
    db = client.session_factory()
    try:
        user = User(
            phone=f"+2299300{suffix}",
            email=f"c{suffix}@kolabo.test",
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
    finally:
        db.close()


def _brand(client, suffix, company="Fastanow SARL"):
    db = client.session_factory()
    try:
        user = User(
            phone=f"+2299400{suffix}",
            email=f"b{suffix}@kolabo.test",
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
    finally:
        db.close()


def _say(client, campaign_id, sender, recipient, body):
    """One message, written straight to the table.

    The messaging endpoint requires a contract between the two parties and a
    campaign that exists, neither of which this file has anything to say
    about. What is under test is which messages come back, so the rows are
    seeded directly and messaging's own tests own the sending rules.
    """
    db = client.session_factory()
    try:
        message = Message(
            campaign_id=campaign_id,
            sender_user_id=sender,
            recipient_user_id=recipient,
            body=body,
        )
        db.add(message)
        db.commit()
        db.refresh(message)
        return message.id
    finally:
        db.close()


def _report(client, reporter, message_id, reason="harassment", details=None):
    body = {
        "target_type": "message",
        "target_id": message_id,
        "reason_code": reason,
        "details": details,
    }
    response = client.post("/trust-safety/reports", json=body, headers=_headers(reporter))
    assert response.status_code == 201, response.json()
    return response.json()["id"]


def _read(client, admin_headers, report_id, expect=200):
    response = client.get(f"/trust-safety/reports/{report_id}/message", headers=admin_headers)
    assert response.status_code == expect, response.json()
    return response.json()


def test_only_an_admin_can_read_it(client):
    somebody = _creator(client, "01")
    assert client.get("/trust-safety/reports/anything/message").status_code == 401
    assert (
        client.get("/trust-safety/reports/anything/message", headers=_headers(somebody)).status_code
        == 403
    )


def test_an_unknown_report_is_a_404(client, admin_headers):
    body = _read(client, admin_headers, "no-such-report", expect=404)
    assert body["code"] == "report_not_found"


def test_a_report_about_a_person_is_the_wrong_screen(client, admin_headers):
    """A 400 and not a 404, because the case exists and this is not its page.
    An admin who followed a link from the queue needs to be told which."""
    reporter = _creator(client, "02")
    target = _creator(client, "03", display_name="Sika")
    response = client.post(
        "/trust-safety/reports",
        json={"target_type": "user", "target_id": target, "reason_code": "spam", "details": None},
        headers=_headers(reporter),
    )
    assert response.status_code == 201

    body = _read(client, admin_headers, response.json()["id"], expect=400)
    assert body["code"] == "report_not_about_a_message"


def test_a_message_deleted_since_the_report_is_a_404(client, admin_headers):
    reporter = _creator(client, "04")
    brand = _brand(client, "04")
    message_id = _say(client, "camp-1", brand, reporter, "Pay me first")
    report_id = _report(client, reporter, message_id)

    db = client.session_factory()
    db.query(Message).filter(Message.id == message_id).delete()
    db.commit()
    db.close()

    body = _read(client, admin_headers, report_id, expect=404)
    assert body["code"] == "report_target_not_found"


def test_the_reported_message_comes_back_marked_and_both_parties_named(client, admin_headers):
    creator = _creator(client, "05", display_name="Adjibade")
    brand = _brand(client, "05", company="Fastanow SARL")
    _say(client, "camp-2", brand, creator, "Hello")
    reported = _say(client, "camp-2", brand, creator, "Send me 20000 first")
    _say(client, "camp-2", creator, brand, "That is not how this works")
    report_id = _report(client, creator, reported, reason="fraud", details="Asked for money up front")

    body = _read(client, admin_headers, report_id)
    assert body["reported_message_id"] == reported
    assert body["reason_code"] == "fraud"
    assert body["details"] == "Asked for money up front"
    assert body["campaign_id"] == "camp-2"
    assert [m["body"] for m in body["messages"]] == [
        "Hello",
        "Send me 20000 first",
        "That is not how this works",
    ]
    flagged = [m for m in body["messages"] if m["reported"]]
    assert len(flagged) == 1
    assert flagged[0]["id"] == reported
    assert sorted((p["display_name"] or "") for p in body["participants"]) == [
        "Adjibade",
        "Fastanow SARL",
    ]


def test_a_short_thread_is_not_claimed_to_be_a_window(client, admin_headers):
    creator, brand = _creator(client, "06"), _brand(client, "06")
    reported = _say(client, "camp-3", brand, creator, "Only message")
    report_id = _report(client, creator, reported)

    body = _read(client, admin_headers, report_id)
    assert body["more_before"] is False
    assert body["more_after"] is False


def test_the_window_stops_before_the_whole_conversation(client, admin_headers):
    """THE BOUND IS THE FEATURE. Without it this endpoint is a transcript of a
    working relationship, taken by accident because the query was easier."""
    creator, brand = _creator(client, "07"), _brand(client, "07")
    for i in range(30):
        _say(client, "camp-4", brand, creator, f"earlier {i}")
    reported = _say(client, "camp-4", brand, creator, "the one")
    for i in range(20):
        _say(client, "camp-4", creator, brand, f"later {i}")
    report_id = _report(client, creator, reported)

    body = _read(client, admin_headers, report_id)
    assert len(body["messages"]) == BEFORE + 1 + AFTER
    assert body["messages"][0]["body"] == f"earlier {30 - BEFORE}"
    assert body["messages"][BEFORE]["body"] == "the one"
    assert body["messages"][-1]["body"] == f"later {AFTER - 1}"
    assert body["more_before"] is True
    assert body["more_after"] is True


def test_a_third_person_on_the_same_brief_is_not_in_the_window(client, admin_headers):
    """One brief with three accepted creators carries three conversations. The
    pair test is what keeps a brand's message to one creator out of another's
    report, and messaging/conversations.py makes the same argument."""
    creator = _creator(client, "08", display_name="Reported")
    other = _creator(client, "09", display_name="Other")
    brand = _brand(client, "08")
    _say(client, "camp-5", brand, other, "not about this creator")
    reported = _say(client, "camp-5", brand, creator, "the one")
    _say(client, "camp-5", other, brand, "also not")
    report_id = _report(client, creator, reported)

    body = _read(client, admin_headers, report_id)
    assert [m["body"] for m in body["messages"]] == ["the one"]


def test_another_campaign_between_the_same_two_is_not_in_the_window(client, admin_headers):
    """The same two people can work on several jobs. A report about a message
    on one of them is not permission to read the others."""
    creator, brand = _creator(client, "10"), _brand(client, "10")
    _say(client, "camp-6", brand, creator, "other job")
    reported = _say(client, "camp-7", brand, creator, "the one")
    report_id = _report(client, creator, reported)

    body = _read(client, admin_headers, report_id)
    assert [m["body"] for m in body["messages"]] == ["the one"]


def test_reading_is_logged_every_time(client, admin_headers, admin_user_id):
    """The access trail. An administrator reading two users' private messages
    is the clearest thing in this product worth a row in AdminActionLog, and a
    second look writes a second row on purpose."""
    creator, brand = _creator(client, "11"), _brand(client, "11")
    reported = _say(client, "camp-8", brand, creator, "the one")
    report_id = _report(client, creator, reported, reason="harassment")

    _read(client, admin_headers, report_id)
    _read(client, admin_headers, report_id)

    db = client.session_factory()
    try:
        rows = db.query(AdminActionLog).filter(AdminActionLog.action == "reported_message_read").all()
        assert len(rows) == 2
        assert rows[0].admin_id == admin_user_id
        assert rows[0].target_type == "report"
        assert rows[0].target_id == report_id
        assert rows[0].reason == "harassment"
    finally:
        db.close()


def test_looking_does_not_mark_anything_read(client, admin_headers):
    """read_at belongs to the two people in the conversation. An admin looking
    must not be mistaken later for the recipient opening the thread, because
    "when did you see this" is a question a dispute asks."""
    creator, brand = _creator(client, "12"), _brand(client, "12")
    reported = _say(client, "camp-9", brand, creator, "the one")
    report_id = _report(client, creator, reported)

    _read(client, admin_headers, report_id)

    db = client.session_factory()
    try:
        assert db.query(Message).filter(Message.id == reported).first().read_at is None
    finally:
        db.close()


def test_a_line_carries_no_more_than_it_needs(client, admin_headers):
    """No recipient_user_id, because there are two people and the sender names
    which of them spoke. No read_at, because that is a fact for a dispute and
    not for a moderator. A field added here later would reach an admin screen
    without anybody deciding it should."""
    creator, brand = _creator(client, "13"), _brand(client, "13")
    reported = _say(client, "camp-10", brand, creator, "the one")
    report_id = _report(client, creator, reported)

    body = _read(client, admin_headers, report_id)
    assert set(body) == {
        "report_id",
        "reason_code",
        "details",
        "status",
        "campaign_id",
        "reported_message_id",
        "participants",
        "messages",
        "more_before",
        "more_after",
    }
    assert set(body["messages"][0]) == {"id", "sender_user_id", "body", "created_at", "reported"}
    assert set(body["participants"][0]) == {"user_id", "display_name"}


def test_a_party_with_no_profile_is_unnamed_rather_than_missing(client, admin_headers):
    creator = _creator(client, "14", display_name=None)
    brand = _brand(client, "14", company=None)
    reported = _say(client, "camp-11", brand, creator, "the one")
    report_id = _report(client, creator, reported)

    body = _read(client, admin_headers, report_id)
    assert len(body["participants"]) == 2
    assert all(p["display_name"] is None for p in body["participants"])
    assert sorted(p["user_id"] for p in body["participants"]) == sorted([creator, brand])
