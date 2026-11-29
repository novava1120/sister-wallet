// Light / dark appearance, saved per device. index.html applies it before first paint.
const KEY = "fw.theme";

export function getTheme() {
  try {
    return localStorage.getItem(KEY) || "system";
  } catch {
    return "system";
  }
}

export function applyTheme() {
  const t = getTheme();
  const dark = t === "dark" || (t === "system" && matchMedia("(prefers-color-scheme: dark)").matches);
  document.documentElement.dataset.mode = dark ? "dark" : "light";
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", dark ? "#222222" : "#FBF1EE");
}

export function setTheme(t) {
  try {
    localStorage.setItem(KEY, t);
  } catch {}
  applyTheme();
}

export function initTheme() {
  applyTheme();
  matchMedia("(prefers-color-scheme: dark)").addEventListener("change", applyTheme);
}
