"""
The Rent Ledger — backend API
==============================
Optional Flask + SQLite server that gives the frontend persistent,
cross-device storage for ledger entries instead of (or in addition to)
the browser's localStorage.

Run it with:
    pip install -r requirements.txt
    python app.py

Then in frontend/js/app.js set CONFIG.USE_BACKEND = true.
The server runs on http://127.0.0.1:5000 by default.
"""

import sqlite3
import uuid
from contextlib import closing
from pathlib import Path

from flask import Flask, g, jsonify, request
from flask_cors import CORS

DB_PATH = Path(__file__).parent / "ledger.db"

app = Flask(__name__)
CORS(app)  # allow the static frontend (served from a different origin) to call this API


def get_db():
    if "db" not in g:
        g.db = sqlite3.connect(DB_PATH)
        g.db.row_factory = sqlite3.Row
    return g.db


@app.teardown_appcontext
def close_db(_exc):
    db = g.pop("db", None)
    if db is not None:
        db.close()


def init_db():
    with closing(sqlite3.connect(DB_PATH)) as db:
        db.execute(
            """
            CREATE TABLE IF NOT EXISTS entries (
                id TEXT PRIMARY KEY,
                date TEXT NOT NULL,
                rent REAL NOT NULL,
                utilities_total REAL NOT NULL,
                total REAL NOT NULL,
                roommate_count INTEGER NOT NULL,
                your_share REAL NOT NULL,
                share_pct REAL,
                is_over_budget INTEGER,
                created_at TEXT DEFAULT CURRENT_TIMESTAMP
            )
            """
        )
        db.commit()


def row_to_entry(row):
    return {
        "id": row["id"],
        "date": row["date"],
        "rent": row["rent"],
        "utilitiesTotal": row["utilities_total"],
        "total": row["total"],
        "roommateCount": row["roommate_count"],
        "yourShare": row["your_share"],
        "sharePct": row["share_pct"],
        "isOverBudget": bool(row["is_over_budget"]) if row["is_over_budget"] is not None else None,
    }


@app.get("/api/entries")
def list_entries():
    db = get_db()
    rows = db.execute("SELECT * FROM entries ORDER BY created_at DESC").fetchall()
    return jsonify([row_to_entry(r) for r in rows])


@app.post("/api/entries")
def create_entry():
    data = request.get_json(force=True) or {}
    entry_id = data.get("id") or str(uuid.uuid4())

    required = ["date", "rent", "utilitiesTotal", "total", "roommateCount", "yourShare"]
    missing = [f for f in required if f not in data]
    if missing:
        return jsonify({"error": f"missing fields: {', '.join(missing)}"}), 400

    db = get_db()
    db.execute(
        """
        INSERT OR REPLACE INTO entries
            (id, date, rent, utilities_total, total, roommate_count, your_share, share_pct, is_over_budget)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        """,
        (
            entry_id,
            data["date"],
            data["rent"],
            data["utilitiesTotal"],
            data["total"],
            data["roommateCount"],
            data["yourShare"],
            data.get("sharePct"),
            1 if data.get("isOverBudget") else (0 if data.get("isOverBudget") is not None else None),
        ),
    )
    db.commit()
    rows = db.execute("SELECT * FROM entries ORDER BY created_at DESC").fetchall()
    return jsonify([row_to_entry(r) for r in rows]), 201


@app.delete("/api/entries/<entry_id>")
def delete_entry(entry_id):
    db = get_db()
    db.execute("DELETE FROM entries WHERE id = ?", (entry_id,))
    db.commit()
    rows = db.execute("SELECT * FROM entries ORDER BY created_at DESC").fetchall()
    return jsonify([row_to_entry(r) for r in rows])


@app.delete("/api/entries")
def clear_entries():
    db = get_db()
    db.execute("DELETE FROM entries")
    db.commit()
    return jsonify([])


@app.get("/api/health")
def health():
    return jsonify({"status": "ok"})


if __name__ == "__main__":
    init_db()
    app.run(debug=True, port=5000)
