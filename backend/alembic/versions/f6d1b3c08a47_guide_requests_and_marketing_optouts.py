"""guide requests and marketing opt-outs

TWO TABLES THAT ARE NOT ONE TABLE, and the split is the whole shape of the
feature rather than a tidiness choice. `guide_requests` is a log of asks: one
row per address per ebook, carrying when consent was given and what it was
given for. `marketing_optouts` is a suppression list keyed by the address
alone, because unsubscribing is a decision about the sender and not about one
ebook. Folding the second into the first would make "has this person asked us
to stop" a sweep over rows, and would let a NEW row reinstate a consent that
was withdrawn, which is the bug the split exists to prevent. The model module
argues the same thing at length; this is the half of it the database holds.

THE UNIQUE CONSTRAINT IS THE RESEND RULE AND NOT A HYGIENE MEASURE.
uq_guide_request_email_asset over (email, asset_slug) is what makes a second
submission of the same address for the same guide find the existing row and
send again rather than pile up a second one. Drop it and the resend path in
guides/service.py silently becomes an append path: `send_count` stops counting
anything, the list grows a row per click, and a rate limit on resends becomes
impossible to add without first de-duplicating production data. The addresses
are stored normalised (core.emails.normalized_email) precisely so two
spellings of one mailbox cannot occupy two rows and step around it.

EVERY CONSTRAINT IS NAMED, PRIMARY KEYS INCLUDED. SQLite cannot alter a
constraint in place, so any later batch_alter_table on either table copies it,
rebuilds it from the reflected schema and swaps it in; that rebuild
re-declares every constraint and alembic cannot reconstruct one it cannot name
("Constraint must have a name"). c3f7a1d9e08b wrote the rule down after CI
failed on an anonymous one and e2f9c4a71d38 restated it. A table created with
anonymous constraints does not fail now. It fails later, for somebody else,
who is adding a column.

THE TABLE NAMES ARE STRING LITERALS AND MUST STAY LITERALS.
tests/test_schema_owned_by_migrations.py reads this directory as TEXT and
matches create_table calls with a regular expression that cannot resolve a
constant, so `op.create_table(GUIDE_REQUESTS, ...)` would make the table
invisible to it and the suite would then report that a model table has no
migration behind it. That is the exact alarm the file exists to raise, and it
would be false. The constraint and index names below stay constants because
nothing parses those.

ix_guide_requests_email IS THE NAME SQLALCHEMY DERIVES from
GuideRequest.email's index=True, so a database built by `alembic upgrade head`
and one built by create_all in the test fixtures agree about it. No index on
asset_slug: every read starts from an address, and the unique constraint above
already covers (email, asset_slug) for the lookup the service actually
performs.

NO FOREIGN KEY ANYWHERE IN EITHER TABLE, deliberately. A reader who downloads
an ebook is not an account and must not be made into one: no Kolabo account is
created by this flow and none is required to use it, so the address here is a
marketing contact and nothing else. A foreign key to `users` would be a claim
that the two are the same thing, and account deletion in auth/service.py would
then have to either delete somebody's marketing consent record or fail on the
constraint. Reconciling a mailing list with an account list is a decision for
a person, not a join.

marketing_optouts HAS NO SURROGATE ID. The address is the primary key, because
there is exactly one answer per mailbox and a second row would be a
contradiction rather than a second fact. Presence is the entire signal; the
timestamp is there to answer when, not whether.

DOWN_REVISION IS e3b7d1a49c52, verified by reading this directory rather than
assumed, and it was the single head at the time of writing. Worth re-checking
at merge time if anything else lands first: this repository has had two
branches write themselves off the same parent before, and `upgrade head` then
fails on main and on neither branch.

WHAT THE DOWNGRADE COSTS, said out loud rather than left to be discovered. It
drops both tables, which throws away every consent record this product has
(the fact a privacy request asks us to produce) and, worse, every opt-out. An
address that asked to stop hearing from us would be eligible again the moment
the tables came back and somebody re-submitted the form. Reversing this
migration on a database that has seen real traffic is not a rollback, it is a
deletion, and the opt-outs are the part that cannot be reconstructed from
anything.

Revision ID: f6d1b3c08a47
Revises: e3b7d1a49c52
Create Date: 2026-11-15 09:00:00.000000
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = 'f6d1b3c08a47'
down_revision: Union[str, None] = 'e3b7d1a49c52'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

PK_GUIDE_REQUESTS = 'pk_guide_requests'
UQ_GUIDE_REQUEST_EMAIL_ASSET = 'uq_guide_request_email_asset'
# The name SQLAlchemy derives from GuideRequest.email's index=True, so the
# migrated schema and a create_all schema agree about it.
IX_GUIDE_REQUESTS_EMAIL = 'ix_guide_requests_email'

PK_MARKETING_OPTOUTS = 'pk_marketing_optouts'


def upgrade() -> None:
    op.create_table(
        'guide_requests',
        sa.Column('id', sa.String(), nullable=False),
        sa.Column('email', sa.String(), nullable=False),
        sa.Column('asset_slug', sa.String(), nullable=False),
        sa.Column('language', sa.String(), nullable=False),
        sa.Column('source', sa.String(), nullable=True),
        # Written together and carrying the same value on a first request, and
        # kept apart because they answer different questions: created_at is
        # when this row appeared, consent_at is when this person agreed to be
        # emailed about this thing. A re-request moves neither. See
        # guides/models.py: the first yes is the yes.
        sa.Column('consent_at', sa.DateTime(), nullable=False),
        sa.Column('created_at', sa.DateTime(), nullable=False),
        # Null until the first send. An opted out address gets a row with no
        # send against it, which is the record of an ask that was deliberately
        # not answered.
        sa.Column('last_sent_at', sa.DateTime(), nullable=True),
        sa.Column('send_count', sa.Integer(), nullable=False),
        sa.PrimaryKeyConstraint('id', name=PK_GUIDE_REQUESTS),
        sa.UniqueConstraint('email', 'asset_slug', name=UQ_GUIDE_REQUEST_EMAIL_ASSET),
    )
    op.create_index(IX_GUIDE_REQUESTS_EMAIL, 'guide_requests', ['email'], unique=False)

    op.create_table(
        'marketing_optouts',
        sa.Column('email', sa.String(), nullable=False),
        sa.Column('created_at', sa.DateTime(), nullable=False),
        sa.PrimaryKeyConstraint('email', name=PK_MARKETING_OPTOUTS),
    )


def downgrade() -> None:
    # Index before its table, so the drop does not depend on the database
    # cleaning up after itself. Same ordering as every other downgrade here.
    op.drop_table('marketing_optouts')
    op.drop_index(IX_GUIDE_REQUESTS_EMAIL, table_name='guide_requests')
    op.drop_table('guide_requests')
