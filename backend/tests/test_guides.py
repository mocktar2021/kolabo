"""The gated ebook download: an address captured, a guide sent, a list honoured.

WHAT IS ACTUALLY WORTH TESTING HERE is not that a good address gets a mail.
It is the four ways this feature can be quietly wrong in production, each of
which looks fine from the outside:

  - A RESEND THAT IS REALLY AN APPEND. The unique constraint on
    (email, asset_slug) is the resend rule, so somebody clicking twice must
    end up with one row and two sends. If that ever becomes two rows, nothing
    breaks and nothing is logged: the list just grows a duplicate per click
    and send_count stops counting anything.
  - AN OPT-OUT THAT DOES NOT SUPPRESS. The row is still written when an
    address has opted out, because the ask remains a fact worth recording, so
    the only observable difference between honouring the list and ignoring it
    is whether a mail went out. That is one boolean between us and mailing
    somebody who asked us to stop.
  - AN ANSWER THAT DISCLOSES. Both endpoints are reachable by anybody with no
    account, so a response that distinguished "sent" from "you unsubscribed in
    March", or "that address was not on our list", would turn a marketing form
    into an oracle for checking whether an address is on a marketing list. The
    assertions below check the answers are IDENTICAL, which is the sort of
    property that decays the first time somebody adds a helpful detail.
  - A LINK TO A FILE THAT IS NOT THERE. The email carries a URL to a static
    PDF under web/public/guides/ and the backend never opens it, so a guide
    catalogued without its file ships as a mail with a dead link in it. The
    last test in this file is the only thing in the repository that would
    notice.

THE SENDER IS INJECTED BY REPLACING THE MODULE GLOBAL, not by passing one in.
service.request_guide reads `default_email_sender` at call time precisely so a
test can swap it, and the router does not pass a sender, so swapping the
global is what exercises the path production takes. Asserting on the outbox of
a LoggingEmailSender that nothing in the request chain knew about would test a
seam no request uses.

NOTHING HERE SETS A TURNSTILE SECRET, so turnstile.configured() is false and
the challenge dependency returns immediately, exactly as it does on every
laptop and in CI. The challenge itself is tested in test_turnstile.py against
the auth router, and the guide router's copy of that helper is four lines of
the same shape. What is tested here instead is the per-IP ceiling, because
that one is always on.
"""
from pathlib import Path

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.core.config import settings
from app.core.db import Base, get_db, import_all_models
from app.core.errors import AppError, app_error_handler
from app.modules.guides import assets, models, service
from app.modules.guides.router import GUIDE_REQUEST
from app.modules.guides.router import router as guides_router
from app.modules.notifications.email import LoggingEmailSender

# web/public/guides, reached from backend/tests. The same climb
# test_error_codes.py makes to read the web app's error catalogue, and for the
# same reason: this seam has one side in each package, so one of them has to
# look across it.
PUBLIC_GUIDES = (
    Path(__file__).resolve().parents[2] / "web" / "public" / assets.PUBLIC_PATH
)

# A guide that exists, in both languages, so a test naming one does not also
# have to explain itself.
SLUG = "tiktok-brands"


@pytest.fixture()
def client(monkeypatch):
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

    sender = LoggingEmailSender()
    monkeypatch.setattr(service, "default_email_sender", sender)

    app = FastAPI()
    app.include_router(guides_router, prefix="/guides")
    # The same handler main.py installs. Registered here because half the
    # assertions below read the `code` off a refusal, and the code is the thing
    # both clients translate: without the handler FastAPI serialises an
    # AppError as a bare detail, those assertions would have to settle for a
    # status, and the one field errorMessages.ts actually reads would go
    # untested.
    app.add_exception_handler(AppError, app_error_handler)
    app.dependency_overrides[get_db] = override_get_db
    c = TestClient(app)
    c.session_factory = ts
    c.outbox = sender.outbox
    return c


def _ask(client, email, slug=SLUG, language="fr", source="landing"):
    return client.post(
        "/guides/request",
        json={"email": email, "slug": slug, "language": language, "source": source},
    )


def _rows(client):
    db = client.session_factory()
    try:
        return db.query(models.GuideRequest).all()
    finally:
        db.close()


def _optouts(client):
    db = client.session_factory()
    try:
        return db.query(models.MarketingOptOut).all()
    finally:
        db.close()


