"""Two endpoints a stranger can reach, which is what makes them interesting.

Neither requires an account and neither creates one. That is the point of the
feature: an ebook is read by people who have not signed up, and demanding a
signup first is how a lead magnet stops generating leads.

SO BOTH CARRY THE FULL PUBLIC-ENDPOINT KIT: a per IP ceiling and a Turnstile
challenge, exactly as the four auth endpoints do. The reasoning for running
both rather than either is in app/core/ratelimit.py and app/core/turnstile.py
and is not repeated here. The short version is that a ceiling raises the cost
of a flood from one address and a challenge asks whether there is a browser
there at all, and a form that sends mail to an address somebody else typed is
a spam cannon if the answer to the second question is no.

THE CHALLENGE HELPER IS COPIED FROM auth/router.py RATHER THAN SHARED, and
that is deliberate. auth/router.py explains why at length: test_error_codes.py
reads the `code=` literals out of the source, so a code handed to a shared
helper as an argument is a code those tests cannot see, and a code they cannot
see is one that can ship without a French sentence. The duplicated block is
four lines and the literal is the thing being protected.

WHY THE MOBILE APP IS NOT CONSIDERED HERE. KOL-173 is web only, because nobody
downloads a PDF from a marketplace app. There is no mobile caller to keep
working, so unlike auth these endpoints could require a token outright. They do
not, because turnstile.required() is one global switch for the whole process
and the mobile app depends on it staying off. Following the same two-switch
behaviour costs nothing and keeps one rule in the codebase instead of two.
"""
from fastapi import APIRouter, Depends, Request, status
from sqlalchemy.orm import Session

from app.core import ratelimit, turnstile
from app.core.db import get_db
from app.core.errors import AppError
from app.modules.guides import assets, schemas, service

router = APIRouter()

# A guide request sends mail, so it belongs with REGISTER rather than with the
# cheaper read paths. Ten an hour from one address: a classroom or a cyber cafe
# working through the three guides in both languages tops out at six, and a
# script wants thousands.
GUIDE_REQUEST = (10, 3600)

# Unsubscribing sends nothing and writes at most one row, so the ceiling is
# only there to stop somebody grinding tokens. Generous enough that a reader
# clicking twice, or a mail client prefetching the link, is never refused.
UNSUBSCRIBE = (60, 3600)


def _guide_limit(request: Request) -> None:
    if ratelimit.exceeded("guide-request", GUIDE_REQUEST, request):
        raise AppError(
            status.HTTP_429_TOO_MANY_REQUESTS,
            code="guide_rate_limited",
            detail="Too many guide requests from this connection, try again later",
        )


def _unsubscribe_limit(request: Request) -> None:
    if ratelimit.exceeded("guide-unsubscribe", UNSUBSCRIBE, request):
        raise AppError(
            status.HTTP_429_TOO_MANY_REQUESTS,
            code="guide_rate_limited",
            detail="Too many guide requests from this connection, try again later",
        )


def _challenge(request: Request) -> None:
    if not turnstile.configured():
        return
    token = request.headers.get(turnstile.HEADER, "")
    if not token:
        if turnstile.required():
            raise AppError(
                status.HTTP_403_FORBIDDEN,
                code="guide_challenge_failed",
                detail="This request did not carry a browser check",
            )
        return
    if not turnstile.verify(token, ratelimit.client_ip(request)):
        raise AppError(
            status.HTTP_403_FORBIDDEN,
            code="guide_challenge_failed",
            detail="The browser check could not be confirmed",
        )


@router.post(
    "/request",
    response_model=schemas.GuideRequestOut,
    dependencies=[Depends(_guide_limit), Depends(_challenge)],
)
def request_guide(
    body: schemas.GuideRequestIn,
    db: Session = Depends(get_db),
) -> schemas.GuideRequestOut:
    """Record the ask and mail the link.

    An unknown slug or language is refused rather than absorbed, because it can
    only mean one of our own landing pages is pointing at something that does
    not exist. That is a broken link on our site and it should be loud. A bad
    address is refused the same way, and it is the only refusal here a reader
    can actually cause.
    """
    if body.language not in assets.LANGUAGES:
        raise AppError(
            status.HTTP_400_BAD_REQUEST,
            code="guide_language_unknown",
            detail="That guide is not published in this language",
        )
    if not assets.known_slug(body.slug):
        raise AppError(
            status.HTTP_404_NOT_FOUND,
            code="guide_not_found",
            detail="No such guide",
        )
    result = service.request_guide(
        db,
        raw_email=body.email,
        slug=body.slug,
        language=body.language,
        source=body.source,
    )
    if not result["accepted"]:
        raise AppError(
            status.HTTP_400_BAD_REQUEST,
            code="guide_email_invalid",
            detail="That does not look like an email address",
        )
    return schemas.GuideRequestOut(accepted=True)


@router.post(
    "/unsubscribe",
    response_model=schemas.UnsubscribeOut,
    dependencies=[Depends(_unsubscribe_limit)],
)
def unsubscribe(
    body: schemas.UnsubscribeIn,
    db: Session = Depends(get_db),
) -> schemas.UnsubscribeOut:
    """Suppress an address, and say the same thing whichever way it went.

    NO CHALLENGE ON THIS ONE. It is reached by clicking a link in an email,
    frequently from a mail client's own preview fetch, and a Turnstile widget
    standing between somebody and the unsubscribe they asked for is how a
    sender earns a spam complaint instead of an opt-out. The token is the
    authorisation here, and the ceiling above covers the rest.

    `done` is true for any well-formed request, including one whose token does
    not check out. See service.unsubscribe: a page that said "that address was
    not on our list" would answer a question the asker has no right to ask.
    """
    service.unsubscribe(db, raw_email=body.email, token=body.token)
    return schemas.UnsubscribeOut(done=True)
