"""Capturing an address, and putting a guide in front of the person behind it.

THE SHAPE OF THE TRANSACTION. One address plus one slug plus one language
arrives, and three things have to be true when it leaves: the ask is recorded
with its consent, the reader has the file, and a second identical ask resends
rather than piling up rows. Everything else here is in service of not getting
one of those three wrong.

THE UNSUBSCRIBE TOKEN IS DERIVED, NOT STORED, and that is worth explaining
because a stored token is the more obvious design. An HMAC over the address
with the application secret can be recomputed at verification time, which means
there is no token column to migrate, no token to leak out of a backup, and no
window where an address exists without one. It also means an opt-out link keeps
working forever, which is the correct behaviour: a mail somebody finds in 2029
should still be able to unsubscribe them. The cost is that rotating jwt_secret
invalidates every link ever sent, which is named here so the day somebody
rotates it they know what else they changed.

THE SEND IS NOT TRANSACTIONAL WITH THE ROW, and it cannot be. The row commits
and then the mail is attempted, so a provider having a bad minute loses the
mail and keeps the consent record. That is the right way round: the consent is
the thing with legal weight and the mail can be sent again from the same form.
notifications/email.py swallows its own failures, so this module cannot tell
the difference anyway, which is a limitation that module already documents.

THE MESSAGE'S FIRST LINE IS ITS SUBJECT. email._subject takes the first line of
the body and uses it as the mail subject, so the body is composed with its
subject on line one. That is why the title appears twice in what the reader
receives, and it is the shape that module was built for.

WHY THE COPY IS HERE AND NOT IN AN i18n FILE. This mail is composed on the
server for a reader who is not signed in and has no session language; the
language is a field on the request. The browser's catalogues are not reachable
from here and duplicating them would create a second place for the same
sentence to drift. Two short bodies, written out, in the two languages this
product publishes in.
"""
from __future__ import annotations

import hashlib
import hmac
import logging

from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.emails import normalized_email
from app.modules.guides import assets, models
from app.modules.notifications.email import Sender, default_email_sender

_log = logging.getLogger("kolabo.guides")

# The label the Sender records against the message. Not a user-facing string.
MAIL_TYPE = "guide_download"

# Long enough that guessing is hopeless, short enough to survive a mail client
# that wraps a URL. A full sha256 hex digest is 64 characters and buys nothing
# over 32 against an attacker who cannot see the secret.
TOKEN_CHARS = 32


def unsubscribe_token(email: str) -> str:
    """A stable, unguessable token identifying this address.

    HMAC rather than a bare hash: a bare sha256 of an address is computable by
    anybody who knows the address, which would let a stranger unsubscribe a
    competitor from a list they are not on. The secret is what makes the token
    a claim about us rather than about the address.
    """
    digest = hmac.new(
        settings.jwt_secret.encode("utf-8"),
        f"marketing-unsubscribe:{email}".encode("utf-8"),
        hashlib.sha256,
    ).hexdigest()
    return digest[:TOKEN_CHARS]


def token_matches(email: str, token: str) -> bool:
    """Constant time comparison, because this is a secret being checked."""
    return hmac.compare_digest(unsubscribe_token(email), token or "")


def unsubscribe_url(email: str) -> str:
    base = settings.web_public_base_url.rstrip("/")
    return f"{base}/unsubscribe?e={email}&t={unsubscribe_token(email)}"


def is_opted_out(db: Session, email: str) -> bool:
    return db.get(models.MarketingOptOut, email) is not None


