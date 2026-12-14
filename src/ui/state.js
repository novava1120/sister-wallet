// UI-only state (not saved to the database)
import { thisMonth } from "../dates.js";

const read = (k, d) => {
  try {
    return localStorage.getItem(k) || d;
  } catch {
    return d;
  }
};

export const UI = {
  tab: "home",          // home | month | needs | year | fixed | settings
  month: thisMonth(),   // month shown on 當月記帳
  calMonth: thisMonth(), // month shown in the home calendar
  year: thisMonth().slice(0, 4),
  fixedId: null,        // fixed-cost history page
  fund: "all",          // 當月記帳 filter: all | allowance | payer | settle
  settlePayer: null,    // 結清: payer detail page
  settleSel: new Set(), // 結清: ticked entry ids
  needTab: "open",      // open | done
  chart: read("fw.chart", "bar"), // home spending chart: bar | pie
};

export function setChart(t) {
  UI.chart = t;
  try {
    localStorage.setItem("fw.chart", t);
  } catch {}
}

// Login state (cloud mode)
export const session = { gate: null, user: null, error: "" }; // gate: null | "login" | "pending"

let renderer = () => {};
export const setRenderer = (fn) => (renderer = fn);
export const rerender = () => renderer();