def _opt_out(client, email):
    """Put an address on the suppression list directly.

    Through the model rather than through the endpoint, because what is under
    test in those cases is the REQUEST path's behaviour towards a suppressed
    address. Using the endpoint would make those tests fail for two possible
    reasons, and the token round trip has its own test below.
    """
    db = client.session_factory()
    try:
        db.add(models.MarketingOptOut(email=email))
        db.commit()
    finally:
        db.close()


class TestFirstRequest:
    def test_the_ask_is_recorded_and_the_guide_is_sent(self, client):
        r = _ask(client, "ada@example.com")
        assert r.status_code == 200
        assert r.json() == {"accepted": True}

        rows = _rows(client)
        assert len(rows) == 1
        row = rows[0]
        assert row.email == "ada@example.com"
        assert row.asset_slug == SLUG
        assert row.language == "fr"
        assert row.source == "landing"
        assert row.send_count == 1
        assert row.last_sent_at is not None
        # Consent is a column rather than an inference, and on a first request
        # it carries the same moment the row was created. The privacy policy
        # has to be able to state when somebody agreed, which is not the same
        # question as when the row appeared.
        assert row.consent_at is not None

        assert len(client.outbox) == 1
        mail = client.outbox[0]
        assert mail["target"] == "ada@example.com"
        assert mail["type"] == service.MAIL_TYPE

    def test_the_mail_carries_the_title_and_the_file_link(self, client):
        _ask(client, "ada@example.com", language="en")
        body = client.outbox[0]["message"]
        asset = assets.resolve(SLUG, "en")
        # The first line of the body is the mail subject (see
        # notifications/email._subject), which is why the title is in it twice.
        assert body.splitlines()[0].endswith(asset.title)
        assert assets.download_url(settings.web_public_base_url, asset) in body

    def test_the_language_asked_for_is_the_language_sent(self, client):
        """No fallback to the other one. A reader who asked for English and
        received French would assume the English does not exist, and the
        substitution is invisible while the refusal would not be."""
        _ask(client, "ada@example.com", language="fr")
        assert assets.resolve(SLUG, "fr").title in client.outbox[0]["message"]
        assert assets.resolve(SLUG, "en").title not in client.outbox[0]["message"]

    def test_the_address_is_stored_in_one_spelling(self, client):
        """Normalised on the way in, which is what makes the unique constraint
        mean one row per MAILBOX rather than one row per spelling of one."""
        assert _ask(client, "  Ada.Kolabo@Example.COM ").status_code == 200
        assert [row.email for row in _rows(client)] == ["ada.kolabo@example.com"]


class TestRepeatRequest:
    def test_a_second_ask_sends_again_and_writes_no_second_row(self, client):
        _ask(client, "ada@example.com")
        r = _ask(client, "ada@example.com")
        assert r.status_code == 200
        assert r.json() == {"accepted": True}

        rows = _rows(client)
        assert len(rows) == 1
        assert rows[0].send_count == 2
        assert len(client.outbox) == 2

    def test_two_spellings_of_one_mailbox_are_one_row(self, client):
        """The normalisation above and the unique constraint are one mechanism,
        and this is the assertion that says so: without the first, the second
        is a constraint two spellings walk straight past."""
        _ask(client, "ada@example.com")
        _ask(client, "ADA@Example.com")
        assert len(_rows(client)) == 1
        assert _rows(client)[0].send_count == 2

    def test_asking_in_the_other_language_resends_in_that_language(self, client):
        _ask(client, "ada@example.com", language="fr")
        _ask(client, "ada@example.com", language="en")
        assert _rows(client)[0].language == "en"
        assert assets.resolve(SLUG, "en").title in client.outbox[1]["message"]

    def test_a_second_ask_does_not_move_the_first_consent(self, client):
        """The first yes is the yes. A re-request records a send, not a new
        agreement, so consent_at stays where it was: it is the date a privacy
        policy has to be able to state, and re-stamping it on every click would
        make "when did this person agree" mean "when did they last click"."""
        _ask(client, "ada@example.com")
        first = _rows(client)[0].consent_at
        _ask(client, "ada@example.com", language="en")
        assert _rows(client)[0].consent_at == first

    def test_a_second_guide_for_one_address_is_its_own_row(self, client):
        """(email, asset_slug) and not email alone. Somebody may reasonably
        want two of the three guides, and each ask is consent for that one."""
        _ask(client, "ada@example.com", slug="tiktok-brands")
        _ask(client, "ada@example.com", slug="campaign-playbook")
        assert sorted(row.asset_slug for row in _rows(client)) == [
            "campaign-playbook",
            "tiktok-brands",
        ]


