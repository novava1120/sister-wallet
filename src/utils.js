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
