"""Business statistics for the admin portal.

WHAT THIS IS FOR, AND WHO IT IS NOT FOR. admin/service.dashboard_summary next
door answers "what needs doing today": queue sizes and the tail of the action
log, the numbers an operator triages from. This answers a different question,
"is the marketplace working", and it is the one thing on the admin surface
that a person hired to work disputes has no business reading. That is why it
sits behind the full admin check rather than beside the queues.

THREE RULES, and every shape in this file follows from them.

NOTHING IS SUMMED ACROSS CURRENCIES. The money block is a list of per currency
blocks, exactly as payments/earnings.py and payments/spend.py answer, and for
the identical reason their docstrings give: adding XOF to anything else
produces a number that is not money. Everything is XOF today, which is
precisely why a shortcut here would look right until the second market opened
and then be wrong on a page nobody re-reads.

NO RATIOS, ONLY COUNTS AND THEIR DENOMINATORS. A dispute rate computed here
would arrive on screen as a percentage with no way to ask "of what", and a
percentage of eleven escrows is a number that invites a decision it cannot
support. So disputes and escrows both come back and the page says "4 across
61". The same goes for every other temptation to divide.

NOTHING IS CACHED AND NOTHING IS PRE-AGGREGATED. At pilot volume these are
plain aggregates over a few hundred rows and the page is read a handful of
times a day. A statistics cache is a second source of truth about money, and
the day it drifts is the day somebody makes a decision on a stale number. When
the row counts make this slow, the answer is an index or a materialised view
with an explicit refresh, not a dictionary that quietly ages.

ONE NUMBER HERE IS AN OPERATIONAL ALARM RATHER THAN A STATISTIC, and it is
deliberate: funnel.orders_lapsed_unswept counts direct orders whose window has
closed while their row still says submitted. That can only be non-zero when
POST /admin/jobs/run has not been called recently enough, because there is no
scheduler (see that endpoint's docstring). A creator reading their invitations
sees those as expired either way, since the clients compute expiry from
expires_at; what the unswept count measures is the gap between the rule and
the sweep that enforces it.
"""
from datetime import timedelta

from sqlalchemy import func
from sqlalchemy.orm import Session

from app.core.pricing import MIN_LIVE_PACKAGES
from app.modules.admin.models import utcnow
from app.modules.auth import models as auth
from app.modules.campaigns import models as campaigns
from app.modules.contracts import models as contracts
from app.modules.payments import models as payments
from app.modules.profiles import models as profiles
from app.modules.trust_safety import models as trust_safety

# The two windows the growth block reports signups over. Seven says "is this
# week working", thirty says "is the month". Anything longer is a question the
# total already answers at this stage of the business.
RECENT_WINDOWS = (7, 30)


def _int(value) -> int:
    """A SUM that matched no rows, read as zero.

    func.sum returns NULL over an empty set and over a column of NULLs, and
    Escrow.commission_amount is nullable on every row written before a
    release. Left alone that reaches the page as None and renders as the word
    null beside a currency code.
    """
    return int(value or 0)


def _money(db: Session) -> list[dict]:
    """Escrow money, one block per currency, largest released first.

    Read from escrows alone rather than joined to contracts: the escrow is
    where money actually sat, and a contract that was signed and never funded
    is a funnel fact rather than a money one.
    """
    rows = (
        db.query(
            payments.Escrow.currency,
            payments.Escrow.status,
            func.sum(payments.Escrow.amount),
            func.sum(payments.Escrow.commission_amount),
            func.count(payments.Escrow.id),
        )
        .group_by(payments.Escrow.currency, payments.Escrow.status)
        .all()
    )

    per_currency: dict[str, dict] = {}
    for currency, status, amount, commission, count in rows:
        block = per_currency.setdefault(
            currency,
            {
                "currency": currency,
                "held": {"amount": 0, "count": 0},
                "released": {"amount": 0, "count": 0},
                "refunded": {"amount": 0, "count": 0},
                "disputed": {"amount": 0, "count": 0},
                # Commission is only ever charged on a release, so it is
                # reported once per currency rather than per status: a
                # commission figure sitting beside "held" would suggest the
                # platform had earned something it has not.
                "commission": 0,
            },
        )
        if status in block:
            block[status] = {"amount": _int(amount), "count": int(count)}
        if status == payments.RELEASED:
            block["commission"] = _int(commission)

    return sorted(
        per_currency.values(),
        key=lambda b: (-b["released"]["amount"], b["currency"]),
    )