class TestOptedOutAddress:
    def test_the_row_is_written_and_nothing_is_sent(self, client):
        """What an opt-out buys is silence, not amnesia. "This person asked for
        the campaign guide on 3 December" stays true and is exactly the kind of
        fact a privacy request asks us to produce."""
        _opt_out(client, "ada@example.com")
        r = _ask(client, "ada@example.com")
        assert r.status_code == 200

        rows = _rows(client)
        assert len(rows) == 1
        assert rows[0].send_count == 0
        assert rows[0].last_sent_at is None
        assert client.outbox == []

    def test_the_answer_is_the_one_everybody_else_gets(self, client):
        """The response is the whole attack surface here. A public form that
        answered differently for a suppressed address would be a way to check
        whether a stranger is on our marketing list, one address at a time."""
        _opt_out(client, "ada@example.com")
        suppressed = _ask(client, "ada@example.com")
        ordinary = _ask(client, "kofi@example.com")
        assert suppressed.status_code == ordinary.status_code
        assert suppressed.json() == ordinary.json()

    def test_a_later_guide_is_also_suppressed(self, client):
        """The suppression list is keyed by address alone, which is the point
        of it being a second table: somebody who opted out after the TikTok
        guide must not receive the campaign one either."""
        _opt_out(client, "ada@example.com")
        _ask(client, "ada@example.com", slug="campaign-playbook")
        assert client.outbox == []


class TestUnsubscribe:
    def test_the_token_from_the_mail_suppresses_the_address(self, client):
        """The whole round trip, through the link a reader actually clicks: the
        mail is composed with a token in it, and that token is what the
        endpoint accepts. Deriving the token in the test instead would prove
        the endpoint agrees with itself and say nothing about the mail."""
        _ask(client, "ada@example.com")
        body = client.outbox[0]["message"]
        token = body.split("t=")[1].strip().splitlines()[0]

        r = client.post("/guides/unsubscribe", json={"email": "ada@example.com", "token": token})
        assert r.status_code == 200
        assert r.json() == {"done": True}
        assert [row.email for row in _optouts(client)] == ["ada@example.com"]

    def test_it_is_idempotent(self, client):
        """A reader clicking twice, and a mail client prefetching the link, are
        both ordinary. Neither may become a second row or a different answer."""
        token = service.unsubscribe_token("ada@example.com")
        first = client.post("/guides/unsubscribe", json={"email": "ada@example.com", "token": token})
        second = client.post("/guides/unsubscribe", json={"email": "ada@example.com", "token": token})
        assert first.json() == second.json() == {"done": True}
        assert len(_optouts(client)) == 1

    def test_a_wrong_token_changes_nothing_and_says_the_same_thing(self, client):
        """Both halves matter and they pull in opposite directions. Nothing is
        written, because otherwise anybody could unsubscribe a competitor from
        a list by guessing their address. And the answer is identical, because
        "that address was not on our list" answers a question the asker is not
        entitled to ask."""
        r = client.post(
            "/guides/unsubscribe", json={"email": "ada@example.com", "token": "not-the-token"}
        )
        assert r.status_code == 200
        assert r.json() == {"done": True}
        assert _optouts(client) == []

    def test_a_wrong_token_leaves_the_address_hearing_from_us(self, client):
        """The observable consequence of the row above not being written, which
        is what somebody breaking this would actually notice."""
        client.post("/guides/unsubscribe", json={"email": "ada@example.com", "token": "wrong"})
        _ask(client, "ada@example.com")
        assert len(client.outbox) == 1

    def test_an_address_that_is_not_one_answers_the_same_way(self, client):
        """Nothing to suppress and nothing to say about it. The shape of the
        answer is the point: this endpoint has exactly one response."""
        r = client.post("/guides/unsubscribe", json={"email": "not-an-address", "token": "x"})
        assert r.status_code == 200
        assert r.json() == {"done": True}
        assert _optouts(client) == []


