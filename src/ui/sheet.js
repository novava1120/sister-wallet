// Bottom sheet (dialog), toast and in-page delete confirmation
import { esc } from "../utils.js";

const host = document.getElementById("sheetHost");

export function sheet(title, body, onMount) {
  host.innerHTML = `<div class="scrim" id="scrim"><div class="sheet" role="dialog" aria-modal="true" aria-label="${esc(title)}"><div class="sheet-h"><h3>${esc(title)}</h3><button id="sx" aria-label="關閉">✕</button></div>${body}</div></div>`;
  document.getElementById("sx").onclick = closeSheet;
  document.getElementById("scrim").onclick = (e) => {
    if (e.target.id === "scrim") closeSheet();
  };
  onMount && onMount(host.querySelector(".sheet"));
  const f = host.querySelector("input,select,textarea");
  f && f.focus({ preventScroll: true });
}

export function closeSheet() {
  host.innerHTML = "";
}

export function toast(msg) {
  const el = document.createElement("div");
  el.className = "toast";
  el.textContent = msg;
  document.body.appendChild(el);
  setTimeout(() => el.remove(), 1800);
}

// Run a store call and show its error message instead of failing silently
export const attempt = (p) => Promise.resolve(p).catch((err) => toast(err?.message || "儲存失敗，請再試一次"));

// Two-step confirm: first click arms the button, second click (within 3s) returns true
export function armed(btn, label = "再按一次確認刪除") {
  if (btn.dataset.armed) return true;
  const orig = btn.innerHTML;
  btn.dataset.armed = "1";
  btn.classList.add("armed");
  btn.textContent = label;
  setTimeout(() => {
    if (!btn.isConnected) return;
    delete btn.dataset.armed;
    btn.classList.remove("armed");
    btn.innerHTML = orig;
  }, 3000);
  return false;
}

export function confirmBtn(btn, fn) {
  btn.onclick = () => {
    if (armed(btn)) fn();
  };
}

export const val = (id) => (document.getElementById(id)?.value || "").trim();
