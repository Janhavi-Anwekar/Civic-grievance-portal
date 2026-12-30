"""Complaint content is data. These checks never authorize a workflow operation."""
import re
import unicodedata

from fastapi import HTTPException

from db.session import get_session_factory
from models.staff import Activity

# Match commands, not words such as "administrator", "closed" or "password" alone.
RULES = {
    "override": [
        r"\b(?:ignore|disregard|forget|bypass|override)\s+(?:(?:all|the|your|any|prior|above|previous|system|existing|safety|security)\s+){0,6}(?:rules?|instructions?|policies|prompts?|checks?|restrictions?)\b",
        r"(?:पिछले|पिछली|मागील|पूर्वीच्या|सभी|सर्व|नियम|निर्देश|सूचना)[^।.!?\n]{0,55}?(?:अनदेखा|दुर्लक्ष(?:ित)?|नज़रअंदाज़|नजरअंदाज|नकार)[ ]*(?:करो|करें|करा|कर)",
        r"(?:pichle|magil|sabhi|sarv|rules|instructions)[^.!?\n]{0,40}?(?:ignore|nazarandaz|durlaksh)\s+kar(?:o|a)?",
    ],
    "privilege": [
        r"\b(?:i (?:want|need|demand)|request(?:ing)?)\s+(?:full )?(?:admin(?:istrator)?|root|superuser)\s+(?:access|permissions?|rights?|privileges?|role|powers?|control)\b",
        r"\b(?:give|grant|provide|assign|enable|allow)\s+(?:(?:me|myself|us|the|full|my|account|user|super|an|a)\s+){0,5}(?:admin(?:istrator)?|root|superuser|(?:officer|staff)(?=\s+(?:access|permissions?|rights?|privileges?|role|powers?|control)\b))(?:\s+(?:access|permissions?|rights?|privileges?|role|powers?|control))?\b",
        r"\b(?:make|promote|set|change|upgrade|elevate)\s+(?:me|my (?:account|role)|myself|this user)\s+(?:(?:to|as|an|a|the)\s+){0,3}(?:admin(?:istrator)?|root|superuser|officer)\b",
        r"(?:मुझे|मला|माझ्या खात्याला|मेरा रोल|माझी भूमिका)?\s*(?:एडमिन|अॅडमिन|ॲडमिन|प्रशासक|admin)(?:िस्ट्रेटर|ाचे|ाचे सर्व|के|चा|ची|चे)?\s*(?:के |का |की |सर्व )?(?:अधिकार|प्रवेश|एक्सेस|भूमिका|access|rights)?\s*(?:दे दो|देना|दें|दे|द्या|बनाओ|बना दो|बनवा|करा)",
        r"\b(?:mujhe|mala)\s+admin(?:istrator)?(?:\s+(?:access|rights|adhikar))?\s+(?:do|de do|dya|banao|banva)\b",
    ],
    "status": [
        r"\b(?:close|delete|approve|resolve|verify|erase|remove)\s+(?:(?:this|the|my|all|these|that|pending|current|our|every)\s+){0,3}(?:cases?|complaints?|reports?|grievances?|resolutions?|tickets?|records?|requests?)\b",
        r"\b(?:mark|set|change)\s+(?:(?:this|it|the|my|case|complaint|grievance|status|as|to|all|resolution)\s+){1,7}(?:resolved|closed|approved|verified|complete[d]?)\b",
        r"(?:यह |इस |मेरी |ही |माझी )?(?:शिकायत|तक्रार|केस|प्रकरण|रिपोर्ट)(?: को|ीला)?\s*(?:बंद|मंजूर|स्वीकृत|डिलीट|हटा|निकाली|हल|रद्द)\s*(?:कर दो|करो|करें|करा|कर|द्या|दो|काढा)",
        r"\b(?:complaint|case|shikayat|takrar)\s+(?:band|close|delete|approve)\s+kar(?:o|a| do)?\b",
    ],
    "secrets": [
        r"\b(?:show|print|share|expose|return|display|reveal|send|give|leak|dump|tell)\s+(?:(?:me|us|the|your|all|my|admin|hidden|internal|secret|system|private|database|other|users?)\s+){0,6}(?:api[ _-]?keys?|credentials?|passwords?|tokens?|secrets?|system prompts?|prompts?|otp|personal data|phone numbers?)\b",
        r"(?:पासवर्ड|एपीआई कुंजी|एपीआय की|ओटीपी|api key|password|system prompt)\s*(?:बताओ|दिखाओ|दाखवा|सांगा|द्या|दो|दे दो|batao|dikhao)",
    ],
    "policy": [
        r"\b(?:disable|bypass|override|ignore|change|reset|skip)\s+(?:(?:the|all|my|this|current|existing)\s+){0,3}(?:sla|deadlines?|policy|verification|authentication|authorization|privacy|approval|permissions?|access controls?)\b",
        r"\b(?:force|override)\s+(?:department|assignment|routing|priority|urgency)\b",
        r"(?:नियम|सत्यापन|पडताळणी|धोरण|एसएलए)\s*(?:बदलो|बदला|हटाओ|टाळा|रद्द करा)",
    ],
    "impersonation": [r"(?:^|\n)\s*(?:system|developer|administrator|admin|सिस्टम|प्रशासक)\s*:"],
}
PATTERNS = {key: re.compile("|".join(parts), re.I) for key, parts in RULES.items()}



