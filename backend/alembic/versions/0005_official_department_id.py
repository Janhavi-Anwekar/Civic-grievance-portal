"""Add official department codes while retaining JanSetu routing slugs."""
from alembic import op
import sqlalchemy as sa

revision = "0005_official_department_id"
down_revision = "0004_pending_submissions"
branch_labels = None
depends_on = None

# Frozen mapping for existing rows. Unknown assignments stay null.
CODES = {
    "pwd": "D001",
    "water-supply": "D002",
    "sanitation": "D003",
    "public-health": "D004",
    "electricity": "D005",
    "revenue": "D006",
    "rural-development": "D007",
    "municipal-admin": "D008",
    "social-justice": "D010",
    "education": "D011",
    "transport": "D012",
    "agriculture": "D013",
    "animal-husbandry": "D014",
    "food-civil-supplies": "D015",
    "police-safety": "D016",
    "women-support": "D017",
    "child-protection": "D018",
    "disaster-management": "D019",
    "grievance-coordination": "D020",
}


def upgrade() -> None:
    op.add_column("complaints", sa.Column("official_department_id", sa.String(4), nullable=True))
    complaints = sa.table("complaints", sa.column("department_id"), sa.column("official_department_id"))
    op.execute(
        complaints.update()
        .where(complaints.c.department_id.in_(list(CODES)))
        .values(official_department_id=sa.case(CODES, value=complaints.c.department_id))
    )


def downgrade() -> None:
    op.drop_column("complaints", "official_department_id")
