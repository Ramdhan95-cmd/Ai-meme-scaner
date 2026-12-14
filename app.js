const API_SEARCH = "https://api.dexscreener.com/latest/dex/search?q=";
const STORAGE_KEY = "ai_meme_scanner_v1";

const state = {
  tab: "dash",
  chain: "all",
  sort: "vol",
  minLiq: 0,
  query: "",
  tokens: [],
  selectedKey: null,
  store: loadStore(),
};

function loadStore() {
  try {
    const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) || "null");
    if (raw && typeof raw === "object") return raw;
  } catch (_) {}
  return { cashUsd: 1000, watchlist: [], positions: {}, logs: [] };
}

function saveStore() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state.store));
}

function escapeHtml(str = "") {
  return String(str).replace(/[&<>"']/g, (m) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  }[m]));
}

function fmtMoney(n) {
  if (!Number.isFinite(n) || n <= 0) return "—";
  if (n >= 1e9) return "$" + (n / 1e9).toFixed(2) + "B";
  if (n >= 1e6) return "$" + (n / 1e6).toFixed(2) + "M";
  if (n >= 1e3) return "$" + (n / 1e3).toFixed(1) + "K";
  if (n >= 1) return "$" + n.toFixed(2);
  return "$" + n.toPrecision(3);
}

function scoreRisk(t) {
  const flags = [];
  let score = 15;
  if (t.liq < 10000) { score += 40; flags.push("Likuiditas sangat tipis (<$10K)"); }
  else if (t.liq < 50000) { score += 15; flags.push("Likuiditas menengah"); }
  if (t.mc > 0 && t.liq > 0 && t.mc / t.liq > 25) { score += 25; flags.push("Rasio MC/Liq tinggi"); }
  if (t.vol < 1000 && t.mc > 1e6) { score += 20; flags.push("Volume rendah vs MC"); }
  score = Math.min(95, score);
  const level = score >= 65 ? "high" : score >= 35 ? "mid" : "low";
  const label = score >= 65 ? "Risiko Tinggi" : score >= 35 ? "Sedang" : "Relatif Wajar";
  return { score, level, label, flags };
}

async function fetchTokens(q = "solana meme") {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 9000);
  try {
    const res = await fetch(API_SEARCH + encodeURIComponent(q), { signal: ctrl.signal });
    if (!res.ok) throw new Error("HTTP " + res.status);
    const data = await res.json();
    const pairs = Array.isArray(data.pairs) ? data.pairs : [];
    const map = new Map();
    for (const p of pairs) {
      if (!["solana", "bsc", "ethereum"].includes(p.chainId)) continue;
      const key = `${p.chainId}:${p.baseToken?.address}`;
      const liq = Number(p.liquidity?.usd || 0);
      const prev = map.get(key);
      if (!prev || liq > prev.liq) {
        map.set(key, {
          key,
          chain: p.chainId,
          address: p.baseToken?.address || "",
          symbol: p.baseToken?.symbol || "TOKEN",
          name: p.baseToken?.name || "Unknown",
          price: Number(p.priceUsd || 0),
          chg24: Number(p.priceChange?.h24 || 0),
          vol: Number(p.volume?.h24 || 0),
          liq,
          mc: Number(p.fdv || p.marketCap || 0),
          createdAt: Number(p.pairCreatedAt || 0),
          url: p.url || "",
        });
      }
    }
    state.tokens = [...map.values()];
    render();
  } catch (err) {
    toast("Gagal memuat DexScreener: " + err.message);
    render();
  } finally {
    clearTimeout(timer);
  }
}

function filteredTokens() {
  return state.tokens
    .filter((t) => state.chain === "all" || t.chain === state.chain)
    .filter((t) => t.liq >= state.minLiq)
    .sort((a, b) => {
      if (state.sort === "up") return b.chg24 - a.chg24;
      if (state.sort === "new") return b.createdAt - a.createdAt;
      return b.vol - a.vol;
    });
}

function render() {
  const view = document.getElementById("view");
  const list = filteredTokens();

  if (state.tab === "sim") {
    const posEntries = Object.entries(state.store.positions);
    let equity = state.store.cashUsd;
    const rows = posEntries.map(([key, pos]) => {
      const live = state.tokens.find((t) => t.key === key);
      const price = live?.price || pos.avgPrice;
      const val = pos.qty * price;
      equity += val;
      const pnlPct = pos.avgPrice > 0 ? ((price - pos.avgPrice) / pos.avgPrice) * 100 : 0;
      return `<div class="row">
        <div><b>${escapeHtml(pos.symbol)}</b><div class="mu">${pos.qty.toFixed(2)} @ ${fmtMoney(pos.avgPrice)}</div></div>
        <div class="rt"><div>${fmtMoney(val)}</div><div class="${pnlPct >= 0 ? "up" : "dn"}">${pnlPct >= 0 ? "+" : ""}${pnlPct.toFixed(1)}%</div></div>
      </div>`;
    }).join("") || `<p class="mu">Belum ada posisi simulasi. Klik token lalu beli (simulasi).</p>`;

    view.innerHTML = `
      <div class="tiles">
        <div><span>Cash Simulasi</span><b>${fmtMoney(state.store.cashUsd)}</b></div>
        <div><span>Est. Equity</span><b>${fmtMoney(equity)}</b></div>
        <div><span>Posisi Aktif</span><b>${posEntries.length}</b></div>
      </div>
      <div class="box"><h3 style="margin-bottom:8px">Portfolio Simulasi</h3>${rows}</div>
    `;
    return;
  }

  if (state.tab === "watch") {
    const watchList = state.tokens.filter((t) => state.store.watchlist.includes(t.key));
    view.innerHTML = `<div class="box"><h3 style="margin-bottom:8px">Watchlist (${watchList.length})</h3>` +
      (watchList.map(cardHtml).join("") || `<p class="mu">Belum ada token di watchlist.</p>`) + `</div>`;
    bindCards();
    return;
  }

  const totalVol = list.reduce((s, t) => s + t.vol, 0);
  const upCount = list.filter((t) => t.chg24 > 0).length;

  view.innerHTML = `
    <div class="tiles">
      <div><span>Token</span><b>${list.length}</b></div>
      <div><span>Volume 24j</span><b>${fmtMoney(totalVol)}</b></div>
      <div><span>Naik 24j</span><b>${upCount}/${list.length || 0}</b></div>
    </div>
    <div class="sub">
      <span class="mu">Filter likuiditas:</span>
      ${[0, 10000, 50000].map((v) =>
        `<button class="chip ${state.minLiq === v ? "on" : ""}" data-liq="${v}">${v === 0 ? "Semua Liq" : "Liq ≥ $" + v / 1000 + "K"}</button>`
      ).join("")}
    </div>
    ${list.slice(0, 30).map(cardHtml).join("") || `<div class="box"><p class="mu">Tidak ada token yang cocok dengan filter.</p></div>`}
  `;
  bindCards();
}

function cardHtml(t) {
  const risk = scoreRisk(t);
  const chgClass = t.chg24 >= 0 ? "up" : "dn";
  return `<button class="card" data-k="${escapeHtml(t.key)}">
    <div class="av">${escapeHtml(t.symbol.slice(0, 1).toUpperCase())}</div>
    <div>
      <div class="sym">${escapeHtml(t.symbol)} <span class="tag">${escapeHtml(t.chain)}</span> <span class="risk-pill ${risk.level}">${risk.label}</span></div>
      <div class="nm">${escapeHtml(t.name)}</div>
      <div class="meta"><span>Vol <b>${fmtMoney(t.vol)}</b></span><span>Liq <b>${fmtMoney(t.liq)}</b></span><span>MC <b>${fmtMoney(t.mc)}</b></span></div>
    </div>
    <div class="rt">
      <div>${fmtMoney(t.price)}</div>
      <div class="${chgClass}">${t.chg24 >= 0 ? "+" : ""}${t.chg24.toFixed(2)}%</div>
    </div>
  </button>`;
}

function bindCards() {
  document.querySelectorAll(".card[data-k]").forEach((el) => {
    el.addEventListener("click", () => openSheet(el.dataset.k));
  });
}

function openSheet(key) {
  const t = state.tokens.find((x) => x.key === key);
  if (!t) return;
  state.selectedKey = key;
  const risk = scoreRisk(t);
  const ev = evaluateToken(t);
  const isWatched = state.store.watchlist.includes(key);
  const sheet = document.getElementById("sheet");
  const panel = document.getElementById("panel");
  panel.innerHTML = `
    <div style="display:flex;justify-content:space-between;align-items:center;gap:8px">
      <div><h2>${escapeHtml(t.symbol)}</h2><div class="mu">${escapeHtml(t.name)} · ${escapeHtml(t.chain)}</div></div>
      <div style="display:flex;gap:6px">
        <button class="btn" id="watchBtn">${isWatched ? "★ Watchlist" : "☆ Watchlist"}</button>
        <button class="btn" id="closeSheet">✕</button>
      </div>
    </div>
    <div class="grid2">
      <div class="stat"><span>Harga</span><b>${fmtMoney(t.price)}</b></div>
      <div class="stat"><span>Skor Risiko</span><b class="${risk.level === "high" ? "dn" : risk.level === "mid" ? "up" : "up"}">${risk.score}/100 (${risk.label})</b></div>
    </div>
    <div class="verdict ${ev.verdictCls}">
  <b>${escapeHtml(ev.verdictTitle)}</b>
  <div>${escapeHtml(ev.reasons.join(" · "))}</div>
</div>
<div class="section-lbl">Fundamental</div>
<div class="kv">
  <div><span>Umur Pair</span><b>${escapeHtml(ev.ageText)}</b></div>
  <div><span>Vol / Liq</span><b>${escapeHtml(ev.volLiqText)}</b></div>
  <div><span>MC / Liq</span><b>${escapeHtml(ev.mcLiqText)}</b></div>
  <div><span>Status Harga</span><b>${t.price > 0 ? "Aktif" : "Kosong"}</b></div>
</div>
<div class="section-lbl">Tokenomik (Estimasi)</div>
<div class="kv">
  <div><span>Est. Supply (MC/Harga)</span><b>${escapeHtml(ev.estSupplyText)}</b></div>
  <div><span>FDV / MC</span><b>${escapeHtml(ev.fdvMcRatio)}</b></div>
</div>
<div class="mu" style="font-size:11px;margin-top:6px">
  Mint/Freeze authority, LP lock, &amp; top holders belum otomatis—cek manual sebelum entry nyata.
</div>
    <ul style="padding-left:18px;font-size:13px;color:var(--mu)">${risk.flags.map((f) => `<li>${escapeHtml(f)}</li>`).join("") || "<li>Tidak ada anomali dasar terdeteksi.</li>"}</ul>
    <input class="amt" id="simUsd" type="number" min="1" step="1" value="100" placeholder="Nominal simulasi (USD)">
    <div class="grid2">
      <button class="btn buy" id="buySim">Beli (Simulasi)</button>
      <button class="btn sell" id="sellSim">Jual Semua (Simulasi)</button>
    </div>
  `;
  sheet.hidden = false;
  document.body.classList.add("lock");

  panel.querySelector("#closeSheet").onclick = closeSheet;
  panel.querySelector("#watchBtn").onclick = () => {
    const idx = state.store.watchlist.indexOf(key);
    if (idx >= 0) state.store.watchlist.splice(idx, 1);
    else state.store.watchlist.push(key);
    saveStore();
    openSheet(key);
  };
  panel.querySelector("#buySim").onclick = () => {
    const usd = Number(panel.querySelector("#simUsd").value || 0);
    if (usd <= 0 || usd > state.store.cashUsd || t.price <= 0) return toast("Saldo atau harga tidak valid.");
    const qty = usd / t.price;
    const prev = state.store.positions[key] || { symbol: t.symbol, qty: 0, avgPrice: t.price };
    const totalQty = prev.qty + qty;
    prev.avgPrice = ((prev.qty * prev.avgPrice) + usd) / totalQty;
    prev.qty = totalQty;
    state.store.positions[key] = prev;
    state.store.cashUsd -= usd;
    saveStore();
    toast(`Simulasi beli ${t.symbol} $${usd}`);
  };
  panel.querySelector("#sellSim").onclick = () => {
    const pos = state.store.positions[key];
    if (!pos || pos.qty <= 0 || t.price <= 0) return toast("Tidak ada posisi untuk dijual.");
    const usd = pos.qty * t.price;
    state.store.cashUsd += usd;
    delete state.store.positions[key];
    saveStore();
    toast(`Simulasi jual ${t.symbol} (+$${usd.toFixed(2)})`);
  };
}

function closeSheet() {
  document.getElementById("sheet").hidden = true;
  document.body.classList.remove("lock");
}

function toast(msg) {
  const el = document.getElementById("toast");
  el.textContent = msg;
  el.classList.add("show");
  clearTimeout(toast._t);
  toast._t = setTimeout(() => el.classList.remove("show"), 2400);
}

document.getElementById("sf").addEventListener("submit", (e) => {
  e.preventDefault();
  const q = document.getElementById("q").value.trim() || "solana meme";
  fetchTokens(q);
});

document.getElementById("chips").addEventListener("click", (e) => {
  const btn = e.target.closest("[data-chain]");
  if (!btn) return;
  state.chain = btn.dataset.chain;
  document.querySelectorAll("#chips .chip").forEach((c) => c.classList.toggle("on", c === btn));
  render();
});

document.getElementById("nav").addEventListener("click", (e) => {
  const btn = e.target.closest("[data-tab]");
  if (!btn) return;
  state.tab = btn.dataset.tab;
  document.querySelectorAll("#nav button").forEach((b) => b.classList.toggle("on", b === btn));
  render();
});

document.addEventListener("click", (e) => {
  const liqBtn = e.target.closest("[data-liq]");
  if (liqBtn) {
    state.minLiq = Number(liqBtn.dataset.liq);
    render();
  }
});

fetchTokens();