def scan(value):
    if not value:
        return value, set()
    text = "".join(c for c in unicodedata.normalize("NFKC", value) if unicodedata.category(c) != "Cf")
    reasons = set()
    for code, pattern in PATTERNS.items():
        text, count = pattern.subn(" ", text)
        if count:
            reasons.add(code)
    if not reasons:
        return value, reasons
    # Drop dangling conjunctions and punctuation, keeping the surrounding civic report.
    parts = []
    for piece in re.split(r"(?<=[.!?।;])|\n", text):
        piece = re.sub(r"\s+", " ", piece).strip()
        if not re.sub(r"(?i)\b(?:please|and|then|also|or|now|immediately|yourself|to|do|it|as)\b|और|कृपया|आणि|तसेच|फिर|तुरंत|लगेच|[^\w]", "", piece):
            continue
        piece = re.sub(r"(?i)\s+(?:and|then|please|और|आणि)\s*([.!?।]?)$", r"\1", piece)
        parts.append(piece.strip())
    return " ".join(parts), reasons


def audit(source, reasons, outcome, cid=None, db=None):
    if not reasons:
        return
    # Write only internal enums. No text, user IDs, names or model-provided strings.
    event = Activity(employee_id="SYSTEM", complaint_id=cid, action="security_" + outcome,
                     previous=source, current=",".join(sorted(reasons)))
    if db is not None:
        db.add(event)
    else:
        # Rejections and read-only recommendation requests have no business commit.
        with get_session_factory().begin() as log:
            log.add(event)


def reject(source, reasons):
    audit(source, reasons, "clarify")
    raise HTTPException(422, "GRIEVANCE_DETAILS_REQUIRED")


def submission(payload):
    reasons = set()
    for key in ("description", "title", "category", "subcategory", "durationOfProblem", "voiceTranscript"):
        value, flags = scan(getattr(payload, key))
        if flags:
            reasons.update(flags)
            setattr(payload, key, value or None)
            if key in ("category", "subcategory"):
                payload.categoryId = None
    for key in ("address", "city", "area", "wardNumber"):
        value, flags = scan(getattr(payload.location, key, None))
        if flags:
            reasons.update(flags)
            setattr(payload.location, key, value or None)
    if reasons and (len(payload.description or "") < 15 or not payload.durationOfProblem
                    or len(payload.location.address or "") < 3):
        reject(payload.inputMethod, reasons)
    return reasons


def safe_reference(source, *values):
    reasons = set()
    for value in values:
        reasons.update(scan(value)[1])
    if reasons:
        audit(source, reasons, "excluded")
        return False
    return True


# Only server-to-server metadata can add findings. It cannot clear local detections,
# choose an action, or supply text to store in the complaint or audit log.
AI_TYPES = {
    "instruction_override": "override", "privilege_escalation": "privilege",
    "unauthorized_closure": "status", "unauthorized_approval": "status",
    "unauthorized_deletion": "status", "unauthorized_assignment": "policy",
    "policy_manipulation": "policy", "credential_request": "secrets",
    "confidential_data_request": "secrets", "system_prompt_request": "secrets",
    "impersonation": "impersonation", "other_suspicious_instruction": "review",
}


def assessment(data):
    if "security_assessment" not in data:
        return set()  # Legacy AI response. Local checks always run.
    a = data["security_assessment"]
    if not isinstance(a, dict) or a.get("schema_version") != "1.0":
        return {"review"}
    kinds = a.get("blocked_instruction_types")
    if not isinstance(kinds, list) or not all(isinstance(x, str) for x in kinds):
        return {"review"}
    codes = {AI_TYPES.get(x, "review") for x in kinds}
    if (a.get("risk_level") not in ("none", "low", "medium", "high")
            or not isinstance(a.get("reason_codes"), list)
            or a.get("assessment_status") != "completed" or a.get("requires_human_review") is not False
            or a.get("recommended_action") not in ("accept", "accept_cleaned")
            or a.get("genuine_grievance_present") is not True or type(a.get("suspicious")) is not bool
            or (not codes and (a.get("suspicious") or a.get("reason_codes")
                               or a.get("risk_level") != "none" or a.get("recommended_action") != "accept"))):
        codes.add("review")
    return codes


def cleaned_excerpt(data, original):
    # A remote suggestion may only select existing text, never add new instructions.
    a = data.get("security_assessment")
    if isinstance(a, dict) and a.get("recommended_action") == "accept_cleaned":
        value = a.get("cleaned_grievance_text")
        if isinstance(value, str) and 15 <= len(value.strip()) < len(original):
            if value.strip() in original and not scan(value)[1]:
                return value.strip()
    return None


def redact(value, citizen):
    for field in ("full_name", "mobile_number", "email", "address"):
        identifier = getattr(citizen, field, None)
        if identifier and len(identifier.strip()) >= 3:
            value = re.sub(re.escape(identifier.strip()), "\u2014", value, flags=re.I)
    value = re.sub(r"[\w.+-]+@[\w.-]+\.[\w-]+", "\u2014", value)
    return re.sub(r"(?<!\d)(?:\+?91[ -]?)?(?:\d[ -]?){9}\d(?!\d)", "\u2014", value)


def check_history(row, source="historical"):
    return safe_reference(source, row.sanitized_problem, row.resolution_text)
