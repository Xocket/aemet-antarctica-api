"""sync_windows: malformed_count column, unique span constraint, dedupe

Revision ID: 0002
Revises: 0001
Create Date: 2026-08-25

"""

from __future__ import annotations

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0002"
down_revision: str | None = "0001"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column(
        "sync_windows",
        sa.Column("malformed_count", sa.Integer(), nullable=False, server_default="0"),
    )
    # Historical duplicate rows from re-recording the same span; keep the
    # newest per (station, window) before enforcing the unique constraint.
    op.execute(
        "DELETE FROM sync_windows WHERE id NOT IN ("
        "SELECT MAX(id) FROM sync_windows "
        "GROUP BY station_id, window_start_utc, window_end_utc)"
    )
    op.create_index(
        "uq_sync_window_span",
        "sync_windows",
        ["station_id", "window_start_utc", "window_end_utc"],
        unique=True,
    )


def downgrade() -> None:
    op.drop_index("uq_sync_window_span", table_name="sync_windows")
    op.drop_column("sync_windows", "malformed_count")
