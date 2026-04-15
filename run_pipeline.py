"""
run_pipeline.py — main weekly pipeline for activist-tracker
Fetches new SC 13D filings from EDGAR, extracts campaign data with Claude,
pulls documents, and stores everything in Supabase.

Run manually:   python run_pipeline.py
GitHub Actions: runs automatically every Sunday at midnight UTC
"""
import sys
import time
import logging
from datetime import date, datetime
from io import StringIO

import pdfplumber

from pipeline.edgar_client import (
    fetch_recent_13d_filings,
    fetch_filing_documents,
    fetch_text_document,
    fetch_pdf_bytes,
)
from pipeline.ai_processor import (
    extract_campaign_data,
    summarize_document,
    classify_document_type,
)
from pipeline.stock_data import get_current_price, get_pct_change
from pipeline import db

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(message)s",
    handlers=[logging.StreamHandler(sys.stdout)],
)
log = logging.getLogger(__name__)

# How many days back to look for filings (8 = past week with buffer)
DAYS_BACK = 8

# Max documents to process per filing (skip huge batches of exhibits)
MAX_DOCS_PER_FILING = 5


def pdf_to_text(pdf_bytes: bytes) -> str:
    """Extract text from a PDF using pdfplumber."""
    try:
        with pdfplumber.open(StringIO(pdf_bytes)) as pdf:
            pages = []
            for page in pdf.pages[:20]:  # max 20 pages
                text = page.extract_text()
                if text:
                    pages.append(text)
            return "\n\n".join(pages)
    except Exception:
        return ""


def process_filing(filing: dict) -> bool:
    """
    Process a single 13D filing end-to-end.
    Returns True if a new campaign was created/updated.
    """
    accession_no = filing["accession_no"]
    form_type = filing["form_type"]
    filed_date = filing["filed_date"]
    entity_name = filing["entity_name"]  # this is the TARGET company name from EDGAR index

    log.info(f"Processing {form_type} | {accession_no} | target: {entity_name} | filed: {filed_date}")

    if db.is_filing_processed(accession_no):
        log.info(f"  → already processed, skipping")
        return False

    # ── Step 1: Fetch the main 13D document text ──────────────────────────
    # Build the filing index URL — we need the CIK to do this
    # EDGAR full-text search gives us the accession but not CIK directly
    # We'll use the EDGAR submissions endpoint to find it
    acc_formatted = f"{accession_no[:10]}-{accession_no[10:12]}-{accession_no[12:]}"

    # Fetch the main document text from the EDGAR viewer
    main_doc_url = f"https://www.sec.gov/Archives/edgar/data/{accession_no[:10].lstrip('0')}/{accession_no}/{accession_no}.txt"
    text = fetch_text_document(main_doc_url)

    if not text or len(text) < 500:
        # Try alternate URL format
        cik = accession_no[:10].lstrip("0")
        main_doc_url = f"https://www.sec.gov/cgi-bin/browse-edgar?action=getcompany&CIK={cik}&type=SC+13D&dateb=&owner=include&count=1"
        text = fetch_text_document(
            f"https://www.sec.gov/Archives/edgar/data/{cik}/{accession_no}/{accession_no}-index.htm"
        )

    if not text or len(text) < 200:
        log.warning(f"  → could not fetch filing text, skipping")
        db.mark_filing_processed(accession_no)
        return False

    # ── Step 2: Extract campaign data with Claude ─────────────────────────
    log.info(f"  → extracting campaign data with Claude...")
    campaign_data = extract_campaign_data(text)

    if not campaign_data.get("activist_name") or not campaign_data.get("target_name"):
        log.warning(f"  → Claude could not extract key fields, skipping")
        db.mark_filing_processed(accession_no)
        return False

    activist_name = campaign_data["activist_name"]
    target_name = campaign_data.get("target_name") or entity_name
    target_ticker = campaign_data.get("target_ticker")

    log.info(f"  → activist: {activist_name} | target: {target_name} ({target_ticker})")

    # ── Step 3: Upsert activist + campaign ────────────────────────────────
    activist_id = db.upsert_activist(
        name=activist_name,
        short_name=campaign_data.get("activist_short_name"),
    )

    is_amendment = "A" in form_type
    campaign_record = {
        "activist_id": activist_id,
        "activist_name": activist_name,
        "target_name": target_name,
        "target_ticker": target_ticker,
        "target_sector": campaign_data.get("sector"),
        "target_cik": campaign_data.get("target_cik"),
        "shares_owned": campaign_data.get("shares_owned"),
        "pct_owned": campaign_data.get("pct_owned"),
        "shares_value_mm": campaign_data.get("shares_value_mm"),
        "demands": campaign_data.get("demands"),
        "ai_summary": campaign_data.get("ai_summary"),
        "edgar_accession": acc_formatted,
        "first_filing_date": filed_date if not is_amendment else None,
        "last_filing_date": filed_date,
    }
    # Remove None first_filing_date for amendments
    if not campaign_record["first_filing_date"]:
        del campaign_record["first_filing_date"]

    campaign_id = db.upsert_campaign(campaign_record)
    log.info(f"  → campaign id: {campaign_id}")

    # ── Step 4: Log timeline event ─────────────────────────────────────────
    event_type = "Amendment" if is_amendment else "Filing"
    event_desc = (
        f"{form_type} filed: {activist_name} owns {campaign_data.get('pct_owned', '?')}% "
        f"of {target_name}"
    )
    db.insert_event(
        campaign_id=campaign_id,
        event_date=filed_date,
        event_type=event_type,
        description=event_desc,
        source_url=f"https://www.sec.gov/cgi-bin/browse-edgar?action=getcompany&CIK={accession_no[:10].lstrip('0')}&type=SC+13D",
    )

    # ── Step 5: Fetch and process exhibits/documents ───────────────────────
    cik = accession_no[:10].lstrip("0")
    docs = fetch_filing_documents(accession_no, cik)
    log.info(f"  → found {len(docs)} documents in filing")

    campaign_context = f"{activist_name} campaign targeting {target_name}. Demands: {campaign_data.get('demands', 'unknown')}"
    docs_processed = 0

    for doc in docs:
        if docs_processed >= MAX_DOCS_PER_FILING:
            break

        url = doc["url"]
        if db.document_exists(campaign_id, url):
            continue

        doc_type = classify_document_type(doc.get("description", ""), doc.get("filename", ""))

        # Determine if worth summarizing (skip cover pages, signature pages, etc.)
        desc_lower = (doc.get("description", "")).lower()
        if any(skip in desc_lower for skip in ["cover", "signature", "power of attorney"]):
            continue

        # Fetch content
        ai_summary = None
        if doc.get("is_pdf"):
            pdf_bytes = fetch_pdf_bytes(url)
            if pdf_bytes:
                pdf_text = pdf_to_text(pdf_bytes)
                if len(pdf_text) > 200:
                    log.info(f"    → summarizing PDF: {doc.get('filename')}")
                    ai_summary = summarize_document(pdf_text, doc_type, campaign_context)
        else:
            doc_text = fetch_text_document(url)
            if doc_text and len(doc_text) > 500:
                log.info(f"    → summarizing doc: {doc.get('filename')}")
                ai_summary = summarize_document(doc_text[:10000], doc_type, campaign_context)

        db.insert_document({
            "campaign_id": campaign_id,
            "filing_date": filed_date,
            "doc_type": doc_type,
            "title": doc.get("description") or doc.get("filename"),
            "edgar_url": url,
            "accession_no": acc_formatted,
            "ai_summary": ai_summary,
        })
        docs_processed += 1
        time.sleep(0.3)

    # ── Step 6: Stock price snapshot ───────────────────────────────────────
    if target_ticker:
        try:
            current_price = get_current_price(target_ticker)
            if current_price:
                pct_chg = None
                first_date = campaign_record.get("first_filing_date")
                if first_date:
                    from datetime import date as date_cls
                    pct_chg = get_pct_change(target_ticker, date_cls.fromisoformat(first_date))
                db.upsert_price_snapshot(
                    campaign_id=campaign_id,
                    snapshot_date=date.today().isoformat(),
                    price_usd=current_price,
                    pct_change=pct_chg,
                )
                log.info(f"  → stock snapshot: ${current_price:.2f} ({pct_chg:+.1f}%)" if pct_chg else f"  → stock: ${current_price:.2f}")
        except Exception as e:
            log.warning(f"  → stock price error: {e}")

    db.mark_filing_processed(accession_no)
    return True


