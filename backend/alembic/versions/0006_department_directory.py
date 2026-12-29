"""Import the demo department directory and validate complaint department codes."""
from alembic import op
import sqlalchemy as sa

revision = "0006_department_directory"
down_revision = "0005_official_department_id"
branch_labels = None
depends_on = None

# Frozen CSV snapshot so upgrades do not depend on the original Downloads folder.
DIRECTORY = [
    ('D001', 'Public Works Department', 'Road maintenance, potholes, street infrastructure', 'District-wide', 'All 16 sample talukas: Nanded; Ardhapur; Mudkhed; Bhokar; Biloli; Degloor; Kandhar; Loha; Naigaon; Hadgaon; Kinwat; Mahur; Dharmabad; Umri; Himayatnagar; Mukhed', 'demo-pwd@example.invalid', 'Mock email + mock webhook', 'MOCK-WEBHOOK-D001', False, 'Synthetic demo routing entry; not an official government contact or directory.'),
    ('D002', 'Water Supply Department', 'Water supply, pipeline leakage, water quality', 'District-wide', 'All 16 sample talukas: Nanded; Ardhapur; Mudkhed; Bhokar; Biloli; Degloor; Kandhar; Loha; Naigaon; Hadgaon; Kinwat; Mahur; Dharmabad; Umri; Himayatnagar; Mukhed', 'demo-water@example.invalid', 'Mock email + mock webhook', 'MOCK-WEBHOOK-D002', False, 'Synthetic demo routing entry; not an official government contact or directory.'),
    ('D003', 'Sanitation Department', 'Waste collection, public cleanliness, drainage cleaning', 'District-wide', 'All 16 sample talukas: Nanded; Ardhapur; Mudkhed; Bhokar; Biloli; Degloor; Kandhar; Loha; Naigaon; Hadgaon; Kinwat; Mahur; Dharmabad; Umri; Himayatnagar; Mukhed', 'demo-sanitation@example.invalid', 'Mock email + mock webhook', 'MOCK-WEBHOOK-D003', False, 'Synthetic demo routing entry; not an official government contact or directory.'),
    ('D004', 'Public Health Department', 'Public health facilities, sanitation-related health risks', 'District-wide', 'All 16 sample talukas: Nanded; Ardhapur; Mudkhed; Bhokar; Biloli; Degloor; Kandhar; Loha; Naigaon; Hadgaon; Kinwat; Mahur; Dharmabad; Umri; Himayatnagar; Mukhed', 'demo-health@example.invalid', 'Mock email + mock webhook', 'MOCK-WEBHOOK-D004', False, 'Synthetic demo routing entry; not an official government contact or directory.'),
    ('D005', 'Electricity Distribution Department', 'Streetlights, power supply and electrical hazards', 'District-wide', 'All 16 sample talukas: Nanded; Ardhapur; Mudkhed; Bhokar; Biloli; Degloor; Kandhar; Loha; Naigaon; Hadgaon; Kinwat; Mahur; Dharmabad; Umri; Himayatnagar; Mukhed', 'demo-electricity@example.invalid', 'Mock email + mock webhook', 'MOCK-WEBHOOK-D005', False, 'Synthetic demo routing entry; not an official government contact or directory.'),
    ('D006', 'Revenue Department', 'Land records, certificates and revenue administration', 'District-wide', 'All 16 sample talukas: Nanded; Ardhapur; Mudkhed; Bhokar; Biloli; Degloor; Kandhar; Loha; Naigaon; Hadgaon; Kinwat; Mahur; Dharmabad; Umri; Himayatnagar; Mukhed', 'demo-revenue@example.invalid', 'Mock email + mock webhook', 'MOCK-WEBHOOK-D006', False, 'Synthetic demo routing entry; not an official government contact or directory.'),
    ('D007', 'Rural Development Department', 'Gram panchayat services and rural infrastructure', 'District-wide', 'All 16 sample talukas: Nanded; Ardhapur; Mudkhed; Bhokar; Biloli; Degloor; Kandhar; Loha; Naigaon; Hadgaon; Kinwat; Mahur; Dharmabad; Umri; Himayatnagar; Mukhed', 'demo-rural@example.invalid', 'Mock email + mock webhook', 'MOCK-WEBHOOK-D007', False, 'Synthetic demo routing entry; not an official government contact or directory.'),
    ('D008', 'Municipal Administration', 'Urban civic services, public spaces and municipal assets', 'District-wide', 'All 16 sample talukas: Nanded; Ardhapur; Mudkhed; Bhokar; Biloli; Degloor; Kandhar; Loha; Naigaon; Hadgaon; Kinwat; Mahur; Dharmabad; Umri; Himayatnagar; Mukhed', 'demo-municipal@example.invalid', 'Mock email + mock webhook', 'MOCK-WEBHOOK-D008', False, 'Synthetic demo routing entry; not an official government contact or directory.'),
    ('D009', 'Women and Child Development Department', 'Women and child welfare service access', 'District-wide', 'All 16 sample talukas: Nanded; Ardhapur; Mudkhed; Bhokar; Biloli; Degloor; Kandhar; Loha; Naigaon; Hadgaon; Kinwat; Mahur; Dharmabad; Umri; Himayatnagar; Mukhed', 'demo-wcd@example.invalid', 'Mock email + mock webhook', 'MOCK-WEBHOOK-D009', False, 'Synthetic demo routing entry; not an official government contact or directory.'),
    ('D010', 'Social Justice Department', 'Social welfare scheme access and inclusion', 'District-wide', 'All 16 sample talukas: Nanded; Ardhapur; Mudkhed; Bhokar; Biloli; Degloor; Kandhar; Loha; Naigaon; Hadgaon; Kinwat; Mahur; Dharmabad; Umri; Himayatnagar; Mukhed', 'demo-socialjustice@example.invalid', 'Mock email + mock webhook', 'MOCK-WEBHOOK-D010', False, 'Synthetic demo routing entry; not an official government contact or directory.'),
    ('D011', 'Education Department', 'Government school facilities and education services', 'District-wide', 'All 16 sample talukas: Nanded; Ardhapur; Mudkhed; Bhokar; Biloli; Degloor; Kandhar; Loha; Naigaon; Hadgaon; Kinwat; Mahur; Dharmabad; Umri; Himayatnagar; Mukhed', 'demo-education@example.invalid', 'Mock email + mock webhook', 'MOCK-WEBHOOK-D011', False, 'Synthetic demo routing entry; not an official government contact or directory.'),
    ('D012', 'Transport Department', 'Public transport stops, bus services and road safety', 'District-wide', 'All 16 sample talukas: Nanded; Ardhapur; Mudkhed; Bhokar; Biloli; Degloor; Kandhar; Loha; Naigaon; Hadgaon; Kinwat; Mahur; Dharmabad; Umri; Himayatnagar; Mukhed', 'demo-transport@example.invalid', 'Mock email + mock webhook', 'MOCK-WEBHOOK-D012', False, 'Synthetic demo routing entry; not an official government contact or directory.'),
    ('D013', 'Agriculture Department', 'Agricultural extension services and input-related grievances', 'District-wide', 'All 16 sample talukas: Nanded; Ardhapur; Mudkhed; Bhokar; Biloli; Degloor; Kandhar; Loha; Naigaon; Hadgaon; Kinwat; Mahur; Dharmabad; Umri; Himayatnagar; Mukhed', 'demo-agriculture@example.invalid', 'Mock email + mock webhook', 'MOCK-WEBHOOK-D013', False, 'Synthetic demo routing entry; not an official government contact or directory.'),
    ('D014', 'Animal Husbandry Department', 'Veterinary services and stray/livestock issues', 'District-wide', 'All 16 sample talukas: Nanded; Ardhapur; Mudkhed; Bhokar; Biloli; Degloor; Kandhar; Loha; Naigaon; Hadgaon; Kinwat; Mahur; Dharmabad; Umri; Himayatnagar; Mukhed', 'demo-animal@example.invalid', 'Mock email + mock webhook', 'MOCK-WEBHOOK-D014', False, 'Synthetic demo routing entry; not an official government contact or directory.'),
    ('D015', 'Food and Civil Supplies Department', 'Public distribution system and ration services', 'District-wide', 'All 16 sample talukas: Nanded; Ardhapur; Mudkhed; Bhokar; Biloli; Degloor; Kandhar; Loha; Naigaon; Hadgaon; Kinwat; Mahur; Dharmabad; Umri; Himayatnagar; Mukhed', 'demo-pds@example.invalid', 'Mock email + mock webhook', 'MOCK-WEBHOOK-D015', False, 'Synthetic demo routing entry; not an official government contact or directory.'),
    ('D016', 'Police / Public Safety Liaison', 'Public safety concerns requiring authorised review', 'District-wide', 'All 16 sample talukas: Nanded; Ardhapur; Mudkhed; Bhokar; Biloli; Degloor; Kandhar; Loha; Naigaon; Hadgaon; Kinwat; Mahur; Dharmabad; Umri; Himayatnagar; Mukhed', 'demo-safety@example.invalid', 'Mock email + mock webhook', 'MOCK-WEBHOOK-D016', False, 'Synthetic demo routing entry; not an official government contact or directory.'),
    ('D017', 'District Women Support Cell', 'Confidential women-safety and harassment-related intake', 'District-wide', 'All 16 sample talukas: Nanded; Ardhapur; Mudkhed; Bhokar; Biloli; Degloor; Kandhar; Loha; Naigaon; Hadgaon; Kinwat; Mahur; Dharmabad; Umri; Himayatnagar; Mukhed', 'demo-womensupport@example.invalid', 'Mock email + mock webhook', 'MOCK-WEBHOOK-D017', False, 'Synthetic demo routing entry; not an official government contact or directory.'),
    ('D018', 'District Child Protection Unit', 'Child protection and child-safety referrals', 'District-wide', 'All 16 sample talukas: Nanded; Ardhapur; Mudkhed; Bhokar; Biloli; Degloor; Kandhar; Loha; Naigaon; Hadgaon; Kinwat; Mahur; Dharmabad; Umri; Himayatnagar; Mukhed', 'demo-childprotection@example.invalid', 'Mock email + mock webhook', 'MOCK-WEBHOOK-D018', False, 'Synthetic demo routing entry; not an official government contact or directory.'),
    ('D019', 'Disaster Management Cell', 'Flooding, storm damage and emergency coordination', 'District-wide', 'All 16 sample talukas: Nanded; Ardhapur; Mudkhed; Bhokar; Biloli; Degloor; Kandhar; Loha; Naigaon; Hadgaon; Kinwat; Mahur; Dharmabad; Umri; Himayatnagar; Mukhed', 'demo-disaster@example.invalid', 'Mock email + mock webhook', 'MOCK-WEBHOOK-D019', False, 'Synthetic demo routing entry; not an official government contact or directory.'),
    ('D020', 'District Grievance Coordination Cell', 'Cross-department routing, tracking and escalation', 'District-wide', 'All 16 sample talukas: Nanded; Ardhapur; Mudkhed; Bhokar; Biloli; Degloor; Kandhar; Loha; Naigaon; Hadgaon; Kinwat; Mahur; Dharmabad; Umri; Himayatnagar; Mukhed', 'demo-grievance@example.invalid', 'Mock email + mock webhook', 'MOCK-WEBHOOK-D020', False, 'Synthetic demo routing entry; not an official government contact or directory.'),
]


def upgrade() -> None:
    departments = op.create_table(
        "departments",
        sa.Column("department_id", sa.String(4), primary_key=True),
        sa.Column("department_name", sa.Text, nullable=False),
        sa.Column("service_scope", sa.Text, nullable=False),
        sa.Column("jurisdiction_type", sa.Text, nullable=False),
        sa.Column("jurisdiction_mapping", sa.Text, nullable=False),
        sa.Column("contact_email_demo", sa.Text, nullable=False),
        sa.Column("contact_channel", sa.Text, nullable=False),
        sa.Column("mock_webhook_id", sa.Text, nullable=False),
        sa.Column("is_real_contact", sa.Boolean, nullable=False),
        sa.Column("notes", sa.Text, nullable=False),
    )
    op.bulk_insert(departments, [dict(zip(departments.c.keys(), row, strict=True)) for row in DIRECTORY])
    op.create_foreign_key(
        "fk_complaints_official_department_id", "complaints", "departments",
        ["official_department_id"], ["department_id"], ondelete="RESTRICT",
    )


def downgrade() -> None:
    op.drop_constraint("fk_complaints_official_department_id", "complaints", type_="foreignkey")
    op.drop_table("departments")
