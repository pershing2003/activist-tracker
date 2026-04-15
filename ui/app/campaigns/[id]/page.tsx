"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer, ReferenceLine } from "recharts";
import type { CampaignDetail, Document, Event, PriceSnapshot } from "@/lib/supabase";

const STATUS_COLORS: Record<string, string> = {
  Active: "#10b981",
  Settled: "#3b82f6",
  Won: "#8b5cf6",
  Lost: "#ef4444",
  Withdrawn: "#64748b",
};

const DOC_ICONS: Record<string, string> = {
  Presentation: "📊",
  Letter: "✉️",
  "Press Release": "📰",
  "13D": "📄",
  "13D/A": "📝",
  Exhibit: "📎",
  Other: "📄",
};

function fmtDate(d: string | null) {
  if (!d) return "—";
  return new Date(d).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

function pctColor(val: number | null) {
  if (val === null) return "var(--text-muted)";
  return val >= 0 ? "#10b981" : "#ef4444";
}

type ApiResponse = {
  campaign: CampaignDetail;
  documents: Document[];
  events: Event[];
  prices: PriceSnapshot[];
};

export default function CampaignPage() {
  const { id } = useParams<{ id: string }>();
  const [data, setData] = useState<ApiResponse | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch(`/api/campaigns/${id}`)
      .then((r) => r.json())
      .then((d) => { setData(d); setLoading(false); })
      .catch(() => setLoading(false));
  }, [id]);

  if (loading) {
    return <div className="text-center py-32 text-sm" style={{ color: "var(--text-muted)" }}>Loading...</div>;
  }
  if (!data?.campaign) {
    return <div className="text-center py-32 text-sm" style={{ color: "var(--text-muted)" }}>Campaign not found.</div>;
  }

  const { campaign, documents, events, prices } = data;
  const latestPrice = prices.length > 0 ? prices[prices.length - 1] : null;

  // Chart data
  const chartData = prices.map((p) => ({
    date: new Date(p.snapshot_date).toLocaleDateString("en-US", { month: "short", day: "numeric" }),
    pct: p.pct_change_since_start,
    price: p.price_usd,
  }));

  return (
    <div className="px-6 py-6 max-w-screen-xl mx-auto">
      {/* Back nav */}
      <Link href="/" className="text-xs mb-6 inline-flex items-center gap-1 hover:opacity-80" style={{ color: "var(--text-muted)" }}>
        ← All Campaigns
      </Link>

      {/* Header */}
      <div className="rounded-xl p-6 mb-6" style={{ backgroundColor: "var(--bg-card)", border: "1px solid var(--border)" }}>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex items-center gap-3 mb-1">
              <h1 className="text-2xl font-bold" style={{ color: "var(--text-primary)" }}>
                {campaign.activist_name}
              </h1>
              <span className="text-sm" style={{ color: "var(--text-muted)" }}>vs.</span>
              <h1 className="text-2xl font-bold" style={{ color: "var(--text-primary)" }}>
                {campaign.target_name}
              </h1>
              {campaign.target_ticker && (
                <span className="font-mono text-sm px-2 py-0.5 rounded" style={{ backgroundColor: "var(--border)", color: "#3b82f6" }}>
                  {campaign.target_ticker}
                </span>
              )}
            </div>
            {campaign.target_sector && (
              <span className="text-xs" style={{ color: "var(--text-muted)" }}>{campaign.target_sector}</span>
            )}
          </div>
          <span
            className="text-sm px-3 py-1 rounded-full font-medium"
            style={{ backgroundColor: `${STATUS_COLORS[campaign.status]}22`, color: STATUS_COLORS[campaign.status] }}
          >
            {campaign.status}
          </span>
        </div>

        {/* Key stats */}
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-4 mt-6">
          {[
            { label: "Stake", value: campaign.pct_owned != null ? `${campaign.pct_owned.toFixed(2)}%` : "—" },
            { label: "Position Value", value: campaign.shares_value_mm != null ? `$${campaign.shares_value_mm >= 1000 ? (campaign.shares_value_mm / 1000).toFixed(1) + "B" : campaign.shares_value_mm.toFixed(0) + "M"}` : "—" },
            { label: "Initial Filing", value: fmtDate(campaign.first_filing_date) },
            { label: "Last Update", value: fmtDate(campaign.last_filing_date) },
            {
              label: "Stock Return",
              value: latestPrice?.pct_change_since_start != null
                ? `${latestPrice.pct_change_since_start > 0 ? "+" : ""}${latestPrice.pct_change_since_start.toFixed(1)}%`
                : "—",
              color: pctColor(latestPrice?.pct_change_since_start ?? null),
            },
          ].map((s) => (
            <div key={s.label}>
              <div className="text-xs mb-1" style={{ color: "var(--text-muted)" }}>{s.label}</div>
              <div className="text-lg font-bold font-mono" style={{ color: s.color || "var(--text-primary)" }}>{s.value}</div>
            </div>
          ))}
        </div>

        {/* AI Summary */}
        {campaign.ai_summary && (
          <div className="mt-5 pt-5" style={{ borderTop: "1px solid var(--border)" }}>
            <div className="text-xs uppercase tracking-wider mb-2" style={{ color: "var(--text-muted)" }}>Summary</div>
            <p className="text-sm leading-relaxed" style={{ color: "var(--text-dim)" }}>{campaign.ai_summary}</p>
          </div>
        )}

        {/* Demands */}
        {campaign.demands && (
          <div className="mt-4">
            <div className="text-xs uppercase tracking-wider mb-2" style={{ color: "var(--text-muted)" }}>Demands</div>
            <p className="text-sm leading-relaxed" style={{ color: "var(--text-dim)" }}>{campaign.demands}</p>
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left: chart + documents */}
        <div className="lg:col-span-2 flex flex-col gap-6">
          {/* Stock chart */}
          {chartData.length > 1 && (
            <div className="rounded-xl p-5" style={{ backgroundColor: "var(--bg-card)", border: "1px solid var(--border)" }}>
              <div className="text-xs uppercase tracking-wider mb-4" style={{ color: "var(--text-muted)" }}>
                Stock Return Since Campaign Start ({campaign.target_ticker})
              </div>
              <ResponsiveContainer width="100%" height={180}>
                <LineChart data={chartData}>
                  <XAxis dataKey="date" tick={{ fill: "#64748b", fontSize: 11 }} axisLine={false} tickLine={false} />
                  <YAxis
                    tickFormatter={(v) => `${v > 0 ? "+" : ""}${v.toFixed(0)}%`}
                    tick={{ fill: "#64748b", fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                    width={55}
                  />
                  <Tooltip
                    contentStyle={{ backgroundColor: "var(--bg-card)", border: "1px solid var(--border)", borderRadius: 8 }}
                    labelStyle={{ color: "var(--text-muted)", fontSize: 11 }}
                    formatter={(val) => { const n = Number(val); return [`${n > 0 ? "+" : ""}${n.toFixed(1)}%`, "Return"]; }}
                  />
                  <ReferenceLine y={0} stroke="#1e2d45" strokeDasharray="4 4" />
                  <Line
                    type="monotone"
                    dataKey="pct"
                    stroke="#3b82f6"
                    strokeWidth={2}
                    dot={false}
                    activeDot={{ r: 4, fill: "#3b82f6" }}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          )}

          {/* Documents */}
          {documents.length > 0 && (
            <div className="rounded-xl p-5" style={{ backgroundColor: "var(--bg-card)", border: "1px solid var(--border)" }}>
              <div className="text-xs uppercase tracking-wider mb-4" style={{ color: "var(--text-muted)" }}>
                Filings & Documents ({documents.length})
              </div>
              <div className="flex flex-col gap-3">
                {documents.map((doc) => (
                  <div key={doc.id} className="rounded-lg p-4" style={{ backgroundColor: "var(--bg-primary)", border: "1px solid var(--border)" }}>
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-start gap-2 flex-1 min-w-0">
                        <span className="text-base flex-shrink-0">{DOC_ICONS[doc.doc_type || "Other"] || "📄"}</span>
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-xs font-medium px-1.5 py-0.5 rounded" style={{ backgroundColor: "var(--border)", color: "var(--text-dim)" }}>
                              {doc.doc_type || "Document"}
                            </span>
                            {doc.filing_date && (
                              <span className="text-xs" style={{ color: "var(--text-muted)" }}>{fmtDate(doc.filing_date)}</span>
                            )}
                          </div>
                          <div className="text-sm mt-1 font-medium truncate" style={{ color: "var(--text-primary)" }}>
                            {doc.title || "Untitled document"}
                          </div>
                          {doc.ai_summary && (
                            <p className="text-xs mt-1.5 leading-relaxed" style={{ color: "var(--text-dim)" }}>
                              {doc.ai_summary}
                            </p>
                          )}
                        </div>
                      </div>
                      {doc.edgar_url && (
                        <a
                          href={doc.edgar_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-xs flex-shrink-0 px-2 py-1 rounded hover:opacity-80"
                          style={{ backgroundColor: "var(--border)", color: "#3b82f6" }}
                          onClick={(e) => e.stopPropagation()}
                        >
                          SEC ↗
                        </a>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Right: timeline */}
        <div className="flex flex-col gap-6">
          <div className="rounded-xl p-5" style={{ backgroundColor: "var(--bg-card)", border: "1px solid var(--border)" }}>
            <div className="text-xs uppercase tracking-wider mb-4" style={{ color: "var(--text-muted)" }}>
              Timeline
            </div>
            {events.length === 0 ? (
              <div className="text-xs" style={{ color: "var(--text-muted)" }}>No events yet.</div>
            ) : (
              <div className="flex flex-col gap-0">
                {events.map((ev, i) => (
                  <div key={ev.id} className="flex gap-3">
                    <div className="flex flex-col items-center">
                      <div className="w-2.5 h-2.5 rounded-full mt-1 flex-shrink-0" style={{ backgroundColor: "#3b82f6" }} />
                      {i < events.length - 1 && <div className="w-px flex-1 mt-1" style={{ backgroundColor: "var(--border)" }} />}
                    </div>
                    <div className="pb-4 min-w-0">
                      <div className="text-xs mb-0.5" style={{ color: "var(--text-muted)" }}>{fmtDate(ev.event_date)}</div>
                      {ev.event_type && (
                        <span className="text-xs px-1.5 py-0.5 rounded mb-1 inline-block" style={{ backgroundColor: "var(--border)", color: "var(--text-dim)" }}>
                          {ev.event_type}
                        </span>
                      )}
                      <p className="text-xs leading-relaxed" style={{ color: "var(--text-dim)" }}>{ev.description}</p>
                      {ev.source_url && (
                        <a href={ev.source_url} target="_blank" rel="noopener noreferrer" className="text-xs mt-1 hover:opacity-80 block" style={{ color: "#3b82f6" }}>
                          Source ↗
                        </a>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* EDGAR link */}
          {campaign.edgar_accession && (
            <div className="rounded-xl p-4" style={{ backgroundColor: "var(--bg-card)", border: "1px solid var(--border)" }}>
              <div className="text-xs uppercase tracking-wider mb-3" style={{ color: "var(--text-muted)" }}>Source Filing</div>
              <a
                href={`https://www.sec.gov/cgi-bin/browse-edgar?action=getcompany&type=SC+13D&CIK=${campaign.target_cik || ""}`}
                target="_blank"
                rel="noopener noreferrer"
                className="text-xs hover:opacity-80 flex items-center gap-1"
                style={{ color: "#3b82f6" }}
              >
                View on SEC EDGAR ↗
              </a>
              <div className="text-xs mt-1 font-mono" style={{ color: "var(--text-muted)" }}>
                {campaign.edgar_accession}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
