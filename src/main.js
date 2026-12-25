// App entry: rendering, bottom-nav routing, delegated page events and login
import "./styles.css";
import * as store from "./store.js";
import { state } from "./store.js";
import { addMonths, thisMonth } from "./dates.js";
import { uid } from "./utils.js";
import { UI, session, setChart, setRenderer } from "./ui/state.js";
import { isFirebaseConfigured, FAMILY_ID } from "./firebase-config.js";
import { vGate } from "./ui/gate.js";
import { vSetup, vHome, vMonth, vNeeds, vYear, vFixed, vSettings } from "./ui/views.js";
import { closeSheet, toast, attempt, armed, val } from "./ui/sheet.js";
import { openAddMenu, openExport, formEntry, formNeed, needDone, needUndo, needToBox, formBox, boxToNeed, formFixed, formPay } from "./ui/forms.js";
import { initTheme, setTheme } from "./theme.js";
import { hydratePhotos, viewPhoto } from "./ui/photos.js";
import { entryDetail, needDetail, dayDetail } from "./ui/detail.js";

const main = document.getElementById("main");
const VIEWS = { home: vHome, month: vMonth, needs: vNeeds, year: vYear, fixed: vFixed, settings: vSettings };

function renderSync() {
  let on = false, txt;
  if (session.gate) txt = "尚未登入";
  else if (state.mode === "local") txt = isFirebaseConfigured() ? "連線中…" : "本機模式・家人還看不到";
  else if (!state.ready) txt = "連線中…";
  else if (state.online) { on = true; txt = "已同步・全家共用"; }
  else txt = "離線中・恢復連線後自動同步";
  document.getElementById("sync").innerHTML = `<span class="dot ${on ? "on" : ""}"></span><span>${txt}</span>`;
}

function render() {
  renderSync();
  document.body.classList.toggle("gated", !!session.gate);
  if (session.gate) {
    main.innerHTML = vGate();
    return;
  }
  document.querySelectorAll("nav.tabs button").forEach((b) => {
    const on = b.dataset.tab === UI.tab;
    b.classList.toggle("on", on);
    document.getElementById("setbtn").classList.toggle("on", UI.tab === "settings");
    on ? b.setAttribute("aria-current", "page") : b.removeAttribute("aria-current");
  });
  if (!state.ready) {
    main.innerHTML = `<div class="view"><div class="card empty">正在讀取資料…</div></div>`;
    return;
  }
  const setupNeeded = !state.settings.initialized;
  document.body.classList.toggle("setup", setupNeeded);
  main.innerHTML = setupNeeded ? vSetup() : (VIEWS[UI.tab] || vHome)();
  hydratePhotos(main);
  document.body.classList.toggle("settling", !setupNeeded && UI.tab === "month" && UI.fund === "settle");
}
setRenderer(render);

function go(tab) {
  UI.tab = tab;
  if (tab !== "fixed") UI.fixedId = null;
  window.scrollTo(0, 0);
  render();
}

