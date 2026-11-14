"""Trust and safety business logic (Epic H).

KOL-31: a user can rate and review a collaboration partner, but only after the
collaboration is completed and paid, which on this platform means its escrow has
been released. Reviews are double blind: each side's review stays hidden until
both parties have submitted, so neither can be swayed by the other's rating.
KOL-32: a user can report suspicious behavior. A report becomes an open case in
the admin queue tagged with a reason code, for an admin to investigate.

Blocking lives here too, and it is the one control in this module that acts
without an admin ever reading it. A report asks somebody to look; a block
takes effect the moment it is written. The enforcement is spread across the
surfaces that have to honour it and asks its questions through
trust_safety.blocks; what lives here is creating, removing and listing the
rows themselves.
"""
from datetime import timedelta

from fastapi import status
from sqlalchemy.orm import Session

from app.core.errors import AppError
from app.core.identity import creator_identities
from app.modules.admin.models import AdminActionLog
from app.modules.auth.models import User
from app.modules.campaigns.models import Campaign
from app.modules.messaging.models import Message
from app.modules.notifications.service import notify
from app.modules.payments import models as payments
from app.modules.profiles.models import BusinessProfile
from app.modules.trust_safety import models

REASON_CODES = {
    "fake_followers",
    "fake_engagement",
    "fraud",
    "harassment",
    "spam",
    "inappropriate_content",
    "impersonation",
    "other",
}

# WHAT CAN BE REPORTED, AND THE ROW THAT PROVES IT EXISTS, in one place.
# TARGET_TYPES is derived from this map rather than written beside it, because
# the two drifting is the exact bug that shipped: the validator accepted three
# target types and nothing checked that any of them named a real row, so a
# typo in a client produced an open admin case pointing at nothing. A fourth
# reportable thing added here gets its existence check for free; added to a
# separate list, it would not.
_TARGET_MODELS = {"user": User, "campaign": Campaign, "message": Message}

TARGET_TYPES = frozenset(_TARGET_MODELS)

# HOW MANY REPORTS ONE ACCOUNT MAY FILE IN A ROLLING HOUR. Reporting is the
# only signal the platform gets about behaviour that never touches a contract,
# so the ceiling is set where an honest user never reaches it: ten in an hour
# is far more than somebody clearing out a spam wave, and a script wants
# thousands. Every report is a case a human opens, which is the real cost
# being protected here.
#
# PER ACCOUNT RATHER THAN PER IP, which is the opposite choice from
# app/core/ratelimit.py, deliberately. That module exists for endpoints a
# stranger can reach with no account, and it says in its own docstring that
# these markets put whole cities behind one carrier NAT. Reporting needs a
# token, so the account is available and is the honest bucket: an IP ceiling
# here would let one abuser silence the reporting tool for every other
# subscriber on their network.
REPORTS_PER_WINDOW = 10
REPORT_WINDOW = timedelta(hours=1)

DECISIONS = {models.REVIEWED, models.DISMISSED}


def _public_names(db: Session, user_ids: list[str]) -> dict[str, dict]:
    """A name and a face for each account named on a page, whichever side it is on.

    An account can be a creator or a business, and the two carry their public
    identity in different places: a creator through app.core.identity, a
    business through its company name, which is the only public identity a
    buyer has. The inbox already resolves both the same way, and a list that
    could only name creators would show a brand as a blank row.

    Two queries for the whole list however long it is. Nothing else about the
    person travels: no phone number, no address, for the reason
    app.core.identity spells out.

    USED BY BOTH QUEUES. It was written for the blocked accounts list and the
    report queue needs exactly the same thing, so it lives here rather than
    under the Blocks banner it started beneath. Two resolvers would be two
    answers to "what is this person called".
    """
    if not user_ids:
        return {}
    names = {
        user_id: {"display_name": identity["display_name"], "avatar_url": identity["avatar_url"]}
        for user_id, identity in creator_identities(db, user_ids).items()
    }
    # Only where the creator side came back empty: a user is one or the other,
    # and this keeps a creator's own display name winning if both ever exist.
    companies = (
        db.query(BusinessProfile.user_id, BusinessProfile.company_name)
        .filter(BusinessProfile.user_id.in_(set(user_ids)))
        .all()
    )
    for user_id, company_name in companies:
        row = names.setdefault(user_id, {"display_name": None, "avatar_url": None})
        if row["display_name"] is None:
            row["display_name"] = company_name
    return names


