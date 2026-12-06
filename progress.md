# 家用金流 — 進度紀錄

## 2026-12-06 11:48（台灣時間）— Claude Code
### 完成
- 記帳、需求新增「照片」欄位（最多 3 張）：手機選照片後自動壓縮（長邊 1000px JPEG），存在 Firestore `photos`，記帳／需求只記 `photoIds`
- 需求卡片顯示縮圖、點開看大圖；記帳列表顯示「照片 N」；完成需求時照片帶到自動建立的記帳
- 本機模式假資料測試通過：多選 4 張只收 3 張、移除照片、編輯、完成需求共用照片、刪除時不誤刪共用照片；測試資料已清除
### 未完成 / 卡住
- 尚未 push；尚未在真機（iPhone）實測選照片
### 下一步
- 使用者同意後 push，手機實測拍照／選相簿
### 需要人類決策
- 無（不需改安全規則，現有 families/** 規則已涵蓋 photos）

## 2026-12-02（台灣時間）— Claude Code
### 完成
- 需求頁新增「需求物資箱」分頁（Firestore box 集合）：新增／編輯物資、從需求存入、發需求時帶入資料並重填預估金額，記住上次預估
- 「已購買」改為「完成需求」表單：誰購買（妹妹自己＝從金流扣／負擔人）、購買日期、實際金額、備註 → 自動建立當月記帳；已購買卡片顯示實付與預估；改回待購買需二次確認並刪除對應記帳
- 本機假資料實測完整流程後清除；已 push，GitHub Actions 部署成功，線上版確認包含新功能
- 安全規則不需更新（families/** 已涵蓋 box）

### 未完成 / 卡住
- 雲端實機（手機）尚未測新功能

### 下一步
- 使用者手機測試；爸媽 UID 待加入

### 需要人類決策
- 無

## 2026-11-30 11:10（台灣時間）— Claude Code
### 完成
- 手機登入失敗（iPhone Safari 跳轉登入出現 missing initial state）：改為只用彈出視窗登入；LINE 內建瀏覽器自動加 ?openExternalBrowser=1 改用外部瀏覽器；登入錯誤改中文提示
- 使用者手機登入成功、顯示「已同步・全家共用」
- 「你是哪一位？」加入妹妹（只是登入身分，不列入負擔人）
- 皆已 push，GitHub Actions 部署成功，線上版已確認包含新功能

### 未完成 / 卡住
- 「誰記的」雲端實測待使用者確認
- LINE 自動跳外部瀏覽器尚未在實機驗證

### 下一步
- 妹妹 UID 已加入並部署（2026-11-30）；需使用者在 Firebase 發布含兩個 UID 的新規則
- 爸媽登入取得 UID → 同樣流程

### 需要人類決策
- 無

## 2026-11-30 14:30（台灣時間）— Claude Code
### 完成
- 填入 Firebase 設定碼（專案 sister-wallet）、姐姐的 UID 加入 `ALLOWED_UIDS` 與 `firestore.rules`；設定 GitHub 遠端 novava1120/sister-wallet（尚未 push）
- 安全檢查：commit 皆為 noreply 信箱；兩專案 .gitignore 補排除服務帳號金鑰與 settings.local.json
- 新功能（使用者選 1、2、4＋選單）：
  - 每筆紀錄記錄 createdBy／updatedBy（UID），設定「我是誰」把帳號對應到負擔人；列表顯示「姐姐記」，編輯畫面顯示誰新增／最後修改與時間
  - 固定花費依週期計算：本月已繳／本月待繳／待繳（應繳 YYYY/MM，紅字）／下次 YYYY/MM／尚無繳費紀錄
  - 記帳新增備註欄，列表第二行顯示
  - 設定移到右上角齒輪，底部選單剩 5 格、字放大
- 實測：Node 測試週期狀態與誰新增邏輯；瀏覽器（暫時切本機模式、測完已還原）測首頁、記帳備註、固定花費狀態、設定齒輪；build 成功

### 未完成 / 卡住
- 使用者需在 Firebase 發布安全規則、加入授權網域 novava1120.github.io
- 雲端模式的「誰記的」需登入後實測（本機模式沒有帳號，會顯示空白）
- 2026-11-30 使用者同意後已 push，GitHub Actions 部署成功，https://novava1120.github.io/sister-wallet/ 可開啟登入畫面（剛部署時曾有一次 CDN 503，重新整理即正常）

### 下一步
- 使用者同意後 push → GitHub Actions 部署 → 手機開 https://novava1120.github.io/sister-wallet/ 測試
- 妹妹、爸媽登入取得 UID → 加入名單 → 重新部署＋重新發布規則

### 需要人類決策
- 同意 push

## 2026-11-29 22:30（台灣時間）— Claude Code
### 完成
- 建立獨立專案 `Desktop\family-wallet`（Vite＋vanilla JS，🟡 新套件：vite、firebase@13）
- 六個分頁：首頁（本月金流三數字＋當月花費長條／圓餅切換＋固定花費）、當月記帳、需求、當年度歷史、固定花費（含歷史分頁）、設定
- 新增記帳、新增需求（數量＋單位）、固定花費與「記錄繳費」（歸屬月份／實際繳費日分開）、需求「已購買」可一鍵轉記帳
- 金流計算：從某月起的金流設定、目前餘額、累積餘額；年度頁各負擔人合計
- Firebase 程式碼已備妥（全家共用 `families/main`、UID 白名單、未加入名單者顯示 UID）；未填設定碼時為本機模式
- 依附圖五色做淺色／深色主題；之後依使用者要求改為藍色底（淺色 Powder Blue、深色深藍），粉色與黑色只當文字與框線
- 實測（手機尺寸 375px）：開始設定、記帳表單切換負擔人、餘額扣款、兩種圖表、年度圖表與實際付款明細、固定花費歷史、記錄繳費、需求轉記帳、深色模式；無 console 錯誤；`npm run build` 成功
- 修正：累積餘額數字在手機被截斷；當月記帳列誤顯示日期

### 未完成 / 卡住
- 雲端（Firebase）尚未設定，所以家人目前還不能共用；手機也還不能開（需部署到 GitHub Pages）
- 測試資料已清除

### 下一步
1. 使用者建立 Firebase 專案（可與前線基地分開）→ 提供 firebaseConfig
2. 全家各自登入一次取得 UID → 填 `ALLOWED_UIDS` 與 `firestore.rules`
3. 建 GitHub repo、GitHub Actions 部署到 Pages（🔴 push 需使用者同意）＋ PWA 加入主畫面

### 需要人類決策
- 何時建立 Firebase 專案；GitHub repo 名稱已改為 `sister-wallet`（vite base 用這個名字；網址 https://novava1120.github.io/sister-wallet/），本機資料夾仍是 family-wallet
- 預設負擔人「我」改為「姐姐」（已建立資料的瀏覽器需到設定手動改名）；已備妥 `.github/workflows/deploy.yml`（尚未 push）