/* ---------- page events ---------- */
main.addEventListener("click", (e) => {
  const t = e.target.closest("button");
  if (!t) {
    // Tapping a 需求 card (not its buttons or link) opens its read-only details
    const card = !e.target.closest("a") && e.target.closest("[data-need-view]");
    if (card) needDetail(card.dataset.needView);
    return;
  }
  const d = t.dataset;
  if (d.tab) return go(d.tab);
  if (d.viewPhoto) return viewPhoto(d.viewPhoto);
  if (d.entry) return entryDetail(d.entry);
  if (d.day) return dayDetail(d.day);
  if (d.pay) return formPay(store.get("fixedPays", d.pay)?.fixedId, d.pay);
  if (d.fixed) {
    UI.fixedId = d.fixed;
    return go("fixed");
  }
  if (d.settlePayer) {
    UI.settlePayer = d.settlePayer;
    window.scrollTo(0, 0);
    return render();
  }
  if (d.unsettle) {
    if (!armed(t, "確認取消")) return;
    store.setSettled([d.unsettle], false);
    return toast("已改回未結清");
  }
  if (d.needEdit) return formNeed(d.needEdit);
  if (d.needDone) return needDone(d.needDone);
  if (d.needUndo) {
    // Two-step: undoing also deletes the 記帳 entry created when it was completed
    if (!armed(t, "再按一次（會刪除對應記帳）")) return;
    return needUndo(d.needUndo);
  }
  if (d.needBox) return needToBox(d.needBox);
  if (d.boxEdit) return formBox(d.boxEdit);
  if (d.boxNeed) return boxToNeed(d.boxNeed);

  switch (d.act) {
    case "login":
      session.error = "";
      return session.signIn?.().catch((err) => {
        session.error = err?.message || "登入失敗，請再試一次";
        render();
      });
    case "logout":
      return session.logOut?.();
    case "copyUid":
      return navigator.clipboard?.writeText(session.user?.uid || "").then(() => toast("已複製"), () => toast("請長按 ID 手動複製"));
    case "setup": {
      const amt = +val("setupAmt");
      if (!(amt >= 0) || val("setupAmt") === "") return toast("請輸入每月可用金流");
      store.initFamily(amt);
      return toast("完成！可以開始記帳了");
    }
    case "chart":
      setChart(d.type);
      return render();
    case "month":
      UI.month = addMonths(UI.month, +d.step);
      return render();
    case "cal":
      UI.calMonth = addMonths(UI.calMonth, +d.step);
      return render();
    case "calToday":
      UI.calMonth = thisMonth();
      return render();
    case "year":
      UI.year = String(+UI.year + +d.step);
      return render();
    case "fund":
      UI.fund = d.fund;
      UI.settlePayer = null;
      return render();
    case "settleBack":
      UI.settlePayer = null;
      window.scrollTo(0, 0);
      return render();
    case "selAll": {
      const open = store.owedEntries(UI.settlePayer || "").filter((x) => !x.settled);
      const allOn = open.every((x) => UI.settleSel.has(x.id));
      open.forEach((x) => (allOn ? UI.settleSel.delete(x.id) : UI.settleSel.add(x.id)));
      return render();
    }
    case "settle": {
      const ids = store.owedEntries(UI.settlePayer || "").filter((x) => !x.settled && UI.settleSel.has(x.id)).map((x) => x.id);
      if (!ids.length) return toast("請先勾選要結清的帳");
      store.setSettled(ids, true);
      UI.settleSel.clear();
      render();
      return toast(`已結清 ${ids.length} 筆`);
    }
    case "needTab":
      UI.needTab = d.v;
      return render();
    case "setMe":
      attempt(store.setMe(d.id));
      return toast("已設定，之後的紀錄會標上你的名字");
    case "export":
      return openExport(UI.month);
    case "addEntry":
      return formEntry();
    case "addNeed":
      return formNeed();
    case "addBox":
      return formBox();
    case "addFixed":
      return formFixed();
    case "editFixed":
      return formFixed(d.id);
    case "addPay":
      return formPay(d.id);
    case "backFixed":
      UI.fixedId = null;
      return render();
    case "theme":
      setTheme(d.v);
      return render();
    case "addAllowance": {
      const from = val("alFrom"), amt = val("alAmt"), walletId = val("alWallet") || store.MAIN_WALLET;
      if (!from || amt === "" || !(+amt >= 0)) return toast("請選月份並輸入金額");
      const rest = (state.settings.allowances || []).filter((a) => !(a.from === from && store.walletOf(a) === walletId));
      attempt(store.setSettings({ allowances: [...rest, { id: uid(), from, amount: +amt, walletId }] }));
      return toast("已調整每月金流");
    }
    case "addWallet": {
      const name = val("newWallet"), amt = val("newWalletAmt");
      if (!name) return toast("請輸入來源名稱，例如：dad");
      if (amt === "" || !(+amt >= 0)) return toast("請輸入每月金額");
      const id = uid();
      attempt(store.setSettings({
        wallets: [...store.wallets(), { id, name }],
        allowances: [...(state.settings.allowances || []), { id: uid(), from: thisMonth(), amount: +amt, walletId: id }],
      }));
      return toast(`已新增 ${name}，從本月起算`);
    }
    case "delWallet":
      if (!armed(t, "確認刪除")) return;
      return attempt(store.setSettings({
        wallets: store.wallets().filter((w) => w.id !== d.id),
        allowances: (state.settings.allowances || []).filter((a) => store.walletOf(a) !== d.id),
      }));
    case "delAllowance":
      if (!armed(t, "確認")) return;
      return attempt(store.setSettings({ allowances: (state.settings.allowances || []).filter((a) => a.id !== d.id) }));
    case "addPayer": {
      const name = val("newPayer");
      if (!name) return toast("請輸入名稱");
      return attempt(store.setSettings({ payers: [...store.payers(), { id: uid(), name }] }));
    }
    case "delPayer": {
      const used = store.payerUsage(d.id);
      if (used) return toast(`還有 ${used} 筆紀錄用這位，請先改成其他人再刪除`);
      if (!armed(t, "確認")) return;
      return attempt(store.setSettings({ payers: store.payers().filter((p) => p.id !== d.id) }));
    }
  }
});

