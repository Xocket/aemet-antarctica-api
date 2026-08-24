"""initial schema: measurements and sync_windows

Revision ID: 0001
Revises:
Create Date: 2026-08-24

"""

from __future__ import annotations

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0001"
down_revision: str | None = None
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "measurements",
        sa.Column("station_id", sa.String(length=16), primary_key=True),
        sa.Column("datetime_utc", sa.DateTime(), primary_key=True),
        sa.Column("station_name", sa.String(length=128), nullable=False),
        sa.Column("temperature", sa.Float(), nullable=True),
        sa.Column("pressure", sa.Float(), nullable=True),
        sa.Column("speed", sa.Float(), nullable=True),
    )
    op.create_table(
        "sync_windows",
        sa.Column("id", sa.Integer(), primary_key=True, autoincrement=True),
        sa.Column("station_id", sa.String(length=16), nullable=False, index=True),
        sa.Column("window_start_utc", sa.DateTime(), nullable=False, index=True),
        sa.Column("window_end_utc", sa.DateTime(), nullable=False),
        sa.Column("fetched_at_utc", sa.DateTime(), nullable=False),
        sa.Column("record_count", sa.Integer(), nullable=False, server_default="0"),
    )


def downgrade() -> None:
    op.drop_table("sync_windows")
    op.drop_table("measurements")
