"""'AI-assisted' tender analysis (rules engine).

The pitch's design is human-in-the-loop: the system PROPOSES products, quantities, a deadline and eligibility notes,
and a person verifies them before any quotation exists. The MVP uses a transparent rules engine (no external AI
service, no cost); the same function could later call an LLM without changing the rest of the workflow."""
import re
from datetime import datetime

DEADLINE_RE = re.compile(
    r"(?i)(?:deadline|due\s*date|closing\s*date|last\s*date|submission\s*date)[^0-9\n]{0,20}"
    r"(\d{4}-\d{2}-\d{2}|\d{1,2}[/-]\d{1,2}[/-]\d{4})"
)
ELIGIBILITY_WORDS = ("eligib", "must", "required", "registered", "ntn", "strn", "experience", "certificate", "warranty", "valid for", "compliance")
SKIP_WORDS = ("deadline", "due date", "closing date", "last date", "submission date", "tender no", "tender number", "reference", "ref no", "ref:", "phone", "email", "page ")
UNIT_WORDS = r"(?:x|×|nos?\.?|units?|pcs\.?|pieces?|sets?|licen[cs]es?)"
BULLET = r"(?:[-*•>]+|\d+[.)])?"
LEADING_QTY_RE = re.compile(rf"^\s*{BULLET}\s*(?P<qty>\d{{1,6}})\s*(?P<unit>{UNIT_WORDS})?\s+(?:of\s+)?(?P<desc>.{{3,}})$", re.IGNORECASE)
TRAILING_QTY_RE = re.compile(rf"^\s*{BULLET}\s*(?P<desc>.{{3,}}?)\s*[-:–,]\s*(?P<qty>\d{{1,6}})\s*(?P<unit>{UNIT_WORDS})?\s*$", re.IGNORECASE)


def _parse_date(text):
    for fmt in ("%Y-%m-%d", "%d/%m/%Y", "%d-%m-%Y"):
        try:
            return datetime.strptime(text, fmt).date()
        except ValueError:
            continue
    return None


def _unit(word):
    word = (word or "").lower().strip(". ")
    if word.startswith("set"):
        return "sets"
    if word.startswith("licen"):
        return "licenses"
    return "pcs"


def analyze_tender_text(text):
    """Returns {"items": [{"description","quantity","unit"}], "deadline": date|None, "eligibility": [str]}."""
    items, eligibility, deadline = [], [], None
    match = DEADLINE_RE.search(text or "")
    if match:
        deadline = _parse_date(match.group(1))
    for raw in (text or "").splitlines():
        line = raw.strip()
        if not line:
            continue
        lowered = line.lower()
        hit = LEADING_QTY_RE.match(line) or TRAILING_QTY_RE.match(line)
        if any(w in lowered for w in ELIGIBILITY_WORDS) and len(line) > 15 and not hit:
            eligibility.append(line.lstrip("-*•> ").strip())
            continue
        if any(w in lowered for w in SKIP_WORDS) or not hit:
            continue
        qty, desc, unit = int(hit.group("qty")), hit.group("desc"), _unit(hit.group("unit"))
        desc = re.sub(r"\s+", " ", desc).strip(" -:,.")
        if qty > 0 and len(desc) >= 3 and not desc.isdigit():
            items.append({"description": desc[:300], "quantity": qty, "unit": unit})
    return {"items": items, "deadline": deadline, "eligibility": eligibility[:10]}