// Rename a payer when the input loses focus
main.addEventListener("change", (e) => {
  // 結清 tick boxes: remember the choice and refresh the total
  const selId = e.target.dataset?.sel;
  if (selId) {
    e.target.checked ? UI.settleSel.add(selId) : UI.settleSel.delete(selId);
    return render();
  }
  if (e.target.matches("[data-me]")) {
    attempt(store.setMe(e.target.value));
    return toast("已更新");
  }
  const wid = e.target.dataset?.walletName;
  if (wid) {
    const name = e.target.value.trim();
    if (!name) return render();
    attempt(store.setSettings({ wallets: store.wallets().map((w) => (w.id === wid ? { ...w, name } : w)) }));
    return toast("已更新名稱");
  }
  const id = e.target.dataset?.payerName;
  if (!id) return;
  const name = e.target.value.trim();
  if (!name) return render();
  attempt(store.setSettings({ payers: store.payers().map((p) => (p.id === id ? { ...p, name } : p)) }));
  toast("已更新名稱");
});

document.querySelectorAll("nav.tabs button").forEach((b) => (b.onclick = () => go(b.dataset.tab)));
document.getElementById("setbtn").onclick = () => go("settings");
document.getElementById("fab").onclick = () => (state.settings.initialized ? openAddMenu() : toast("請先完成開始設定"));
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") closeSheet();
});

/* ---------- boot ---------- */
// In-app browsers (LINE, Facebook, Instagram) cannot finish Google sign-in.
// LINE supports ?openExternalBrowser=1 to reopen the page in Safari/Chrome.
const ua = navigator.userAgent;
const params = new URLSearchParams(location.search);
if (/\bLine\//i.test(ua) && !params.has("openExternalBrowser")) {
  params.set("openExternalBrowser", "1");
  location.replace(`${location.pathname}?${params}${location.hash}`);
}
if (/\bLine\/|FBAN|FBAV|Instagram/i.test(ua))
  session.error = "你正在 App 內建的瀏覽器裡，Google 登入會失敗。請按右上角選單，選「用 Safari／Chrome 開啟」。";

initTheme();
store.subscribe(render);
store.onError((err) => toast(err.message));
render();

async function startCloud() {
  // Firebase is loaded only when configured, so local mode stays light
  const [fb, fs] = await Promise.all([import("./firebase.js"), import("firebase/firestore")]);
  session.signIn = fb.signIn;
  session.logOut = fb.logOut;
  fb.watchAuth((user) => {
    session.user = user;
    if (!user) {
      store.stopCloud();
      session.gate = "login";
    } else if (!fb.isAllowed(user)) {
      // Signed in but not on the family list yet: show the UID to pass on
      store.stopCloud();
      session.gate = "pending";
    } else {
      session.gate = null;
      store.startCloud({ fs, db: fb.db, familyId: FAMILY_ID, uid: user.uid });
    }
    render();
  });
}

if (isFirebaseConfigured()) {
  startCloud().catch(() => {
    session.gate = "login";
    session.error = "無法連線到 Firebase，請檢查網路後重新整理";
    render();
  });
} else {
  store.startLocal();
}
