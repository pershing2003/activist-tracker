"""
db.py — Supabase read/write helpers for activist-tracker
"""
import os
from supabase import create_client, Client
from dotenv import load_dotenv

load_dotenv()

_client: Client | None = None


def get_client() -> Client:
    global _client
    if _client is None:
        url = os.environ["SUPABASE_URL"]
        key = os.environ["SUPABASE_SERVICE_KEY"]  # use service key for pipeline writes
        _client = create_client(url, key)
    return _client


# ── Processed filings (dedup) ──────────────────────────────────────────────

def is_filing_processed(accession_no: str) -> bool:
    db = get_client()
    res = db.table("processed_filings").select("accession_no").eq("accession_no", accession_no).execute()
    return len(res.data) > 0


def mark_filing_processed(accession_no: str):
    db = get_client()
    db.table("processed_filings").upsert({"accession_no": accession_no}).execute()


# ── Activists ──────────────────────────────────────────────────────────────

def upsert_activist(name: str, short_name: str | None = None) -> int:
    """Insert or get activist record. Returns activist id."""
    db = get_client()
    res = db.table("activists").select("id").eq("name", name).execute()
    if res.data:
        return res.data[0]["id"]

    insert_res = db.table("activists").insert({
        "name": name,
        "short_name": short_name or name,
    }).execute()
    return insert_res.data[0]["id"]


# ── Campaigns ──────────────────────────────────────────────────────────────

def find_campaign(activist_name: str, target_ticker: str | None, target_name: str) -> dict | None:
    """Look for an existing campaign matching this activist + target."""
    db = get_client()
    query = db.table("campaigns").select("*").eq("activist_name", activist_name)

    if target_ticker:
        res = query.eq("target_ticker", target_ticker).execute()
        if res.data:
            return res.data[0]

    # Fallback: match by name substring
    res = db.table("campaigns").select("*") \
        .eq("activist_name", activist_name) \
        .ilike("target_name", f"%{target_name[:20]}%") \
        .execute()
    return res.data[0] if res.data else None


def upsert_campaign(data: dict) -> int:
    """Insert a new campaign or update last_filing_date if it already exists. Returns campaign id."""
    db = get_client()
    existing = find_campaign(
        data.get("activist_name", ""),
        data.get("target_ticker"),
        data.get("target_name", ""),
    )

    if existing:
        # Update amendment fields only
        update_data = {
            "last_filing_date": data.get("last_filing_date") or data.get("first_filing_date"),
            "pct_owned": data.get("pct_owned") or existing.get("pct_owned"),
            "shares_owned": data.get("shares_owned") or existing.get("shares_owned"),
            "shares_value_mm": data.get("shares_value_mm") or existing.get("shares_value_mm"),
            "updated_at": "now()",
        }
        db.table("campaigns").update(update_data).eq("id", existing["id"]).execute()
        return existing["id"]

    # New campaign
    insert_res = db.table("campaigns").insert(data).execute()
    return insert_res.data[0]["id"]


def get_all_active_campaigns() -> list[dict]:
    db = get_client()
    res = db.table("campaigns").select("*").eq("status", "Active").execute()
    return res.data


# ── Documents ──────────────────────────────────────────────────────────────

def document_exists(campaign_id: int, edgar_url: str) -> bool:
    db = get_client()
    res = db.table("documents").select("id") \
        .eq("campaign_id", campaign_id) \
        .eq("edgar_url", edgar_url) \
        .execute()
    return len(res.data) > 0


def insert_document(data: dict) -> int:
    db = get_client()
    res = db.table("documents").insert(data).execute()
    return res.data[0]["id"]


# ── Events ──────────────────────────────────────────────────────────────────

def insert_event(campaign_id: int, event_date: str, event_type: str, description: str,
                 source_url: str | None = None):
    db = get_client()
    db.table("events").insert({
        "campaign_id": campaign_id,
        "event_date": event_date,
        "event_type": event_type,
        "description": description,
        "source_url": source_url,
    }).execute()


# ── Price snapshots ────────────────────────────────────────────────────────

def upsert_price_snapshot(campaign_id: int, snapshot_date: str,
                          price_usd: float, pct_change: float | None):
    db = get_client()
    db.table("price_snapshots").upsert({
        "campaign_id": campaign_id,
        "snapshot_date": snapshot_date,
        "price_usd": price_usd,
        "pct_change_since_start": pct_change,
    }).execute()
