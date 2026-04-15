-- ============================================================
-- ACTIVIST TRACKER — Supabase Schema
-- Run this in the Supabase SQL Editor (Database > SQL Editor)
-- ============================================================

-- Activists (the investors running campaigns)
CREATE TABLE IF NOT EXISTS activists (
    id          BIGSERIAL PRIMARY KEY,
    name        TEXT NOT NULL UNIQUE,
    short_name  TEXT,                        -- e.g. "Elliott", "Starboard"
    website     TEXT,
    aum_bn      NUMERIC(8,2),                -- assets under mgmt in billions
    created_at  TIMESTAMPTZ DEFAULT NOW()
);

-- Campaigns (one per activist + target company pairing)
CREATE TABLE IF NOT EXISTS campaigns (
    id                  BIGSERIAL PRIMARY KEY,
    activist_id         BIGINT REFERENCES activists(id),
    activist_name       TEXT NOT NULL,        -- denormalized for easy display
    target_name         TEXT NOT NULL,        -- company full name
    target_ticker       TEXT,                 -- e.g. "CMG"
    target_sector       TEXT,
    target_cik          TEXT,                 -- SEC CIK number
    shares_owned        BIGINT,
    pct_owned           NUMERIC(6,3),         -- e.g. 8.500 = 8.5%
    shares_value_mm     NUMERIC(12,2),        -- value in millions USD
    demands             TEXT,                 -- free-text summary of what they want
    status              TEXT DEFAULT 'Active' CHECK (status IN ('Active','Settled','Won','Lost','Withdrawn')),
    outcome_notes       TEXT,                 -- what actually happened
    first_filing_date   DATE,                 -- date of initial 13D
    last_filing_date    DATE,                 -- date of most recent amendment
    settled_date        DATE,
    edgar_accession     TEXT,                 -- accession number of original 13D
    ai_summary          TEXT,                 -- Claude-generated campaign summary
    created_at          TIMESTAMPTZ DEFAULT NOW(),
    updated_at          TIMESTAMPTZ DEFAULT NOW()
);

-- Documents attached to campaigns (13D exhibits, presentations, letters)
CREATE TABLE IF NOT EXISTS documents (
    id              BIGSERIAL PRIMARY KEY,
    campaign_id     BIGINT REFERENCES campaigns(id) ON DELETE CASCADE,
    filing_date     DATE,
    doc_type        TEXT,             -- '13D', '13D/A', 'Presentation', 'Letter', 'Press Release', 'Other'
    title           TEXT,
    edgar_url       TEXT,             -- direct link to document on SEC.gov
    accession_no    TEXT,             -- EDGAR accession number
    ai_summary      TEXT,             -- Claude-generated summary of the document
    page_count      INT,
    created_at      TIMESTAMPTZ DEFAULT NOW()
);

-- Campaign timeline events (key milestones)
CREATE TABLE IF NOT EXISTS events (
    id              BIGSERIAL PRIMARY KEY,
    campaign_id     BIGINT REFERENCES campaigns(id) ON DELETE CASCADE,
    event_date      DATE NOT NULL,
    event_type      TEXT,             -- 'Filing', 'Amendment', 'Board Seat', 'Settlement', 'Statement', 'Outcome'
    description     TEXT NOT NULL,
    source_url      TEXT,
    created_at      TIMESTAMPTZ DEFAULT NOW()
);

-- Stock price snapshots for target companies
CREATE TABLE IF NOT EXISTS price_snapshots (
    id              BIGSERIAL PRIMARY KEY,
    campaign_id     BIGINT REFERENCES campaigns(id) ON DELETE CASCADE,
    snapshot_date   DATE NOT NULL,
    price_usd       NUMERIC(12,4),
    pct_change_since_start NUMERIC(8,3),  -- % change vs price on first_filing_date
    created_at      TIMESTAMPTZ DEFAULT NOW(),
    UNIQUE(campaign_id, snapshot_date)
);

-- Track which EDGAR filings we've already processed (avoid duplicates)
CREATE TABLE IF NOT EXISTS processed_filings (
    accession_no    TEXT PRIMARY KEY,
    processed_at    TIMESTAMPTZ DEFAULT NOW()
);

-- ============================================================
-- Views
-- ============================================================

-- Main view for the campaign list page
CREATE OR REPLACE VIEW campaign_list AS
SELECT
    c.id,
    c.activist_name,
    c.target_name,
    c.target_ticker,
    c.target_sector,
    c.pct_owned,
    c.shares_value_mm,
    c.demands,
    c.status,
    c.first_filing_date,
    c.last_filing_date,
    c.ai_summary,
    (SELECT p.pct_change_since_start
     FROM price_snapshots p
     WHERE p.campaign_id = c.id
     ORDER BY p.snapshot_date DESC
     LIMIT 1) AS stock_return_pct,
    (SELECT COUNT(*) FROM documents d WHERE d.campaign_id = c.id) AS doc_count
FROM campaigns c
ORDER BY c.first_filing_date DESC;

-- Enable Row Level Security (keep data readable publicly)
ALTER TABLE campaigns ENABLE ROW LEVEL SECURITY;
ALTER TABLE activists ENABLE ROW LEVEL SECURITY;
ALTER TABLE documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE events ENABLE ROW LEVEL SECURITY;
ALTER TABLE price_snapshots ENABLE ROW LEVEL SECURITY;

-- Public read-only policies (anyone can read, no one can write via anon key)
CREATE POLICY "Public read campaigns"       ON campaigns        FOR SELECT USING (true);
CREATE POLICY "Public read activists"       ON activists        FOR SELECT USING (true);
CREATE POLICY "Public read documents"       ON documents        FOR SELECT USING (true);
CREATE POLICY "Public read events"          ON events           FOR SELECT USING (true);
CREATE POLICY "Public read price_snapshots" ON price_snapshots  FOR SELECT USING (true);
