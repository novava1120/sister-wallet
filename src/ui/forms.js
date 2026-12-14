// Add / edit forms shown in the bottom sheet
import * as store from "../store.js";
import { payers, payerName, get, paysOf, whoName, delPhotosIfUnused } from "../store.js";
import { photoField, wirePhotoField } from "./photos.js";
import { CATS, UNITS, CYCLES, STORES, STORE_PRESETS } from "../constants.js";
import { today, thisMonth, fmtDate } from "../dates.js";
import { esc, unitMoney, dealPieces } from "../utils.js";
import { sheet, closeSheet, toast, attempt, confirmBtn, val } from "./sheet.js";
import { UI, rerender } from "./state.js";
import { downloadCsv, printReport, reportTitle } from "../report.js";

/* ---------- field helpers ---------- */
const field = (label, inner, extra = "") => `<label class="f ${extra}"><span>${label}</span>${inner}</label>`;

const payerSelect = (id, sel, allowNone = false) => `<select id="${id}">
  ${allowNone ? `<option value="">未指定</option>` : ""}
  ${payers().map((p) => `<option value="${esc(p.id)}" ${p.id === sel ? "selected" : ""}>${esc(p.name)}</option>`).join("")}
  ${!payers().length && !allowNone ? `<option value="">請先到「設定」新增負擔人</option>` : ""}
</select>`;

// 購買通路: presets grouped 實體／線上, then stores typed before, then 其他 (type your own)
const OTHER = "__other";
function storeSelect(sel = "") {
  const typed = [...new Set(store.state.entries.map((x) => (x.store || "").trim()).filter((n) => n && !STORE_PRESETS.includes(n)))]
    .sort((a, b) => a.localeCompare(b, "zh-Hant"));
  const opt = (n) => `<option value="${esc(n)}" ${n === sel ? "selected" : ""}>${esc(n)}</option>`;
  return `<select id="fStore">
    <option value="" ${sel ? "" : "selected"}>未填</option>
    ${STORES.map((g) => `<optgroup label="${g.group}">${g.list.map(opt).join("")}</optgroup>`).join("")}
    ${typed.length ? `<optgroup label="之前填過">${typed.map(opt).join("")}</optgroup>` : ""}
    <option value="${OTHER}">其他（自己填）</option>
  </select>
  <input id="fStoreOther" maxlength="30" placeholder="輸入通路名稱，例如：屈臣氏、康是美" hidden>`;
}
const storeVal = () => (val("fStore") === OTHER ? val("fStoreOther") : val("fStore"));

