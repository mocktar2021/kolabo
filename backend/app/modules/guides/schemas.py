"""Request and response bodies for the guide download.

THE FORM ASKS FOR AN ADDRESS AND NOTHING ELSE a human has to type. slug,
language and source are supplied by the page, not by the reader, which is why
they are here rather than in anything a person fills in. The ticket is explicit
that the form takes an email address and nothing that is not needed, and a name
field is the thing that always gets added and never gets used.
"""
from pydantic import BaseModel, Field


class GuideRequestIn(BaseModel):
    # Length bounded here as well as in normalized_email, so a megabyte of text
    # is refused by the parser before it reaches a validator that would parse
    # it. 254 is the practical ceiling on an address.
    email: str = Field(min_length=3, max_length=254)
    slug: str = Field(min_length=1, max_length=64)
    language: str = Field(min_length=2, max_length=2)
    # What the page calls itself. Free text, recorded, never rendered.
    source: str | None = Field(default=None, max_length=64)


class GuideRequestOut(BaseModel):
    """One shape for every accepted request.

    No field says whether a mail was actually sent. See service.request_guide:
    distinguishing the outcomes would make a public form into a way of testing
    whether an address is on a marketing list.
    """

    accepted: bool


class UnsubscribeIn(BaseModel):
    email: str = Field(min_length=3, max_length=254)
    token: str = Field(min_length=1, max_length=64)


class UnsubscribeOut(BaseModel):
    """Always true for a well-formed request, for the same reason as above."""

    done: bool
