// Page renderers. Each returns an HTML string; clicks are handled in main.js via data-* attributes.
import { state, payers, payerName, allowanceOf, balanceOf, cumulative, entriesIn, deductedIn, startMonth, fixedSorted, paysOf, get, whoName, fixedStatus, myPayerId, identities, owes, owedEntries, wallets, walletOf, walletUse, walletCumulative } from "../store.js";
import { CATS, catLabel, catColor, cycleLabel } from "../constants.js";
import { thisMonth, today, fmtDate, fmtMonth, addMonths, monthsBetween } from "../dates.js";
import { esc, money, sum, safeUrl, maskEmail, unitMoney } from "../utils.js";
import { barChart, donut, monthBars } from "../charts.js";
import { UI, session } from "./state.js";
import { getTheme } from "../theme.js";
import { thumbs } from "./photos.js";

/* ---------- shared bits ---------- */
const fundText = (e) => (e.fund === "allowance" ? "從金流扣" : `${payerName(e.bearerId)}負擔`);
const payText = (x) => (x.pay === "payer" ? `${payerName(x.payerId)}付款` : x.pay === "cash" ? "現金" : "");

// "活動｜買二送一・3 件・單件約 NT$33.3"
const promoLine = (e) => {
  if (!e.promo) return "";
  const t = [e.promoNote, e.promoQty ? `${e.promoQty} 件` : "", e.unitPrice ? `單件約 ${unitMoney(e.unitPrice)}` : ""].filter(Boolean).join("・");
  return `<small class="rpromo"><span class="ptag">活動</span>${esc(t)}</small>`;
};

export function entryRow(e, withDate = false) {
  const who = whoName(e.createdBy);
  const pics = (e.photoIds || []).length;
  const owed = owes(e) ? (e.settled ? "已結清" : "待結清") : "";
  const meta = [withDate ? fmtDate(e.date) : "", fundText(e), payText(e), e.store || "", owed, who ? `${who}記` : "", pics ? `照片 ${pics}` : ""].filter(Boolean).join("・");
  return `<button class="row" data-entry="${esc(e.id)}">
    <span class="tag" style="--tc:${catColor(e.cat)}">${esc(catLabel(e.cat))}</span>
    <span class="rl"><b>${esc(e.name)}</b><small>${esc(meta)}</small>${promoLine(e)}${e.note ? `<small class="rnote">${esc(e.note)}</small>` : ""}</span>
    <span class="amt num ${e.fund === "allowance" ? "" : "muted"}">${money(e.amount)}</span>
  </button>`;
}

const monthNav = (label, act) => `<div class="mnav">
  <button class="iconbtn" data-act="${act}" data-step="-1" aria-label="上一個">‹</button>
  <b class="num">${esc(label)}</b>
  <button class="iconbtn" data-act="${act}" data-step="1" aria-label="下一個">›</button></div>`;

// Big number with a small "NT$" so long amounts still fit three-across on phones
const stat = (label, value, cls = "") =>
  `<div class="stat ${cls}"><span>${label}</span><b class="num">${money(value).replace("NT$", "<small>NT$</small>")}</b></div>`;

// Fixed-cost status with colour: paid = ok, due/overdue = warn, otherwise muted
const statusHtml = (f) => {
  const st = fixedStatus(f);
  const cls = st.kind === "paid" ? "ok" : st.kind === "due" || st.kind === "overdue" ? "warnt" : "muted";
  return `<span class="${cls}">${esc(st.text)}</span>`;
};

// Asks a signed-in family member which payer they are (once per account)
const whoAmICard = () => state.mode === "cloud" && payers().length && !myPayerId()
  ? `<section class="card tip"><h2>你是哪一位？</h2>
      <p class="hint">選一次就好，之後你新增或修改的紀錄會標上你的名字，讓大家知道是誰記的。</p>
      <div class="chips">${identities().map((p) => `<button class="chip" data-act="setMe" data-id="${esc(p.id)}">${esc(p.name)}</button>`).join("")}</div>
    </section>`
  : "";

const empty = (msg) => `<div class="empty">${msg}</div>`;

// Category totals for a set of entries, in CATS order
const byCat = (ents) => CATS.map((c) => ({ label: c.label, value: sum(ents.filter((e) => (e.cat || "other") === c.id), (e) => e.amount), color: catColor(c.id) }));

