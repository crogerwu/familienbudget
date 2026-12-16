# 家庭預算 · Family Budget · Familienbudget

完整的家庭預算 Web App：**預算 vs 實際儀表板**（Einnahmen / Rechnungen / Ausgaben /
Ersparnisse / Schulden，BUDGET vs IST）＋**三語記帳**（中文/English/Deutsch，
食衣住行育樂統計、圓餅圖、趨勢線、樞紐表）＋**共同支出分攤結算**（50/50，算誰欠誰）。
資料後端為 **Firebase Firestore + Google 登入**；尚未設定 Firebase 時自動用
**本機 Demo 模式**（localStorage），功能完整、立即可用。

A complete family-budget web app: budget-vs-actual dashboard, trilingual
bookkeeping with 食衣住行育樂 statistics, and 50/50 shared-expense settlement.
Backend is Firebase Firestore + Google Auth; before Firebase is configured it
runs in a fully functional local demo mode.

## 功能 Features

- 📊 儀表板：月份選擇、五大區塊 BUDGET/IST/差額、預算逐月可編輯、收入/支出/剩餘（Übrig）、
  Budget-vs-Ist 橫條圖、Übersicht 圓環圖。IST 由該月紀錄自動加總。
- 🥧 統計：日/週/月/年切換、食衣住行育樂圓餅圖、食衣住行趨勢線（圖例）、
  分類 × 付款人樞紐表、可摺疊分類鑽取到每筆紀錄。
- ➕ 新增/編輯：商家、日期、金額、幣別（EUR 預設/CHF/TWD）、預算區塊+分類
  （分類下拉連動）、食衣住行育樂（自動建議、可改）、付款人 🌸 Rose / 🔵 Roger /
  🟢 共同、分攤（共同 50/50 / 個人）、備註、明細項目（可留空）、收據照片
  （拍照或相簿預覽）。每筆紀錄都有 ✏️ 編輯，儲存更新原紀錄。
- 🧾 紀錄：搜尋、付款人/區塊篩選、只看所選月份、刪除。
- 🤝 分攤結算：共同支出各半、個人不計、共同帳戶付的不產生欠款，依幣別分別結算，
  直接顯示「誰應轉給誰多少」。
- 🌙 深色/淺色模式（右上角切換，記住偏好）、手機響應式版面。
- 🧹 範例資料一鍵清除、JSON 匯出/匯入（搬移 Demo 資料到 Firebase 也靠它）。
- 🤖 收據 AI 辨識：前端**不能**放 API 金鑰，所以做成可設定端點（設定區填你自己的
  後端 URL，照片 POST 過去、回傳 JSON `{merchant,date,currency,amount,category,items}`
  自動填入）。未設定時誠實提示手動輸入，不假裝 OCR。

## 檔案 Files

| 檔案 | 說明 |
|---|---|
| `index.html` | 頁面結構（五個檢視） |
| `styles.css` | 樣式、深色/淺色、響應式 |
| `app.js` | 全部邏輯（儀表板/統計/CRUD/結算/Firebase 層） |
| `firebase-config.js` | **你要填的** Firebase 設定（placeholder 時走 Demo 模式） |
| `firestore.rules` | Firestore 安全規則（只有本人能讀寫自己的資料） |
| `.gitignore` | 忽略雜項；提醒勿 commit 真密鑰 |

無建置步驟（no build step）：Chart.js 與 Firebase SDK 都走 CDN。
本機預覽：`python3 -m http.server 8000` 後開 http://localhost:8000
（直接開 file:// 會因 ES module CORS 失敗，請用本機伺服器）。

## 資料模型 Data model

每筆紀錄 transaction：`date, merchant, amount, currency, bereich`
（Einnahmen/Rechnungen/Ausgaben/Ersparnisse/Schulden）, `kategorie`,
`legacy`（食衣住行育樂）, `payer`（rose/roger/shared）, `split`
（shared/personal）, `note`, `items[]`（{name, amount}）, `demo` 旗標。
照片只在本機模式存 data URL；Firebase 模式**不**把照片存進 Firestore
（文件大小限制），只存 `hasPhoto` 旗標——要雲端存照片請再加 Firebase Storage。

Firestore 結構（共用家庭 household）：
- `users/{uid}` — 個人設定（屬於哪個家庭 householdId）
- `households/{hid}` — 家庭成員 `members: [uid, ...]`
- `households/{hid}/transactions/{autoId}` — 紀錄
- `households/{hid}/budgets/{yyyy-mm}` — 該月預算（五區塊 × 分類金額）

Roger 和 Rose 用**各自的** Google 帳號登入，共用同一份帳：
第一人登入後按「🏠 建立家庭」，畫面會顯示邀請碼（就是家庭 ID）；
第二人用自己的帳號登入、輸入邀請碼按「加入」，之後兩人看到、
編輯的都是同一份資料，即時同步。邀請碼只給家人，不要公開。

## Firebase 設定（一次性，約 10 分鐘）

1. 用 **c.roger.wu@gmail.com** 開 https://console.firebase.google.com →
   「新增專案」，名稱例如 `familienbudget`（Google Analytics 可關閉）。
2. 左側 **Firestore Database** → 建立資料庫 → 正式版模式（production mode）→
   選歐洲地區（例如 `eur3` 或 `europe-west3`）。
3. 左側 **Authentication** → 開始使用 → 登入方式 → 啟用 **Google**。
4. 專案設定（齒輪）→ 一般 → 你的應用程式 → **Web**（`</>` 圖示）→
   註冊應用程式（不用 Firebase Hosting）→ 複製 `firebaseConfig` 物件。
5. 把設定貼進 `firebase-config.js` 取代 placeholder，commit + push。
   （Web apiKey 本來就是公開的，安全性靠下面的 Rules，不是靠藏 key。）
6. Firestore → **規則 Rules** 分頁 → 貼上本 repo 的 `firestore.rules` 內容 → 發布。
7. Authentication → 設定 → **授權網域 Authorized domains** → 新增你的
   GitHub Pages 網域（例如 `crogerwu.github.io`），否則 Google 登入會被擋。
8. 重新整理 App：右上角出現「Google 登入」。第一人登入後按「🏠 建立家庭」，
   把畫面上的邀請碼給 Rose；Rose 用自己的 Google 帳號登入、輸入邀請碼加入，
   兩人即共用同一份帳、即時同步。
   Demo 模式的舊資料可用「匯出 JSON」→ 登入後「匯入 JSON」搬過去。

## GitHub Pages 部署 Deploy

1. 在 GitHub 帳號 **crogerwu** 建 repo（例如 `familienbudget`），
   把本資料夾全部檔案 push 上去（`index.html` 在 repo 根目錄）。
2. Repo → Settings → Pages → Source 選 `main` 分支根目錄 `/ (root)` → Save。
3. 等一兩分鐘，開 `https://crogerwu.github.io/familienbudget/`。
   未填 Firebase 設定前是 Demo 模式（資料只在該瀏覽器）；填好設定並完成上面
   第 6、7 步後就是雲端同步版。

## 隱私 Privacy

範例預算與範例紀錄都標示「Beispiel 範例」，不是真實財務資料。
真實紀錄只存在你的 Firestore（規則限定家庭成員讀寫）或本機瀏覽器。
