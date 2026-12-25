// Data layer — every read/write goes through here.
// Two backends with the same API:
//   local: localStorage (before Firebase is configured; single device only)
//   cloud: Firestore families/{FAMILY_ID}/..., shared by every family member, live via onSnapshot
import { uid, sum } from "./utils.js";
import { today, thisMonth, monthsBetween, addMonths } from "./dates.js";
import { DEFAULT_FIXED, DEFAULT_PAYERS } from "./constants.js";

const KEY = "fw.data.v1";
export const COLS = ["entries", "needs", "box", "fixed", "fixedPays"]; // box = 需求物資箱 (saved favourites)

export const state = {
  entries: [], needs: [], box: [], fixed: [], fixedPays: [],
  settings: {}, // families/{id} document: { initialized, payers:[{id,name}], allowances:[{id,from,amount}] }
  ready: false,
  mode: "local", // "local" | "cloud"
  online: false,
};

const subs = new Set();
export const subscribe = (fn) => (subs.add(fn), () => subs.delete(fn));
const emit = () => subs.forEach((fn) => fn(state));

let errorHandler = (err) => console.error(err);
export const onError = (fn) => (errorHandler = fn);

function reset() {
  COLS.forEach((c) => (state[c] = []));
  state.settings = {};
  state.ready = false;
  state.online = false;
}

/* ---------- local backend ---------- */
const snapshot = () => {
  const d = { settings: state.settings };
  COLS.forEach((c) => (d[c] = state[c]));
  return d;
};
function load(d) {
  COLS.forEach((c) => (state[c] = Array.isArray(d?.[c]) ? d[c] : []));
  state.settings = d?.settings || {};
}
function mutate(fn) {
  const prev = snapshot();
  fn();
  try {
    localStorage.setItem(KEY, JSON.stringify(snapshot()));
  } catch {
    load(prev);
    emit();
    throw new Error("儲存空間不足");
  }
  emit();
}
function readLocal() {
  try {
    return JSON.parse(localStorage.getItem(KEY) || "null");
  } catch {
    return null;
  }
}
function onStorage(e) {
  if (state.mode !== "local" || e.key !== KEY || !e.newValue) return;
  try {
    load(JSON.parse(e.newValue));
    emit();
  } catch {}
}

export function startLocal() {
  state.mode = "local";
  load(readLocal());
  state.ready = true;
  emit();
  navigator.storage?.persist?.().catch(() => {});
  window.addEventListener("storage", onStorage);
}

/* ---------- cloud backend ---------- */
let cloud = null; // { fs, db, fid, unsubs }
const cref = (col, id) => cloud.fs.doc(cloud.db, "families", cloud.fid, col, id);
const famRef = () => cloud.fs.doc(cloud.db, "families", cloud.fid);

const send = (p) => p.catch((err) => errorHandler(friendly(err)));
function friendly(err) {
  if (err?.code === "permission-denied") return new Error("沒有權限存取資料，請確認這個帳號已加入家人名單");
  return new Error("雲端同步失敗，請稍後再試");
}

export function startCloud({ fs, db, familyId, uid: userId }) {
  stopCloud();
  window.removeEventListener("storage", onStorage);
  reset();
  state.mode = "cloud";
  cloud = { fs, db, fid: familyId, uid: userId, unsubs: [] };
  emit();

  let pending = COLS.length + 1;
  const firstDone = () => {
    if (--pending === 0) state.ready = true;
  };
  const onErr = (err) => errorHandler(friendly(err));

  let firstFam = true;
  cloud.unsubs.push(fs.onSnapshot(famRef(), { includeMetadataChanges: true }, (s) => {
    // Wait for the server before deciding the family is new (avoids a false "first run" from an empty cache)
    if (firstFam && s.metadata.fromCache && !s.exists()) return;
    state.settings = s.exists() ? s.data() : {};
    state.online = !s.metadata.fromCache;
    if (firstFam) {
      firstFam = false;
      firstDone();
    }
    emit();
  }, onErr));

  for (const col of COLS) {
    let first = true;
    cloud.unsubs.push(fs.onSnapshot(fs.collection(db, "families", familyId, col), (s) => {
      state[col] = s.docs.map((x) => ({ ...x.data(), id: x.id }));
      if (first) {
        first = false;
        firstDone();
      }
      emit();
    }, onErr));
  }
}

