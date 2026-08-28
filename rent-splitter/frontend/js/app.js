"use strict";

/* =========================================================
   CONFIG — flip USE_BACKEND to true once backend/app.py is
   running (see README) to store entries server-side (SQLite)
   instead of only in this browser's localStorage.
   ========================================================= */
const CONFIG = {
  USE_BACKEND: false,
  BACKEND_URL: "http://127.0.0.1:5000",
};

const STORAGE_KEYS = {
  theme: "rentledger.theme",
  history: "rentledger.history",
};

/* =========================================================
   Small storage adapter — same shape whether local or remote,
   so switching CONFIG.USE_BACKEND later doesn't touch the
   rest of the app.
   ========================================================= */
const Store = {
  async getHistory() {
    if (CONFIG.USE_BACKEND) {
      try {
        const res = await fetch(`${CONFIG.BACKEND_URL}/api/entries`);
        if (!res.ok) throw new Error("bad response");
        return await res.json();
      } catch (err) {
        console.warn("Backend unavailable, falling back to local storage.", err);
      }
    }
    return JSON.parse(localStorage.getItem(STORAGE_KEYS.history) || "[]");
  },

  async saveEntry(entry) {
    if (CONFIG.USE_BACKEND) {
      try {
        const res = await fetch(`${CONFIG.BACKEND_URL}/api/entries`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(entry),
        });
        if (!res.ok) throw new Error("bad response");
        return await this.getHistory();
      } catch (err) {
        console.warn("Backend unavailable, saving locally instead.", err);
      }
    }
    const history = JSON.parse(localStorage.getItem(STORAGE_KEYS.history) || "[]");
    history.unshift(entry);
    localStorage.setItem(STORAGE_KEYS.history, JSON.stringify(history));
    return history;
  },

  async deleteEntry(id) {
    if (CONFIG.USE_BACKEND) {
      try {
        const res = await fetch(`${CONFIG.BACKEND_URL}/api/entries/${id}`, { method: "DELETE" });
        if (!res.ok) throw new Error("bad response");
        return await this.getHistory();
      } catch (err) {
        console.warn("Backend unavailable, deleting locally instead.", err);
      }
    }
    const history = JSON.parse(localStorage.getItem(STORAGE_KEYS.history) || "[]");
    const next = history.filter((e) => e.id !== id);
    localStorage.setItem(STORAGE_KEYS.history, JSON.stringify(next));
    return next;
  },

  async clearAll() {
    if (CONFIG.USE_BACKEND) {
      try {
        const res = await fetch(`${CONFIG.BACKEND_URL}/api/entries`, { method: "DELETE" });
        if (!res.ok) throw new Error("bad response");
        return [];
      } catch (err) {
        console.warn("Backend unavailable, clearing locally instead.", err);
      }
    }
    localStorage.removeItem(STORAGE_KEYS.history);
    return [];
  },
};

/* =========================================================
   Formatting helpers
   ========================================================= */
const money = (n) =>
  "₹" + Math.round(n || 0).toLocaleString("en-IN");

const pct = (n) => `${n.toFixed(1)}%`;

const todayStamp = () =>
  new Date().toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });

/* =========================================================
   Theme
   ========================================================= */
function initTheme() {
  const saved = localStorage.getItem(STORAGE_KEYS.theme);
  const prefersDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
  const theme = saved || (prefersDark ? "dark" : "light");
  applyTheme(theme);

  document.getElementById("theme-toggle").addEventListener("click", () => {
    const current = document.documentElement.getAttribute("data-theme");
    applyTheme(current === "dark" ? "light" : "dark");
  });
}

function applyTheme(theme) {
  document.documentElement.setAttribute("data-theme", theme);
  localStorage.setItem(STORAGE_KEYS.theme, theme);
  document.getElementById("theme-toggle").setAttribute("aria-pressed", theme === "dark");
}

/* =========================================================
   Utility line items (electricity, water, internet, ...)
   ========================================================= */
let utilityId = 0;

function addUtilityRow(label = "", amount = "") {
  const id = `util-${utilityId++}`;
  const li = document.createElement("li");
  li.className = "utility-row";
  li.dataset.id = id;
  li.innerHTML = `
    <input type="text" placeholder="e.g. Electricity" value="${escapeHtml(label)}" aria-label="Utility name" />
    <div class="input-money">
      <span class="currency">₹</span>
      <input type="number" min="0" step="1" placeholder="0" value="${escapeHtml(String(amount))}" aria-label="Utility amount" />
    </div>
    <button type="button" class="icon-btn remove-utility" aria-label="Remove line item">×</button>
  `;
  li.querySelector(".remove-utility").addEventListener("click", () => {
    li.remove();
    recalculate();
  });
  li.querySelectorAll("input").forEach((inp) => inp.addEventListener("input", recalculate));
  document.getElementById("utility-list").appendChild(li);
}