def _review_out(review: models.Review) -> dict:
    return {
        "id": review.id,
        "reviewer_user_id": review.reviewer_user_id,
        "reviewee_user_id": review.reviewee_user_id,
        "stars": review.stars,
        "comment": review.comment,
        "revealed": review.revealed,
    }


def submit_review(db: Session, reviewer_id: str, escrow_id: str, stars: int, comment: str | None) -> dict:
    escrow = db.query(payments.Escrow).filter(payments.Escrow.id == escrow_id).first()
    if escrow is None:
        raise AppError(
            status.HTTP_404_NOT_FOUND,
            code="review_collaboration_not_found",
            detail="Collaboration not found",
        )
    if reviewer_id not in (escrow.business_user_id, escrow.influencer_user_id):
        raise AppError(
            status.HTTP_403_FORBIDDEN,
            code="review_not_a_party",
            detail="You are not a party to this collaboration",
        )
    if escrow.status != payments.RELEASED:
        raise AppError(
            status.HTTP_400_BAD_REQUEST,
            code="review_not_completed",
            detail="You can review only after the collaboration is completed and paid",
        )

    existing = (
        db.query(models.Review)
        .filter(models.Review.escrow_id == escrow_id, models.Review.reviewer_user_id == reviewer_id)
        .first()
    )
    if existing is not None:
        raise AppError(
            status.HTTP_409_CONFLICT,
            code="review_already_submitted",
            detail="You have already reviewed this collaboration",
        )

    reviewee_id = (
        escrow.influencer_user_id if reviewer_id == escrow.business_user_id else escrow.business_user_id
    )
    review = models.Review(
        escrow_id=escrow_id,
        campaign_id=escrow.campaign_id,
        reviewer_user_id=reviewer_id,
        reviewee_user_id=reviewee_id,
        stars=stars,
        comment=comment,
        revealed=False,
    )
    db.add(review)
    db.flush()

    # Double blind reveal: once both parties have submitted, reveal both.
    all_reviews = db.query(models.Review).filter(models.Review.escrow_id == escrow_id).all()
    if len(all_reviews) >= 2:
        for r in all_reviews:
            r.revealed = True

    db.commit()
    db.refresh(review)
    return _review_out(review)


def user_reviews(db: Session, user_id: str) -> dict:
    reviews = (
        db.query(models.Review)
        .filter(models.Review.reviewee_user_id == user_id, models.Review.revealed.is_(True))
        .all()
    )
    count = len(reviews)
    average = round(sum(r.stars for r in reviews) / count, 2) if count else None
    return {
        "user_id": user_id,
        "average_stars": average,
        "count": count,
        "reviews": [
            {"reviewer_user_id": r.reviewer_user_id, "stars": r.stars, "comment": r.comment}
            for r in reviews
        ],
    }


def _report_target_exists(db: Session, target_type: str, target_id: str) -> bool:
    """Whether the thing being reported is a row that is actually there.

    Reads the primary key column only: the question is existence, and loading
    a whole campaign to answer it would pull a brief, a budget and a JSON blob
    into memory to throw away.

    target_type has already been checked against TARGET_TYPES by the caller,
    so the lookup cannot miss. The KeyError if it ever did is the right
    failure: a reportable type with no model here must not quietly pass.
    """
    model = _TARGET_MODELS[target_type]
    return db.query(model.id).filter(model.id == target_id).first() is not None


