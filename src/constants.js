// Fixed option lists used by forms and charts
export const CATS = [
  { id: "food", label: "食" },
  { id: "clothes", label: "衣" },
  { id: "home", label: "住" },
  { id: "transport", label: "行" },
  { id: "fun", label: "樂" },
  { id: "other", label: "其他" },
];
export const catLabel = (id) => CATS.find((c) => c.id === id)?.label || "其他";
// Chart colour token per category (defined in styles.css for light and dark)
export const catColor = (id) => `var(--c-${CATS.find((c) => c.id === id) ? id : "other"})`;

// 購買通路 presets; anything else is typed in under 其他 and offered again next time
export const STORES = [
  { group: "實體", list: ["7-11", "全家", "全聯", "家樂福"] },
  { group: "線上", list: ["蝦皮", "momo"] },
];
export const STORE_PRESETS = STORES.flatMap((g) => g.list);

export const UNITS = ["個", "組", "件", "盒", "包", "瓶", "雙", "份"];

export const CYCLES = [
  { id: "monthly", label: "每月" },
  { id: "bimonthly", label: "每兩個月" },
  { id: "quarterly", label: "每季" },
  { id: "halfyear", label: "每半年" },
  { id: "yearly", label: "每年" },
];
export const cycleLabel = (id) => CYCLES.find((c) => c.id === id)?.label || "每月";

// Created when the family starts using the app; amounts are filled in later
export const DEFAULT_FIXED = [
  { name: "台灣大哥大手機費", cycle: "monthly" },
  { name: "國民年金", cycle: "bimonthly" },
  { name: "健保費", cycle: "monthly" },
  { name: "保險費", cycle: "monthly" },
];
export const DEFAULT_PAYERS = ["姐姐", "爸爸", "媽媽"];
