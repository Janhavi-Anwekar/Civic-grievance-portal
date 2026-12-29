"""Import the category master and link exact complaint classifications."""
import sqlalchemy as sa
from alembic import op

revision = "0008_categories"
down_revision = "0007_staff"
branch_labels = None
depends_on = None

# Frozen grievance_category_master.csv rows in the column order below.
ROWS = [
    ('C001', 'Roads and Infrastructure', 'Potholes / damaged roads', 'D001', 'Public Works Department', 'Public Works Department - Duty Officer (Demo)', 5, False, False, 'HIGH', True, 'AI may recommend routing; closure must follow configured policy and human/customer confirmation.'),
    ('C002', 'Roads and Infrastructure', 'Footpath / sidewalk damage', 'D001', 'Public Works Department', 'Public Works Department - Duty Officer (Demo)', 7, False, False, 'MEDIUM', True, 'AI may recommend routing; closure must follow configured policy and human/customer confirmation.'),
    ('C003', 'Water Supply', 'Pipeline leakage', 'D002', 'Water Supply Department', 'Water Supply Department - Duty Officer (Demo)', 3, False, False, 'HIGH', True, 'AI may recommend routing; closure must follow configured policy and human/customer confirmation.'),
    ('C004', 'Water Supply', 'Irregular water supply', 'D002', 'Water Supply Department', 'Water Supply Department - Duty Officer (Demo)', 5, False, False, 'MEDIUM', True, 'AI may recommend routing; closure must follow configured policy and human/customer confirmation.'),
    ('C005', 'Water Supply', 'Water quality concern', 'D002', 'Water Supply Department', 'Water Supply Department - Duty Officer (Demo)', 2, False, False, 'HIGH', True, 'AI may recommend routing; closure must follow configured policy and human/customer confirmation.'),
    ('C006', 'Sanitation and Waste', 'Missed waste collection', 'D003', 'Sanitation Department', 'Sanitation Department - Duty Officer (Demo)', 2, False, False, 'MEDIUM', True, 'AI may recommend routing; closure must follow configured policy and human/customer confirmation.'),
    ('C007', 'Sanitation and Waste', 'Open dumping / litter', 'D003', 'Sanitation Department', 'Sanitation Department - Duty Officer (Demo)', 4, False, False, 'MEDIUM', True, 'AI may recommend routing; closure must follow configured policy and human/customer confirmation.'),
    ('C008', 'Drainage and Flooding', 'Blocked drainage', 'D003', 'Sanitation Department', 'Sanitation Department - Duty Officer (Demo)', 2, False, False, 'HIGH', True, 'AI may recommend routing; closure must follow configured policy and human/customer confirmation.'),
    ('C009', 'Street Lighting and Electricity', 'Streetlight not working', 'D005', 'Electricity Distribution Department', 'Electricity Distribution Department - Duty Officer (Demo)', 5, False, False, 'MEDIUM', True, 'AI may recommend routing; closure must follow configured policy and human/customer confirmation.'),
    ('C010', 'Street Lighting and Electricity', 'Exposed wire / electrical hazard', 'D005', 'Electricity Distribution Department', 'Electricity Distribution Department - Duty Officer (Demo)', 1, True, True, 'CRITICAL', False, 'Mandatory human review; never auto-close.'),
    ('C011', 'Public Health Services', 'Public health centre facility issue', 'D004', 'Public Health Department', 'Public Health Department - Duty Officer (Demo)', 5, False, False, 'MEDIUM', True, 'AI may recommend routing; closure must follow configured policy and human/customer confirmation.'),
    ('C012', 'Public Health Services', 'Unsafe public sanitation condition', 'D004', 'Public Health Department', 'Public Health Department - Duty Officer (Demo)', 2, False, False, 'HIGH', True, 'AI may recommend routing; closure must follow configured policy and human/customer confirmation.'),
    ('C013', 'Revenue and Land Records', 'Delayed certificate / record service', 'D006', 'Revenue Department', 'Revenue Department - Duty Officer (Demo)', 10, False, False, 'LOW', True, 'AI may recommend routing; closure must follow configured policy and human/customer confirmation.'),
    ('C014', 'Revenue and Land Records', 'Land record correction request', 'D006', 'Revenue Department', 'Revenue Department - Duty Officer (Demo)', 15, False, False, 'MEDIUM', True, 'AI may recommend routing; closure must follow configured policy and human/customer confirmation.'),
    ('C015', 'Rural Civic Services', 'Gram panchayat service issue', 'D007', 'Rural Development Department', 'Rural Development Department - Duty Officer (Demo)', 7, False, False, 'MEDIUM', True, 'AI may recommend routing; closure must follow configured policy and human/customer confirmation.'),
    ('C016', 'Municipal Civic Services', 'Public park / public space maintenance', 'D008', 'Municipal Administration', 'Municipal Administration - Duty Officer (Demo)', 7, False, False, 'LOW', True, 'AI may recommend routing; closure must follow configured policy and human/customer confirmation.'),
    ('C017', 'Women and Child Welfare', 'Women safety / harassment concern', 'D017', 'District Women Support Cell', 'District Women Support Cell - Duty Officer (Demo)', 1, True, True, 'CRITICAL', False, 'Mandatory human review; never auto-close.'),
    ('C018', 'Women and Child Welfare', 'Child safety / protection concern', 'D018', 'District Child Protection Unit', 'District Child Protection Unit - Duty Officer (Demo)', 1, True, True, 'CRITICAL', False, 'Mandatory human review; never auto-close.'),
    ('C019', 'Social Welfare', 'Welfare scheme application delay', 'D010', 'Social Justice Department', 'Social Justice Department - Duty Officer (Demo)', 10, False, False, 'MEDIUM', True, 'AI may recommend routing; closure must follow configured policy and human/customer confirmation.'),
    ('C020', 'Education', 'Government school infrastructure issue', 'D011', 'Education Department', 'Education Department - Duty Officer (Demo)', 7, False, False, 'MEDIUM', True, 'AI may recommend routing; closure must follow configured policy and human/customer confirmation.'),
    ('C021', 'Transport', 'Bus stop / public transport facility issue', 'D012', 'Transport Department', 'Transport Department - Duty Officer (Demo)', 5, False, False, 'MEDIUM', True, 'AI may recommend routing; closure must follow configured policy and human/customer confirmation.'),
    ('C022', 'Agriculture', 'Agricultural extension service request', 'D013', 'Agriculture Department', 'Agriculture Department - Duty Officer (Demo)', 7, False, False, 'MEDIUM', True, 'AI may recommend routing; closure must follow configured policy and human/customer confirmation.'),
    ('C023', 'Agriculture', 'Irrigation support / canal maintenance', 'D013', 'Agriculture Department', 'Agriculture Department - Duty Officer (Demo)', 5, False, False, 'HIGH', True, 'AI may recommend routing; closure must follow configured policy and human/customer confirmation.'),
    ('C024', 'Animal Husbandry', 'Veterinary service access issue', 'D014', 'Animal Husbandry Department', 'Animal Husbandry Department - Duty Officer (Demo)', 3, False, False, 'MEDIUM', True, 'AI may recommend routing; closure must follow configured policy and human/customer confirmation.'),
    ('C025', 'Food and Civil Supplies', 'Ration shop service grievance', 'D015', 'Food and Civil Supplies Department', 'Food and Civil Supplies Department - Duty Officer (Demo)', 7, False, False, 'MEDIUM', True, 'AI may recommend routing; closure must follow configured policy and human/customer confirmation.'),
    ('C026', 'Public Safety', 'Threat / immediate public safety concern', 'D016', 'Police / Public Safety Liaison', 'Police / Public Safety Liaison - Duty Officer (Demo)', 1, True, True, 'CRITICAL', False, 'Mandatory human review; never auto-close.'),
    ('C027', 'Disaster Management', 'Localised flooding / storm damage', 'D019', 'Disaster Management Cell', 'Disaster Management Cell - Duty Officer (Demo)', 1, False, False, 'CRITICAL', True, 'AI may recommend routing; closure must follow configured policy and human/customer confirmation.'),
    ('C028', 'District Coordination', 'Complaint routed to wrong department', 'D020', 'District Grievance Coordination Cell', 'District Grievance Coordination Cell - Duty Officer (Demo)', 3, False, False, 'LOW', True, 'AI may recommend routing; closure must follow configured policy and human/customer confirmation.'),
    ('C029', 'District Coordination', 'Repeated unresolved civic issue', 'D020', 'District Grievance Coordination Cell', 'District Grievance Coordination Cell - Duty Officer (Demo)', 5, False, False, 'HIGH', True, 'AI may recommend routing; closure must follow configured policy and human/customer confirmation.'),
    ('C030', 'Public Health Services', 'Confidential medical-service access concern', 'D004', 'Public Health Department', 'Public Health Department - Duty Officer (Demo)', 3, True, True, 'HIGH', False, 'Mandatory human review; never auto-close.'),
]


