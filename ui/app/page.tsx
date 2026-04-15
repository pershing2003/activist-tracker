"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import type { Campaign } from "@/lib/supabase";

const STATUS_COLORS: Record<string, string> = {
  Active: "#10b981",
  Settled: "#3b82f6",
  Won: "#8b5cf6",
  Lost: "#ef4444",
  Withdrawn: "#64748b",
};

const SECTORS = ["All", "Technology", "Healthcare", "Consumer", "Energy", "Financial", "Industrial", "Real Estate", "Other"];
const STATUSES = ["All", "Active", "Settled", "Won", "Lost", "Withdrawn"];

function pctColor(val: number | null) {
  if (val === null) return "var(--text-muted)";
  return val >= 0 ? "#10b981" : "#ef4444";
}

function fmt(val: number | null, suffix = "%") {
  if (val === null || val === undefined) return "—";
  return `${val > 0 ? "+" : ""}${val.toFixed(1)}${suffix}`;
}

function fmtDate(d: string | null) {
  if (!d) return "—";
  return new Date(d).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

export default function HomePage() {
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [loading, setLoading] = useState(true);
  const [status, setStatus] = useState("All");
  const [sector, setSector] = useState("All");
  const [search, setSearch] = useState("");

  useEffect(() => {
    setLoading(true);
    const params = new URLSearchParams();
    if (status !== "All") params.set("status", status);
    if (sector !== "All") params.set("sector", sector);
    fetch(`/api/campaigns?${params}`)
      .then((r) => r.json())
      .then((data) => { setCampaigns(Array.isArray(data) ? data : []); setLoading(false); })
      .catch(() => setLoading(false));
  }, [status, sector]);

  const filtered = campaigns.filter((c) => {
    if (!search) return true;
    const q = search.toLowerCase();
    return (
      c.activist_name.toLowerCase().includes(q) ||
      (c.target_name || "").toLowerCase().includes(q) ||
      (c.target_ticker || "").toLowerCase().includes(q)
    );
  });

  const activeCampaigns = campaigns.filter((c) => c.status === "Active").length;

  return (
    <div className="px-6 py-6 max-w-screen-2xl mx-auto">
      {/* Stats bar */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mb-6">
        {[
          { label: "Total Campaigns", value: campaigns.length },
          { label: "Active", value: activeCampaigns },
          { label: "Settled / Won", value: campaigns.filter(c => c.status === "Settled" || c.status === "Won").length },
          { label: "Activists Tracked", value: new Set(campaigns.map(c => c.activist_name)).size },
        ].map((s) => (
          <div key={s.label} className="rounded-lg p-4" style={{ backgroundColor: "var(--bg-card)", border: "1px solid var(--border)" }}>
            <div className="text-2xl font-bold" style={{ color: "var(--text-primary)" }}>{s.value}</div>
            <div className="text-xs mt-1" style={{ color: "var(--text-muted)" }}>{s.label}</div>
          </div>
        ))}
      </div>

      {/* Filters */}
      <div className="flex flex-wrap gap-3 mb-5">
        <input
          type="text"
          placeholder="Search activist, company, ticker..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="px-3 py-2 rounded-lg text-sm flex-1 min-w-48 outline-none"
          style={{ backgroundColor: "var(--bg-card)", border: "1px solid var(--border)", color: "var(--text-primary)" }}
        />
        <select
          value={status}
          onChange={(e) => setStatus(e.target.value)}
          className="px-3 py-2 rounded-lg text-sm outline-none"
          style={{ backgroundColor: "var(--bg-card)", border: "1px solid var(--border)", color: "var(--text-primary)" }}
        >
          {STATUSES.map((s) => <option key={s}>{s}</option>)}
        </select>
        <select
          value={sector}
          onChange={(e) => setSector(e.target.value)}
          className="px-3 py-2 rounded-lg text-sm outline-none"
          style={{ backgroundColor: "var(--bg-card)", border: "1px solid var(--border)", color: "var(--text-primary)" }}
        >
          {SECTORS.map((s) => <option key={s}>{s}</option>)}
        </select>
      </div>

      {/* Table */}
      {loading ? (
        <div className="text-center py-24 text-sm" style={{ color: "var(--text-muted)" }}>Loading campaigns...</div>
      ) : filtered.length === 0 ? (
        <div className="text-center py-24 text-sm" style={{ color: "var(--text-muted)" }}>No campaigns found.</div>
      ) : (
        <div className="rounded-xl overflow-hidden" style={{ border: "1px solid var(--border)" }}>
          <table className="w-full text-sm">
            <thead>
              <tr style={{ backgroundColor: "var(--bg-card)", borderBottom: "1px solid var(--border)" }}>
                {["Activist", "Target", "Ticker", "Stake", "Value", "Demands", "Status", "Filed", "Stock Return", "Docs"].map((h) => (
                  <th key={h} className="px-4 py-3 text-left font-medium text-xs uppercase tracking-wider" style={{ color: "var(--text-muted)" }}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {filtered.map((c, i) => (
                <tr
                  key={c.id}
                  style={{
                    backgroundColor: i % 2 === 0 ? "var(--bg-primary)" : "var(--bg-card)",
                    borderBottom: "1px solid var(--border)",
                    cursor: "pointer",
                  }}
                  onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = "var(--bg-card-hover)")}
                  onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = i % 2 === 0 ? "var(--bg-primary)" : "var(--bg-card)")}
                  onClick={() => window.location.href = `/campaigns/${c.id}`}
                >
                  <td className="px-4 py-3 font-medium" style={{ color: "var(--text-primary)" }}>
                    {c.activist_name}
                  </td>
                  <td className="px-4 py-3" style={{ color: "var(--text-dim)" }}>
                    {c.target_name}
                  </td>
                  <td className="px-4 py-3">
                    {c.target_ticker ? (
                      <span className="font-mono text-xs px-2 py-0.5 rounded" style={{ backgroundColor: "var(--border)", color: "#3b82f6" }}>
                        {c.target_ticker}
                      </span>
                    ) : "—"}
                  </td>
                  <td className="px-4 py-3 font-mono" style={{ color: "var(--text-primary)" }}>
                    {c.pct_owned != null ? `${c.pct_owned.toFixed(1)}%` : "—"}
                  </td>
                  <td className="px-4 py-3 font-mono text-xs" style={{ color: "var(--text-dim)" }}>
                    {c.shares_value_mm != null
                      ? `$${c.shares_value_mm >= 1000 ? (c.shares_value_mm / 1000).toFixed(1) + "B" : c.shares_value_mm.toFixed(0) + "M"}`
                      : "—"}
                  </td>
                  <td className="px-4 py-3 max-w-xs" style={{ color: "var(--text-dim)" }}>
                    <span className="line-clamp-2 text-xs">{c.demands || "—"}</span>
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className="text-xs px-2 py-0.5 rounded-full font-medium"
                      style={{ backgroundColor: `${STATUS_COLORS[c.status]}22`, color: STATUS_COLORS[c.status] }}
                    >
                      {c.status}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-xs font-mono" style={{ color: "var(--text-muted)" }}>
                    {fmtDate(c.first_filing_date)}
                  </td>
                  <td className="px-4 py-3 font-mono text-xs font-bold" style={{ color: pctColor(c.stock_return_pct) }}>
                    {fmt(c.stock_return_pct)}
                  </td>
                  <td className="px-4 py-3 text-xs text-center" style={{ color: "var(--text-muted)" }}>
                    {c.doc_count || "—"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
