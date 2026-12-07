// Small shared helpers: formatting, escaping, ids, URLs.
export const money = (n) => (n < 0 ? "-" : "") + "NT$" + Math.abs(Math.round(+n || 0)).toLocaleString("en-US");

export const esc = (s) =>
  String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

export const uid = () =>
  (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2)).replace(/[^a-zA-Z0-9-]/g, "");

// Only allow http(s) links to be rendered as href
export const safeUrl = (u) => (/^https?:\/\//i.test(u || "") ? u : "");

// De-identify an email for display: "ab***@gmail.com"
export function maskEmail(email) {
  const [name, domain] = String(email || "").split("@");
  if (!domain) return "";
  return `${name.slice(0, 2)}***@${domain}`;
}

export const sum = (arr, f = (x) => x) => arr.reduce((n, x) => n + (+f(x) || 0), 0);

// Per-piece price shown with at most one decimal, e.g. NT$33.3
export const unitMoney = (n) => "NT$" + (Math.round((+n || 0) * 10) / 10).toLocaleString("en-US", { maximumFractionDigits: 1 });

// Pieces received from a deal note: 買二送一 / 買2送1 / 2+1 → 3 (0 when not recognised)
const CN = { 一: 1, 二: 2, 兩: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9, 十: 10 };
const toNum = (t) => (/^\d+$/.test(t) ? +t : CN[t] || 0);
export function dealPieces(note = "") {
  const m = note.match(/買\s*(\d+|[一二兩三四五六七八九十])\s*送\s*(\d+|[一二兩三四五六七八九十])/) || note.match(/(\d+)\s*\+\s*(\d+)/);
  return m ? toNum(m[1]) + toNum(m[2]) : 0;
}
