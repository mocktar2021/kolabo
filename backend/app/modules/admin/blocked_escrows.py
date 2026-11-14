"""Jobs that have stalled because one party blocked the other.

WHAT THIS IS FOR. Section 3 of the block and report specification promised
that blocking somebody during a live contract would raise a flag, "so you see
'a party blocked the other while contract X was live' rather than discovering
a stalled job three weeks later". The block series shipped without it, and
both client confirmations were deliberately written not to promise it. This
is that promise, kept.

WHY A QUERY RATHER THAN A FLAG, which is a deliberate departure from the
specification's wording. A flag is a row written at the moment of blocking,
and three things go wrong with one:

  it can disagree with reality, because unblocking does not unwrite it, and a
  queue of flags for pairs who have since made up is a queue an admin learns
  to ignore;

  it only knows about the future, so every block that happened before the
  flag was built would be invisible, and some already have;

  it needs somewhere to live. AdminActionLog is the obvious candidate and is
  the wrong one: admin_id is not nullable there because that table records
  what an ADMIN did, and writing a user's action into it with a borrowed id
  would corrupt the one audit trail this product has.

The database already holds both halves of the fact. A block row says these
two are not dealing with each other; an escrow in held or disputed says
Kolabo is holding their money. The intersection is the stalled job, it is
always current, it covers blocks that predate this file, and it needs no
migration. Unblocking makes a row disappear, which is correct: if they are
talking again, nobody needs to chase them.

WHAT AN ADMIN DOES WITH IT is write to both parties and help them close the
job out. That is support work rather than a decision, which is why this queue
carries no buttons. The product does not promise the user that anybody will
make contact, on either client, because that is an operational commitment
nobody has chosen yet; what it promises is that support can be reached, and
this is what lets support know where to look.

Separate from admin/disputes.py for the reason that file gives about itself:
it is a queue with its own joins, and the dashboard would only ever want a
count of it.
"""
from sqlalchemy.orm import Session

from app.core.identity import creator_identities
from app.modules.profiles.models import BusinessProfile

# Which side pressed the button. Both is not an edge case to tidy away: two
# people who have each blocked the other, with money in the middle, is the
# worst version of this and should be the loudest row on the page.
BUSINESS = "business"
CREATOR = "creator"
BOTH = "both"


def list_blocked_live_escrows(db: Session) -> list[dict]:
    """Escrows still holding money whose two parties have blocked each other.

    ONE ROW PER ESCROW, not per block. A pair who have blocked each other both
    ways is one stalled job, and showing it twice would have an admin chase
    the same people twice.

    Four queries for the whole page however long it is: the escrows, the
    blocks that touch any of their parties, and the two name lookups. Oldest
    block first, for the reason the dispute queue orders the way it does:
    frozen money is somebody not being paid, and the fair order for that is
    how long they have been waiting.
    """
    # Imported inside the call, as dashboard_summary and list_dispute_queue
    # both do: admin is reachable from the payments router, and keeping the
    # payments import here means the module graph cannot close on itself
    # however the packages move.
    from app.modules.payments import models as payments
    from app.modules.trust_safety import models as trust_safety

    # Held and disputed are the two states where Kolabo still has the money.
    # Released and refunded are finished: a block between two people who have
    # settled up is their own business and not a queue.
    live = (payments.HELD, payments.DISPUTED)
    escrows = (
        db.query(payments.Escrow)
        .filter(payments.Escrow.status.in_(live))
        .all()
    )
    if not escrows:
        return []

    party_ids = {e.business_user_id for e in escrows} | {e.influencer_user_id for e in escrows}
    blocks = (
        db.query(trust_safety.Block)
        .filter(
            trust_safety.Block.blocker_user_id.in_(party_ids)
            | trust_safety.Block.blocked_user_id.in_(party_ids)
        )
        .all()
    )
    if not blocks:
        return []

    # Keyed by the ORDERED pair, so the direction is still readable: a block
    # is one person's decision even though its effect runs both ways.
    by_pair: dict[tuple[str, str], object] = {
        (b.blocker_user_id, b.blocked_user_id): b for b in blocks
    }

    found = []
    for escrow in escrows:
        brand, creator = escrow.business_user_id, escrow.influencer_user_id
        from_brand = by_pair.get((brand, creator))
        from_creator = by_pair.get((creator, brand))
        if from_brand is None and from_creator is None:
            continue
        if from_brand is not None and from_creator is not None:
            side = BOTH
            # The earlier of the two, because the row answers "how long has
            # this been stuck" and the first block is when it stuck.
            blocked_at = min(from_brand.created_at, from_creator.created_at)
            reason_code = from_brand.reason_code or from_creator.reason_code
        elif from_brand is not None:
            side = BUSINESS
            blocked_at = from_brand.created_at
            reason_code = from_brand.reason_code
        else:
            side = CREATOR
            blocked_at = from_creator.created_at
            reason_code = from_creator.reason_code
        found.append((escrow, side, blocked_at, reason_code))

    if not found:
        return []

    found.sort(key=lambda row: row[2])

    # The same two lookups list_dispute_queue spends, in the same shapes, so
    # the two admin queues call the same person the same thing. creator_
    # identities only answers for creators, because there is no
    # InfluencerProfile behind a brand; the business side is its company name,
    # which is the equivalent public fact about that party.
    identities = creator_identities(db, [e.influencer_user_id for e, _, _, _ in found])
    companies = dict(
        db.query(BusinessProfile.user_id, BusinessProfile.company_name)
        .filter(BusinessProfile.user_id.in_({e.business_user_id for e, _, _, _ in found}))
        .all()
    )

    return [
        {
            "escrow_id": escrow.id,
            "contract_id": escrow.contract_id,
            "campaign_id": escrow.campaign_id,
            "escrow_status": escrow.status,
            "amount": escrow.amount,
            "currency": escrow.currency,
            "business_user_id": escrow.business_user_id,
            "business_name": companies.get(escrow.business_user_id),
            "creator_user_id": escrow.influencer_user_id,
            "creator_name": (identities.get(escrow.influencer_user_id) or {}).get("display_name"),
            "blocked_by": side,
            "blocked_at": blocked_at.isoformat(),
            # Carried only when the block came through the combined block and
            # report action. Null for a plain block, which is most of them.
            "reason_code": reason_code,
        }
        for escrow, side, blocked_at, reason_code in found
    ]