export function stopCloud() {
  if (!cloud) return;
  cloud.unsubs.forEach((u) => u());
  cloud = null;
  reset();
  emit();
}

/* ---------- shared API ---------- */
export const get = (col, id) => state[col].find((x) => x.id === id);

// Signed-in account (cloud mode) — recorded on each change so everyone can see who did it
const actor = () => cloud?.uid || null;

export function add(col, data) {
  const id = uid();
  const doc = { ...data, createdAt: Date.now(), createdBy: actor() };
  if (state.mode === "cloud") send(cloud.fs.setDoc(cref(col, id), doc));
  else mutate(() => (state[col] = [...state[col], { ...doc, id }]));
  return id;
}

export function put(col, id, data) {
  const { id: _, ...rest } = data;
  // Keep who/when it was first created, even if the caller did not pass it along
  const prev = get(col, id) || {};
  const doc = {
    ...rest,
    createdAt: rest.createdAt ?? prev.createdAt ?? null,
    createdBy: rest.createdBy ?? prev.createdBy ?? null,
    updatedAt: Date.now(),
    updatedBy: actor(),
  };
  if (state.mode === "cloud") return send(cloud.fs.setDoc(cref(col, id), doc));
  mutate(() => {
    const next = { ...doc, id };
    state[col] = state[col].some((x) => x.id === id) ? state[col].map((x) => (x.id === id ? next : x)) : [...state[col], next];
  });
}

export function del(col, id) {
  if (state.mode === "cloud") return send(cloud.fs.deleteDoc(cref(col, id)));
  mutate(() => (state[col] = state[col].filter((x) => x.id !== id)));
}

export function setSettings(patch) {
  if (state.mode === "cloud") return send(cloud.fs.setDoc(famRef(), { ...patch, updatedAt: Date.now() }, { merge: true }));
  mutate(() => (state.settings = { ...state.settings, ...patch }));
}

// First run: default payers, the four fixed costs and this month's allowance
export function initFamily(amount) {
  DEFAULT_FIXED.forEach((f, i) => add("fixed", { ...f, amount: 0, bearerId: "", note: "", order: i }));
  setSettings({
    initialized: true,
    payers: DEFAULT_PAYERS.map((name) => ({ id: uid(), name })),
    allowances: [{ id: uid(), from: thisMonth(), amount: +amount || 0 }],
  });
}

/* ---------- queries ---------- */
export const payers = () => state.settings.payers || [];

// How many records still point at a payer. A payer with records must not be deleted,
// otherwise their owed amounts and names silently disappear.
export function payerUsage(id) {
  const refs = (x, keys) => keys.some((k) => x[k] === id);
  const count = (col, keys) => state[col].filter((x) => refs(x, keys)).length;
  const linked = Object.values(state.settings.members || {}).filter((pid) => pid === id).length;
  return count("entries", ["payerId", "bearerId"]) + count("needs", ["payerId", "buyerId"])
    + count("fixed", ["bearerId"]) + count("fixedPays", ["bearerId"]) + linked;
}
export const payerName = (id) => payers().find((p) => p.id === id)?.name || (id ? "（已移除）" : "未指定");

// Money sources (錢包), e.g. mom and dad. Each month the spending "從每月金流扣" uses up the first
// wallet's monthly amount, then the next; every wallet keeps its own running (cumulative) balance.
export const MAIN_WALLET = "main";
export const wallets = () => (state.settings.wallets?.length ? state.settings.wallets : [{ id: MAIN_WALLET, name: "mom" }]);
export const walletOf = (a) => a.walletId || MAIN_WALLET;
export const walletName = (id) => wallets().find((w) => w.id === id)?.name || "";

const allowances = (wid = "") =>
  [...(state.settings.allowances || [])].filter((a) => !wid || walletOf(a) === wid).sort((a, b) => a.from.localeCompare(b.from));
export const startMonth = () => allowances()[0]?.from || thisMonth();