def _reports_in_window(db: Session, reporter_id: str) -> int:
    """How many reports this account has filed inside the current window.

    COUNTS ROWS THAT WERE CREATED, not attempts that were refused, and the
    consequence is worth stating rather than discovering: a caller whose
    reports are all rejected for some other reason is never rate limited by
    this, because they never produced a case for anybody to read. What they
    cost is one indexed read each, which is what any authenticated GET costs.
    A ceiling on attempts belongs at the edge with the rest of the per IP
    limits, not here.

    A COUNT RATHER THAN THE IN PROCESS COUNTERS in app/core/ratelimit.py, for
    a reason beyond the per account choice above: those counters are cleared
    by every deploy, which is fine against a flood that lives for seconds and
    useless against a person filing one malicious report every six minutes
    for a week. The rows survive, so the window is real.
    """
    since = models.utcnow() - REPORT_WINDOW
    return (
        db.query(models.Report)
        .filter(
            models.Report.reporter_user_id == reporter_id,
            models.Report.created_at >= since,
        )
        .count()
    )


def create_report(
    db: Session, reporter_id: str, target_type: str, target_id: str, reason_code: str, details: str | None
) -> dict:
    """Open a case in the admin queue, once the request is worth opening one for.

    THE ORDER OF THESE CHECKS IS THE DESIGN. Each one refuses on strictly less
    information than the one below it, so nothing is read from the database
    until the request is self-consistent, and no refusal tells the caller
    something a cheaper refusal would have hidden.

      1. The shape of the request: an unknown target type or reason code is
         wrong on its own terms and needs nothing else to say so.
      2. Reporting yourself, which is about the caller and the body and no
         other row. Harmless as a misclick, and as a deliberate act it is a
         way to put noise in the queue that no moderator can act on.
      3. The ceiling, BEFORE the target is looked up, so somebody over their
         allowance gets the same answer whatever they send. The other order
         would make report_target_not_found something only an over quota
         caller could learn, which is a strange thing to have built.
      4. Whether the target is real, last, because it is the only check that
         reads another table.
    """
    if target_type not in TARGET_TYPES:
        raise AppError(
            status.HTTP_400_BAD_REQUEST,
            code="report_target_type_unknown",
            detail="Unknown target type",
        )
    if reason_code not in REASON_CODES:
        raise AppError(
            status.HTTP_400_BAD_REQUEST,
            code="report_reason_unknown",
            detail="Unknown reason code",
        )
    if target_type == "user" and target_id == reporter_id:
        raise AppError(
            status.HTTP_400_BAD_REQUEST,
            code="report_self",
            detail="You cannot report yourself",
        )
    if _reports_in_window(db, reporter_id) >= REPORTS_PER_WINDOW:
        raise AppError(
            status.HTTP_429_TOO_MANY_REQUESTS,
            code="report_rate_limited",
            detail="You have sent a lot of reports recently, wait a while before sending another",
        )
    if not _report_target_exists(db, target_type, target_id):
        # THE SAME ANSWER FOR ALL THREE TARGET TYPES, and the sentence says
        # "item" rather than naming one. target_type is a database enum
        # ("user", "campaign"), and a message keyed on it would either put an
        # English word inside a French sentence or need three codes to say the
        # same thing. The reporter knows what they were looking at.
        raise AppError(
            status.HTTP_404_NOT_FOUND,
            code="report_target_not_found",
            detail="That item no longer exists",
        )

    report = models.Report(
        reporter_user_id=reporter_id,
        target_type=target_type,
        target_id=target_id,
        reason_code=reason_code,
        details=details,
        status=models.OPEN,
    )
    db.add(report)
    db.commit()
    db.refresh(report)
    return {
        "id": report.id,
        "target_type": report.target_type,
        "target_id": report.target_id,
        "reason_code": report.reason_code,
        "status": report.status,
    }