/* ---------- first run ---------- */
export function vSetup() {
  return `<div class="view"><section class="card">
    <h2>開始使用家用金流</h2>
    <p>先設定每個月給妹妹的可用金流，之後可以在「設定」隨時調整。系統會先建立負擔人（姐姐／爸爸／媽媽）和 4 個固定花費項目，名稱與金額都能再改。</p>
    <label class="f"><span>每月可用金流（NT$）</span><input id="setupAmt" type="number" inputmode="numeric" min="0" placeholder="例如 5000"></label>
    <div class="acts left"><button class="btn" data-act="setup">開始使用</button></div>
  </section></div>`;
}

/* ---------- 首頁 ---------- */
export function vHome() {
  const ym = thisMonth();
  const avail = allowanceOf(ym), bal = balanceOf(ym), used = deductedIn(ym);
  const ents = entriesIn(ym);
  const byFamily = sum(ents.filter((e) => e.fund === "payer"), (e) => e.amount);
  const pct = avail ? Math.min(100, (used / avail) * 100) : used ? 100 : 0;
  const cats = byCat(ents);
  const total = sum(cats, (c) => c.value);

  const fixed = fixedSorted();
  const fixedRows = fixed.map((f) => {
    return `<button class="row" data-fixed="${esc(f.id)}">
      <span class="rl"><b>${esc(f.name)}</b><small>${esc(payerName(f.bearerId))}・${esc(cycleLabel(f.cycle))}</small></span>
      <span class="rr"><b class="num">${money(f.amount)}</b><small>${statusHtml(f)}</small></span>
    </button>`;
  }).join("");

  return `<div class="view">
    ${whoAmICard()}
    <section class="card hero">
      <div class="ch"><h2>本月金流</h2><span class="num muted">${fmtMonth(ym)}</span></div>
      <div class="stats">
        ${stat("本月可用金流", avail)}
        ${stat("目前餘額", bal, bal < 0 ? "neg" : "pos")}
        ${stat("累積餘額", cumulative(ym), cumulative(ym) < 0 ? "neg" : "")}
      </div>
      <div class="meter" role="img" aria-label="已用 ${Math.round(pct)}%"><div style="width:${pct}%" class="${bal < 0 ? "over" : ""}"></div></div>
      <p class="hint">已從金流扣 <b class="num">${money(used)}</b>・另有家人負擔 <b class="num">${money(byFamily)}</b>・累積自 ${fmtMonth(startMonth())} 起</p>
      ${walletLines(ym)}
    </section>

    <section class="card">
      <div class="ch"><h2>當月花費</h2>
        <div class="seg sm" role="group" aria-label="圖表樣式">
          <button data-act="chart" data-type="bar" class="${UI.chart === "bar" ? "on" : ""}">長條圖</button>
          <button data-act="chart" data-type="pie" class="${UI.chart === "pie" ? "on" : ""}">圓餅圖</button>
        </div></div>
      ${total ? (UI.chart === "pie" ? donut(cats) : barChart(cats)) : empty("這個月還沒有記帳")}
      <div class="foot"><span>合計 <b class="num">${money(total)}</b></span><button class="link" data-tab="month">查看明細 ›</button></div>
    </section>

    ${calendarCard()}

    <section class="card">
      <div class="ch"><h2>每月固定花費</h2><button class="link" data-tab="fixed">管理 ›</button></div>
      <div class="list">${fixedRows || empty("還沒有固定花費")}</div>
      <div class="foot"><span>每期金額合計 <b class="num">${money(sum(fixed, (f) => f.amount))}</b></span></div>
    </section>
  </div>`;
}

// With 2+ money sources: how this month's spending split between them (first one is used first)
function walletLines(ym) {
  if (wallets().length < 2) return "";
  const cum = walletCumulative(ym);
  return `<div class="wlines">${walletUse(ym).map((w) => `<div class="wline">
      <span class="rl"><b>${esc(w.name)}</b><small class="num">可用 ${money(w.avail)}・已扣 ${money(w.used)}・累積 ${money(cum[w.id])}</small></span>
      <span class="rr"><small>本月餘額</small><b class="num ${w.balance < 0 ? "negt" : ""}">${money(w.balance)}</b></span></div>`).join("")}</div>`;
}

