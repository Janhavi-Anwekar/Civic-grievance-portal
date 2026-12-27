"""GrievanceAI category master IDs matched to JanSetu department names and slugs."""

DEPARTMENTS = {
    "D001": ("Public Works Department", "pwd"),
    "D002": ("Water Supply Department", "water-supply"),
    "D003": ("Sanitation Department", "sanitation"),
    "D004": ("Public Health Department", "public-health"),
    "D005": ("Electricity Distribution Department", "electricity"),
    "D006": ("Revenue Department", "revenue"),
    "D007": ("Rural Development Department", "rural-development"),
    "D008": ("Municipal Administration", "municipal-admin"),
    "D010": ("Social Justice Department", "social-justice"),
    "D011": ("Education Department", "education"),
    "D012": ("Transport Department", "transport"),
    "D013": ("Agriculture Department", "agriculture"),
    "D014": ("Animal Husbandry Department", "animal-husbandry"),
    "D015": ("Food and Civil Supplies Department", "food-civil-supplies"),
    "D016": ("Police / Public Safety Liaison", "police-safety"),
    "D017": ("District Women Support Cell", "women-support"),
    "D018": ("District Child Protection Unit", "child-protection"),
    "D019": ("Disaster Management Cell", "disaster-management"),
    "D020": ("District Grievance Coordination Cell", "grievance-coordination"),
}

OFFICIAL_IDS = {slug: code for code, (_, slug) in DEPARTMENTS.items()}