function readUtilities() {
  return [...document.querySelectorAll(".utility-row")].map((row) => {
    const [nameInput, amountInput] = row.querySelectorAll("input");
    return { name: nameInput.value || "Utility", amount: Number(amountInput.value) || 0 };
  });
}

/* =========================================================
   Roommates — equal split, or custom % shares
   ========================================================= */
function rebuildRoommateRows() {
  const count = Math.max(1, Number(document.getElementById("roommate-count").value) || 1);
  const custom = document.getElementById("custom-split-toggle").checked;
  const list = document.getElementById("roommate-list");
  list.hidden = !custom;
  list.innerHTML = "";
  if (!custom) return;

  const evenShare = +(100 / count).toFixed(1);
  for (let i = 0; i < count; i++) {
    const li = document.createElement("li");
    li.className = "roommate-row";
    const name = i === 0 ? "You" : `Roommate ${i + 1}`;
    li.innerHTML = `
      <input type="text" class="roommate-name" value="${name}" ${i === 0 ? "readonly" : ""} aria-label="Roommate name" />
      <input type="number" class="roommate-share" min="0" max="100" step="0.5" value="${evenShare}" aria-label="Share percentage" />
      <span class="hint" style="margin:0;">%</span>
    `;
    li.querySelectorAll("input").forEach((inp) => inp.addEventListener("input", recalculate));
    list.appendChild(li);
  }
}

function readRoommates() {
  const count = Math.max(1, Number(document.getElementById("roommate-count").value) || 1);
  const custom = document.getElementById("custom-split-toggle").checked;

  if (!custom) {
    const shares = Array.from({ length: count }, (_, i) => ({
      name: i === 0 ? "You" : `Roommate ${i + 1}`,
      sharePct: 100 / count,
    }));
    return shares;
  }

  const rows = [...document.querySelectorAll(".roommate-row")];
  const raw = rows.map((row) => {
    const name = row.querySelector(".roommate-name").value || "Roommate";
    const sharePct = Number(row.querySelector(".roommate-share").value) || 0;
    return { name, sharePct };
  });
  const sum = raw.reduce((s, r) => s + r.sharePct, 0) || 1;
  // Normalize so shares always add to 100%, however the user typed them.
  return raw.map((r) => ({ name: r.name, sharePct: (r.sharePct / sum) * 100 }));
}

/* =========================================================
   Core calculation + render
   ========================================================= */
function recalculate() {
  const rent = Number(document.getElementById("rent").value) || 0;
  const utilities = readUtilities();
  const utilitiesTotal = utilities.reduce((s, u) => s + u.amount, 0);
  const total = rent + utilitiesTotal;

  const roommates = readRoommates();
  const income = Number(document.getElementById("income").value) || 0;
  const threshold = Number(document.getElementById("threshold").value);
  document.getElementById("threshold-readout").textContent = `${threshold}%`;

  document.getElementById("out-rent").textContent = money(rent);
  document.getElementById("out-utilities").textContent = money(utilitiesTotal);
  document.getElementById("out-total").textContent = money(total);
  document.getElementById("out-heads").textContent = `${roommates.length} ${roommates.length === 1 ? "person" : "people"}`;

  const breakdown = document.getElementById("split-breakdown");
  breakdown.innerHTML = "";
  let yourShare = 0;
  roommates.forEach((r) => {
    const amount = total * (r.sharePct / 100);
    if (r.name === "You") yourShare = amount;
    const row = document.createElement("div");
    row.className = "sub-row" + (r.name === "You" ? " me" : "");
    row.innerHTML = `<span>${escapeHtml(r.name)}${roommates.length > 1 ? ` (${r.sharePct.toFixed(1)}%)` : ""}</span><span>${money(amount)}</span>`;
    breakdown.appendChild(row);
  });

  document.getElementById("out-share").textContent = money(yourShare);

  const stamp = document.getElementById("stamp");
  const stampText = document.getElementById("stamp-text");
  const verdictLine = document.getElementById("verdict-line");
  const pctOut = document.getElementById("out-pct");

  let sharePct = null;
  let isOverBudget = false;

  if (income > 0) {
    sharePct = (yourShare / income) * 100;
    pctOut.textContent = pct(sharePct);
    isOverBudget = sharePct > threshold;

    stamp.hidden = false;
    stamp.className = "stamp " + (isOverBudget ? "warn" : "ok");
    stampText.textContent = isOverBudget ? "OVER BUDGET" : "AFFORDABLE";

    verdictLine.textContent = isOverBudget
      ? `Your share is ${pct(sharePct)} of income — that's ${pct(sharePct - threshold)} over your ${threshold}% line.`
      : `Your share is ${pct(sharePct)} of income — comfortably under your ${threshold}% line.`;
  } else {
    stamp.hidden = true;
    pctOut.textContent = "—";
    verdictLine.textContent = "Add your income to see whether this share is affordable.";
  }

  return { rent, utilities, utilitiesTotal, total, roommates, yourShare, income, threshold, sharePct, isOverBudget };
}