class TestRefusals:
    """The three things that ARE refused, and loudly.

    A reader can only cause one of them. An unknown slug or language means one
    of our own landing pages is pointing at a guide that does not exist, which
    is a broken link on our site and should be as loud as possible.
    """

    def test_an_unknown_slug_is_refused_with_its_code(self, client):
        r = _ask(client, "ada@example.com", slug="no-such-guide")
        assert r.status_code == 404
        assert r.json()["code"] == "guide_not_found"
        assert _rows(client) == []
        assert client.outbox == []

    def test_an_unknown_language_is_refused_with_its_code(self, client):
        r = _ask(client, "ada@example.com", language="de")
        assert r.status_code == 400
        assert r.json()["code"] == "guide_language_unknown"
        assert _rows(client) == []
        assert client.outbox == []

    def test_the_language_is_checked_before_the_slug(self, client):
        """Both wrong gets the language's code, which is the order the router
        reads them in. Pinned because a refusal that changed code depending on
        which of two mistakes was found first would be a code the web app
        cannot write one sentence for."""
        r = _ask(client, "ada@example.com", slug="no-such-guide", language="de")
        assert r.json()["code"] == "guide_language_unknown"

    def test_a_bad_address_is_refused_with_its_code(self, client):
        """The only refusal here a reader can actually cause, and the only one
        with a sentence worth reading: it means check what you typed."""
        r = _ask(client, "not-an-address")
        assert r.status_code == 400
        assert r.json()["code"] == "guide_email_invalid"
        assert _rows(client) == []
        assert client.outbox == []

    def test_the_ceiling_refuses_the_request_after_the_last_allowed_one(self, client):
        """Every accepted request sends a mail that costs something, so this is
        the one limit on this feature that is always on: there is no Turnstile
        secret on a laptop or in CI, and this does not depend on one."""
        allowed, _window = GUIDE_REQUEST
        for n in range(allowed):
            assert _ask(client, f"reader{n}@example.com").status_code == 200
        r = _ask(client, "one-too-many@example.com")
        assert r.status_code == 429
        assert r.json()["code"] == "guide_rate_limited"
        assert len(client.outbox) == allowed


def test_every_catalogued_guide_has_its_file_on_disk():
    """The one assertion that spans the two packages, and the one that is RED
    until the six PDFs are committed.

    THAT IS THE INTENDED STATE OF THIS TEST ON ITS FIRST DAY, not an oversight
    to be worked around. assets.py names six files and the mail it composes
    links to them; the backend never opens one, so nothing else in this
    repository can tell the difference between a guide whose PDF is in
    web/public/guides/ and a guide whose PDF was never written. The failure
    mode without this test is an email, already sent, carrying a URL that
    answers 404, which is unrecoverable: the reader has gone.

    So the test fails loudly until the files land. A red build is a cheap way
    to be told the asset is missing; a dead link in somebody's inbox is not.
    DO NOT skip, xfail or soften this to make a pipeline green. Add the file,
    or take the guide out of assets.GUIDES.

    It reads the directory rather than the catalogue's own idea of itself, so
    a filename renamed on one side only is caught from either direction.
    """
    assert PUBLIC_GUIDES.is_dir(), (
        f"{PUBLIC_GUIDES} does not exist. The guide PDFs are served as static "
        "files by the web container out of that directory, and every mail this "
        "module sends links into it."
    )
    missing = [
        asset.filename
        for by_language in assets.GUIDES.values()
        for asset in by_language.values()
        if not (PUBLIC_GUIDES / asset.filename).is_file()
    ]
    assert missing == [], (
        "These files are named in app/modules/guides/assets.py and are not in "
        f"{PUBLIC_GUIDES}, so the email for each one carries a dead link:\n"
        + "\n".join(sorted(missing))
    )


def test_the_catalogue_publishes_both_languages_for_every_guide():
    """A guide with one language is a landing page that refuses half its
    visitors with guide_language_unknown, which reads to them as a broken site
    rather than as a guide nobody has translated yet."""
    incomplete = {
        slug: sorted(by_language)
        for slug, by_language in assets.GUIDES.items()
        if sorted(by_language) != sorted(assets.LANGUAGES)
    }
    assert incomplete == {}


def test_no_two_guides_share_a_filename():
    """The suffix on each filename is what makes the URL unguessable, and a
    copy and paste that reused one would quietly send two different guides to
    the same PDF while every other test stayed green."""
    filenames = [
        asset.filename
        for by_language in assets.GUIDES.values()
        for asset in by_language.values()
    ]
    assert len(filenames) == len(set(filenames))