// One wallet's amount for a month = its latest setting whose "from" month is not after it
export function walletAllowance(ym, wid) {
  const list = allowances(wid);
  if (!list.length || ym < list[0].from) return 0;
  let amt = 0;
  for (const a of list) if (a.from <= ym) amt = +a.amount || 0;
  return amt;
}

// Total of all wallets for a month
export const allowanceOf = (ym) => sum(wallets(), (w) => walletAllowance(ym, w.id));

// How a month's spending splits over the wallets: the first is used up first; the last one takes
// whatever is left (so overspending shows as a negative balance there)
export function walletUse(ym) {
  let left = deductedIn(ym);
  const ws = wallets();
  return ws.map((w, i) => {
    const avail = walletAllowance(ym, w.id);
    const used = i === ws.length - 1 ? left : Math.min(left, Math.max(avail, 0));
    left -= used;
    return { ...w, avail, used, balance: avail - used };
  });
}

// Each wallet's running balance from the first allowance month up to `ym`
export function walletCumulative(ym = thisMonth()) {
  const out = Object.fromEntries(wallets().map((w) => [w.id, 0]));
  for (const m of monthsBetween(startMonth(), ym)) for (const w of walletUse(m)) out[w.id] += w.balance;
  return out;
}

export const entriesIn = (prefix) =>
  state.entries.filter((e) => (e.date || "").startsWith(prefix)).sort((a, b) => (b.date || "").localeCompare(a.date || "") || (b.createdAt || 0) - (a.createdAt || 0));

// Spending deducted from the monthly allowance
export const deductedIn = (ym) => sum(entriesIn(ym).filter((e) => e.fund === "allowance"), (e) => e.amount);
export const balanceOf = (ym) => allowanceOf(ym) - deductedIn(ym);

// Sum of every month's leftover from the first allowance month up to `ym`
export const cumulative = (ym = thisMonth()) => sum(monthsBetween(startMonth(), ym), balanceOf);

export const fixedSorted = () => [...state.fixed].sort((a, b) => (a.order ?? 99) - (b.order ?? 99) || (a.createdAt || 0) - (b.createdAt || 0));
export const paysOf = (fixedId) =>
  state.fixedPays.filter((p) => p.fixedId === fixedId).sort((a, b) => (b.paidDate || "").localeCompare(a.paidDate || ""));

/* ---------- who did it ---------- */
// settings.members maps a signed-in account (UID) to a payer, e.g. { "<uid>": "<payerId>" }
export const myUid = () => cloud?.uid || null;
export const myPayerId = () => (state.settings.members || {})[myUid()] || "";
export const setMe = (payerId) => setSettings({ members: { ...(state.settings.members || {}), [myUid()]: payerId } });

// Display name for an account UID ("" when unknown, e.g. local mode)
// Everyone who can sign in: the payers plus the sister (she records spending but is not a payer)
export const SISTER = { id: "sister", name: "妹妹" };
export const identities = () => [...payers(), SISTER];

export function whoName(accountUid) {
  if (!accountUid) return "";
  const pid = (state.settings.members || {})[accountUid];
  if (!pid) return "家人";
  return pid === SISTER.id ? SISTER.name : payerName(pid);
}

/* ---------- fixed-cost schedule ---------- */
const CYCLE_MONTHS = { monthly: 1, bimonthly: 2, quarterly: 3, halfyear: 6, yearly: 12 };

// Status of a fixed cost for month `ym`, based on the last paid period and the cycle:
//   paid (this month recorded) | due (due this month) | overdue (an earlier period unpaid) | later | none (no record yet)
export function fixedStatus(f, ym = thisMonth()) {
  const pays = paysOf(f.id);
  const paidNow = pays.find((p) => p.period === ym);
  if (paidNow) return { kind: "paid", text: `本月已繳 ${paidNow.paidDate.slice(5).replace("-", "/")}` };
  if (!pays.length) return { kind: "none", text: "尚無繳費紀錄" };
  const last = pays.map((p) => p.period).sort().pop();
  const next = addMonths(last, CYCLE_MONTHS[f.cycle] || 1);
  if (next === ym) return { kind: "due", text: "本月待繳" };
  if (next < ym) return { kind: "overdue", text: `待繳（應繳 ${next.replace("-", "/")}）` };
  return { kind: "later", text: `下次 ${next.replace("-", "/")}` };
}