/* =========================================================
   History table
   ========================================================= */
function verdictLabel(entry) {
  if (entry.sharePct == null) return { text: "No income entered", cls: "" };
  return entry.isOverBudget
    ? { text: "Over budget", cls: "warn" }
    : { text: "Affordable", cls: "ok" };
}

async function renderHistory() {
  const history = await Store.getHistory();
  const body = document.getElementById("history-body");
  body.innerHTML = "";

  if (history.length === 0) {
    body.innerHTML = `<tr class="empty-row"><td colspan="8">No entries yet — posted splits will collect here.</td></tr>`;
    return;
  }

  history.forEach((entry) => {
    const v = verdictLabel(entry);
    const tr = document.createElement("tr");
    tr.innerHTML = `
      <td>${entry.date}</td>
      <td>${money(entry.rent)}</td>
      <td>${money(entry.utilitiesTotal)}</td>
      <td>${entry.roommateCount}</td>
      <td>${money(entry.yourShare)}</td>
      <td>${entry.sharePct == null ? "—" : pct(entry.sharePct)}</td>
      <td>${v.text ? `<span class="verdict-pill ${v.cls}">${v.text}</span>` : "—"}</td>
      <td><button class="row-delete" aria-label="Delete entry" data-id="${entry.id}">×</button></td>
    `;
    body.appendChild(tr);
  });

  body.querySelectorAll(".row-delete").forEach((btn) => {
    btn.addEventListener("click", async () => {
      await Store.deleteEntry(btn.dataset.id);
      renderHistory();
    });
  });
}

function exportCsv(history) {
  if (history.length === 0) return;
  const headers = ["Date", "Rent", "Utilities Total", "Total Cost", "Roommates", "Your Share", "% of Income", "Verdict"];
  const rows = history.map((e) => {
    const v = verdictLabel(e);
    return [e.date, e.rent, e.utilitiesTotal, e.total, e.roommateCount, Math.round(e.yourShare), e.sharePct == null ? "" : e.sharePct.toFixed(1), v.text];
  });
  const csv = [headers, ...rows].map((r) => r.map(csvEscape).join(",")).join("\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `rent-ledger-${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

function csvEscape(v) {
  const s = String(v ?? "");
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

function escapeHtml(str) {
  const div = document.createElement("div");
  div.textContent = str;
  return div.innerHTML;
}

/* =========================================================
   Wire everything up
   ========================================================= */
function init() {
  initTheme();
  document.getElementById("receipt-date").textContent = todayStamp();

  addUtilityRow("Electricity");
  addUtilityRow("Wi-Fi / Internet");

  document.getElementById("add-utility").addEventListener("click", () => {
    addUtilityRow();
    recalculate();
  });

  document.getElementById("rent").addEventListener("input", recalculate);
  document.getElementById("income").addEventListener("input", recalculate);
  document.getElementById("threshold").addEventListener("input", recalculate);
  document.getElementById("roommate-count").addEventListener("input", () => {
    rebuildRoommateRows();
    recalculate();
  });
  document.getElementById("custom-split-toggle").addEventListener("change", () => {
    rebuildRoommateRows();
    recalculate();
  });

  document.getElementById("reset-form").addEventListener("click", () => {
    document.getElementById("ledger-form").reset();
    document.getElementById("utility-list").innerHTML = "";
    addUtilityRow("Electricity");
    addUtilityRow("Wi-Fi / Internet");
    rebuildRoommateRows();
    recalculate();
  });

  document.getElementById("ledger-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const result = recalculate();
    const entry = {
      id: `entry-${Date.now()}`,
      date: todayStamp(),
      rent: result.rent,
      utilitiesTotal: result.utilitiesTotal,
      total: result.total,
      roommateCount: result.roommates.length,
      yourShare: result.yourShare,
      sharePct: result.sharePct,
      isOverBudget: result.isOverBudget,
    };
    await Store.saveEntry(entry);
    renderHistory();
  });

  document.getElementById("export-csv").addEventListener("click", async () => {
    exportCsv(await Store.getHistory());
  });

  document.getElementById("clear-history").addEventListener("click", async () => {
    if (confirm("Clear all saved entries? This can't be undone.")) {
      await Store.clearAll();
      renderHistory();
    }
  });

  document.getElementById("storage-mode").textContent =
    `Storage: ${CONFIG.USE_BACKEND ? "server (Flask + SQLite)" : "local"}`;

  rebuildRoommateRows();
  recalculate();
  renderHistory();
}

document.addEventListener("DOMContentLoaded", init);
