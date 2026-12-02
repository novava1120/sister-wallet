// Data layer — every read/write goes through here.
// Two backends with the same API:
//   local: localStorage (before Firebase is configured; single device only)
//   cloud: Firestore families/{FAMILY_ID}/..., shared by every family member, live via onSnapshot
import { uid, sum } from "./utils.js";
import { thisMonth, monthsBetween, addMonths } from "./dates.js";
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
export const payerName = (id) => payers().find((p) => p.id === id)?.name || (id ? "（已移除）" : "未指定");

const allowances = () => [...(state.settings.allowances || [])].sort((a, b) => a.from.localeCompare(b.from));
export const startMonth = () => allowances()[0]?.from || thisMonth();

// Allowance for a month = the latest setting whose "from" month is not after it
export function allowanceOf(ym) {
  let amt = 0;
  for (const a of allowances()) if (a.from <= ym) amt = +a.amount || 0;
  return ym < startMonth() ? 0 : amt;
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
