import { NextResponse } from "next/server";
import { supabase } from "@/lib/supabase";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;

  const [campaignRes, docsRes, eventsRes, pricesRes] = await Promise.all([
    supabase.from("campaigns").select("*").eq("id", id).single(),
    supabase.from("documents").select("*").eq("campaign_id", id).order("filing_date", { ascending: false }),
    supabase.from("events").select("*").eq("campaign_id", id).order("event_date", { ascending: false }),
    supabase.from("price_snapshots").select("*").eq("campaign_id", id).order("snapshot_date", { ascending: true }),
  ]);

  if (campaignRes.error) {
    return NextResponse.json({ error: campaignRes.error.message }, { status: 404 });
  }

  return NextResponse.json({
    campaign: campaignRes.data,
    documents: docsRes.data || [],
    events: eventsRes.data || [],
    prices: pricesRes.data || [],
  });
}