# The two bodies, by language. `{title}`, `{link}` and `{unsubscribe}` are the
# only substitutions, and the first line of each is the mail subject.
_BODY = {
    "fr": (
        "Votre guide : {title}\n"
        "\n"
        "Merci de votre intérêt. Voici votre exemplaire, à télécharger quand vous\n"
        "voulez :\n"
        "\n"
        "{link}\n"
        "\n"
        "Le fichier est un PDF, lisible sur téléphone. Vous pouvez le partager\n"
        "librement avec vos collègues.\n"
        "\n"
        "Kolabo met en relation les marques et les créateurs au Bénin, au Togo, en\n"
        "Côte d'Ivoire et au Sénégal. Paiement sous séquestre, contrat écrit,\n"
        "versement Mobile Money.\n"
        "\n"
        "Pour ne plus recevoir ces messages, ouvrez ce lien :\n"
        "{unsubscribe}\n"
    ),
    "en": (
        "Your guide: {title}\n"
        "\n"
        "Thank you for your interest. Here is your copy, to download whenever you\n"
        "like:\n"
        "\n"
        "{link}\n"
        "\n"
        "The file is a PDF and reads on a phone. Please pass it on to colleagues\n"
        "if it is useful.\n"
        "\n"
        "Kolabo connects brands and creators in Benin, Togo, Côte d'Ivoire and\n"
        "Senegal. Escrow held payment, a written contract, Mobile Money payout.\n"
        "\n"
        "To stop receiving these messages, open this link:\n"
        "{unsubscribe}\n"
    ),
}


def compose(asset: assets.GuideAsset, language: str, email: str) -> str:
    return _BODY[language].format(
        title=asset.title,
        link=assets.download_url(settings.web_public_base_url, asset),
        unsubscribe=unsubscribe_url(email),
    )


def request_guide(
    db: Session,
    raw_email: str,
    slug: str,
    language: str,
    source: str | None = None,
    sender: Sender | None = None,
) -> dict:
    """Record the ask and send the guide. Returns what the caller may say back.

    THE RETURN SHAPE IS DELIBERATELY UNINFORMATIVE about whether this address
    was already on the list or has opted out. The form is reachable by anybody,
    so a response that distinguished "sent" from "you unsubscribed in March"
    would turn it into an oracle for checking whether an address is on a
    marketing list. Every accepted request answers the same way, and the row is
    what records what really happened.

    An unknown slug or language is a different matter and is refused loudly in
    the router: that is a broken link on our own site, not a fact about a
    stranger.
    """
    email = normalized_email(raw_email)
    if email is None:
        # The router has already validated the shape; this is the last line,
        # in the same spirit as ResendSender's own address check. A caller
        # that regresses loses a request rather than writing a junk row.
        return {"accepted": False}

    asset = assets.resolve(slug, language)
    if asset is None:
        return {"accepted": False}

    row = (
        db.query(models.GuideRequest)
        .filter(
            models.GuideRequest.email == email,
            models.GuideRequest.asset_slug == slug,
        )
        .one_or_none()
    )
    if row is None:
        row = models.GuideRequest(
            email=email,
            asset_slug=slug,
            language=language,
            source=source,
        )
        db.add(row)
    else:
        # A re-request. The language may have changed and the new one is what
        # they are about to be sent, so it is recorded. consent_at is NOT
        # touched: the first yes is the yes.
        row.language = language

    # Opting out suppresses the send and keeps the record. The row is still
    # written, because "this person asked for the campaign guide on 3 December"
    # remains true and is exactly the kind of fact a privacy request asks us to
    # produce. What an opt-out buys is silence, not amnesia.
    suppressed = is_opted_out(db, email)
    if not suppressed:
        row.send_count = (row.send_count or 0) + 1
        row.last_sent_at = models.utcnow()

    db.commit()

    if suppressed:
        _log.info("guide %s requested by an opted out address, nothing sent", slug)
        return {"accepted": True}

    (sender or default_email_sender).send(email, MAIL_TYPE, compose(asset, language, email))
    return {"accepted": True}


def unsubscribe(db: Session, raw_email: str, token: str) -> bool:
    """Suppress this address. Idempotent, and silent about wrong tokens.

    Returns True only when the token checked out. The router turns both
    outcomes into the same page, because an unsubscribe confirmation that said
    "that address was not on our list" would answer a question the asker is not
    entitled to ask.
    """
    email = normalized_email(raw_email)
    if email is None or not token_matches(email, token):
        return False
    if db.get(models.MarketingOptOut, email) is None:
        db.add(models.MarketingOptOut(email=email))
        db.commit()
    return True
