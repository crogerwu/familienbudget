// ============================================================
// Firebase 設定 Firebase config
// ------------------------------------------------------------
// 1. 到 https://console.firebase.google.com 用 c.roger.wu@gmail.com
//    建立專案（步驟見 README.md）。
// 2. 專案設定 → 一般 → 你的應用程式 → 新增 Web 應用程式，
//    複製 firebaseConfig 物件，貼到下面取代 placeholder。
// 3. 只要 apiKey 還是 "YOUR_..."，App 就會自動用本機 Demo 模式
//    （localStorage），功能完整可先用；填入真實設定後自動切換
//    成 Firebase 模式（Google 登入 + Firestore 即時同步）。
//
// Paste your real Firebase web config below. While apiKey still
// contains "YOUR_", the app runs in fully-functional local demo mode.
// ============================================================

export const firebaseConfig = {
  apiKey: "YOUR_FIREBASE_API_KEY",
  authDomain: "YOUR_PROJECT.firebaseapp.com",
  projectId: "YOUR_PROJECT_ID",
  storageBucket: "YOUR_PROJECT.appspot.com",
  messagingSenderId: "YOUR_SENDER_ID",
  appId: "YOUR_APP_ID"
};

export const isFirebaseConfigured = () =>
  !!firebaseConfig.apiKey && !firebaseConfig.apiKey.includes("YOUR_");