/* ---------- home calendar ---------- */
// Month grid (SUN–SAT); each day shows what was spent that day (all 記帳, whoever paid)
function calendarCard() {
  const ym = UI.calMonth;
  const [y, m] = ym.split("-").map(Number);
  const first = new Date(Date.UTC(y, m - 1, 1)).getUTCDay();
  const days = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const ents = entriesIn(ym);
  const perDay = {};
  ents.forEach((e) => (perDay[e.date] = (perDay[e.date] || 0) + (+e.amount || 0)));
  const now = today();
  const cells = [];
  for (let i = 0; i < first; i++) cells.push(`<span class="cday blank"></span>`);
  for (let d = 1; d <= days; d++) {
    const iso = `${ym}-${String(d).padStart(2, "0")}`;
    const amt = perDay[iso];
    const cls = ["cday", amt ? "has" : "", iso === now ? "today" : ""].filter(Boolean).join(" ");
    cells.push(amt
      ? `<button class="${cls}" data-day="${iso}" aria-label="${esc(fmtDate(iso))} 花費 ${money(amt)}"><b class="num">${d}</b><small class="num">${Math.round(amt).toLocaleString("en-US")}</small></button>`
      : `<span class="${cls}"><b class="num">${d}</b></span>`);
  }
  return `<section class="card">
    <div class="ch"><h2>日曆</h2>${monthNav(fmtMonth(ym), "cal")}</div>
    <div class="cal">
      ${["SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT"].map((w) => `<span class="cdow num">${w}</span>`).join("")}
      ${cells.join("")}
    </div>
    <div class="foot"><span>這個月花費 <b class="num">${money(sum(ents, (e) => e.amount))}</b></span>
      ${ym === thisMonth() ? "" : `<button class="link" data-act="calToday">回到本月</button>`}</div>
  </section>`;
}

/* ---------- 當月記帳 ---------- */
export function vMonth() {
  const chip = (id, label) => `<button class="chip ${UI.fund === id ? "on" : ""}" data-act="fund" data-fund="${id}">${label}</button>`;
  const chips = `<div class="chips">${chip("all", "全部")}${chip("allowance", "從金流扣")}${chip("payer", "家人負擔")}${chip("settle", "結清")}</div>`;
  if (UI.fund === "settle") return vSettle(chips);
  const ym = UI.month;
  const all = entriesIn(ym);
  const ents = UI.fund === "all" ? all : all.filter((e) => e.fund === UI.fund);
  const groups = {};
  ents.forEach((e) => (groups[e.date] ||= []).push(e));

  return `<div class="view">
    <section class="card">
      <div class="ch">${monthNav(fmtMonth(ym), "month")}<div class="acts left tight"><button class="btn ghost sm" data-act="export">匯出</button><button class="btn sm" data-act="addEntry">＋ 記帳</button></div></div>
      <div class="stats">
        ${stat("本月花費", sum(all, (e) => e.amount))}
        ${stat("從金流扣", sum(all.filter((e) => e.fund === "allowance"), (e) => e.amount))}
        ${stat("家人負擔", sum(all.filter((e) => e.fund === "payer"), (e) => e.amount))}
      </div>
      <p class="hint">本月可用金流 <b class="num">${money(allowanceOf(ym))}</b>・餘額 <b class="num ${balanceOf(ym) < 0 ? "negt" : ""}">${money(balanceOf(ym))}</b></p>
    </section>
    ${chips}
    ${Object.keys(groups).length
      ? Object.entries(groups).map(([d, list]) => `<section class="card day">
          <div class="dh"><span class="num">${fmtDate(d)}</span><span class="num muted">${money(sum(list, (e) => e.amount))}</span></div>
          <div class="list">${list.map((e) => entryRow(e)).join("")}</div></section>`).join("")
      : `<section class="card">${empty("這個月還沒有記帳，按右下角 ＋ 新增")}</section>`}
  </div>`;
}

