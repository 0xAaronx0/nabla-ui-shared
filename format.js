// Shared pure formatters for the Nabla preview UIs.
// Consumed as a git submodule (src/shared) by both nabla-hyperevm-ui and
// nabla-multichain-ui. These were byte-identical in both apps — edit HERE only,
// then bump the submodule pointer in each app. See README.md.

export const fmtUsd = (n, compact = true) => {
  if (n == null || isNaN(n)) return "—";
  const sign = n < 0 ? "−" : "";
  const a = Math.abs(n);
  if (compact && a >= 1_000_000) return sign + "$" + (a / 1_000_000).toFixed(2) + "M";
  if (compact && a >= 10_000) return sign + "$" + (a / 1_000).toFixed(1) + "K";
  const dp = a >= 1_000 ? 0 : 2;
  return sign + "$" + a.toLocaleString("en-US", { maximumFractionDigits: dp, minimumFractionDigits: a < 100 ? 2 : 0 });
};

// HTML-escape untrusted strings (subgraph token names/symbols, on-chain symbol())
// before they enter an innerHTML template — defangs the DOM-XSS sinks.
export const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

export const fmtAmt = (n, sym) => {
  if (n == null || isNaN(n)) return "—";
  const dp = n === 0 ? 0 : n < 0.01 ? 6 : n < 1 ? 4 : n < 1000 ? 2 : 1;
  return n.toLocaleString("en-US", { maximumFractionDigits: dp }) + (sym ? " " + sym : "");
};

export const fmtTok = (n) => {
  if (n == null || isNaN(n)) return "—";
  if (n >= 1_000_000) return (n / 1_000_000).toFixed(1) + "M";
  if (n >= 1_000) return (n / 1_000).toFixed(1) + "k";
  return fmtAmt(n);
};

export const fmtPct = (n, dp = 1) => (n == null || isNaN(n)) ? "—" : n.toFixed(dp) + "%";
export const fmtInt = (n) => (n == null || isNaN(n)) ? "—" : Math.floor(n).toLocaleString("en-US");
export const aprPair = (a, b) => fmtPct(a) + ' <span class="apr-7d">/ ' + fmtPct(b) + "</span>";

export const fmtCountdown = (ms) => {
  const s = Math.max(0, Math.ceil(ms / 1000));
  const m = Math.floor(s / 60);
  const h = Math.floor(m / 60);
  if (h >= 48) return Math.floor(h / 24) + "d " + (h % 24) + "h";
  if (m >= 60) return h + "h " + (m % 60) + "m";
  return m + ":" + String(s % 60).padStart(2, "0");
};