def _growth(db: Session) -> dict:
    """Who has signed up, where, and how many of them are usable accounts.

    "Usable" is the word doing the work. A creator who registered and stopped
    is not a creator a brand can hire, so the two figures that matter are the
    ones that count people who crossed a threshold: a creator with enough
    active packages to be discoverable, and a brand that has actually created
    a campaign.
    """
    now = utcnow()

    by_role = {
        role: int(count)
        for role, count in db.query(auth.User.role, func.count(auth.User.id))
        .group_by(auth.User.role)
        .all()
    }
    by_country = {
        country: int(count)
        for country, count in db.query(auth.User.country_code, func.count(auth.User.id))
        .group_by(auth.User.country_code)
        .all()
    }

    recent = {}
    for days in RECENT_WINDOWS:
        recent[f"last_{days}_days"] = int(
            db.query(func.count(auth.User.id))
            .filter(auth.User.created_at >= now - timedelta(days=days))
            .scalar()
            or 0
        )

    # Creators carrying at least the discovery threshold in ACTIVE packages.
    # The threshold is imported rather than written as a digit, so this figure
    # cannot disagree with the rule the storefront actually enforces.
    discoverable = (
        db.query(profiles.Package.user_id)
        .filter(profiles.Package.is_active.is_(True))
        .group_by(profiles.Package.user_id)
        .having(func.count(profiles.Package.id) >= MIN_LIVE_PACKAGES)
        .subquery()
    )
    creators_discoverable = int(
        db.query(func.count()).select_from(discoverable).scalar() or 0
    )

    brands_with_a_campaign = int(
        db.query(func.count(func.distinct(campaigns.Campaign.business_user_id))).scalar() or 0
    )

    return {
        "users_total": sum(by_role.values()),
        "users_by_role": by_role,
        "users_by_country": by_country,
        "users_verified": int(
            db.query(func.count(auth.User.id)).filter(auth.User.is_verified.is_(True)).scalar() or 0
        ),
        "signups": recent,
        "creators_discoverable": creators_discoverable,
        "creators_discoverable_threshold": MIN_LIVE_PACKAGES,
        "brands_with_a_campaign": brands_with_a_campaign,
    }


def _by_status(db: Session, column, id_column) -> dict[str, int]:
    """Counts grouped by a status column, as a plain mapping.

    Returns only the statuses actually present. A zero for a status nobody has
    reached is noise on the page, and the client cannot tell a real zero from
    one this function invented anyway.
    """
    return {
        status: int(count)
        for status, count in db.query(column, func.count(id_column)).group_by(column).all()
    }


def _funnel(db: Session) -> dict:
    """Where work gets to, stage by stage, and where it stops.

    Counts rather than conversion percentages, per the no-ratios rule at the
    top of this file. The page is free to put two of these side by side and
    let a reader do the division with both numbers in view.
    """
    now = utcnow()

    live_orders = (
        db.query(func.count(campaigns.Proposal.id))
        .filter(
            campaigns.Proposal.expires_at.isnot(None),
            campaigns.Proposal.status == campaigns.SUBMITTED,
            campaigns.Proposal.expires_at > now,
        )
        .scalar()
        or 0
    )
    # See the module docstring: this is an alarm about the missing scheduler,
    # not a statistic about creators.
    lapsed_unswept = (
        db.query(func.count(campaigns.Proposal.id))
        .filter(
            campaigns.Proposal.expires_at.isnot(None),
            campaigns.Proposal.status == campaigns.SUBMITTED,
            campaigns.Proposal.expires_at <= now,
        )
        .scalar()
        or 0
    )

    return {
        "campaigns_total": int(db.query(func.count(campaigns.Campaign.id)).scalar() or 0),
        "campaigns_by_status": _by_status(db, campaigns.Campaign.status, campaigns.Campaign.id),
        "campaigns_direct_orders": int(
            db.query(func.count(campaigns.Campaign.id))
            .filter(campaigns.Campaign.is_direct.is_(True))
            .scalar()
            or 0
        ),
        "campaigns_open_to_the_board": int(
            db.query(func.count(campaigns.Campaign.id))
            .filter(campaigns.Campaign.is_open.is_(True))
            .scalar()
            or 0
        ),
        "invitations_total": int(
            db.query(func.count(campaigns.CampaignInvitation.id)).scalar() or 0
        ),
        "proposals_total": int(db.query(func.count(campaigns.Proposal.id)).scalar() or 0),
        "proposals_by_status": _by_status(db, campaigns.Proposal.status, campaigns.Proposal.id),
        "orders_awaiting_an_answer": int(live_orders),
        "orders_lapsed_unswept": int(lapsed_unswept),
        "contracts_total": int(db.query(func.count(contracts.Contract.id)).scalar() or 0),
        "contracts_by_status": _by_status(db, contracts.Contract.status, contracts.Contract.id),
        "escrows_total": int(db.query(func.count(payments.Escrow.id)).scalar() or 0),
        "escrows_by_status": _by_status(db, payments.Escrow.status, payments.Escrow.id),
    }