def list_reports(db: Session, report_status: str | None) -> list[dict]:
    """The admin queue, newest first.

    NAMES AND AN AGE, NOT ONLY IDS. This used to return the reporter's id, the
    target's id and no timestamp, which made the queue unreadable: "4f3a9c21
    reported 8b02de55 for fake_followers" is a puzzle rather than a case, and
    an admin working from it cannot tell whether a report arrived an hour ago
    or in August. The 24 hour expectation in Apple's guideline 1.2 is a
    promise about age, so age has to be on the row. Both halves are cheap:
    three queries resolve every name on the page however long it is.

    A TARGET WITH NO NAME IS STILL A ROW. target_name is null for a reported
    message, because a message has no public name and an admin reads it in the
    thread, and null for a target deleted since the report was filed. The page
    says which rather than rendering a blank line nobody can act on.

    NEWEST FIRST, which is the opposite of the dispute queue. A dispute is
    money frozen while somebody waits, so arrival order is the fair order
    there. A report is a signal about behaviour, and the ones worth seeing
    first are the ones still happening.
    """
    query = db.query(models.Report)
    if report_status:
        query = query.filter(models.Report.status == report_status)
    reports = query.order_by(models.Report.created_at.desc()).all()

    # Every user id on the page in one batch: the reporters, plus the targets
    # of the reports that are about a user.
    user_ids = [r.reporter_user_id for r in reports]
    user_ids += [r.target_id for r in reports if r.target_type == "user"]
    names = _public_names(db, user_ids)

    campaign_ids = {r.target_id for r in reports if r.target_type == "campaign"}
    titles = (
        dict(db.query(Campaign.id, Campaign.title).filter(Campaign.id.in_(campaign_ids)).all())
        if campaign_ids
        else {}
    )

    def target_name(report: models.Report) -> str | None:
        if report.target_type == "user":
            return names.get(report.target_id, {}).get("display_name")
        if report.target_type == "campaign":
            return titles.get(report.target_id)
        return None

    return [
        {
            "id": r.id,
            "reporter_user_id": r.reporter_user_id,
            "reporter_name": names.get(r.reporter_user_id, {}).get("display_name"),
            "target_type": r.target_type,
            "target_id": r.target_id,
            "target_name": target_name(r),
            "reason_code": r.reason_code,
            "details": r.details,
            "status": r.status,
            "created_at": r.created_at,
        }
        for r in reports
    ]


def resolve_report(db: Session, admin_id: str, report_id: str, decision: str) -> dict:
    """An admin closes a case, and the person who raised it is told.

    THE REPORTER HEARS THAT IT CLOSED AND NEVER WHAT WAS DECIDED, and the two
    halves of that are both deliberate. They hear something because a report
    that vanishes into an admin queue is a report nobody files a second time,
    and reporting is the only signal we have about behaviour that never
    touches a contract. They do not hear the outcome because the outcome is a
    fact about SOMEBODY ELSE'S ACCOUNT: "we acted on your report" tells the
    reporter that a named person was sanctioned, which is not theirs to know
    and is exactly what turns a reporting tool into a harassment tool.

    So reviewed and dismissed produce the same sentence. That is the point.
    """
    if decision not in DECISIONS:
        raise AppError(
            status.HTTP_400_BAD_REQUEST,
            code="report_decision_unknown",
            detail="Decision must be reviewed or dismissed",
        )
    report = db.query(models.Report).filter(models.Report.id == report_id).first()
    if report is None:
        raise AppError(
            status.HTTP_404_NOT_FOUND,
            code="report_not_found",
            detail="Report not found",
        )
    if report.status != models.OPEN:
        raise AppError(
            status.HTTP_400_BAD_REQUEST,
            code="report_already_resolved",
            detail="Report is already resolved",
        )

    report.status = decision
    report.reviewer_id = admin_id
    report.reviewed_at = models.utcnow()
    db.add(
        AdminActionLog(
            admin_id=admin_id,
            action=f"report_{decision}",
            target_type="report",
            target_id=report_id,
            reason=report.reason_code,
        )
    )
    notify(
        db,
        report.reporter_user_id,
        "report",
        f"Your report about a {report.target_type} has been reviewed and the case is closed.",
        # NO LINK: there is no screen where somebody reads their own reports.
        # A row that marks itself read is the honest shape until there is.
        #
        # THE LOCALISED BODY DROPS THE TARGET TYPE, deliberately. target_type
        # is a database enum ("user", "campaign"), and interpolating it into
        # French prose would put an English word mid-sentence. The reporter
        # knows what they reported; the stored `message` keeps it for the
        # email. What must NOT appear either way is the DECISION — see this
        # function's docstring.
        params={"key": "report_reviewed"},
    )
    db.commit()
    return {
        "id": report.id,
        "target_type": report.target_type,
        "target_id": report.target_id,
        "reason_code": report.reason_code,
        "status": report.status,
    }


