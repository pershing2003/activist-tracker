import { NextResponse } from "next/server";
import { supabase } from "@/lib/supabase";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const status = searchParams.get("status");
  const sector = searchParams.get("sector");
  const activist = searchParams.get("activist");

  let query = supabase
    .from("campaign_list")
    .select("*")
    .order("first_filing_date", { ascending: false });

  if (status && status !== "All") {
    query = query.eq("status", status);
  }
  if (sector && sector !== "All") {
    query = query.eq("target_sector", sector);
  }
  if (activist && activist !== "All") {
    query = query.ilike("activist_name", `%${activist}%`);
  }

  const { data, error } = await query.limit(200);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json(data);
}
