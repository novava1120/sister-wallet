// Screens shown instead of the app before access is granted
import { esc } from "../utils.js";
import { session } from "./state.js";

export function vGate() {
  if (session.gate === "pending") {
    return `<div class="view gate"><section class="card">
      <h2>還差一步：加入家人名單</h2>
      <p>你已經用 Google 登入了。請把下面這串「使用者 ID」傳給管理這個 App 的家人，加入名單後就能使用。</p>
      <div class="uid num">${esc(session.user?.uid)}</div>
      <div class="acts left"><button class="btn" data-act="copyUid">複製使用者 ID</button><button class="btn ghost" data-act="logout">登出</button></div>
      <p class="hint">使用者 ID 只是一串代號，不是個資也不是密碼，可以放心傳。</p>
    </section></div>`;
  }
  const msg = session.error ? `<div class="tip warn">${esc(session.error)}</div>` : "";
  return `<div class="view gate"><section class="card">
    <h2>家用金流</h2>
    <p>請用你自己的 Google 帳號登入。家人登入後看到的是同一份紀錄，誰新增都會即時出現在大家的手機上。</p>
    ${msg}
    <div class="acts left"><button class="btn" data-act="login">用 Google 帳號登入</button></div>
    <p class="hint">密碼只會在 Google 自己的登入頁面輸入，這個網站拿不到你的密碼。若在 LINE 裡打開無法登入，請改用 Safari／Chrome 開啟。</p>
  </section></div>`;
}
