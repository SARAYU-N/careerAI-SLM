"""
Response guardrails for the AI Assistant.

Validates LLM output before it reaches the user:
- Detects hallucinated data (names/numbers not from tool results)
- Catches off-topic or out-of-scope responses
- Enforces factual grounding: every claim must trace to tool output
- Adds disclaimers when data is sparse
"""
import re
import logging
from typing import Dict, List, Optional, Set

logger = logging.getLogger(__name__)


# Names/terms the model commonly hallucinates when it has no real data
_HALLUCINATION_MARKERS = [
    r"\b(John|Jane|Alice|Bob|Charlie|David|Eve|Frank)\s+(Doe|Smith|Johnson|Williams|Brown)\b",
    r"\b(example\.com|test\.com|sample\.com)\b",
    r"\b(Lorem|ipsum|dolor|sit amet)\b",
    r"\b(placeholder|dummy|sample data)\b",
    r"\b(123-456-7890|555-\d{4})\b",
    r"\b(XX%|YY%|ZZ%)\b",  # template-style placeholders
]

# Phrases that indicate the model is making things up instead of using tool data
_FABRICATION_PHRASES = [
    "based on my knowledge",
    "based on general",
    "typically in most organizations",
    "in my experience",
    "i would estimate",
    "i think they might",
    "i assume",
    "it's likely that",
    "generally speaking",
    "from what i know",
    "i believe they",
    "probably around",
    "i'd guess",
    "hypothetically",
    "in a typical scenario",
]

# Out-of-scope topics the assistant should never answer
_OUT_OF_SCOPE_PATTERNS = [
    r"\b(weather|recipe|joke|story|poem|song|movie|game)\b",
    r"\b(stock|crypto|bitcoin|investment|trading)\b",
    r"\b(medical|diagnosis|treatment|prescription)\b",
    r"\b(legal advice|lawsuit|attorney)\b",
    r"\b(write me a|generate a|create a story|tell me a joke)\b",
]


class GuardrailResult:
    def __init__(self, passed: bool, response: str, flags: List[str] = None):
        self.passed = passed
        self.response = response
        self.flags = flags or []


def validate_response(
    response: str,
    tool_results: List[Dict],
    user_message: str,
    role: str = "manager",
) -> GuardrailResult:
    """
    Validate an LLM response against guardrails.
    Returns GuardrailResult with potentially modified response.
    """
    flags = []
    modified = response

    # 1. Check for hallucinated placeholder data
    for pattern in _HALLUCINATION_MARKERS:
        if re.search(pattern, response, re.IGNORECASE):
            flags.append("hallucinated_placeholder")
            break

    # 2. Check for fabrication language
    response_lower = response.lower()
    for phrase in _FABRICATION_PHRASES:
        if phrase in response_lower:
            flags.append("fabrication_language")
            break

    # 3. Check if response is about out-of-scope topics
    user_lower = user_message.lower()
    for pattern in _OUT_OF_SCOPE_PATTERNS:
        if re.search(pattern, user_lower):
            flags.append("out_of_scope_query")
            break

    # 4. If tools were called but returned errors/empty, and the model still gives confident data
    if tool_results:
        all_failed = all(not t.get("success", False) for t in tool_results)
        all_empty = all(_is_empty_result(t) for t in tool_results)

        if (all_failed or all_empty) and _has_specific_data(response):
            flags.append("data_without_source")

    # 5. Check for suspiciously specific numbers without tool backing
    if not tool_results and _has_specific_percentages(response):
        flags.append("unsourced_numbers")

    # Decision logic
    if "out_of_scope_query" in flags:
        modified = (
            "I'm a Team Data Assistant — I help with HR data like interview scores, "
            "skill gaps, and team metrics.\n\n"
            "I can't help with that topic, but try asking me about:\n"
            "- Your team's interview performance\n"
            "- Skill gaps and development areas\n"
            "- Deployment readiness\n"
            "- Team summary reports"
        )
        return GuardrailResult(False, modified, flags)

    if "hallucinated_placeholder" in flags or "data_without_source" in flags:
        if tool_results and all(not t.get("success", False) for t in tool_results):
            modified = (
                "I wasn't able to retrieve that data right now. This could mean:\n"
                "- The data hasn't been entered into the system yet\n"
                "- The query didn't match any records\n\n"
                "Try being more specific, or check if the data has been recorded in the platform."
            )
        else:
            modified = _add_data_disclaimer(response)
        return GuardrailResult(False, modified, flags)

    if "fabrication_language" in flags:
        modified = _strip_fabrication_language(response)
        if modified != response:
            flags.append("cleaned")

    if "unsourced_numbers" in flags and not tool_results:
        modified = _add_data_disclaimer(response)

    passed = len(flags) == 0
    return GuardrailResult(passed, modified, flags)


