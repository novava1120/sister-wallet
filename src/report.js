// Monthly report export: Excel-friendly CSV and a printable page (save as PDF / share)
// Two versions: 完整 (every 記帳 and all money sources) and one for the first money source
// (e.g. mom): only spending taken from the monthly allowance, measured against that source's amount alone.
import { state, payerName, entriesIn, deductedIn, allowanceOf, balanceOf, cumulative, wallets, walletUse, walletCumulative, walletAllowance, owes } from "./store.js";
import { CATS, catLabel } from "./constants.js";
import { fmtDate, fmtMonth } from "./dates.js";
import { esc, money, sum } from "./utils.js";

const fundText = (e) => (e.fund === "allowance" ? "從每月金流扣" : `${payerName(e.bearerId)}負擔`);
const payText = (e) => (e.pay === "payer" ? `${payerName(e.payerId)}付款` : "現金");
const settleText = (e) => (owes(e) ? (e.settled ? "已結清" : "待結清") : "");
const promoText = (e) => (e.promo ? [e.promoNote, e.promoQty ? `${e.promoQty} 件` : "", e.unitPrice ? `單件約 ${e.unitPrice}` : ""].filter(Boolean).join(" ") : "");

// Everything both formats need, in date order (oldest first, like a ledger)
function build(ym, kind) {
  const all = entriesIn(ym).slice().reverse();
  const main = wallets()[0];
  if (kind === "main") {
    const list = all.filter((e) => e.fund === "allowance");
    const base = walletAllowance(ym, main.id);
    const spent = sum(list, (e) => e.amount);
    return {
      title: `${fmtMonth(ym)} ${main.name} 報表`,
      list,
      summary: [
        [`${main.name} 本月可用金流`, base],
        ["從每月金流扣的花費", spent],
        [`${main.name} 本月餘額`, base - spent],
      ],
      note: `只列「從每月金流扣」的記帳，以 ${main.name} 的每月金額計算${wallets().length > 1 ? "（不含其他來源的金額）" : ""}。`,
    };
  }
  const multi = wallets().length > 1;
  const cum = walletCumulative(ym);
  return {
    title: `${fmtMonth(ym)} 完整報表`,
    list: all,
    summary: [
      ["本月可用金流" + (multi ? "（合計）" : ""), allowanceOf(ym)],
      ...(multi ? walletUse(ym).flatMap((w) => [[`　${w.name} 可用`, w.avail], [`　${w.name} 已扣`, w.used], [`　${w.name} 本月餘額`, w.balance], [`　${w.name} 累積餘額`, cum[w.id]]]) : []),
      ["從每月金流扣的花費", deductedIn(ym)],
      ["家人負擔的花費", sum(all.filter((e) => e.fund === "payer"), (e) => e.amount)],
      ["本月花費合計", sum(all, (e) => e.amount)],
      ["本月餘額", balanceOf(ym)],
      ["累積餘額", cumulative(ym)],
    ],
    note: "列出本月所有記帳（含家人負擔）。",
  };
}

/* ---------- CSV ---------- */
const cell = (v) => {
  let s = String(v ?? "");
  // Excel runs text that starts with = + - @ as a formula; prefix such text (numbers stay as they are)
  if (typeof v === "string" && /^[=+\-@\t\r]/.test(s)) s = "'" + s;
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

export function downloadCsv(ym, kind) {
  const r = build(ym, kind);
  const rows = [
    ["家用金流", r.title],
    [r.note],
    [],
    ...r.summary.map(([k, v]) => [k.trim(), v]),
    [],
    ["日期", "名稱", "分類", "金額", "由誰負擔", "實際付款", "結清", "購買通路", "活動", "備註"],
    ...r.list.map((e) => [e.date, e.name, catLabel(e.cat), +e.amount || 0, fundText(e), payText(e), settleText(e), e.store || "", promoText(e), e.note || ""]),
    ["", "合計", "", sum(r.list, (e) => e.amount)],
  ];
  // BOM so Excel opens the Chinese text correctly
  const blob = new Blob(["﻿" + rows.map((row) => row.map(cell).join(",")).join("\r\n")], { type: "text/csv;charset=utf-8" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `家用金流_${ym}_${kind === "main" ? wallets()[0].name : "完整"}.csv`;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => {
    URL.revokeObjectURL(a.href);
    a.remove();
  }, 1000);
}

/* ---------- printable page (PDF) ---------- */
export function printReport(ym, kind) {
  const r = build(ym, kind);
  const byCat = CATS.map((c) => ({ label: c.label, value: sum(r.list.filter((e) => (e.cat || "other") === c.id), (e) => e.amount) })).filter((c) => c.value);
  const root = document.createElement("div");
  root.id = "printRoot";
  root.innerHTML = `
    <h1>家用金流・${esc(r.title)}</h1>
    <p class="pnote">${esc(r.note)}</p>
    <table class="psum">${r.summary.map(([k, v]) => `<tr><th>${esc(k)}</th><td class="${v < 0 ? "pneg" : ""}">${money(v)}</td></tr>`).join("")}</table>
    ${byCat.length ? `<h2>分類</h2><table class="psum">${byCat.map((c) => `<tr><th>${esc(c.label)}</th><td>${money(c.value)}</td></tr>`).join("")}</table>` : ""}
    <h2>明細（${r.list.length} 筆）</h2>
    <table class="plist">
      <thead><tr><th>日期</th><th>名稱</th><th>分類</th><th>負擔／付款</th><th>備註</th><th class="r">金額</th></tr></thead>
      <tbody>${r.list.map((e) => `<tr>
        <td class="nw">${esc(fmtDate(e.date))}</td>
        <td>${esc(e.name)}${e.store ? `<br><small>${esc(e.store)}</small>` : ""}</td>
        <td>${esc(catLabel(e.cat))}</td>
        <td>${esc(fundText(e))}<br><small>${esc([payText(e), settleText(e)].filter(Boolean).join("・"))}</small></td>
        <td>${esc([promoText(e), e.note].filter(Boolean).join("；"))}</td>
        <td class="r nw">${money(e.amount)}</td></tr>`).join("") || `<tr><td colspan="6">這個月沒有記帳</td></tr>`}</tbody>
      <tfoot><tr><th colspan="5" class="r">合計</th><td class="r nw">${money(sum(r.list, (e) => e.amount))}</td></tr></tfoot>
    </table>`;
  document.getElementById("printRoot")?.remove();
  document.body.appendChild(root);
  document.body.classList.add("printing");
  const done = () => {
    document.body.classList.remove("printing");
    root.remove();
    window.removeEventListener("afterprint", done);
  };
  window.addEventListener("afterprint", done);
  // Let the browser lay the page out before opening the print dialog
  setTimeout(() => window.print(), 50);
}

export const reportTitle = (ym, kind) => build(ym, kind).title;