/* ---------- 結清 ---------- */
// Entries the sister still owes, with tick boxes; settled ones only on a payer's page
function vSettle(chips) {
  const pid = UI.settlePayer;
  const all = owedEntries(pid || "");
  const open = all.filter((e) => !e.settled);
  const done = all.filter((e) => e.settled).sort((a, b) => (b.settledAt || "").localeCompare(a.settledAt || "") || (b.date || "").localeCompare(a.date || ""));
  const sel = open.filter((e) => UI.settleSel.has(e.id));
  const allOn = open.length > 0 && sel.length === open.length;

  const openRow = (e) => `<label class="row srow">
      <input type="checkbox" data-sel="${esc(e.id)}" ${UI.settleSel.has(e.id) ? "checked" : ""}>
      <span class="rl"><b>${esc(e.name)}</b><small>${esc([fmtDate(e.date), pid ? "" : `${payerName(e.payerId)}付款`, catLabel(e.cat)].filter(Boolean).join("・"))}</small></span>
      <span class="amt num">${money(e.amount)}</span></label>`;
  const doneRow = (e) => `<div class="row srow">
      <span class="rl"><b>${esc(e.name)}</b><small>${esc(`${fmtDate(e.date)}・${e.settledAt ? fmtDate(e.settledAt) + " 結清" : "已結清"}${whoName(e.settledBy) ? `・${whoName(e.settledBy)}按的` : ""}`)}</small></span>
      <span class="rr"><b class="num">${money(e.amount)}</b><button class="linkbtn" data-unsettle="${esc(e.id)}">取消結清</button></span></div>`;

  const openCard = `<section class="card">
      <div class="dh"><span>未結清明細・<b class="num">${open.length}</b> 筆</span>
        ${open.length ? `<button class="linkbtn" data-act="selAll">${allOn ? "取消全選" : "全選"}</button>` : ""}</div>
      ${open.length ? `<div class="list">${open.map(openRow).join("")}</div>` : empty("沒有未結清的帳")}
    </section>
    ${open.length ? `<div class="settlebar"><span>已選 <b class="num">${sel.length}</b> 筆・<b class="num">${money(sum(sel, (e) => e.amount))}</b></span>
      <button class="btn sm" data-act="settle" ${sel.length ? "" : "disabled"}>結清</button></div>` : ""}`;

  if (pid) {
    return `<div class="view">
      <section class="card">
        <div class="ch"><button class="btn ghost sm" data-act="settleBack">‹ 返回</button><b>${esc(payerName(pid))}</b><span></span></div>
        <div class="stats two">
          ${stat("未結清總額", sum(open, (e) => e.amount), open.length ? "neg" : "")}
          ${stat("已結清總額", sum(done, (e) => e.amount))}
        </div>
        <p class="hint">${esc(payerName(pid))}先幫忙付、但要從妹妹每月金流扣的記帳。</p>
      </section>
      ${openCard}
      <section class="card">
        <div class="dh"><span>已結清明細・<b class="num">${done.length}</b> 筆</span></div>
        ${done.length ? `<div class="list">${done.map(doneRow).join("")}</div>` : empty("還沒有結清紀錄")}
      </section>
    </div>`;
  }

  // Every payer gets a box; amounts are what is still owed
  const boxes = payers().map((p) => {
    const mine = open.filter((e) => e.payerId === p.id);
    return `<button class="pbox" data-settle-payer="${esc(p.id)}">
      <span>${esc(p.name)} ›</span>
      <b class="num ${mine.length ? "warnt" : ""}">${money(sum(mine, (e) => e.amount))}</b>
      <small>${mine.length ? `${mine.length} 筆未結清` : "沒有欠款"}</small></button>`;
  }).join("");
  return `<div class="view">
    <section class="card">
      <div class="ch"><b>待結清</b><span class="num">${money(sum(open, (e) => e.amount))}</span></div>
      <p class="hint">「從每月金流扣」但由家人先付款的記帳，妹妹要把錢還給付款人。勾選後按「結清」，代表妹妹已經還錢。</p>
      <div class="pboxes">${boxes}</div>
    </section>
    ${chips}
    ${openCard}
  </div>`;
}

