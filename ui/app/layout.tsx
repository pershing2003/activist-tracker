import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Activist Tracker — Live US Campaign Monitor",
  description: "Track activist investor campaigns across US public markets. Updated weekly from SEC EDGAR.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="min-h-full flex flex-col" style={{ backgroundColor: "var(--bg-primary)", color: "var(--text-primary)" }}>
        <header style={{ borderBottom: "1px solid var(--border)", backgroundColor: "var(--bg-card)" }} className="px-6 py-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
            <span className="font-bold text-lg tracking-tight" style={{ color: "var(--text-primary)" }}>
              Activist Tracker
            </span>
            <span className="text-xs px-2 py-0.5 rounded font-mono" style={{ backgroundColor: "var(--border)", color: "var(--text-dim)" }}>
              LIVE · US
            </span>
          </div>
          <span className="text-xs" style={{ color: "var(--text-muted)" }}>
            Updated weekly from SEC EDGAR
          </span>
        </header>
        <main className="flex-1">{children}</main>
        <footer className="px-6 py-4 text-center text-xs" style={{ color: "var(--text-muted)", borderTop: "1px solid var(--border)" }}>
          Data sourced from SEC EDGAR · Not financial advice
        </footer>
      </body>
    </html>
  );
}
