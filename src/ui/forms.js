// Add / edit forms shown in the bottom sheet
import * as store from "../store.js";
import { payers, get, paysOf, whoName } from "../store.js";
import { CATS, UNITS, CYCLES } from "../constants.js";
import { today, thisMonth, fmtDate } from "../dates.js";
import { esc } from "../utils.js";
import { sheet, closeSheet, toast, attempt, confirmBtn, val } from "./sheet.js";
import { UI, rerender } from "./state.js";

/* ---------- field helpers ---------- */
const field = (label, inner, extra = "") => `<label class="f ${extra}"><span>${label}</span>${inner}</label>`;

const payerSelect = (id, sel, allowNone = false) => `<select id="${id}">
  ${allowNone ? `<option value="">未指定</option>` : ""}
  ${payers().map((p) => `<option value="${esc(p.id)}" ${p.id === sel ? "selected" : ""}>${esc(p.name)}</option>`).join("")}
  ${!payers().length && !allowNone ? `<option value="">請先到「設定」新增負擔人</option>` : ""}
</select>`;

const catSelect = (sel) => `<select id="fCat">${CATS.map((c) => `<option value="${c.id}" ${c.id === (sel || "food") ? "selected" : ""}>${c.label}</option>`).join("")}</select>`;

// Two-option radio group; the payer <select> next to it only shows for the "payer" option
function choice(name, label, opts, value, selectHtml) {
  return `<fieldset class="f"><legend>${label}</legend>
    <div class="seg">${opts.map(([v, l]) => `<label><input type="radio" name="${name}" value="${v}" ${v === value ? "checked" : ""}><span>${l}</span></label>`).join("")}</div>
    <div class="sub" data-for="${name}" ${value === "payer" ? "" : "hidden"}>${selectHtml}</div>
  </fieldset>`;
}
function wireChoices(root) {
  root.querySelectorAll('input[type="radio"]').forEach((r) =>
    r.addEventListener("change", () => {
      const sub = root.querySelector(`.sub[data-for="${r.name}"]`);
      if (sub) sub.hidden = r.value !== "payer";
    }));
}
const radio = (name) => document.querySelector(`input[name="${name}"]:checked`)?.value;
const num = (id) => {
  const v = val(id);
  return v === "" ? 0 : Math.round(+v * 100) / 100;
};

// "姐姐 新增於 2026/11/29 SUN 14:05・媽媽 修改於 …" (cloud mode only)
function audit(doc) {
  if (!doc?.createdBy && !doc?.updatedBy) return "";
  const at = (ms) => {
    if (!ms) return "";
    const d = new Date(ms);
    const date = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Taipei" }).format(d);
    const time = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Taipei", hour: "2-digit", minute: "2-digit", hour12: false }).format(d);
    return `${fmtDate(date)} ${time}`;
  };
  const parts = [];
  if (doc.createdBy) parts.push(`${whoName(doc.createdBy)} 新增於 ${at(doc.createdAt)}`);
  if (doc.updatedBy) parts.push(`${whoName(doc.updatedBy)} 最後修改於 ${at(doc.updatedAt)}`);
  return `<p class="hint audit num">${esc(parts.join("・"))}</p>`;
}

const footer = (editing, delLabel = "刪除") => `<div class="acts">
  ${editing ? `<button class="btn ghost danger" id="fDel">${delLabel}</button>` : ""}
  <button class="btn" id="fSave">儲存</button></div>`;

/* ---------- ＋ menu ---------- */
export function openAddMenu() {
  sheet("要新增什麼？", `<div class="pick">
    <button class="pickbtn" id="pkEntry"><b>新增記帳</b><small>已經花掉的錢</small></button>
    <button class="pickbtn" id="pkNeed"><b>新增需求</b><small>想買、需要買的東西</small></button>
  </div>`, () => {
    document.getElementById("pkEntry").onclick = () => formEntry();
    document.getElementById("pkNeed").onclick = () => formNeed();
  });
}