/* ---------- 需求 ---------- */
export function vNeeds() {
  const open = state.needs.filter((n) => !n.done).sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
  const done = state.needs.filter((n) => n.done).sort((a, b) => (b.doneAt || 0) - (a.doneAt || 0));
  const box = [...state.box].sort((a, b) => (a.name || "").localeCompare(b.name || "", "zh-Hant"));
  const inBox = new Set(box.map((b) => b.name));
  const tab = UI.needTab;

  const card = (n) => {
    const url = safeUrl(n.url);
    const who = whoName(n.createdBy);
    // Once completed, the actual buyer below replaces the planned payment method
    const meta = [n.qty ? `${n.qty} ${n.unit || "個"}` : "", n.done ? "" : payText(n), who ? `${who}提出` : ""].filter(Boolean).join("・");
    // Completed: who bought it, when, actual vs estimated price
    const result = n.done && n.boughtDate
      ? `<p class="meta result">${esc(n.buyerId ? payerName(n.buyerId) : "妹妹自己")}購買・<span class="num">${esc(fmtDate(n.boughtDate))}</span>・實付 <b class="num">${money(n.actualAmount)}</b>${n.est ? `<span class="muted">（預估 ${money(n.est)}）</span>` : ""}</p>`
      : "";
    return `<section class="card need tappable ${n.done ? "done" : ""}" data-need-view="${esc(n.id)}">
      <div class="nh"><span class="tag" style="--tc:${catColor(n.cat)}">${esc(catLabel(n.cat))}</span><b>${esc(n.name)}</b><span class="num amt">${n.done && n.actualAmount ? money(n.actualAmount) : n.est ? "約 " + money(n.est) : ""}</span></div>
      ${meta ? `<p class="meta">${esc(meta)}</p>` : ""}
      ${result}
      ${n.note ? `<p class="note">${esc(n.note)}</p>` : ""}
      ${thumbs(n.photoIds)}
      <div class="acts left">
        ${url ? `<a class="btn ghost sm" href="${esc(url)}" target="_blank" rel="noopener noreferrer">開啟網址 ↗</a>` : ""}
        ${n.done ? "" : `<button class="btn ghost sm" data-need-edit="${esc(n.id)}">編輯</button>`}
        ${inBox.has(n.name) ? "" : `<button class="btn ghost sm" data-need-box="${esc(n.id)}">存到物資箱</button>`}
        ${n.done
          ? `<button class="btn ghost sm" data-need-undo="${esc(n.id)}">改回待購買</button>`
          : `<button class="btn sm" data-need-done="${esc(n.id)}">完成需求</button>`}
      </div>
    </section>`;
  };

  const boxCard = (b) => {
    const url = safeUrl(b.url);
    const meta = [b.qty ? `常用 ${b.qty} ${b.unit || "個"}` : "", b.lastEst ? `上次預估 ${money(b.lastEst)}` : ""].filter(Boolean).join("・");
    return `<section class="card need">
      <div class="nh"><span class="tag" style="--tc:${catColor(b.cat)}">${esc(catLabel(b.cat))}</span><b>${esc(b.name)}</b></div>
      ${meta ? `<p class="meta num">${esc(meta)}</p>` : ""}
      ${b.note ? `<p class="note">${esc(b.note)}</p>` : ""}
      <div class="acts left">
        ${url ? `<a class="btn ghost sm" href="${esc(url)}" target="_blank" rel="noopener noreferrer">開啟網址 ↗</a>` : ""}
        <button class="btn ghost sm" data-box-edit="${esc(b.id)}">編輯</button>
        <button class="btn sm" data-box-need="${esc(b.id)}">發需求</button>
      </div>
    </section>`;
  };

  const chip = (v, label, n) => `<button class="chip ${tab === v ? "on" : ""}" data-act="needTab" data-v="${v}">${label} <span class="num">${n}</span></button>`;
  const body = tab === "box"
    ? `<p class="hint pad">常買的東西先存在這裡，需要時按「發需求」，只要填這次的預估金額。</p>
       ${box.map(boxCard).join("") || `<section class="card">${empty("物資箱是空的，按右上角「＋ 物資」新增")}</section>`}`
    : tab === "done"
      ? done.map(card).join("") || `<section class="card">${empty("還沒有已購買的需求")}</section>`
      : `<p class="hint pad">待購買合計約 <b class="num">${money(sum(open, (n) => n.est))}</b></p>
         ${open.map(card).join("") || `<section class="card">${empty("目前沒有需求")}</section>`}`;

  return `<div class="view">
    <div class="ch top"><div class="chips">${chip("open", "待購買", open.length)}${chip("done", "已購買", done.length)}${chip("box", "需求物資箱", box.length)}</div>
      ${tab === "box" ? `<button class="btn sm" data-act="addBox">＋ 物資</button>` : `<button class="btn sm" data-act="addNeed">＋ 需求</button>`}</div>
    ${body}
  </div>`;
}

