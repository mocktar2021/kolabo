"""The one reported message, in enough of its conversation to judge it.

WHY THIS EXISTS. The report queue (#268) shows a reported message as an id and
stops, because a message has no public name and nothing could read it. That
left the moderation story with a hole in the middle: a creator can report the
message where somebody asked them to pay a fee up front, an admin can see that
a message was reported, and nobody can see WHAT IT SAID. A queue that cannot
show the content it is a queue about is a queue nobody can act on, and Apple's
guideline 1.2 asks for objectionable content to be acted on rather than merely
counted.

READING SOMEBODY'S PRIVATE CONVERSATION IS A SERIOUS CAPABILITY, so three
things bound it rather than one.

It is scoped to a WINDOW around the reported message and not the whole
relationship. Ten messages before and five after: you need the run-up to tell
a threat from a joke, and a little of what followed to tell whether it
continued or was dropped. The whole thread would be a different power, taken
by accident because it was easier to query.

It is scoped to the PAIR as well as the campaign. One brief with three
accepted creators carries three conversations, and the pair test is what keeps
a brand's message to one creator out of another's report. messaging/
conversations.py::_pair_messages makes the same argument about the same join.

It is LOGGED, every time, to AdminActionLog. That table records what an admin
did and this is the clearest case in the product of something worth recording:
an administrator read two users' private messages. The row costs a line in the
dashboard's tail of recent actions, which is a fair price for an access trail,
and refreshing the page writes another one on purpose.

WHAT IT DOES NOT DO. It does not mark anything read, so an admin looking
cannot be mistaken later for the recipient opening the thread: read_at belongs
to the two people in the conversation and nothing here touches it. It does not
resolve the report either; that is the existing resolve endpoint, deliberately
a separate act from looking.
"""
from fastapi import status

from app.core.errors import AppError
from app.core.identity import public_names
from app.modules.admin.models import AdminActionLog
from app.modules.trust_safety import models

# Enough context to judge a message, and not a transcript of a relationship.
BEFORE = 10
AFTER = 5


def read_reported_message(db, admin_id: str, report_id: str) -> dict:
    """The reported message with its neighbours, and both parties named.

    Imported inside the call for the reason the rest of this package does it:
    messaging already depends on trust_safety.blocks for its own guards, and
    keeping the reverse import local means the module graph cannot close on
    itself however the packages move.
    """
    from app.modules.messaging.models import Message

    report = db.query(models.Report).filter(models.Report.id == report_id).first()
    if report is None:
        raise AppError(
            status.HTTP_404_NOT_FOUND,
            code="report_not_found",
            detail="Report not found",
        )
    if report.target_type != "message":
        # A separate code from report_not_found, because the two send an admin
        # somewhere different: one means the case is gone, the other means
        # this is the wrong screen for a case that is right here.
        raise AppError(
            status.HTTP_400_BAD_REQUEST,
            code="report_not_about_a_message",
            detail="This report is not about a message",
        )

    reported = db.query(Message).filter(Message.id == report.target_id).first()
    if reported is None:
        # The same code the report path raises for a target that has gone, and
        # already readable in both languages. A message can disappear with the
        # account that sent it; the report row survives, and saying so is more
        # use than a 500.
        raise AppError(
            status.HTTP_404_NOT_FOUND,
            code="report_target_not_found",
            detail="That item no longer exists",
        )

    pair = {reported.sender_user_id, reported.recipient_user_id}
    thread = [
        message
        for message in (
            db.query(Message)
            .filter(Message.campaign_id == reported.campaign_id)
            .order_by(Message.created_at.asc(), Message.id.asc())
            .all()
        )
        if {message.sender_user_id, message.recipient_user_id} == pair
    ]

    # Found by id rather than by timestamp: two messages can share a second,
    # and the window has to centre on the message that was actually reported.
    at = next(i for i, message in enumerate(thread) if message.id == reported.id)
    start = max(at - BEFORE, 0)
    stop = min(at + AFTER + 1, len(thread))
    window = thread[start:stop]

    names = public_names(db, sorted(pair))

    db.add(
        AdminActionLog(
            admin_id=admin_id,
            action="reported_message_read",
            target_type="report",
            target_id=report_id,
            reason=report.reason_code,
        )
    )
    db.commit()

    return {
        "report_id": report.id,
        "reason_code": report.reason_code,
        "details": report.details,
        "status": report.status,
        "campaign_id": reported.campaign_id,
        "reported_message_id": reported.id,
        "participants": [
            {
                "user_id": user_id,
                "display_name": (names.get(user_id) or {}).get("display_name"),
            }
            for user_id in sorted(pair)
        ],
        "messages": [
            {
                "id": message.id,
                "sender_user_id": message.sender_user_id,
                "body": message.body,
                "created_at": message.created_at,
                # Which one the report is about. Without it an admin is
                # reading sixteen messages and guessing.
                "reported": message.id == reported.id,
            }
            for message in window
        ],
        # So the page can say "this is a window" rather than implying the
        # conversation started and ended here.
        "more_before": start > 0,
        "more_after": stop < len(thread),
    }