def update_all_stock_prices():
    """Refresh stock price snapshots for all active campaigns."""
    log.info("Updating stock prices for all active campaigns...")
    campaigns = db.get_all_active_campaigns()
    today = date.today().isoformat()

    for camp in campaigns:
        ticker = camp.get("target_ticker")
        if not ticker:
            continue
        try:
            price = get_current_price(ticker)
            if price:
                pct_chg = None
                first_date = camp.get("first_filing_date")
                if first_date:
                    from datetime import date as date_cls
                    pct_chg = get_pct_change(ticker, date_cls.fromisoformat(first_date))
                db.upsert_price_snapshot(camp["id"], today, price, pct_chg)
                log.info(f"  {ticker}: ${price:.2f}")
        except Exception as e:
            log.warning(f"  {ticker}: error - {e}")
        time.sleep(0.5)


def main():
    log.info("=" * 60)
    log.info(f"Activist Tracker pipeline — {datetime.now().isoformat()}")
    log.info(f"Fetching SC 13D filings from past {DAYS_BACK} days...")
    log.info("=" * 60)

    filings = fetch_recent_13d_filings(days_back=DAYS_BACK)
    log.info(f"Found {len(filings)} filings to process")

    new_campaigns = 0
    for i, filing in enumerate(filings, 1):
        log.info(f"\n[{i}/{len(filings)}]")
        try:
            created = process_filing(filing)
            if created:
                new_campaigns += 1
        except Exception as e:
            log.error(f"Error processing {filing.get('accession_no')}: {e}", exc_info=True)
        time.sleep(1)  # be polite to SEC servers

    log.info(f"\nNew/updated campaigns: {new_campaigns}")

    # Also refresh stock prices for all existing active campaigns
    update_all_stock_prices()

    log.info("\nPipeline complete.")


if __name__ == "__main__":
    main()
