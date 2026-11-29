// Date helpers. Dates are stored as "YYYY-MM-DD", months as "YYYY-MM" (Asia/Taipei).
const DOW = ["SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT"];

// Today's date in Taiwan time, whatever the device timezone is
export function today() {
  const p = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Taipei", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
  return p; // en-CA gives YYYY-MM-DD
}
export const thisMonth = () => today().slice(0, 7);

// "2026-11-20" → "2026/11/20 FRI"
export function fmtDate(iso) {
  if (!iso) return "";
  const [y, m, d] = iso.split("-").map(Number);
  return `${iso.replaceAll("-", "/")} ${DOW[new Date(Date.UTC(y, m - 1, d)).getUTCDay()]}`;
}
// "2026-11" → "2026/11"
export const fmtMonth = (ym) => (ym || "").replace("-", "/");

export function addMonths(ym, n) {
  let [y, m] = ym.split("-").map(Number);
  m += n;
  y += Math.floor((m - 1) / 12);
  m = ((m - 1) % 12 + 12) % 12 + 1;
  return `${y}-${String(m).padStart(2, "0")}`;
}

// Inclusive list of months from a to b
export function monthsBetween(a, b) {
  const out = [];
  for (let m = a; m <= b && out.length < 600; m = addMonths(m, 1)) out.push(m);
  return out;
}
