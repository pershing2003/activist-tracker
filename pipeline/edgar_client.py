"""
edgar_client.py — fetch SC 13D filings from SEC EDGAR
"""
import requests
import time
from datetime import date, timedelta
from typing import Optional

HEADERS = {"User-Agent": "activist-tracker walker@ciridae.com"}  # SEC requires this


def fetch_recent_13d_filings(days_back: int = 8) -> list[dict]:
    """
    Pull all SC 13D and SC 13D/A filings from the past `days_back` days.
    Returns a list of filing metadata dicts.
    """
    start_date = (date.today() - timedelta(days=days_back)).isoformat()
    end_date = date.today().isoformat()

    url = "https://efts.sec.gov/LATEST/search-index"
    params = {
        "q": "",
        "forms": "SC 13D,SC 13D/A",
        "dateRange": "custom",
        "startdt": start_date,
        "enddt": end_date,
        "_source": "file_date,period_of_report,entity_name,file_num,accession_no,form_type",
        "from": 0,
        "size": 100,
    }

    filings = []
    while True:
        resp = requests.get(url, params=params, headers=HEADERS, timeout=30)
        resp.raise_for_status()
        data = resp.json()

        hits = data.get("hits", {}).get("hits", [])
        if not hits:
            break

        for hit in hits:
            src = hit.get("_source", {})
            filings.append({
                "accession_no": src.get("accession_no", "").replace("-", ""),
                "accession_formatted": src.get("accession_no", ""),
                "form_type": src.get("form_type", ""),
                "filed_date": src.get("file_date", ""),
                "entity_name": src.get("entity_name", ""),
            })

        params["from"] += len(hits)
        if params["from"] >= data.get("hits", {}).get("total", {}).get("value", 0):
            break

        time.sleep(0.2)  # be polite to SEC servers

    return filings


def fetch_filing_index(accession_no: str) -> Optional[dict]:
    """
    Get the filing index page for a given accession number.
    Returns dict with list of documents in the filing.
    """
    # Convert accession: 0001234567-25-000001 → 0001234567/000002500000001
    acc = accession_no.replace("-", "")
    cik_part = acc[:10].lstrip("0")
    url = f"https://www.sec.gov/cgi-bin/browse-edgar?action=getcompany&filenum=&State=0&SIC=&dateb=&owner=include&count=40&search_text=&action=getcompany"

    # Use the submissions API instead — more reliable
    index_url = f"https://www.sec.gov/Archives/edgar/data/{cik_part}/{acc}/{acc}-index.json"
    try:
        resp = requests.get(index_url, headers=HEADERS, timeout=30)
        if resp.status_code == 404:
            return None
        resp.raise_for_status()
        return resp.json()
    except Exception:
        return None


def fetch_filing_documents(accession_no_raw: str, cik: str) -> list[dict]:
    """
    Given an accession number and CIK, return all documents in the filing.
    Each doc has: filename, type, description, url
    """
    acc = accession_no_raw.replace("-", "")
    cik_padded = cik.zfill(10)

    index_url = f"https://www.sec.gov/Archives/edgar/data/{cik}/{acc}/{acc}-index.json"
    try:
        resp = requests.get(index_url, headers=HEADERS, timeout=30)
        resp.raise_for_status()
        data = resp.json()
    except Exception:
        return []

    docs = []
    for item in data.get("documents", []):
        filename = item.get("name", "")
        doc_url = f"https://www.sec.gov/Archives/edgar/data/{cik}/{acc}/{filename}"
        docs.append({
            "filename": filename,
            "type": item.get("type", ""),
            "description": item.get("description", ""),
            "url": doc_url,
            "is_pdf": filename.lower().endswith(".pdf"),
        })
    return docs


def fetch_text_document(url: str) -> Optional[str]:
    """Download and return the text content of an EDGAR document."""
    try:
        resp = requests.get(url, headers=HEADERS, timeout=60)
        resp.raise_for_status()
        return resp.text
    except Exception:
        return None


def fetch_pdf_bytes(url: str) -> Optional[bytes]:
    """Download a PDF from EDGAR and return raw bytes."""
    try:
        resp = requests.get(url, headers=HEADERS, timeout=60)
        resp.raise_for_status()
        if "pdf" in resp.headers.get("Content-Type", "").lower() or url.lower().endswith(".pdf"):
            return resp.content
        return None
    except Exception:
        return None


def search_company_cik(ticker: str) -> Optional[str]:
    """Look up a company's CIK by ticker symbol."""
    url = f"https://www.sec.gov/cgi-bin/browse-edgar?company=&CIK={ticker}&type=SC+13D&dateb=&owner=include&count=10&search_text=&action=getcompany"
    try:
        resp = requests.get(url, headers=HEADERS, timeout=15)
        # Parse CIK from response — look for 10-digit number
        import re
        match = re.search(r"CIK=(\d{1,10})", resp.text)
        if match:
            return match.group(1).zfill(10)
    except Exception:
        pass
    return None