/* ---------- 當年度歷史 ---------- */
export function vYear() {
  const y = UI.year;
  const cur = thisMonth();
  const last = y === cur.slice(0, 4) ? cur : `${y}-12`;
  const months = y > cur.slice(0, 4) ? [] : monthsBetween(`${y}-01`, last);
  const ents = entriesIn(y);
  const pays = state.fixedPays.filter((p) => (p.period || "").startsWith(y) || (p.paidDate || "").startsWith(y));

  const legend = [
    { name: "從金流扣", color: "var(--c-food)" },
    { name: "家人負擔記帳", color: "var(--c-clothes)" },
    { name: "固定花費", color: "var(--c-transport)" },
  ];
  // Chart: grouped by month (fixed costs by the month they belong to)
  const rows = [...months].reverse().map((m) => {
    const me = ents.filter((e) => e.date.startsWith(m));
    return { label: fmtMonth(m), segs: [
      { value: sum(me.filter((e) => e.fund === "allowance"), (e) => e.amount), color: legend[0].color, name: legend[0].name },
      { value: sum(me.filter((e) => e.fund === "payer"), (e) => e.amount), color: legend[1].color, name: legend[1].name },
      { value: sum(pays.filter((p) => p.period === m), (p) => p.amount), color: legend[2].color, name: legend[2].name },
    ] };
  });

  const yearPays = pays.filter((p) => (p.period || "").startsWith(y));
  const fromAllowance = sum(ents.filter((e) => e.fund === "allowance"), (e) => e.amount);
  const familyEnt = ents.filter((e) => e.fund === "payer");
  const total = sum(ents, (e) => e.amount) + sum(yearPays, (p) => p.amount);

  // Who paid how much this year (family-borne entries + fixed costs)
  const per = {};
  familyEnt.forEach((e) => (per[e.bearerId || ""] = (per[e.bearerId || ""] || 0) + (+e.amount || 0)));
  yearPays.forEach((p) => (per[p.bearerId || ""] = (per[p.bearerId || ""] || 0) + (+p.amount || 0)));
  const perRows = Object.entries(per).sort((a, b) => b[1] - a[1])
    .map(([id, v]) => `<div class="kv"><span>${esc(payerName(id))}</span><b class="num">${money(v)}</b></div>`).join("");

  // List: grouped by the actual payment month
  const items = [
    ...ents.map((e) => ({ date: e.date, amount: +e.amount || 0, html: entryRow(e, true) })),
    ...pays.filter((p) => (p.paidDate || "").startsWith(y)).map((p) => ({ date: p.paidDate, amount: +p.amount || 0, html: payRow(p, true) })),
  ].sort((a, b) => b.date.localeCompare(a.date));
  const groups = {};
  items.forEach((i) => (groups[i.date.slice(0, 7)] ||= []).push(i));

  return `<div class="view">
    <section class="card">
      <div class="ch">${monthNav(y + " 年", "year")}</div>
      <div class="stats">${stat("全年花費", total)}${stat("從金流扣", fromAllowance)}${stat("家人負擔", total - fromAllowance)}</div>
      ${months.length ? monthBars(rows, legend) : empty("這一年還沒有資料")}
      <p class="hint">圖表依「歸屬月份」統計；下方明細依「實際付款日」排列。</p>
    </section>
    ${perRows ? `<section class="card"><div class="ch"><h2>各負擔人合計</h2></div>${perRows}</section>` : ""}
    ${Object.entries(groups).map(([m, list]) => `<section class="card day">
      <div class="dh"><span class="num">${fmtMonth(m)} 實際付款</span><span class="num muted">${money(sum(list, (i) => i.amount))}</span></div>
      <div class="list">${list.map((i) => i.html).join("")}</div></section>`).join("")}
  </div>`;
}

// One fixed-cost payment row; withName shows which fixed item it belongs to
function payRow(p, withName = false) {
  const f = get("fixed", p.fixedId);
  const title = withName ? (f?.name || "（已刪除的固定花費）") : fmtDate(p.paidDate);
  const meta = [withName ? fmtDate(p.paidDate) : "", `歸屬 ${fmtMonth(p.period)}`, `${payerName(p.bearerId)}負擔`, p.note].filter(Boolean).join("・");
  return `<button class="row" data-pay="${esc(p.id)}">
    <span class="tag fixedtag">固定</span>
    <span class="rl"><b class="${withName ? "" : "num"}">${esc(title)}</b><small>${esc(meta)}</small></span>
    <span class="amt num">${money(p.amount)}</span></button>`;
}

