"""The marketing list: who asked for which guide, and who asked to stop.

TWO TABLES, AND THE SPLIT IS THE POINT. `guide_requests` is a log of asks: one
row per address per guide, carrying when consent was given and what it was
given for. `marketing_optouts` is a suppression list keyed by address alone.
Unsubscribing is a decision about the sender, not about one ebook, so a reader
who opts out after the TikTok guide must not receive the campaign one either.
Folding the opt-out into `guide_requests` would make that a sweep over rows and
would let a new row reinstate a lapsed consent, which is the bug the split
exists to prevent.

THE UNIQUE CONSTRAINT IS THE RESEND RULE. (email, asset_slug) is unique, so a
second submission of the same address for the same guide finds the existing row
and sends again rather than writing a duplicate. `send_count` and
`last_sent_at` record that it happened, which is what makes a rate limit on
resends possible later without a schema change.

NO FOREIGN KEY TO `users`, DELIBERATELY. A reader who downloads an ebook is not
an account and must never be made into one: the ticket is explicit that no
Kolabo account is created and none is required. The address here is a marketing
contact and nothing else, and the day it has to be reconciled with an account
is a decision for a person rather than a join.

CONSENT IS A COLUMN AND NOT AN INFERENCE. `consent_at` is written beside
`created_at` and carries the same value on a first request. They are separate
because they answer different questions: created_at is when this row appeared,
consent_at is when this person agreed to be emailed about this thing, and a
privacy policy has to be able to state the second one. A re-request does not
move consent_at. The first yes is the yes.
"""
import uuid
from datetime import datetime, timezone

from sqlalchemy import DateTime, Integer, String, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column

from app.core.db import Base


def new_id() -> str:
    return str(uuid.uuid4())


def utcnow() -> datetime:
    return datetime.now(timezone.utc).replace(tzinfo=None)


class GuideRequest(Base):
    __tablename__ = "guide_requests"
    __table_args__ = (
        UniqueConstraint("email", "asset_slug", name="uq_guide_request_email_asset"),
    )

    id: Mapped[str] = mapped_column(String, primary_key=True, default=new_id)
    # Stored normalised, through core.emails.normalized_email, so that two
    # spellings of one mailbox cannot occupy two rows and defeat the unique
    # constraint above.
    email: Mapped[str] = mapped_column(String, nullable=False, index=True)
    asset_slug: Mapped[str] = mapped_column(String, nullable=False)
    # The language the reader asked for, which is the language of the file they
    # were sent. Kept per row rather than per address: somebody may reasonably
    # want the French creator guide and the English TikTok one.
    language: Mapped[str] = mapped_column(String, nullable=False)
    # Where the ask came from, as a short free-text label the landing page
    # supplies. Unused by any logic today and recorded anyway, because "which
    # page produced this address" is the first question anybody asks of a
    # marketing list and it cannot be reconstructed afterwards.
    source: Mapped[str | None] = mapped_column(String, nullable=True)
    consent_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow, nullable=False)
    last_sent_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)
    send_count: Mapped[int] = mapped_column(Integer, default=0, nullable=False)


class MarketingOptOut(Base):
    """One row per address that has asked to stop. Presence is the whole signal.

    The address is the primary key rather than a surrogate id: there is exactly
    one answer per mailbox and a second row would be a contradiction rather
    than a second fact.
    """

    __tablename__ = "marketing_optouts"

    email: Mapped[str] = mapped_column(String, primary_key=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow, nullable=False)
