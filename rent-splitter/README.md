# The Rent Ledger

A rent affordability & roommate cost splitter, styled as a household ledger book.
Enter rent, utilities, and roommates → get an itemized per-person split, a
stamped **AFFORDABLE / OVER BUDGET** verdict against your income, and a running
history of past splits.

## Folder structure

```
rent-splitter/
├── frontend/           # HTML/CSS/JS — the app itself
│   ├── index.html
│   ├── css/style.css
│   └── js/app.js
├── backend/             # Optional Python API for cross-device storage
│   ├── app.py
│   └── requirements.txt
└── README.md
```

## Quick start (no setup required)

Just open `frontend/index.html` in a browser. Everything works immediately —
splits, the affordability check, dark/light mode, and history — all stored
locally in that browser via `localStorage`. Nothing to install.

## Optional: run the backend for persistent, cross-device storage

By default your entries live only in the browser you used. If you'd rather
they live in an actual database you can query, back up, or access from
another machine, run the included Flask + SQLite API:

```bash
cd backend
pip install -r requirements.txt
python app.py
```

This starts a server at `http://127.0.0.1:5000` with a small REST API:

| Method | Route                  | Does                          |
|--------|-------------------------|--------------------------------|
| GET    | `/api/entries`          | list all saved entries         |
| POST   | `/api/entries`          | save a new entry                |
| DELETE | `/api/entries/<id>`     | delete one entry                |
| DELETE | `/api/entries`          | clear all entries               |

Then open `frontend/js/app.js` and flip one flag near the top:

```js
const CONFIG = {
  USE_BACKEND: true,   // was false
  BACKEND_URL: "http://127.0.0.1:5000",
};
```

Reload the page — the footer will read "Storage: server (Flask + SQLite)".
If the backend is ever unreachable, the app quietly falls back to local
storage so you're never blocked.

## Features

- **Itemized ledger** — rent + any number of utility/bill line items, totaled live.
- **Fair split** — equal by default, or flip "Uneven split" to give each
  roommate a custom percentage share (e.g. bigger room, higher share).
- **Affordability check** — enter your income and a threshold (default 30%,
  a common budgeting benchmark); your share is checked against it live.
- **Dark / light mode** — toggle in the header, remembered between visits,
  and respects your OS preference on first load.
- **History register** — every "posted" split is saved with date, totals,
  your share, and verdict; delete individual rows or clear everything.
- **CSV export** — download your whole history as a spreadsheet-ready `.csv`.
- **Swappable storage** — local by default, one-flag upgrade to a real
  SQLite-backed API when you want it (see above).
- Fully keyboard-accessible, responsive down to mobile, and respects
  `prefers-reduced-motion`.

## Notes on the affordability threshold

30% of gross/take-home income going to rent is a widely used rule of thumb,
not a hard rule — the slider goes from 15% to 60% so you can set whatever
line makes sense for your situation (income, city, savings goals).