# ---------------------------------------------------------------------------
# Blocks
# ---------------------------------------------------------------------------


def _block_out(block: models.Block, name: dict | None) -> dict:
    name = name or {}
    return {
        "user_id": block.blocked_user_id,
        "display_name": name.get("display_name"),
        "avatar_url": name.get("avatar_url"),
        "reason_code": block.reason_code,
        "created_at": block.created_at,
    }


def block_user(db: Session, blocker_id: str, blocked_id: str, reason_code: str | None = None) -> dict:
    """Stop dealing with somebody. Pressing it twice is not an error.

    IDEMPOTENT BY DESIGN. A second press is a person on a slow connection
    tapping a button again, and answering 409 to that would be the product
    arguing with somebody who is trying to protect themselves. The unique
    constraint on the pair is what makes the second press safe; this hands
    back the row that is already there.

    ONE DIRECTION. This writes the caller's row and nothing else. If the
    other person has also blocked them, that row is theirs and is untouched,
    so changing your mind later restores your own listings and never
    overrides somebody else's decision.

    THE TARGET HAS TO EXIST, and the check is not ceremony: both columns are
    foreign keys, so an unknown id would be an integrity error surfacing as a
    500 on a safety control, which is the worst possible moment for the
    product to look broken.
    """
    if blocker_id == blocked_id:
        raise AppError(
            status.HTTP_400_BAD_REQUEST,
            code="block_self",
            detail="You cannot block yourself",
        )
    if reason_code is not None and reason_code not in REASON_CODES:
        raise AppError(
            status.HTTP_400_BAD_REQUEST,
            code="report_reason_unknown",
            detail="Unknown reason code",
        )
    if db.query(User).filter(User.id == blocked_id).first() is None:
        raise AppError(
            status.HTTP_404_NOT_FOUND,
            code="block_target_not_found",
            detail="That account no longer exists",
        )

    block = (
        db.query(models.Block)
        .filter(
            models.Block.blocker_user_id == blocker_id,
            models.Block.blocked_user_id == blocked_id,
        )
        .first()
    )
    if block is None:
        block = models.Block(
            blocker_user_id=blocker_id,
            blocked_user_id=blocked_id,
            reason_code=reason_code,
        )
        db.add(block)
        db.commit()
        db.refresh(block)
    return _block_out(block, _public_names(db, [blocked_id]).get(blocked_id))


def unblock_user(db: Session, blocker_id: str, blocked_id: str) -> None:
    """Undo your own block, and only your own.

    Silent when there is nothing to undo, for the same reason blocking twice
    is not a conflict: the caller asked for a state, not for an operation,
    and they have it either way.
    """
    block = (
        db.query(models.Block)
        .filter(
            models.Block.blocker_user_id == blocker_id,
            models.Block.blocked_user_id == blocked_id,
        )
        .first()
    )
    if block is not None:
        db.delete(block)
        db.commit()


def list_blocks(db: Session, blocker_id: str) -> list[dict]:
    """The caller's own blocked accounts, newest first.

    ONLY THE ROWS THEY CREATED. Somebody who blocked the caller does not
    appear here, and that is the whole privacy line of this feature: a list
    that showed it would turn the settings screen into a way to find out who
    has blocked you, which is exactly the thing a block exists to prevent
    them learning.
    """
    rows = (
        db.query(models.Block)
        .filter(models.Block.blocker_user_id == blocker_id)
        .order_by(models.Block.created_at.desc())
        .all()
    )
    names = _public_names(db, [b.blocked_user_id for b in rows])
    return [_block_out(b, names.get(b.blocked_user_id)) for b in rows]
