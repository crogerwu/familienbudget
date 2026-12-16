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
  apiKey: "AIzaSyBcN0SeogKr6u3N3HHHokGfcisuC9Q52ZQ",
  authDomain: "familienbudget-4e519.firebaseapp.com",
  projectId: "familienbudget-4e519",
  storageBucket: "familienbudget-4e519.firebasestorage.app",
  messagingSenderId: "307685378130",
  appId: "1:307685378130:web:77ecfbd689f095b32e778b"
};

export const isFirebaseConfigured = () =>
  !!firebaseConfig.apiKey && !firebaseConfig.apiKey.includes("YOUR_");
