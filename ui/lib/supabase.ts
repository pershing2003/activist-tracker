import { createClient } from "@supabase/supabase-js";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;

export const supabase = createClient(supabaseUrl, supabaseAnonKey);

// ── Types matching our schema ─────────────────────────────────────────────

export type Campaign = {
  id: number;
  activist_name: string;
  target_name: string;
  target_ticker: string | null;
  target_sector: string | null;
  pct_owned: number | null;
  shares_value_mm: number | null;
  demands: string | null;
  status: "Active" | "Settled" | "Won" | "Lost" | "Withdrawn";
  first_filing_date: string | null;
  last_filing_date: string | null;
  ai_summary: string | null;
  stock_return_pct: number | null;
  doc_count: number;
};

export type CampaignDetail = Campaign & {
  target_cik: string | null;
  shares_owned: number | null;
  outcome_notes: string | null;
  settled_date: string | null;
  edgar_accession: string | null;
};

export type Document = {
  id: number;
  campaign_id: number;
  filing_date: string | null;
  doc_type: string | null;
  title: string | null;
  edgar_url: string | null;
  ai_summary: string | null;
};

export type Event = {
  id: number;
  campaign_id: number;
  event_date: string;
  event_type: string | null;
  description: string;
  source_url: string | null;
};

export type PriceSnapshot = {
  snapshot_date: string;
  price_usd: number;
  pct_change_since_start: number | null;
};