// Quick tick for the most common note; it just adds/removes this text in 備註
const SPLIT = "跟姐姐平分";
function toggleSplit(note, on) {
  const rest = note.replace(SPLIT, "").replace(/^[，,、\s]+|[，,、\s]+$/g, "").replace(/[，,、]\s*[，,、]/, "，");
  return on ? (rest ? `${SPLIT}，${rest}` : SPLIT) : rest;
}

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
export function audit(doc) {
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

// Disable the save button while photos upload; re-enable on failure
async function saving(fn) {
  const btn = document.getElementById("fSave");
  if (btn.disabled) return;
  btn.disabled = true;
  btn.textContent = "儲存中…";
  try {
    await fn();
  } catch (err) {
    toast(err?.message || "儲存失敗，請再試一次");
    if (btn.isConnected) {
      btn.disabled = false;
      btn.textContent = "儲存";
    }
  }
}

const footer = (editing, delLabel = "刪除") => `<div class="acts">
  ${editing ? `<button class="btn ghost danger" id="fDel">${delLabel}</button>` : ""}
  <button class="btn" id="fSave">儲存</button></div>`;

/* ---------- ＋ menu ---------- */
export function openAddMenu() {
  sheet("要新增什麼？", `<div class="pick">
    <button class="pickbtn" id="pkEntry"><b>新增記帳</b><small>已經花掉的錢</small></button>
    <button class="pickbtn" id="pkNeed"><b>新增需求</b><small>想買、需要買的東西</small></button>
    <button class="pickbtn" id="pkMagic"><b>美味魔法費</b><small>姐姐煮飯，每餐固定 NT$${MAGIC_FEE}</small></button>
  </div>`, () => {
    document.getElementById("pkEntry").onclick = () => formEntry();
    document.getElementById("pkNeed").onclick = () => formNeed();
    document.getElementById("pkMagic").onclick = () => formMagic();
  });
}

/* ---------- 美味魔法費 ---------- */
// Quick entry when 姐姐 cooks: NT$10 a meal, taken from the allowance and owed to her (shows under 結清).
// Ticking several meals records one entry per meal.
const MAGIC_FEE = 10;
export function formMagic() {
  const cook = payers().find((p) => p.name === "姐姐") || payers()[0];
  if (!cook) return toast("請先到「設定」新增負擔人");
  const meals = ["早餐", "午餐", "晚餐"];
  sheet("美味魔法費", `
    <div class="row2">
      ${field("日期", `<input id="fDate" type="date" value="${today()}">`)}
      ${field("給誰", payerSelect("fCook", cook.id))}
    </div>
    <fieldset class="f"><legend>餐別（選填，可複選）</legend>
      <div class="seg">${meals.map((m) => `<label><input type="checkbox" name="meal" value="${m}"><span>${m}</span></label>`).join("")}</div>
    </fieldset>
    <p class="hint" id="fMagicSum"></p>
    <div class="acts"><button class="btn" id="fSave">記下來</button></div>`, (root) => {
    const picked = () => [...root.querySelectorAll('input[name="meal"]:checked')].map((x) => x.value);
    const showSum = () => {
      const n = Math.max(1, picked().length);
      root.querySelector("#fMagicSum").textContent = `每餐 NT$${MAGIC_FEE}，共 NT$${MAGIC_FEE * n}・從每月金流扣，記為欠${payerName(val("fCook"))}（會出現在「結清」）`;
    };
    root.querySelectorAll('input[name="meal"]').forEach((x) => (x.onchange = showSum));
    root.querySelector("#fCook").onchange = showSum;
    showSum();
    document.getElementById("fSave").onclick = () => {
      const date = val("fDate"), payerId = val("fCook");
      if (!date) return toast("請選日期");
      if (!payerId) return toast("請選給誰");
      const list = picked();
      for (const meal of list.length ? list : [""])
        store.add("entries", {
          name: meal ? `美味魔法費（${meal}）` : "美味魔法費", amount: MAGIC_FEE, cat: "food", date,
          fund: "allowance", bearerId: "", pay: "payer", payerId, note: "", kind: "magic", meal,
        });
      UI.month = date.slice(0, 7);
      closeSheet();
      toast(`已記 ${Math.max(1, list.length)} 筆美味魔法費`);
      rerender();
    };
  });
}

/* ---------- 匯出報表 ---------- */
export function openExport(ym) {
  const main = store.wallets()[0].name;
  const box = (kind, desc) => `<div class="xbox"><b>${esc(reportTitle(ym, kind))}</b><small>${desc}</small>
      <div class="acts left tight"><button class="btn sm" data-x="csv" data-k="${kind}">Excel 檔</button><button class="btn ghost sm" data-x="pdf" data-k="${kind}">PDF／列印</button></div></div>`;
  sheet("匯出報表", `
    ${box("all", `本月所有記帳（含家人負擔）${store.wallets().length > 1 ? "，各金流來源分開列出" : ""}`)}
    ${box("main", `只有「從每月金流扣」的記帳，以 ${esc(main)} 的金額計算`)}
    <p class="hint">Excel 檔可用 Excel 或 Google 試算表開啟；PDF 會打開列印畫面，選「儲存為 PDF」或分享即可。</p>`, (root) => {
    root.querySelectorAll("[data-x]").forEach((b) => (b.onclick = () => {
      if (b.dataset.x === "csv") {
        downloadCsv(ym, b.dataset.k);
        toast("已下載 Excel 檔");
      } else {
        closeSheet();
        printReport(ym, b.dataset.k);
      }
    }));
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
    <label class="check"><input type="checkbox" id="fPromo" ${e.promo ? "checked" : ""}><span>這筆是活動價（例如買二送一）</span></label>
    <div class="promo" id="fPromoBox" ${e.promo ? "" : "hidden"}>
      <div class="row2">
        ${field("活動備註", `<input id="fPromoNote" value="${esc(e.promoNote)}" maxlength="60" placeholder="例如：買二送一">`)}
        ${field("共拿到幾件", `<input id="fPromoQty" type="number" inputmode="numeric" min="1" step="1" value="${e.promoQty ?? ""}" placeholder="例如 3">`)}
      </div>
      <p class="hint" id="fUnitOut"></p>
    </div>
    ${choice("fund", "這筆錢由誰負擔", [["allowance", "從每月金流扣"], ["payer", "負擔人"]], e.fund, payerSelect("fBearer", e.bearerId))}
    <div class="row2">
      ${field("分類", catSelect(e.cat))}
      ${field("日期", `<input id="fDate" type="date" value="${esc(e.date)}">`)}
    </div>
    ${choice("pay", "實際付款方式", [["cash", "現金"], ["payer", "負擔人付款"]], e.pay || "cash", payerSelect("fPayer", e.payerId))}
    <div class="f"><span>購買通路（選填）</span>${storeSelect(e.store)}</div>
    <label class="check"><input type="checkbox" id="fSplit" ${(e.note || "").includes(SPLIT) ? "checked" : ""}><span>${SPLIT}</span></label>
    ${field("備註（選填）", `<textarea id="fNote" rows="2" maxlength="300" placeholder="例如：跟姐姐平分">${esc(e.note)}</textarea>`)}
    ${photoField()}
    ${id ? audit(e) : ""}
    ${footer(!!id)}`, (root) => {
    wireChoices(root);
    const photos = wirePhotoField(root, e.photoIds || []);
    // 活動價: estimate the per-piece price; 買二送一 fills in 3 pieces until the count is typed by hand
    const promoBox = document.getElementById("fPromoBox");
    const qtyIn = document.getElementById("fPromoQty");
    let qtyTyped = !!e.promoQty;
    const showUnit = () => {
      const amt = num("fAmt"), q = +qtyIn.value;
      document.getElementById("fUnitOut").innerHTML = amt > 0 && q >= 1
        ? `推估單件約 <b class="num">${unitMoney(amt / q)}</b>（${esc(unitMoney(amt))} ÷ ${q} 件）`
        : "填入金額和件數，就會推估單件金額";
    };
    document.getElementById("fPromo").onchange = (ev) => {
      promoBox.hidden = !ev.target.checked;
      if (ev.target.checked) document.getElementById("fPromoNote").focus();
    };
    document.getElementById("fPromoNote").oninput = (ev) => {
      const n = dealPieces(ev.target.value);
      if (n && !qtyTyped) qtyIn.value = n;
      showUnit();
    };
    qtyIn.oninput = () => {
      qtyTyped = qtyIn.value !== "";
      showUnit();
    };
    document.getElementById("fAmt").addEventListener("input", showUnit);
    const noteIn = document.getElementById("fNote");
    const splitIn = document.getElementById("fSplit");
    splitIn.onchange = () => (noteIn.value = toggleSplit(noteIn.value, splitIn.checked));
    noteIn.addEventListener("input", () => (splitIn.checked = noteIn.value.includes(SPLIT)));
    document.getElementById("fStore").onchange = (ev) => {
      const other = document.getElementById("fStoreOther");
      other.hidden = ev.target.value !== OTHER;
      if (!other.hidden) other.focus();
    };
    showUnit();
    document.getElementById("fSave").onclick = () => {
      const doc = {
        name: val("fName"), amount: num("fAmt"), cat: val("fCat"), date: val("fDate"),
        fund: radio("fund"), pay: radio("pay"), note: val("fNote"), store: storeVal(),
      };
      if (val("fStore") === OTHER && !doc.store) return toast("請輸入購買通路名稱，或改選「未填」");
      if (document.getElementById("fPromo").checked) {
        const q = Math.floor(+qtyIn.value) || 0;
        if (qtyIn.value !== "" && q < 1) return toast("件數至少 1 件");
        Object.assign(doc, { promo: true, promoNote: val("fPromoNote"), promoQty: q || null, unitPrice: q ? Math.round((doc.amount / q) * 10) / 10 : null });
      }
      doc.bearerId = doc.fund === "payer" ? val("fBearer") : "";
      doc.payerId = doc.pay === "payer" ? val("fPayer") : "";
      if (!doc.name) return toast("請輸入名稱");
      if (!(doc.amount > 0)) return toast("請輸入金額");
      if (!doc.date) return toast("請選日期");
      if (doc.fund === "payer" && !doc.bearerId) return toast("請選負擔人");
      const needId = e.needId || preset.needId;
      if (needId) doc.needId = needId;
      if (e.settled && doc.fund === "allowance" && doc.pay === "payer" && doc.payerId === e.payerId)
        Object.assign(doc, { settled: true, settledAt: e.settledAt || "", settledBy: e.settledBy ?? null });
      if (photos.isBusy()) return toast("照片還在處理中，請稍等");
      saving(async () => {
        const { ids, removed } = await photos.commit();
        doc.photoIds = ids;
        if (id) {
          attempt(store.put("entries", id, doc));
          delPhotosIfUnused(removed, "entries", id);
        } else {
          const newId = store.add("entries", doc);
          onSaved?.(newId);
          // Jump to the month just recorded so the new entry is visible
          UI.month = doc.date.slice(0, 7);
        }
        closeSheet();
        toast(id ? "已更新" : "已記帳");
        rerender();
      });
    };
    if (id) confirmBtn(document.getElementById("fDel"), () => {
      attempt(store.del("entries", id));
      delPhotosIfUnused(e.photoIds, "entries", id);
      closeSheet();
      toast("已刪除");
    });
  });
}

/* ---------- 需求 ---------- */
// preset: values copied from a 需求物資箱 item; boxId: that item (its last estimate is updated)
export function formNeed(id = null, preset = {}, boxId = null) {
  const n = id ? get("needs", id) : { qty: 1, unit: "個", cat: "other", pay: "cash", ...preset };
  if (!n) return toast("找不到這個需求");
  const box = boxId ? get("box", boxId) : null;
  sheet(id ? "編輯需求" : box ? `發需求・${box.name}` : "新增需求", `
    ${field("名稱", `<input id="fName" value="${esc(n.name)}" placeholder="例如：洗髮精" maxlength="60">`)}
    <div class="row2">
      ${field("數量", `<div class="qty"><input id="fQty" type="number" inputmode="numeric" min="1" value="${n.qty ?? 1}"><select id="fUnit">${UNITS.map((u) => `<option ${u === n.unit ? "selected" : ""}>${u}</option>`).join("")}</select></div>`)}
      ${field("預估金額（NT$）", `<input id="fEst" type="number" inputmode="decimal" min="0" value="${n.est ?? ""}" placeholder="0">`)}
    </div>
    ${box?.lastEst ? `<p class="hint">上次預估 NT$${esc(box.lastEst)}，價格可能有變動，請確認後再送出。</p>` : ""}
    ${field("分類", catSelect(n.cat))}
    ${field("網址（選填）", `<input id="fUrl" type="url" inputmode="url" value="${esc(n.url)}" placeholder="https://">`)}
    ${choice("pay", "實際付款方式", [["cash", "現金"], ["payer", "負擔人付款"]], n.pay || "cash", payerSelect("fPayer", n.payerId, true))}
    ${field("備註（選填）", `<textarea id="fNote" rows="2" maxlength="300">${esc(n.note)}</textarea>`)}
    ${photoField()}
    ${!id && !box ? `<label class="check"><input type="checkbox" id="fToBox"> 同時存到需求物資箱，下次可以直接點選</label>` : ""}
    ${id ? audit(n) : ""}
    ${footer(!!id)}`, (root) => {
    wireChoices(root);
    const photos = wirePhotoField(root, n.photoIds || []);
    // sheet() focuses the first field after mounting; move focus to the price afterwards
    if (box) setTimeout(() => document.getElementById("fEst")?.focus(), 0);
    document.getElementById("fSave").onclick = () => {
      const url = val("fUrl");
      const doc = {
        name: val("fName"), qty: Math.max(1, Math.round(num("fQty")) || 1), unit: val("fUnit"),
        est: num("fEst"), cat: val("fCat"), url, pay: radio("pay"), note: val("fNote"),
      };
      doc.payerId = doc.pay === "payer" ? val("fPayer") : "";
      if (!doc.name) return toast("請輸入名稱");
      if (url && !/^https?:\/\//i.test(url)) return toast("網址要以 http:// 或 https:// 開頭");
      if (photos.isBusy()) return toast("照片還在處理中，請稍等");
      saving(async () => {
        const { ids, removed } = await photos.commit();
        doc.photoIds = ids;
        if (id) {
          attempt(store.put("needs", id, { ...n, ...doc }));
          delPhotosIfUnused(removed, "needs", id);
        } else {
          store.add("needs", { ...doc, done: false, ...(boxId ? { boxId } : {}) });
          if (box) attempt(store.put("box", boxId, { ...box, lastEst: doc.est }));
          if (document.getElementById("fToBox")?.checked) store.add("box", boxDoc(doc));
          UI.needTab = "open";
        }
        closeSheet();
        toast(id ? "已更新" : "已發出需求");
        rerender();
      });
    };
    if (id) confirmBtn(document.getElementById("fDel"), () => {
      attempt(store.del("needs", id));
      delPhotosIfUnused(n.photoIds, "needs", id);
      closeSheet();
      toast("已刪除");
    });
  });
}

// Fields kept in 需求物資箱 (no payment info: that is decided per request)
const boxDoc = (x) => ({ name: x.name, qty: x.qty, unit: x.unit, cat: x.cat, url: x.url || "", note: x.note || "", lastEst: x.est || 0 });

// Save an existing need to 需求物資箱
export function needToBox(id) {
  const n = get("needs", id);
  if (!n) return;
  store.add("box", boxDoc(n));
  toast("已存到需求物資箱");
}

/* ---------- 需求物資箱 ---------- */
export function formBox(id = null) {
  const b = id ? get("box", id) : { qty: 1, unit: "個", cat: "other" };
  if (!b) return toast("找不到這個物資");
  sheet(id ? "編輯物資" : "新增到需求物資箱", `
    ${field("名稱", `<input id="fName" value="${esc(b.name)}" placeholder="例如：洗髮精（大瓶）" maxlength="60">`)}
    <div class="row2">
      ${field("常用數量", `<div class="qty"><input id="fQty" type="number" inputmode="numeric" min="1" value="${b.qty ?? 1}"><select id="fUnit">${UNITS.map((u) => `<option ${u === b.unit ? "selected" : ""}>${u}</option>`).join("")}</select></div>`)}
      ${field("參考金額（NT$）", `<input id="fEst" type="number" inputmode="decimal" min="0" value="${b.lastEst || ""}" placeholder="0">`)}
    </div>
    ${field("分類", catSelect(b.cat))}
    ${field("網址（選填）", `<input id="fUrl" type="url" inputmode="url" value="${esc(b.url)}" placeholder="https://">`)}
    ${field("備註（選填）", `<textarea id="fNote" rows="2" maxlength="300" placeholder="例如：要無矽靈的">${esc(b.note)}</textarea>`)}
    ${footer(!!id)}`, () => {
    document.getElementById("fSave").onclick = () => {
      const url = val("fUrl");
      const doc = { name: val("fName"), qty: Math.max(1, Math.round(num("fQty")) || 1), unit: val("fUnit"), cat: val("fCat"), url, note: val("fNote"), lastEst: num("fEst") };
      if (!doc.name) return toast("請輸入名稱");
      if (url && !/^https?:\/\//i.test(url)) return toast("網址要以 http:// 或 https:// 開頭");
      if (id) attempt(store.put("box", id, { ...b, ...doc }));
      else store.add("box", doc);
      closeSheet();
      toast(id ? "已更新" : "已加入需求物資箱");
    };
    if (id) confirmBtn(document.getElementById("fDel"), () => {
      attempt(store.del("box", id));
      closeSheet();
      toast("已從物資箱移除");
    });
  });
}

// 需求物資箱 → a new request, prefilled; the estimate is re-entered because prices change
export function boxToNeed(boxId) {
  const b = get("box", boxId);
  if (!b) return;
  formNeed(null, { name: b.name, qty: b.qty, unit: b.unit, cat: b.cat, url: b.url, note: b.note, est: "" }, boxId);
}

/* ---------- 完成需求 ---------- */
// Who bought it, when and for how much → marks the need done and writes the 記帳 entry
export function needDone(id) {
  const n = get("needs", id);
  if (!n) return;
  // Same two questions as 新增記帳: whose money it is, and who actually paid at the till
  const pay = n.pay === "payer" && n.payerId ? "payer" : "cash";
  sheet(`完成需求・${n.name}`, `
    ${choice("fund", "這筆錢由誰負擔", [["allowance", "從每月金流扣"], ["payer", "負擔人"]], "allowance", payerSelect("fBearer", n.payerId))}
    ${choice("pay", "實際付款方式", [["cash", "現金（妹妹自己付）"], ["payer", "負擔人付款"]], pay, payerSelect("fPayer", n.payerId))}
    <div class="row2">
      ${field("購買日期", `<input id="fDate" type="date" value="${today()}">`)}
      ${field("實際購買金額（NT$）", `<input id="fAmt" type="number" inputmode="decimal" min="0" value="${n.est || ""}" placeholder="0">`)}
    </div>
    ${n.est ? `<p class="hint">預估 NT$${esc(n.est)}，請改成實際付的金額。</p>` : ""}
    ${field("備註（選填）", `<input id="fNote" maxlength="100" placeholder="例如：在全聯買，有特價">`)}
    <p class="hint">完成後會自動記入「當月記帳」，之後也可以在記帳裡修改。</p>
    <div class="acts"><button class="btn" id="fSave">完成需求</button></div>`, (root) => {
    // choice() shows the select only for the "payer" option
    wireChoices(root);
    document.getElementById("fSave").onclick = () => {
      const fund = radio("fund"), payMode = radio("pay");
      const bearerId = fund === "payer" ? val("fBearer") : "";
      const payerId = payMode === "payer" ? val("fPayer") : "";
      const amount = num("fAmt"), date = val("fDate");
      if (fund === "payer" && !bearerId) return toast("請選負擔人");
      if (payMode === "payer" && !payerId) return toast("請選是誰付款的");
      if (!date) return toast("請選購買日期");
      if (!(amount > 0)) return toast("請輸入實際購買金額");
      const entryId = store.add("entries", {
        name: n.name, amount, cat: n.cat || "other", date, needId: id, photoIds: n.photoIds || [],
        fund, bearerId, pay: payMode, payerId,
        note: [n.qty ? `${n.qty} ${n.unit || "個"}` : "", val("fNote")].filter(Boolean).join("・"),
      });
      attempt(store.put("needs", id, { ...n, done: true, doneAt: Date.now(), entryId, buyerId: payerId, boughtDate: date, actualAmount: amount }));
      UI.needTab = "done";
      closeSheet();
      toast("需求完成，已記入當月記帳");
      rerender();
    };
  });
}

// Back to 待購買; the entry created on completion is removed so it is not counted twice
export function needUndo(id) {
  const n = get("needs", id);
  if (!n) return;
  if (n.entryId && get("entries", n.entryId)) store.del("entries", n.entryId);
  attempt(store.put("needs", id, { ...n, done: false, doneAt: null, entryId: null, buyerId: null, boughtDate: null, actualAmount: null }));
  toast(n.entryId ? "已改回待購買，對應的記帳也已刪除" : "已改回待購買");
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