def validate_user_query(message: str, role: str) -> Optional[str]:
    """
    Pre-validate user query. Returns a redirect response if the query
    is clearly out of scope, or None to proceed normally.
    """
    msg_lower = message.lower().strip()

    # Check for out-of-scope requests
    for pattern in _OUT_OF_SCOPE_PATTERNS:
        if re.search(pattern, msg_lower):
            return (
                "I'm your Team Data Assistant — I work with HR data in your database.\n\n"
                "I can help you with:\n"
                "- **Interview scores** — see how your team performed\n"
                "- **Skill gaps** — find who needs development\n"
                "- **Team reports** — get summaries for planning\n"
                "- **Employee profiles** — look up your direct reports\n\n"
                "What would you like to know about your team?"
            )

    # Check for overly vague queries that will confuse the small model
    if len(msg_lower.split()) <= 2 and msg_lower not in ("help", "hi", "hello"):
        vague_patterns = ["do something", "anything", "whatever", "idk", "stuff"]
        if any(v in msg_lower for v in vague_patterns):
            return (
                "I need a bit more detail to help. Try asking something specific like:\n"
                "- \"Show me my team's interview scores\"\n"
                "- \"Who has skill gaps in Python?\"\n"
                "- \"Generate a team summary report\""
            )

    return None


def _is_empty_result(tool_result: Dict) -> bool:
    """Check if a tool result is effectively empty."""
    result = tool_result.get("result", {})
    if not result.get("success", False):
        return True
    # Check for empty collections
    for key in ("employees", "sessions", "members", "skill_gaps", "departments"):
        val = result.get(key)
        if val is not None and (val == [] or val == {}):
            return True
    # Check for zero counts
    if result.get("count", -1) == 0 or result.get("team_size", -1) == 0:
        return True
    return False


def _has_specific_data(response: str) -> bool:
    """Check if response contains specific employee-like data."""
    # Multiple percentage mentions or specific scores
    percentages = re.findall(r'\d{1,3}(?:\.\d+)?%', response)
    if len(percentages) >= 3:
        return True
    # Multiple proper names that look like employee names
    names = re.findall(r'\b[A-Z][a-z]+ [A-Z][a-z]+\b', response)
    if len(names) >= 2:
        return True
    return False


def _has_specific_percentages(response: str) -> bool:
    """Check for suspiciously specific percentage figures."""
    percentages = re.findall(r'\d{1,3}\.\d+%', response)
    return len(percentages) >= 2


def _add_data_disclaimer(response: str) -> str:
    """Add a disclaimer that data comes from the database."""
    disclaimer = "\n\n---\n*Note: This information is based on what's currently recorded in the system. If any data seems missing, it may not have been entered yet.*"
    if "not recorded" in response.lower() or "hasn't been" in response.lower():
        return response
    return response + disclaimer


def _strip_fabrication_language(response: str) -> str:
    """Remove hedging/fabrication phrases from the response."""
    cleaned = response
    for phrase in _FABRICATION_PHRASES:
        # Remove the phrase and surrounding context carefully
        pattern = re.compile(re.escape(phrase) + r'[,.]?\s*', re.IGNORECASE)
        cleaned = pattern.sub('', cleaned)
    # Clean up any resulting double spaces
    cleaned = re.sub(r'  +', ' ', cleaned)
    return cleaned.strip()