/* ---------- 記帳 ---------- */
// preset: default values (e.g. from a need); onSaved(entryId) runs after saving a new entry
export function formEntry(id = null, preset = {}, onSaved) {
  const e = id ? get("entries", id) : { fund: "allowance", pay: "cash", date: today(), cat: "food", ...preset };
  if (!e) return toast("找不到這筆記帳");
  sheet(id ? "編輯記帳" : "新增記帳", `
    ${field("名稱", `<input id="fName" value="${esc(e.name)}" placeholder="例如：午餐、捷運儲值" maxlength="60">`)}
    ${field("金額（NT$）", `<input id="fAmt" type="number" inputmode="decimal" min="0" value="${e.amount ?? ""}" placeholder="0">`)}
    ${choice("fund", "這筆錢由誰負擔", [["allowance", "從每月金流扣"], ["payer", "負擔人"]], e.fund, payerSelect("fBearer", e.bearerId))}
    <div class="row2">
      ${field("分類", catSelect(e.cat))}
      ${field("日期", `<input id="fDate" type="date" value="${esc(e.date)}">`)}
    </div>
    ${choice("pay", "實際付款方式", [["cash", "現金"], ["payer", "負擔人付款"]], e.pay || "cash", payerSelect("fPayer", e.payerId))}
    ${field("備註（選填）", `<textarea id="fNote" rows="2" maxlength="300" placeholder="例如：同學聚餐，3 人平分">${esc(e.note)}</textarea>`)}
    ${id ? audit(e) : ""}
    ${footer(!!id)}`, (root) => {
    wireChoices(root);
    document.getElementById("fSave").onclick = () => {
      const doc = {
        name: val("fName"), amount: num("fAmt"), cat: val("fCat"), date: val("fDate"),
        fund: radio("fund"), pay: radio("pay"), note: val("fNote"),
      };
      doc.bearerId = doc.fund === "payer" ? val("fBearer") : "";
      doc.payerId = doc.pay === "payer" ? val("fPayer") : "";
      if (!doc.name) return toast("請輸入名稱");
      if (!(doc.amount > 0)) return toast("請輸入金額");
      if (!doc.date) return toast("請選日期");
      if (doc.fund === "payer" && !doc.bearerId) return toast("請選負擔人");
      const needId = e.needId || preset.needId;
      if (needId) doc.needId = needId;
      if (id) {
        attempt(store.put("entries", id, doc));
      } else {
        const newId = store.add("entries", doc);
        onSaved?.(newId);
        // Jump to the month just recorded so the new entry is visible
        UI.month = doc.date.slice(0, 7);
      }
      closeSheet();
      toast(id ? "已更新" : "已記帳");
      rerender();
    };
    if (id) confirmBtn(document.getElementById("fDel"), () => {
      attempt(store.del("entries", id));
      closeSheet();
      toast("已刪除");
    });
  });
}