/* ---------- 固定花費 ---------- */
export function vFixed() {
  if (UI.fixedId) return vFixedDetail(UI.fixedId);
  const list = fixedSorted();
  return `<div class="view">
    <div class="ch top"><h2 class="pad">固定花費</h2><button class="btn sm" data-act="addFixed">＋ 固定項目</button></div>
    ${list.map((f) => {
      const paid = paysOf(f.id)[0];
      return `<button class="card fixed" data-fixed="${esc(f.id)}">
        <div class="nh"><b>${esc(f.name)}</b><span class="num amt">${money(f.amount)}</span></div>
        <div class="grid2">
          <span><small>目前負擔人</small>${esc(payerName(f.bearerId))}</span>
          <span><small>週期</small>${esc(cycleLabel(f.cycle))}</span>
          <span><small>最近繳費</small><span class="num">${paid ? esc(fmtDate(paid.paidDate)) : "—"}</span></span>
          <span><small>狀態</small>${statusHtml(f)}</span>
        </div>
        ${f.note ? `<p class="note">${esc(f.note)}</p>` : ""}
        <span class="more">查看歷史費用 ›</span>
      </button>`;
    }).join("") || `<section class="card">${empty("還沒有固定花費")}</section>`}
  </div>`;
}

function vFixedDetail(id) {
  const f = get("fixed", id);
  if (!f) return `<div class="view"><section class="card">${empty("找不到這個項目")}<div class="acts left"><button class="btn ghost" data-act="backFixed">‹ 回固定花費</button></div></section></div>`;
  const pays = paysOf(id);
  const cur = thisMonth();
  const months = monthsBetween(addMonths(cur, -11), cur).reverse();
  const rows = months.map((m) => ({ label: fmtMonth(m), segs: [{ value: sum(pays.filter((p) => p.period === m), (p) => p.amount), color: "var(--c-food)", name: f.name }] }));

  return `<div class="view">
    <button class="link back" data-act="backFixed">‹ 固定花費</button>
    <section class="card">
      <div class="nh"><h2>${esc(f.name)}</h2><span class="num amt big">${money(f.amount)}</span></div>
      <div class="grid2">
        <span><small>目前負擔人</small>${esc(payerName(f.bearerId))}</span>
        <span><small>週期</small>${esc(cycleLabel(f.cycle))}</span>
        <span><small>累計已繳</small><span class="num">${money(sum(pays, (p) => p.amount))}</span></span>
        <span><small>狀態</small>${statusHtml(f)}</span>
      </div>
      ${f.note ? `<p class="note">${esc(f.note)}</p>` : ""}
      <div class="acts left"><button class="btn sm" data-act="addPay" data-id="${esc(id)}">＋ 記錄繳費</button><button class="btn ghost sm" data-act="editFixed" data-id="${esc(id)}">編輯項目</button></div>
    </section>
    <section class="card">
      <div class="ch"><h2>近 12 個月</h2><span class="muted small">依歸屬月份</span></div>
      ${monthBars(rows)}
    </section>
    <section class="card">
      <div class="ch"><h2>繳費明細</h2><span class="muted small">依實際繳費日</span></div>
      <div class="list">${pays.map((p) => payRow(p)).join("") || empty("還沒有繳費紀錄，按「記錄繳費」新增")}</div>
    </section>
  </div>`;
}

