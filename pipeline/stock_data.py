"""
stock_data.py — fetch stock prices via yfinance
"""
import yfinance as yf
from datetime import date, timedelta
from typing import Optional


def get_price_on_date(ticker: str, target_date: date) -> Optional[float]:
    """Get closing price for a ticker on or just after a given date."""
    if not ticker:
        return None
    try:
        end = target_date + timedelta(days=5)
        hist = yf.download(ticker, start=target_date.isoformat(), end=end.isoformat(),
                           progress=False, auto_adjust=True)
        if hist.empty:
            return None
        return float(hist["Close"].iloc[0])
    except Exception:
        return None


def get_current_price(ticker: str) -> Optional[float]:
    """Get the most recent closing price for a ticker."""
    if not ticker:
        return None
    try:
        tk = yf.Ticker(ticker)
        hist = tk.history(period="5d")
        if hist.empty:
            return None
        return float(hist["Close"].iloc[-1])
    except Exception:
        return None


def get_pct_change(ticker: str, from_date: date) -> Optional[float]:
    """Calculate % price change from from_date to today."""
    start_price = get_price_on_date(ticker, from_date)
    current_price = get_current_price(ticker)
    if start_price and current_price and start_price > 0:
        return round(((current_price - start_price) / start_price) * 100, 2)
    return None