/* ---------- 需求 ---------- */
export function formNeed(id = null) {
  const n = id ? get("needs", id) : { qty: 1, unit: "個", cat: "other", pay: "cash" };
  if (!n) return toast("找不到這個需求");
  sheet(id ? "編輯需求" : "新增需求", `
    ${field("名稱", `<input id="fName" value="${esc(n.name)}" placeholder="例如：洗髮精" maxlength="60">`)}
    <div class="row2">
      ${field("數量", `<div class="qty"><input id="fQty" type="number" inputmode="numeric" min="1" value="${n.qty ?? 1}"><select id="fUnit">${UNITS.map((u) => `<option ${u === n.unit ? "selected" : ""}>${u}</option>`).join("")}</select></div>`)}
      ${field("預估金額（NT$）", `<input id="fEst" type="number" inputmode="decimal" min="0" value="${n.est ?? ""}" placeholder="0">`)}
    </div>
    ${field("分類", catSelect(n.cat))}
    ${field("網址（選填）", `<input id="fUrl" type="url" inputmode="url" value="${esc(n.url)}" placeholder="https://">`)}
    ${choice("pay", "實際付款方式", [["cash", "現金"], ["payer", "負擔人付款"]], n.pay || "cash", payerSelect("fPayer", n.payerId, true))}
    ${field("備註（選填）", `<textarea id="fNote" rows="2" maxlength="300">${esc(n.note)}</textarea>`)}
    ${id ? audit(n) : ""}
    ${footer(!!id)}`, (root) => {
    wireChoices(root);
    document.getElementById("fSave").onclick = () => {
      const url = val("fUrl");
      const doc = {
        name: val("fName"), qty: Math.max(1, Math.round(num("fQty")) || 1), unit: val("fUnit"),
        est: num("fEst"), cat: val("fCat"), url, pay: radio("pay"), note: val("fNote"),
      };
      doc.payerId = doc.pay === "payer" ? val("fPayer") : "";
      if (!doc.name) return toast("請輸入名稱");
      if (url && !/^https?:\/\//i.test(url)) return toast("網址要以 http:// 或 https:// 開頭");
      if (id) attempt(store.put("needs", id, { ...n, ...doc }));
      else store.add("needs", { ...doc, done: false });
      closeSheet();
      toast(id ? "已更新" : "已新增需求");
    };
    if (id) confirmBtn(document.getElementById("fDel"), () => {
      attempt(store.del("needs", id));
      closeSheet();
      toast("已刪除");
    });
  });
}

// Mark a need as bought, optionally recording it as an entry
export function needDone(id) {
  const n = get("needs", id);
  if (!n) return;
  const mark = (entryId) => store.put("needs", id, { ...n, done: true, doneAt: Date.now(), ...(entryId ? { entryId } : {}) });
  sheet("已購買", `<p>「${esc(n.name)}」已經買了，要順便記入當月記帳嗎？</p>
    <div class="acts"><button class="btn ghost" id="ndOnly">只標記已購買</button><button class="btn" id="ndEntry">記入記帳</button></div>`, () => {
    document.getElementById("ndOnly").onclick = () => {
      attempt(mark());
      closeSheet();
      toast("已標記為已購買");
    };
    document.getElementById("ndEntry").onclick = () =>
      formEntry(null, {
        name: n.name, amount: n.est || "", cat: n.cat, needId: id,
        pay: n.pay || "cash", payerId: n.payerId,
        fund: n.pay === "payer" && n.payerId ? "payer" : "allowance", bearerId: n.payerId,
      }, (entryId) => attempt(mark(entryId)));
  });
}

/* ---------- 固定花費 ---------- */
export function formFixed(id = null) {
  const f = id ? get("fixed", id) : { cycle: "monthly" };
  if (!f) return toast("找不到這個項目");
  const payCount = id ? paysOf(id).length : 0;
  sheet(id ? "編輯固定花費" : "新增固定花費", `
    ${field("項目名稱", `<input id="fName" value="${esc(f.name)}" placeholder="例如：機車保險" maxlength="40">`)}
    <div class="row2">
      ${field("金額（NT$）", `<input id="fAmt" type="number" inputmode="decimal" min="0" value="${f.amount ?? ""}" placeholder="0">`)}
      ${field("週期", `<select id="fCycle">${CYCLES.map((c) => `<option value="${c.id}" ${c.id === f.cycle ? "selected" : ""}>${c.label}</option>`).join("")}</select>`)}
    </div>
    ${field("目前負擔人", payerSelect("fBearer", f.bearerId, true))}
    ${field("其他／備註（選填）", `<textarea id="fNote" rows="2" maxlength="300" placeholder="例如：每月 15 日自動扣款">${esc(f.note)}</textarea>`)}
    ${id && payCount ? `<p class="hint">刪除這個項目會一併刪除 ${payCount} 筆繳費紀錄。</p>` : ""}
    ${footer(!!id)}`, () => {
    document.getElementById("fSave").onclick = () => {
      const doc = { name: val("fName"), amount: num("fAmt"), cycle: val("fCycle"), bearerId: val("fBearer"), note: val("fNote") };
      if (!doc.name) return toast("請輸入項目名稱");
      if (id) attempt(store.put("fixed", id, { ...f, ...doc }));
      else store.add("fixed", { ...doc, order: store.state.fixed.length });
      closeSheet();
      toast(id ? "已更新" : "已新增");
    };
    if (id) confirmBtn(document.getElementById("fDel"), () => {
      paysOf(id).forEach((p) => store.del("fixedPays", p.id));
      attempt(store.del("fixed", id));
      UI.fixedId = null;
      closeSheet();
      toast("已刪除");
      rerender();
    });
  });
}

// One payment of a fixed cost: period = month it belongs to (chart), paidDate = real payment day (list)
export function formPay(fixedId, payId = null) {
  const f = get("fixed", fixedId);
  const p = payId ? get("fixedPays", payId) : { period: thisMonth(), paidDate: today(), amount: f?.amount, bearerId: f?.bearerId };
  if (!p) return toast("找不到這筆繳費");
  sheet(`${payId ? "編輯" : "記錄"}繳費・${f?.name || ""}`, `
    <div class="row2">
      ${field("歸屬月份", `<input id="fPeriod" type="month" value="${esc(p.period)}">`)}
      ${field("實際繳費日", `<input id="fPaid" type="date" value="${esc(p.paidDate)}">`)}
    </div>
    ${field("金額（NT$）", `<input id="fAmt" type="number" inputmode="decimal" min="0" value="${p.amount ?? ""}">`)}
    ${field("負擔人", payerSelect("fBearer", p.bearerId, true))}
    ${field("備註（選填）", `<input id="fNote" value="${esc(p.note)}" maxlength="100">`)}
    ${payId ? audit(p) : ""}
    <p class="hint">例：10 月的手機費在 11/05 才繳 → 歸屬月份選 10 月，繳費日選 11/05。</p>
    ${footer(!!payId)}`, () => {
    document.getElementById("fSave").onclick = () => {
      const doc = { fixedId: p.fixedId || fixedId, period: val("fPeriod"), paidDate: val("fPaid"), amount: num("fAmt"), bearerId: val("fBearer"), note: val("fNote") };
      if (!doc.period || !doc.paidDate) return toast("請填歸屬月份和繳費日");
      if (!(doc.amount > 0)) return toast("請輸入金額");
      if (payId) attempt(store.put("fixedPays", payId, doc));
      else store.add("fixedPays", doc);
      closeSheet();
      toast("已記錄");
    };
    if (payId) confirmBtn(document.getElementById("fDel"), () => {
      attempt(store.del("fixedPays", payId));
      closeSheet();
      toast("已刪除");
    });
  });
}