/* ---------- 設定 ---------- */
export function vSettings() {
  const allowances = [...(state.settings.allowances || [])].sort((a, b) => b.from.localeCompare(a.from));
  const ws = wallets();
  // One block per money source: editable name, then its "from month" amounts
  const walletBlocks = ws.map((w, i) => {
    const rows = allowances.filter((a) => walletOf(a) === w.id);
    return `<div class="wallet">
      <div class="inline wname">${i === 0 ? `<span class="wtag">先扣</span>` : `<span class="wtag muted">第 ${i + 1}</span>`}
        <input value="${esc(w.name)}" data-wallet-name="${esc(w.id)}" aria-label="來源名稱" maxlength="20">
        ${i > 0 ? `<button class="iconbtn del" data-act="delWallet" data-id="${esc(w.id)}" aria-label="刪除 ${esc(w.name)}">✕</button>` : ""}</div>
      <div class="list">${rows.map((a) => `<div class="kv"><span class="num">${fmtMonth(a.from)} 起</span><b class="num">${money(a.amount)}</b>
        ${rows.length > 1 ? `<button class="iconbtn del" data-act="delAllowance" data-id="${esc(a.id)}" aria-label="刪除">✕</button>` : ""}</div>`).join("") || empty("還沒有設定金額")}</div>
    </div>`;
  }).join("");
  const theme = getTheme();
  const modeBtn = (v, l) => `<button data-act="theme" data-v="${v}" class="${theme === v ? "on" : ""}">${l}</button>`;
  const account = state.mode === "cloud"
    ? `<p>已登入：<span class="num">${esc(maskEmail(session.user?.email))}</span></p>
       <p class="hint">家人帳號 ID（加人時用）：</p><div class="uid num">${esc(session.user?.uid)}</div>
       <div class="acts left"><button class="btn ghost sm" data-act="copyUid">複製我的 ID</button><button class="btn ghost sm" data-act="logout">登出</button></div>`
    : `<div class="tip warn">目前是<b>本機模式</b>：資料只存在這台電腦的瀏覽器，家人還看不到。設定好 Firebase 後才會變成大家共用、即時同步。</div>`;

  const me = state.mode === "cloud"
    ? `<section class="card">
        <div class="ch"><h2>我是誰</h2></div>
        <p class="hint">這個帳號新增或修改的紀錄，會標上這個名字。</p>
        <select data-me aria-label="我是誰"><option value="">（還沒選）</option>${identities().map((p) => `<option value="${esc(p.id)}" ${p.id === myPayerId() ? "selected" : ""}>${esc(p.name)}</option>`).join("")}</select>
      </section>`
    : "";

  return `<div class="view">
    <h2 class="pad">設定</h2>
    ${me}
    <section class="card">
      <div class="ch"><h2>每月可用金流</h2></div>
      <p class="hint">金額會從設定的月份起套用，之後的月份沿用，直到下一次調整。${ws.length > 1 ? "每個月的花費會先扣第一個來源，用完才扣下一個；各來源分開計算累積餘額。" : "累積餘額從最早的設定月份開始計算。"}</p>
      ${walletBlocks}
      <p class="hint sub">調整金額</p>
      ${ws.length > 1 ? `<div class="inline"><select id="alWallet" aria-label="調整哪個來源">${ws.map((w) => `<option value="${esc(w.id)}">調整 ${esc(w.name)}</option>`).join("")}</select></div>` : ""}
      <div class="inline">
        <input id="alFrom" type="month" value="${thisMonth()}" aria-label="從哪個月起">
        <input id="alAmt" type="number" inputmode="numeric" min="0" placeholder="金額" aria-label="金額">
        <button class="btn sm" data-act="addAllowance">調整</button>
      </div>
      <p class="hint sub">新增另一筆金流（分開計算）</p>
      <div class="inline">
        <input id="newWallet" maxlength="20" placeholder="名稱，例如：dad" aria-label="來源名稱">
        <input id="newWalletAmt" type="number" inputmode="numeric" min="0" placeholder="每月金額" aria-label="每月金額">
        <button class="btn sm" data-act="addWallet">新增</button>
      </div>
    </section>

    <section class="card">
      <div class="ch"><h2>負擔人</h2></div>
      <p class="hint">記帳、需求、固定花費都會用到這份名單。改名字會套用到所有舊紀錄。</p>
      <div class="list">${payers().map((p) => `<div class="inline">
        <input value="${esc(p.name)}" data-payer-name="${esc(p.id)}" aria-label="負擔人名稱">
        <button class="iconbtn del" data-act="delPayer" data-id="${esc(p.id)}" aria-label="刪除 ${esc(p.name)}">✕</button></div>`).join("")}</div>
      <div class="inline"><input id="newPayer" placeholder="新增負擔人，例如：哥哥"><button class="btn sm" data-act="addPayer">新增</button></div>
    </section>

    <section class="card">
      <div class="ch"><h2>外觀</h2></div>
      <div class="seg" role="group" aria-label="外觀">${modeBtn("system", "跟隨系統")}${modeBtn("light", "淺色")}${modeBtn("dark", "深色")}</div>
      <p class="hint">外觀只套用在這台裝置。</p>
    </section>

    <section class="card">
      <div class="ch"><h2>帳號與同步</h2></div>
      ${account}
    </section>
  </div>`;
}