def _trust(db: Session) -> dict:
    """Disputes, reports and reviews, each beside the number it is out of.

    escrows_total is repeated here from the funnel block on purpose. It is the
    denominator for every dispute figure above it, and a reader who has to
    scroll to another section to find what a count is out of will guess
    instead.
    """
    revealed_reviews = db.query(trust_safety.Review).filter(
        trust_safety.Review.revealed.is_(True)
    )
    average_stars = (
        db.query(func.avg(trust_safety.Review.stars))
        .filter(trust_safety.Review.revealed.is_(True))
        .scalar()
    )

    return {
        "disputes_total": int(db.query(func.count(payments.Dispute.id)).scalar() or 0),
        "disputes_by_status": _by_status(db, payments.Dispute.status, payments.Dispute.id),
        "disputes_by_reason": _by_status(db, payments.Dispute.reason, payments.Dispute.id),
        "escrows_total": int(db.query(func.count(payments.Escrow.id)).scalar() or 0),
        "reports_total": int(db.query(func.count(trust_safety.Report.id)).scalar() or 0),
        "reports_by_status": _by_status(db, trust_safety.Report.status, trust_safety.Report.id),
        "reviews_total": int(db.query(func.count(trust_safety.Review.id)).scalar() or 0),
        "reviews_revealed": int(revealed_reviews.count()),
        # None rather than zero when nothing has been revealed: an average of
        # no reviews is not a zero star rating, and a page showing 0.0 would
        # say the platform's creators are rated badly rather than not yet.
        "reviews_average_stars": round(float(average_stars), 2) if average_stars is not None else None,
        "blocks_total": int(db.query(func.count(trust_safety.Block.id)).scalar() or 0),
        "verification_documents_pending": int(
            db.query(func.count(profiles.VerificationDocument.id))
            .filter(profiles.VerificationDocument.status == profiles.PENDING)
            .scalar()
            or 0
        ),
        # The same set list_verification_queue and dashboard_summary count,
        # for the reason stated at both: three numbers for one queue have to
        # read the same states or the page disagrees with the page it links to.
        "social_accounts_awaiting_review": int(
            db.query(func.count(profiles.SocialAccount.id))
            .filter(profiles.SocialAccount.status.in_(profiles.AWAITING_SOCIAL_REVIEW))
            .scalar()
            or 0
        ),
    }


def platform_stats(db: Session) -> dict:
    """Every block, in one response.

    ONE REQUEST RATHER THAN FOUR, because the four are read together on one
    page and because they are read as of one moment: four endpoints answering
    four seconds apart can disagree about how many escrows exist, and a reader
    cannot tell that from a rounding error. generated_at is stamped once, here,
    and is what the page should print rather than the time it rendered.
    """
    return {
        "generated_at": utcnow().isoformat(),
        "money": _money(db),
        "growth": _growth(db),
        "funnel": _funnel(db),
        "trust": _trust(db),
    }
