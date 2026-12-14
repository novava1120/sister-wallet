# 家用金流（GitHub repo：sister-wallet；本機資料夾：Desktop/family-wallet）— 專案說明

> 給 Claude Code 閱讀。使用者是**程式新手**，每個階段完成要用白話說明、帶使用者實測。
> 規則沿用 `C:\Users\nova\.claude\CLAUDE.md`（繁中、決策分級、progress.md 接力）。

## 目的
妹妹（27 歲、目前無工作）的開銷由使用者與爸媽分攤。這個 App 讓金流透明：全家（使用者、爸、媽、妹妹）都能在手機登入、記帳、提需求，看到同一份紀錄。

## 已確認的決策（2026-11-29）
- 獨立 App，**不併入** nova前線基地（前線基地只給使用者本人）
- 雲端：Firebase（Google 登入＋Firestore），全家共用 `families/main/...`
- 權限：所有家人權限相同（都能新增、編輯、刪除）
- 金流算法：每月給一筆可用金流；記帳選「從每月金流扣」才扣餘額，選「負擔人」由該人出、不扣；
  累積餘額＝從最早設定月份起每月（金流－從金流扣的花費）加總；金流金額用「從某月起」的設定調整

## 技術
- Vite＋vanilla JS（ES modules），沒有框架；圖表自寫（HTML 長條、SVG 圓餅），不用 Chart.js
- dev 伺服器 http://localhost:5174（只限本機；本機模式資料綁定此網址）
- 未填 `src/firebase-config.js` 時為**本機模式**（localStorage `fw.data.v1`，單機、家人看不到）

## 配色（使用者提供的色票）
Carbon Black `#222222`、Soft Blush `#F9E0D9`、Baltic Blue `#1C5D99`、Pacific Blue `#639FAB`、Powder Blue `#BBCDE5`
- 2026-11-29 使用者指定：**底色用藍色系**（淺色＝Powder Blue、深色＝深 Baltic Blue），粉色與黑色只用在文字和框線
- 淺色／深色定義在 `src/styles.css`（`data-mode`），新 UI 一律用 CSS 變數，不寫死色碼
- 分類圖表色：`--c-food / --c-clothes / --c-home / --c-transport / --c-fun / --c-other`

## 格式
- 日期 `2026/11/20 FRI`；月份 `2026/11`；24 小時制；金額 `NT$1,280`（IBM Plex Mono）
- 歷史費用：上方圖表依「歸屬月份」（YYYY/MM），下方明細依「實際付款日」

## 頁面（底部選單）
首頁（順序：本月金流→日曆→當月花費→固定花費；多來源時顯示各來源可用／已扣／餘額／累積；日曆：SUN–SAT，每天顯示記帳合計，點日期看當天明細）｜當月記帳（篩選：全部／從金流扣／家人負擔／結清）｜需求｜當年度歷史｜固定花費｜設定；右下 ＋ → 新增記帳／新增需求

## 資料結構（Firestore `families/{FAMILY_ID}`）
```
families/main  { initialized, payers:[{id,name}], wallets?:[{id,name}],
                 allowances:[{id,from:"YYYY-MM",amount,walletId?}] }
                 ← 金流來源（錢包）：預設只有 main（名稱 mom）。使用者 2026-12-14 決定：多個來源時每月花費先扣第一個（mom），
                   用完才扣下一個（store.walletUse），各來源分開累積（walletCumulative）；總額算法不變
  entries/{id}   { name, amount, cat:"food|clothes|home|transport|fun|other", date:"YYYY-MM-DD",
                   fund:"allowance|payer", bearerId?, pay:"cash|payer", payerId?, needId?, photoIds?,
                   settled?, settledAt?:"YYYY-MM-DD", settledBy?,
                   promo?, promoNote?, promoQty?, unitPrice?, store? }   ← store＝購買通路名稱（預設清單在 constants.js STORES，其他自己填）   ← 活動價：買二送一等，unitPrice＝金額÷件數（小數一位）
                 ← 結清：fund=allowance 且 pay=payer 的記帳＝妹妹欠付款人（store.owes）；勾選結清＝妹妹已還錢
  needs/{id}     { name, qty, unit, est, cat, url, pay, payerId?, note, done, doneAt?, boxId?, photoIds?,
                   // 完成需求時填：entryId（自動建立的記帳）, buyerId（實際付款人；"" = 妹妹自己付現金）, boughtDate, actualAmount }
                 // 完成需求表單和新增記帳一樣問兩題：這筆錢由誰負擔（金流扣／負擔人）＋實際付款方式（現金／某人付款）
  box/{id}       { name, qty, unit, cat, url, note, lastEst }   ← 需求物資箱：常買的東西，按「發需求」帶入並重填預估金額
  fixed/{id}     { name, amount, bearerId, cycle:"monthly|bimonthly|quarterly|halfyear|yearly", note, order }
  photos/{id}    { data（JPEG data URL，長邊 1000px，<900KB）, w, h, createdAt, createdBy }
                 ← 記帳／需求各最多 3 張；只在畫面需要時讀取（不在即時監聽裡），完成需求時記帳共用同一組 photoIds，
                   刪除時只刪沒有其他記帳／需求在用的照片（store.delPhotosIfUnused）
  fixedPays/{id} { fixedId, period:"YYYY-MM"（歸屬月）, paidDate:"YYYY-MM-DD"（實際繳費日）, amount, bearerId, note }
```
家人姓名只存在 Firestore 的 payers（使用者自己輸入），不寫進程式碼。

## 安全
- 白名單用 Firebase UID（`ALLOWED_UIDS`＋`firestore.rules`，兩邊要一致），不用 Email（個資）
- 新家人：登入一次 → 畫面顯示 UID → 傳給使用者 → 加進兩個檔案 → 重新部署、發布規則
- 刪除一律頁內二次確認，不用 `confirm()`
- 使用者 2026-11-30 要求的防護清單：
  - Git 作者一律用 GitHub noreply 信箱（本 repo 已設定；全域沒有設定 email，新 repo 要記得設）
  - `.gitignore` 已排除 `.env*`、`.claude/settings.local.json`、服務帳號金鑰（`*-firebase-adminsdk-*.json` 等）、`.csv/.xlsx`、log
  - **不建立、不使用 Firebase 服務帳號金鑰**：網頁只用公開的網頁設定碼，資料由 `firestore.rules` 保護；Claude 不直接連 Firestore 讀寫正式資料
  - 測試只用假資料（本機模式或瀏覽器測試資料，用完清除），不碰家人的真實紀錄
  - push、部署、發布安全規則、改 Firebase／GitHub 設定都先問使用者（🔴）
  - `firestore.rules` 預設只放 `PASTE_UID_1` 佔位：未填 UID 前任何人都讀寫不到

## 檔案
- `src/store.js` 資料讀寫與計算（餘額、累積）集中在這
- `src/report.js` 當月報表匯出：完整版＋第一個來源（mom）版，各有 Excel(CSV, BOM) 與列印/PDF（body.printing + @media print）
- 美味魔法費（forms.js formMagic）：姐姐煮飯每餐 NT$10，從金流扣＋姐姐付款（進結清），可複選餐別一次記多筆，entry 帶 kind:"magic", meal
- `src/ui/views.js` 各頁；`src/ui/detail.js` 點記帳／需求先看的唯讀明細（再按編輯才進表單）；`src/ui/forms.js` 表單；`src/charts.js` 圖表；`src/main.js` 路由與事件、登入