def upgrade():
    categories = op.create_table(
        "categories",
        sa.Column("category_id", sa.String(4), primary_key=True),
        sa.Column("category", sa.String(120), nullable=False),
        sa.Column("subcategory", sa.String(120), nullable=False),
        sa.Column("responsible_department_id",
            sa.String(4), sa.ForeignKey("departments.department_id", ondelete="RESTRICT"), nullable=False
        ),
        sa.Column("responsible_department", sa.String(120), nullable=False),
        sa.Column("default_assignee", sa.String(150), nullable=False),
        sa.Column("sla_days", sa.Integer, nullable=False),
        sa.Column("sensitive", sa.Boolean, nullable=False),
        sa.Column("identity_hiding", sa.Boolean, nullable=False),
        sa.Column("default_priority", sa.String(10), nullable=False),
        sa.Column("auto_resolution_allowed", sa.Boolean, nullable=False),
        sa.Column("policy_note", sa.Text, nullable=False),
        sa.CheckConstraint("sla_days > 0", name="ck_categories_positive_sla"),
        sa.CheckConstraint("default_priority IN ('LOW', 'MEDIUM', 'HIGH', 'CRITICAL')",
                           name="ck_categories_priority"),
    )
    op.bulk_insert(categories, [dict(zip(categories.c.keys(), row, strict=True)) for row in ROWS])
    op.add_column("complaints", sa.Column("category_id", sa.String(4), nullable=True))
    op.create_foreign_key(
        "fk_complaints_category_id", "complaints", "categories",
        ["category_id"], ["category_id"], ondelete="RESTRICT",
    )
    op.execute("""
        UPDATE complaints AS c
        SET category_id = m.category_id
        FROM categories AS m
        WHERE c.category_id IS NULL
          AND c.category = m.category
          AND c.subcategory = m.subcategory
          AND c.official_department_id = m.responsible_department_id
    """)


def downgrade():
    op.drop_constraint("fk_complaints_category_id", "complaints", type_="foreignkey")
    op.drop_column("complaints", "category_id")
    op.drop_table("categories")
