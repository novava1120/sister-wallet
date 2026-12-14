// Read-only detail sheets for a 記帳 or 需求: tap a row to read it first, then 編輯 if needed
import { get, payerName, whoName, owes } from "../store.js";
import { catLabel, catColor } from "../constants.js";
import { fmtDate } from "../dates.js";
import { esc, money, unitMoney, safeUrl } from "../utils.js";
import { sheet, closeSheet, toast } from "./sheet.js";
import { hydratePhotos } from "./photos.js";
import { formEntry, formNeed, audit } from "./forms.js";
import { entryRow } from "./views.js";
import { state } from "../store.js";
import { sum } from "../utils.js";

// One label/value line; skipped when the value is empty
const line = (label, value) => (value ? `<div class="dl"><dt>${label}</dt><dd>${value}</dd></div>` : "");

// Full-width photos, each loaded on demand
const photos = (ids = []) =>
  ids.length ? `<div class="dphotos">${ids.map((id) => `<img class="bigphoto" data-photo="${esc(id)}" alt="照片">`).join("")}</div>` : "";

const buttons = (editable) => `<div class="acts">
  ${editable ? `<button class="btn ghost" id="dEdit">編輯</button>` : ""}
  <button class="btn" id="dClose">關閉</button></div>`;

function show(title, body, onEdit) {
  sheet(title, body, (root) => {
    hydratePhotos(root);
    root.querySelector("#dClose").onclick = closeSheet;
    const ed = root.querySelector("#dEdit");
    if (ed) ed.onclick = onEdit;
  });
}

export function entryDetail(id) {
  const e = get("entries", id);
  if (!e) return toast("找不到這筆記帳");
  const fund = e.fund === "allowance" ? "從每月金流扣" : `${esc(payerName(e.bearerId))}負擔`;
  const pay = e.pay === "payer" ? `${esc(payerName(e.payerId))}付款` : "現金";
  const promo = e.promo
    ? [esc(e.promoNote), e.promoQty ? `${e.promoQty} 件` : "", e.unitPrice ? `單件約 <span class="num">${unitMoney(e.unitPrice)}</span>` : ""].filter(Boolean).join("・")
    : "";
  const settle = owes(e)
    ? e.settled
      ? `<span class="ok">已結清</span>${e.settledAt ? `・<span class="num">${esc(fmtDate(e.settledAt))}</span>` : ""}`
      : `<span class="warnt">待結清</span>（妹妹要還${esc(payerName(e.payerId))}）`
    : "";
  const need = e.needId ? get("needs", e.needId) : null;
  show("記帳明細", `
    <div class="dhead"><span class="tag" style="--tc:${catColor(e.cat)}">${esc(catLabel(e.cat))}</span><b>${esc(e.name)}</b></div>
    <p class="damt num">${money(e.amount)}</p>
    <dl class="dlist">
      ${line("日期", `<span class="num">${esc(fmtDate(e.date))}</span>`)}
      ${line("由誰負擔", fund)}
      ${line("實際付款", pay)}
      ${line("結清", settle)}
      ${line("購買通路", esc(e.store))}
      ${line("活動", promo || "")}
      ${line("來自需求", need ? esc(need.name) : "")}
    </dl>
    ${e.note ? `<p class="note">${esc(e.note)}</p>` : ""}
    ${photos(e.photoIds)}
    ${audit(e)}
    ${buttons(true)}`, () => formEntry(id));
}

export function needDetail(id) {
  const n = get("needs", id);
  if (!n) return toast("找不到這個需求");
  const url = safeUrl(n.url);
  const status = n.done
    ? `<span class="ok">已購買</span>${n.boughtDate ? `・${esc(n.buyerId ? payerName(n.buyerId) : "妹妹自己")}買・<span class="num">${esc(fmtDate(n.boughtDate))}</span>` : ""}`
    : "待購買";
  show("需求明細", `
    <div class="dhead"><span class="tag" style="--tc:${catColor(n.cat)}">${esc(catLabel(n.cat))}</span><b>${esc(n.name)}</b></div>
    <p class="damt num">${n.done && n.actualAmount ? money(n.actualAmount) : n.est ? "約 " + money(n.est) : ""}</p>
    <dl class="dlist">
      ${line("狀態", status)}
      ${line("數量", n.qty ? `${esc(n.qty)} ${esc(n.unit || "個")}` : "")}
      ${line("預估金額", n.est ? `<span class="num">${money(n.est)}</span>` : "")}
      ${line("實付金額", n.done && n.actualAmount ? `<span class="num">${money(n.actualAmount)}</span>` : "")}
      ${line("付款方式", n.done ? "" : n.pay === "payer" ? `${esc(payerName(n.payerId) || "負擔人")}付款` : "現金")}
      ${line("提出的人", esc(whoName(n.createdBy)))}
      ${line("網址", url ? `<a href="${esc(url)}" target="_blank" rel="noopener noreferrer">開啟網址 ↗</a>` : "")}
    </dl>
    ${n.note ? `<p class="note">${esc(n.note)}</p>` : ""}
    ${photos(n.photoIds)}
    ${audit(n)}
    ${buttons(!n.done)}`, () => formNeed(id));
}

// Calendar day: that day's 記帳; tap one to see its details
export function dayDetail(iso) {
  const list = state.entries.filter((e) => e.date === iso).sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0));
  sheet(fmtDate(iso), `
    <p class="damt num">${money(sum(list, (e) => e.amount))}</p>
    <div class="list">${list.map((e) => entryRow(e)).join("") || '<p class="empty">這天沒有記帳</p>'}</div>
    <div class="acts"><button class="btn" id="dClose">關閉</button></div>`, (root) => {
    root.querySelector("#dClose").onclick = closeSheet;
    root.querySelectorAll("[data-entry]").forEach((b) => (b.onclick = () => entryDetail(b.dataset.entry)));
  });
}