/* ---------- photos ---------- */
// Photos are compressed JPEG data URLs in families/{id}/photos/{photoId} (≤ ~900KB each, under
// Firestore's 1MB document limit). They are NOT live-synced: each one is fetched only when shown
// and then cached, so the lists stay fast. Records keep only photoIds: [] (max 3).
const PHOTO_KEY = "fw.photos.v1"; // local mode only
const photoCache = new Map();

function localPhotos() {
  try {
    return JSON.parse(localStorage.getItem(PHOTO_KEY) || "{}");
  } catch {
    return {};
  }
}

export async function savePhoto({ data, w, h }) {
  const id = uid();
  const doc = { data, w, h, createdAt: Date.now(), createdBy: actor() };
  if (state.mode === "cloud") {
    const write = cloud.fs.setDoc(cref("photos", id), doc);
    if (state.online) {
      // Online: wait for the server (up to 15s) so a rejected photo stops the record from being saved
      let failed = false, waiting = true;
      const settled = write.catch((err) => {
        failed = true;
        // Failed after we stopped waiting: the record is already saved, so report it here
        if (!waiting) errorHandler(friendly(err));
      });
      await Promise.race([settled, new Promise((r) => setTimeout(r, 15000))]);
      waiting = false;
      if (failed) throw new Error("照片上傳失敗，請再試一次");
    } else {
      // Offline: the write is queued in the local cache and sent when the connection returns
      send(write);
    }
  } else {
    const all = localPhotos();
    all[id] = data;
    try {
      localStorage.setItem(PHOTO_KEY, JSON.stringify(all));
    } catch {
      throw new Error("儲存空間不足，無法存照片");
    }
  }
  photoCache.set(id, data);
  return id;
}

// Data URL of a photo ("" when missing)
export async function getPhoto(id) {
  if (!id) return "";
  if (photoCache.has(id)) return photoCache.get(id);
  let data = "";
  if (state.mode === "cloud") {
    try {
      const s = await cloud.fs.getDoc(cref("photos", id));
      data = s.exists() ? s.data().data || "" : "";
    } catch {
      return "";
    }
  } else {
    data = localPhotos()[id] || "";
  }
  // Cache only hits, so a photo still uploading from another phone can load later
  if (data) photoCache.set(id, data);
  return data;
}

// Delete photos that no other entry/need still uses (an entry made from a need shares its photos)
export function delPhotosIfUnused(ids = [], exceptCol = "", exceptId = "") {
  const used = new Set();
  for (const col of ["entries", "needs"])
    for (const x of state[col]) if (!(col === exceptCol && x.id === exceptId)) (x.photoIds || []).forEach((p) => used.add(p));
  for (const id of ids) {
    if (used.has(id)) continue;
    photoCache.delete(id);
    if (state.mode === "cloud") send(cloud.fs.deleteDoc(cref("photos", id)));
    else {
      const all = localPhotos();
      delete all[id];
      localStorage.setItem(PHOTO_KEY, JSON.stringify(all));
    }
  }
}

/* ---------- 結清 ---------- */
// Spent from the monthly allowance but paid by a family member first: the sister owes that person
export const owes = (e) => e.fund === "allowance" && e.pay === "payer" && !!e.payerId;

// Owed entries (newest first), optionally for one payer
export const owedEntries = (payerId = "") =>
  state.entries
    .filter((e) => owes(e) && (!payerId || e.payerId === payerId))
    .sort((a, b) => (b.date || "").localeCompare(a.date || "") || (b.createdAt || 0) - (a.createdAt || 0));

// Mark entries as paid back (on = true) or undo it
export function setSettled(ids, on) {
  for (const id of ids) {
    const e = get("entries", id);
    if (!e || !owes(e)) continue;
    put("entries", id, on ? { ...e, settled: true, settledAt: today(), settledBy: actor() } : { ...e, settled: false, settledAt: "", settledBy: null });
  }
}
