"""The downloadable guides, and the filenames that stand in for a gate.

WHAT THIS MODULE IS. Three ebooks, each in French and English, each a static
PDF served by the web container out of `web/public/guides/`. This file is the
only place that knows which file belongs to which slug and language, because
the email that carries the link is composed here and nowhere else.

WHY A STATIC FILE RATHER THAN A STREAMED ONE. The backend has no object store:
R2 is backups only, reached by rclone from the host, and `media_assets` is
still a Postgres blob that KOL-142 exists to undo. A tokenised download would
need the PDF bytes at request time, which means either a second blob column or
a new volume mount on the box, and neither is worth buying for a free marketing
asset. The web container already serves static files; it serves these.

SO THE GATE IS SOFT, AND THAT IS THE DESIGN RATHER THAN AN OVERSIGHT. The
point of asking for an address is that the address is worth something, not that
the PDF is a secret: it is a free ebook whose whole purpose is to be passed
around. The filename suffix is ten hex characters, which makes the URL
impossible to guess and trivial to forward. Forwarding is a feature here. If
the day comes when a download has to be counted or revoked, that is a different
mechanism and it needs the bytes somewhere the API can reach, which is KOL-142's
problem first.

THE FILENAME IS THE CONTRACT WITH THE WEB BUILD, and nothing in the web app
imports it. The landing pages carry their own copy and never name a PDF; only
the email does. That keeps the parity surface at exactly one assertion, in
tests/test_guides.py, which opens `web/public/guides/` and fails if a file
named here is not there. A guide added to this dict without its PDF is a red
build rather than an email with a dead link in it.

TITLES ARE HERE AND NOT IN THE i18n CATALOGUE for the same reason: they go into
a mail subject composed on the server, which has no access to the browser's
language files. They are the one place a guide's name is written in a language
the reader chose, so they are written out in full rather than assembled.
"""
from __future__ import annotations

from dataclasses import dataclass

# The two languages this product publishes in. A request naming anything else
# is refused rather than quietly served French: a reader who asked for English
# and got French would assume the English does not exist.
LANGUAGES = ("fr", "en")


@dataclass(frozen=True)
class GuideAsset:
    """One guide, in one language."""

    title: str
    filename: str


# slug -> language -> asset.
#
# SLUGS ARE PUBLIC AND PERMANENT. They appear in the landing page URL
# (/guides/<slug>) and in every stored request row, so renaming one orphans the
# rows that named it. Add a guide, never rename one.
GUIDES: dict[str, dict[str, GuideAsset]] = {
    "tiktok-brands": {
        "fr": GuideAsset(
            title="TikTok pour les marques en Afrique de l'Ouest",
            filename="tiktok-brands-fr-8faebc4902.pdf",
        ),
        "en": GuideAsset(
            title="TikTok for Brands in West Africa",
            filename="tiktok-brands-en-99d05f7296.pdf",
        ),
    },
    "campaign-playbook": {
        "fr": GuideAsset(
            title="Réussir une campagne d'influence en Afrique de l'Ouest",
            filename="campaign-playbook-fr-e3bb40f04f.pdf",
        ),
        "en": GuideAsset(
            title="How to Run an Outstanding Influencer Campaign",
            filename="campaign-playbook-en-78b0daec09.pdf",
        ),
    },
    "creator-profile": {
        "fr": GuideAsset(
            title="Le profil qu'une marque réserve",
            filename="creator-profile-fr-74e6b4f949.pdf",
        ),
        "en": GuideAsset(
            title="The Profile a Brand Will Book",
            filename="creator-profile-en-c68ac9adfe.pdf",
        ),
    },
}

# Where the files sit under the web root. One constant, because the test that
# checks they exist on disk and the function that builds the URL must not be
# able to disagree about the directory.
PUBLIC_PATH = "guides"


def known_slug(slug: str) -> bool:
    return slug in GUIDES


def resolve(slug: str, language: str) -> GuideAsset | None:
    """The asset for this slug and language, or None if either is unknown.

    No fallback to the other language. See LANGUAGES above: serving French to
    somebody who asked for English is worse than refusing, because the refusal
    is visible and the substitution is not.
    """
    return GUIDES.get(slug, {}).get(language)


def download_url(web_base_url: str, asset: GuideAsset) -> str:
    """The absolute link that goes in the email.

    Built from `settings.web_public_base_url` rather than from the request,
    because the request that triggers this is an API call to api.kolaboafrica.com
    and the file is served from kolaboafrica.com. Those are different hosts in
    production and the same host in development, which is exactly the kind of
    difference that only shows up after the first real send.
    """
    return f"{web_base_url.rstrip('/')}/{PUBLIC_PATH}/{asset.filename}"
