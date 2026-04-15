# Activist Tracker — Setup Guide

## What you need before starting
- A Supabase account (free) — supabase.com
- A GitHub account (free) — github.com
- A Vercel account (free) — vercel.com
- Your Anthropic API key (same one from your other dashboard)

---

## Step 1: Set up Supabase

1. Go to supabase.com → New Project
2. Name it `activist-tracker`, pick a region, create a password (save it)
3. Once created, go to: **Database → SQL Editor**
4. Paste the entire contents of `schema.sql` and click **Run**
5. Go to **Project Settings → API** and copy:
   - `Project URL` → your `SUPABASE_URL`
   - `anon public` key → your `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `service_role` key → your `SUPABASE_SERVICE_KEY` (keep this secret — never commit it)

---

## Step 2: Set up the website on Vercel

1. Push this project folder to GitHub (create a new repo called `activist-tracker`)
2. Go to vercel.com → New Project → Import from GitHub → select `activist-tracker`
3. Set **Root Directory** to `ui`
4. Under **Environment Variables**, add:
   - `NEXT_PUBLIC_SUPABASE_URL` = your Supabase project URL
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY` = your Supabase anon key
5. Click Deploy — Vercel gives you a free URL like `activist-tracker-xyz.vercel.app`

---

## Step 3: Set up the weekly pipeline (GitHub Actions)

1. In your GitHub repo, go to **Settings → Secrets and Variables → Actions**
2. Add these secrets:
   - `SUPABASE_URL` = your Supabase URL
   - `SUPABASE_SERVICE_KEY` = your Supabase service_role key
   - `ANTHROPIC_API_KEY` = your Anthropic API key
3. The pipeline will now run automatically every Sunday at midnight UTC
4. To trigger it manually: **Actions → Weekly Pipeline → Run workflow**

---

## Step 4: Run the pipeline locally (first time)

```
cd activist-tracker
pip install -r requirements.txt
cp .env.example .env       # fill in your keys
python run_pipeline.py
```

This will backfill the past week of 13D filings to seed the database.

---

## What happens weekly
- Every Sunday: GitHub Actions runs `run_pipeline.py`
- Fetches all new SC 13D filings from SEC EDGAR from the past 8 days
- Claude Haiku reads each filing and extracts: activist, target, stake %, demands
- Downloads any attached PDFs (presentations, letters) and summarizes them
- Updates stock prices for all active campaigns
- Everything appears on your website automatically

## Estimated cost
- Supabase: Free (up to 500MB)
- Vercel: Free
- GitHub Actions: Free
- Claude API: ~$2-5/month for weekly processing
- Total: ~$2-5/month
