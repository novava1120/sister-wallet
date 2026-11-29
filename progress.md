# 家用金流 — 進度紀錄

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
