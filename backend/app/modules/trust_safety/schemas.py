"""Schemas for the trust and safety module."""
from datetime import datetime

from pydantic import BaseModel, Field


class ReviewIn(BaseModel):
    escrow_id: str
    stars: int = Field(ge=1, le=5)
    comment: str | None = Field(default=None, max_length=2000)


class ReviewOut(BaseModel):
    id: str
    reviewer_user_id: str
    reviewee_user_id: str
    stars: int
    comment: str | None
    revealed: bool


class PublicReview(BaseModel):
    reviewer_user_id: str
    stars: int
    comment: str | None


class UserReviewsOut(BaseModel):
    user_id: str
    average_stars: float | None
    count: int
    reviews: list[PublicReview]


class ReportIn(BaseModel):
    target_type: str
    target_id: str
    reason_code: str
    details: str | None = Field(default=None, max_length=2000)


class ReportOut(BaseModel):
    id: str
    target_type: str
    target_id: str
    reason_code: str
    status: str


class ReportQueueRow(BaseModel):
    """One row of the admin queue.

    A SEPARATE SHAPE FROM ReportOut, which is what a reporter gets back when
    they file. That one carries the bare facts of their own report. This one
    carries another person's name, the free text and the age, because an admin
    cannot triage without them. Merging the two would put somebody else's
    display name on the response the reporter receives, which is the sort of
    leak that happens by convenience rather than by decision.

    created_at is here for a reason worth stating: Apple's guideline 1.2
    expects objectionable content acted on within 24 hours, and that is a
    promise about age. A queue that cannot show age cannot keep it.
    """

    id: str
    reporter_user_id: str
    reporter_name: str | None
    target_type: str
    target_id: str
    # Null for a reported message, which has no public name, and for a target
    # deleted since the report was filed. Both are rows an admin can meet.
    target_name: str | None
    reason_code: str
    details: str | None
    status: str
    created_at: datetime


class ResolveReportIn(BaseModel):
    decision: str  # reviewed or dismissed


class ReportedMessageParty(BaseModel):
    """One of the two people in the reported conversation.

    A name and an id, and nothing else. Never a phone number, for the reason
    app/core/identity.py gives: the only human-readable column on the users
    table is the one that takes a negotiation off the platform.
    """

    user_id: str
    display_name: str | None


class ReportedMessageLine(BaseModel):
    """One message in the window.

    No recipient_user_id: there are exactly two people in this conversation
    and the sender names which of them said it. No read_at either, because
    when the other person opened the thread is a fact for a dispute and not
    for a moderator.
    """

    id: str
    sender_user_id: str
    body: str
    created_at: datetime
    # The one the report is about. Without it an admin reads sixteen messages
    # and guesses which they were asked to look at.
    reported: bool


class ReportedMessageOut(BaseModel):
    """What an admin reads when a message was reported.

    The report's own facts, both parties, and a bounded window of the
    conversation. See trust_safety/reported_messages.py for why it is a window
    and not the thread.
    """

    report_id: str
    reason_code: str
    details: str | None
    status: str
    campaign_id: str
    reported_message_id: str
    participants: list[ReportedMessageParty]
    messages: list[ReportedMessageLine]
    # So the page can say this is a window rather than implying the
    # conversation started and ended inside it.
    more_before: bool
    more_after: bool


class BlockIn(BaseModel):
    """The optional body on a block.

    reason_code is carried only when the block arrived through the combined
    block-and-report action, so the two rows can be read together later. A
    plain block from a profile menu sends no body at all, which is why every
    field here is optional and the endpoint accepts a missing body.
    """

    reason_code: str | None = None


class BlockOut(BaseModel):
    """One row of a blocked-accounts list.

    Carries a name and a face because the list has to be readable: "you
    blocked 4f3a9c21" is not something anybody can act on. Nothing else about
    the person travels, and never a phone number, for the reason
    app.core.identity gives.
    """

    user_id: str
    display_name: str | None
    avatar_url: str | None
    reason_code: str | None
    created_at: datetime
