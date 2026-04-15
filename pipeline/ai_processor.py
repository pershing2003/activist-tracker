"""
ai_processor.py — use Claude to extract campaign data from 13D filings and summarize documents
"""
import anthropic
import json
import re

client = anthropic.Anthropic()

SYSTEM_PROMPT = """You are an expert in activist investing and SEC filings.
You extract structured data from Schedule 13D filings and summarize activist investor documents.
Always respond with valid JSON only — no markdown fences, no explanation."""


def extract_campaign_data(filing_text: str) -> dict:
    """
    Parse a raw SC 13D filing and extract key campaign fields.
    Returns a dict with activist_name, target_name, target_ticker, pct_owned, shares_owned,
    shares_value_mm, demands, and a brief ai_summary.
    """
    # Truncate to first 15,000 chars — the key data is always at the top of a 13D
    text_snippet = filing_text[:15000]

    prompt = f"""Extract the following fields from this Schedule 13D filing.
Return ONLY a JSON object with these exact keys:

{{
  "activist_name": "full legal name of the filer/activist investor",
  "activist_short_name": "common short name (e.g. Elliott, Starboard, ValueAct)",
  "target_name": "full name of the company being targeted",
  "target_ticker": "stock ticker symbol or null if not found",
  "target_cik": "SEC CIK of the issuer/target company or null",
  "pct_owned": numeric percentage owned (e.g. 8.5 for 8.5%) or null,
  "shares_owned": integer number of shares or null,
  "shares_value_mm": numeric value of shares in millions USD or null,
  "demands": "1-3 sentence summary of what the activist wants (board seats, sale, spin-off, buybacks, etc.)",
  "ai_summary": "2-3 sentence plain English summary of this campaign for a general investor audience",
  "sector": "sector of target company (e.g. Technology, Healthcare, Consumer, Energy, Financial, Industrial, Real Estate)"
}}

Filing text:
{text_snippet}"""

    resp = client.messages.create(
        model="claude-haiku-4-5-20251001",
        max_tokens=1024,
        system=[{
            "type": "text",
            "text": SYSTEM_PROMPT,
            "cache_control": {"type": "ephemeral"},
        }],
        messages=[{"role": "user", "content": prompt}],
    )

    raw = resp.content[0].text.strip()
    # Strip any accidental markdown fences
    raw = re.sub(r"^```(?:json)?\s*", "", raw)
    raw = re.sub(r"\s*```$", "", raw)

    try:
        return json.loads(raw)
    except json.JSONDecodeError:
        return {}


def summarize_document(doc_text: str, doc_type: str, campaign_context: str) -> str:
    """
    Summarize a document (presentation, letter, exhibit) in the context of the campaign.
    Returns a plain-text summary (2-4 sentences).
    """
    text_snippet = doc_text[:12000]

    prompt = f"""Campaign context: {campaign_context}

Document type: {doc_type}

Summarize this document in 2-4 sentences for an investor audience.
Focus on: what the activist is arguing, what changes they're demanding, and any key data points.
Return plain text only — no JSON, no bullet points.

Document text:
{text_snippet}"""

    resp = client.messages.create(
        model="claude-haiku-4-5-20251001",
        max_tokens=512,
        system=[{
            "type": "text",
            "text": "You are an expert analyst of activist investor campaigns. Be concise and factual.",
            "cache_control": {"type": "ephemeral"},
        }],
        messages=[{"role": "user", "content": prompt}],
    )
    return resp.content[0].text.strip()


def classify_document_type(description: str, filename: str) -> str:
    """Classify a filing document into a human-readable type."""
    desc_lower = (description or "").lower()
    file_lower = (filename or "").lower()

    if "presentation" in desc_lower or "slide" in desc_lower:
        return "Presentation"
    if "letter" in desc_lower:
        return "Letter"
    if "press release" in desc_lower or "pressrelease" in file_lower:
        return "Press Release"
    if "exhibit 99" in desc_lower or "ex-99" in file_lower:
        return "Exhibit"
    if "13d" in desc_lower or "sc 13d" in desc_lower:
        return "13D"
    if "amendment" in desc_lower or "13d/a" in desc_lower:
        return "13D/A"
    return "Other"
