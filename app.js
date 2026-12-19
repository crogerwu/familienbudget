// ============================================================
// 家庭預算 · Family Budget · Familienbudget
// Budget-vs-actual dashboard + trilingual bookkeeping + settlement.
// No build step. Firebase (Firestore + Google Auth) when configured
// in firebase-config.js, otherwise fully-functional local demo mode.
// ============================================================
import { firebaseConfig, isFirebaseConfigured } from "./firebase-config.js";

// ---------- 分類定義 Categories ----------
export const BEREICHE = ["Einnahmen", "Rechnungen", "Ausgaben", "Ersparnisse", "Schulden"];
export const BEREICH_ZH = {
  Einnahmen: "收入 Income", Rechnungen: "固定帳單 Bills", Ausgaben: "日常支出 Expenses",
  Ersparnisse: "儲蓄 Savings", Schulden: "債務 Debts"
};
export const CATEGORIES = {
  Einnahmen: ["Gehalt Roger", "Gehalt Rose", "Kindergeld", "Sonstige Einnahmen"],
  Rechnungen: ["Internet", "Wasserkosten", "Stromkosten", "Handyvertrag", "Fitnessstudio",
    "GEZ Beitrag", "Mietkosten", "Gaskosten", "Spotify", "Netflix", "Audible", "Amazon Prime"],
  Ausgaben: ["Lebensmittel", "Lifestyle & Essen gehen", "Taxi/Fahrdienste", "Haushaltswaren",
    "Business", "Gesundheit", "Massagen/Wellness", "Kurse/Coaching", "Unterhaltung",
    "Haustierbedarf", "Kinobesuche", "Geschenke", "Kleidung", "Drogerie", "Sonstiges"],
  Ersparnisse: ["Winterurlaub", "Notgroschen", "Spaß Geld"],
  Schulden: ["Autokredit", "Kreditkarte #1", "Kreditkarte #2", "Paypal Ratenzahlung", "Klarna Ratenkauf"]
};
// 預設預算（範例值，來自 Google Sheet 範例，可逐月修改）
// Default budgets are EXAMPLE values from the sheet; editable per month.
export const DEFAULT_BUDGETS = {
  Einnahmen: { "Gehalt Roger": 0, "Gehalt Rose": 0, "Kindergeld": 0, "Sonstige Einnahmen": 0 },
  Rechnungen: { Internet: 40, Wasserkosten: 50, Stromkosten: 80, Handyvertrag: 30, Fitnessstudio: 35,
    "GEZ Beitrag": 18.36, Mietkosten: 1200, Gaskosten: 60, Spotify: 12.99, Netflix: 13.99,
    Audible: 9.95, "Amazon Prime": 8.99 },
  Ausgaben: { Lebensmittel: 400, "Lifestyle & Essen gehen": 600, "Taxi/Fahrdienste": 100,
    Haushaltswaren: 100, Business: 100, Gesundheit: 80, "Massagen/Wellness": 50,
    "Kurse/Coaching": 150, Unterhaltung: 200, Haustierbedarf: 100, Kinobesuche: 100,
    Geschenke: 100, Kleidung: 150, Drogerie: 350, Sonstiges: 0 },
  Ersparnisse: { Winterurlaub: 150, Notgroschen: 200, "Spaß Geld": 100 },
  Schulden: { Autokredit: 100, "Kreditkarte #1": 50, "Kreditkarte #2": 70,
    "Paypal Ratenzahlung": 86, "Klarna Ratenkauf": 45 }
};
export const LEGACY_GROUPS = ["食", "衣", "住", "行", "育", "樂"];
export const LEGACY_LABEL = {
  "食": "食 Food Essen", "衣": "衣 Clothing Kleidung", "住": "住 Housing Wohnen",
  "行": "行 Transport Verkehr", "育": "育 Education Bildung", "樂": "樂 Fun Freizeit"
};
// 預算分類 → 食衣住行育樂 自動建議（可改）Auto-suggested legacy mapping (editable)
export const LEGACY_SUGGEST = {
  "Lebensmittel": "食", "Lifestyle & Essen gehen": "食", "Taxi/Fahrdienste": "行",
  "Haushaltswaren": "住", "Business": "育", "Gesundheit": "育", "Massagen/Wellness": "樂",
  "Kurse/Coaching": "育", "Unterhaltung": "樂", "Haustierbedarf": "住", "Kinobesuche": "樂",
  "Geschenke": "樂", "Kleidung": "衣", "Drogerie": "衣", "Sonstiges": "樂",
  "Internet": "住", "Wasserkosten": "住", "Stromkosten": "住", "Handyvertrag": "行",
  "Fitnessstudio": "樂", "GEZ Beitrag": "住", "Mietkosten": "住", "Gaskosten": "住",
  "Spotify": "樂", "Netflix": "樂", "Audible": "樂", "Amazon Prime": "樂",
  "Winterurlaub": "樂", "Notgroschen": "住", "Spaß Geld": "樂",
  "Autokredit": "行", "Kreditkarte #1": "住", "Kreditkarte #2": "住",
  "Paypal Ratenzahlung": "住", "Klarna Ratenkauf": "住"
};
export const PAYERS = {
  rose: { label: "🌸 Rose", cls: "rose" },
  roger: { label: "🔵 Roger", cls: "roger" },
  shared: { label: "🟢 共同 Shared", cls: "shared" }
};

// ---------- 純函數 Pure helpers (unit-tested) ----------
export const monthKeyOf = (dateStr) => (dateStr || "").slice(0, 7); // yyyy-mm
export const inMonth = (tx, month) => monthKeyOf(tx.date) === month;
export const round2 = (n) => Math.round((Number(n) || 0) * 100) / 100;

/** IST per bereich/kategorie for a month (EUR only; other currencies listed separately). */
export function computeIST(transactions, month) {
  const ist = {};
  for (const b of BEREICHE) { ist[b] = {}; for (const k of CATEGORIES[b]) ist[b][k] = 0; }
  for (const tx of transactions) {
    if (!inMonth(tx, month) || (tx.currency || "EUR") !== "EUR") continue;
    if (!ist[tx.bereich]) ist[tx.bereich] = {};
    ist[tx.bereich][tx.kategorie] = round2((ist[tx.bereich][tx.kategorie] || 0) + Number(tx.amount || 0));
  }
  return ist;
}
export function blockTotals(ist, budgets) {
  const out = {};
  for (const b of BEREICHE) {
    out[b] = {
      ist: round2(Object.values(ist[b] || {}).reduce((s, v) => s + v, 0)),
      budget: round2(Object.values(budgets?.[b] || {}).reduce((s, v) => s + Number(v || 0), 0))
    };
  }
  return out;
}
/** Settlement: shared expenses (split=shared, payer roger/rose) split 50/50, per currency. */
export function computeSettlement(transactions, month) {
  const byCur = {};
  for (const tx of transactions) {
    if (!inMonth(tx, month)) continue;
    if (tx.bereich === "Einnahmen") continue;
    if (tx.split !== "shared") continue;              // 個人 personal excluded
    if (tx.payer !== "roger" && tx.payer !== "rose") continue; // 共同帳戶付 joint-paid: no debt
    const cur = tx.currency || "EUR";
    byCur[cur] ??= { rogerPaid: 0, rosePaid: 0 };
    byCur[cur][tx.payer === "roger" ? "rogerPaid" : "rosePaid"] =
      round2(byCur[cur][tx.payer === "roger" ? "rogerPaid" : "rosePaid"] + Number(tx.amount || 0));
  }
  for (const cur of Object.keys(byCur)) {
    const s = byCur[cur];
    s.total = round2(s.rogerPaid + s.rosePaid);
    s.eachShare = round2(s.total / 2);
    s.diff = round2(s.rosePaid - s.rogerPaid); // >0 Rose 付較多 → Roger 欠 Rose diff/2
    s.oweAmount = round2(Math.abs(s.diff) / 2);
    s.owes = s.diff > 0.004 ? "roger" : s.diff < -0.004 ? "rose" : null;
  }
  return byCur;
}
export function periodRange(period, anchorStr) {
  const a = new Date(anchorStr + "T12:00:00");
  const fmt = (d) => d.toISOString().slice(0, 10);
  if (period === "day") return [anchorStr, anchorStr];
  if (period === "week") {
    const dow = (a.getDay() + 6) % 7; // Monday start
    const mon = new Date(a); mon.setDate(a.getDate() - dow);
    const sun = new Date(mon); sun.setDate(mon.getDate() + 6);
    return [fmt(mon), fmt(sun)];
  }
  if (period === "quarter") { const q = Math.floor(a.getMonth() / 3); return [fmt(new Date(a.getFullYear(), q * 3, 1)), fmt(new Date(a.getFullYear(), q * 3 + 3, 0))]; }
  if (period === "year") return [anchorStr.slice(0, 4) + "-01-01", anchorStr.slice(0, 4) + "-12-31"];
  const y = a.getFullYear(), m = a.getMonth();
  return [fmt(new Date(y, m, 1)), fmt(new Date(y, m + 1, 0))];
}
export const inRange = (tx, [from, to]) => tx.date >= from && tx.date <= to;
export function legacyTotals(transactions, range) {
  const t = {}; for (const g of LEGACY_GROUPS) t[g] = 0;
  for (const tx of transactions) {
    if (tx.bereich === "Einnahmen" || (tx.currency || "EUR") !== "EUR" || !inRange(tx, range)) continue;
    if (t[tx.legacy] !== undefined) t[tx.legacy] = round2(t[tx.legacy] + Number(tx.amount || 0));
  }
  return t;
}

/** 固定項目：算出到今天為止應產生、還沒產生的月份（純函數，可測）。
 *  Recurring templates -> due monthly instances not yet generated.
 *  扣款日超過當月天數時用當月最後一天；本月還沒到扣款日不先產生。 */
export function recurringDue(tpl, todayStr) {
  if (!tpl || tpl.active === false) return [];
  const todayMonth = todayStr.slice(0, 7);
  const start = tpl.startMonth || todayMonth;
  const nextMonth = (m) => {
    const [y, mo] = m.split("-").map(Number);
    return mo === 12 ? `${y + 1}-01` : `${y}-${String(mo + 1).padStart(2, "0")}`;
  };
  let m = start;
  if (tpl.lastGeneratedMonth && tpl.lastGeneratedMonth >= m) m = nextMonth(tpl.lastGeneratedMonth);
  const out = [];
  while (m <= todayMonth) {
    const [y, mo] = m.split("-").map(Number);
    const lastDay = new Date(y, mo, 0).getDate();
    const day = Math.min(Math.max(1, Number(tpl.day) || 1), lastDay);
    const date = `${m}-${String(day).padStart(2, "0")}`;
    if (date > todayStr) break;
    out.push({ month: m, date });
    m = nextMonth(m);
  }
  return out;
}

// ---------- 狀態 State ----------
const LS_KEY = "familienbudget.v1";
const state = {
  mode: "local",            // "local" | "firebase"
  user: null,
  householdId: null,        // shared household both partners join
  transactions: [],
  budgets: {},              // { "yyyy-mm": { bereich: { kategorie: amount } } }
  recurring: [],            // 固定項目範本 recurring templates (SEPA 等)
  _generating: false,
  month: new Date().toISOString().slice(0, 7),
  period: "month",
  charts: {},
  photoDataUrl: "",
  fb: null                  // firebase handles when configured
};

function seedDemo() {
  const m = state.month;
  const d = (day) => `${m}-${String(Math.min(day, 28)).padStart(2, "0")}`;
  const mk = (date, merchant, amount, bereich, kategorie, payer, split = "shared") => ({
    id: "demo-" + Math.random().toString(36).slice(2, 9), date, merchant: "Beispiel 範例 – " + merchant,
    amount, currency: "EUR", bereich, kategorie, legacy: LEGACY_SUGGEST[kategorie] || "樂",
    payer, split, note: "Beispiel / example 範例資料，可一鍵清除", items: [], photo: "", demo: true
  });
  return [
    mk(d(1), "Gehalt Roger", 2800, "Einnahmen", "Gehalt Roger", "roger", "personal"),
    mk(d(1), "Gehalt Rose", 2200, "Einnahmen", "Gehalt Rose", "rose", "personal"),
    mk(d(5), "Kindergeld", 255, "Einnahmen", "Kindergeld", "shared"),
    mk(d(3), "REWE Lebensmittel", 230, "Ausgaben", "Lebensmittel", "rose"),
    mk(d(6), "Restaurant Essen gehen", 130, "Ausgaben", "Lifestyle & Essen gehen", "roger"),
    mk(d(7), "Taxi", 45, "Ausgaben", "Taxi/Fahrdienste", "roger"),
    mk(d(8), "dm Drogerie", 36, "Ausgaben", "Drogerie", "rose"),
    mk(d(9), "Kino", 25, "Ausgaben", "Kinobesuche", "shared"),
    mk(d(2), "Internet", 40, "Rechnungen", "Internet", "shared"),
    mk(d(2), "Strom", 80, "Rechnungen", "Stromkosten", "shared"),
    mk(d(4), "Netflix", 13.99, "Rechnungen", "Netflix", "rose"),
    mk(d(10), "Winterurlaub Sparen", 150, "Ersparnisse", "Winterurlaub", "shared"),
    mk(d(11), "Klarna Rate", 45, "Schulden", "Klarna Ratenkauf", "roger")
  ];
}
function loadLocal() {
  try {
    const raw = localStorage.getItem(LS_KEY);
    if (raw) {
      const data = JSON.parse(raw);
      state.transactions = data.transactions || [];
      state.budgets = data.budgets || {};
      state.recurring = data.recurring || [];
      return;
    }
  } catch (e) { /* fall through to seed */ }
  state.transactions = seedDemo();
  state.budgets = {};
  state.recurring = [];
  saveLocal();
}
function saveLocal() {
  if (state.mode !== "local") return;
  // 照片 data URL 可能很大；localStorage 超額時退而求其次不存照片
  try {
    localStorage.setItem(LS_KEY, JSON.stringify({ transactions: state.transactions, budgets: state.budgets, recurring: state.recurring }));
  } catch (e) {
    const slim = state.transactions.map(t => ({ ...t, photo: "" }));
    localStorage.setItem(LS_KEY, JSON.stringify({ transactions: slim, budgets: state.budgets, recurring: state.recurring }));
  }
}
function budgetsFor(month) {
  if (!state.budgets[month]) {
    state.budgets[month] = JSON.parse(JSON.stringify(DEFAULT_BUDGETS));
  }
  // 補齊缺的分類（舊資料相容）
  for (const b of BEREICHE) {
    state.budgets[month][b] ??= {};
    for (const k of CATEGORIES[b]) state.budgets[month][b][k] ??= DEFAULT_BUDGETS[b][k] ?? 0;
  }
  return state.budgets[month];
}

// ---------- Firebase（設定後啟用；未設定走本機 Demo）----------
async function initFirebase() {
  const [{ initializeApp }, authMod, fsMod] = await Promise.all([
    import("https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js"),
    import("https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js"),
    import("https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js")
  ]);
  const app = initializeApp(firebaseConfig);
  const auth = authMod.getAuth(app);
  const db = fsMod.getFirestore(app);
  state.fb = { auth, db, authMod, fsMod, unsubs: [] };
  state.mode = "firebase";
  authMod.onAuthStateChanged(auth, async (user) => {
    state.user = user;
    state.householdId = null;
    state.fb.unsubs.forEach(u => u()); state.fb.unsubs = [];
    if (user) {
      try {
        const prof = await fsMod.getDoc(fsMod.doc(db, "users", user.uid));
        state.householdId = prof.exists() ? (prof.data().householdId || null) : null;
      } catch (e) { banner("Firestore 讀取錯誤：" + e.message, false); }
      if (state.householdId) subscribeHousehold();
      else { state.transactions = []; state.budgets = {}; state.recurring = []; }
    } else {
      state.transactions = []; state.budgets = {}; state.recurring = [];
    }
    renderAuth(); renderAll();
  });
}

// ---------- 共用家庭 Shared household ----------
// Roger and Rose sign in with their own Google accounts but share one
// household: households/{id}/transactions + budgets. The household id
// doubles as the invite code the second partner pastes to join.
function subscribeHousehold() {
  const { db, fsMod } = state.fb;
  state.fb.unsubs.forEach(u => u()); state.fb.unsubs = [];
  const txCol = fsMod.collection(db, "households", state.householdId, "transactions");
  const budCol = fsMod.collection(db, "households", state.householdId, "budgets");
  state._txLoaded = false; state._budLoaded = false;
  state.fb.unsubs.push(fsMod.onSnapshot(txCol, (snap) => {
    state.transactions = snap.docs.map(d => ({ id: d.id, ...d.data() }));
    state._txLoaded = true;
    renderAll(); maybeGenerateRecurring();
  }, (err) => banner("Firestore 讀取錯誤：" + err.message, false)));
  state.fb.unsubs.push(fsMod.onSnapshot(budCol, (snap) => {
    state.budgets = {};
    state.recurring = [];
    snap.docs.forEach(d => {
      // 固定項目範本存在 budgets 集合的 _recurring 文件（沿用現有權限規則，不需改規則）
      if (d.id === "_recurring") state.recurring = d.data().items || [];
      else state.budgets[d.id] = d.data();
    });
    state._budLoaded = true;
    renderAll(); maybeGenerateRecurring();
  }));
}
async function createHousehold() {
  const { db, fsMod } = state.fb;
  const ref = await fsMod.addDoc(fsMod.collection(db, "households"), {
    members: [state.user.uid], createdBy: state.user.uid, createdAt: Date.now()
  });
  await fsMod.setDoc(fsMod.doc(db, "users", state.user.uid),
    { householdId: ref.id, email: state.user.email || "" });
  state.householdId = ref.id;
  subscribeHousehold(); renderAuth(); renderAll();
}
async function joinHousehold(code) {
  const { db, fsMod } = state.fb;
  const hid = (code || "").trim();
  if (!hid) { alert("請輸入邀請碼 · Please enter the invite code"); return; }
  const ref = fsMod.doc(db, "households", hid);
  const snap = await fsMod.getDoc(ref);
  if (!snap.exists()) { alert("邀請碼不正確 · Invite code not found"); return; }
  const members = snap.data().members || [];
  if (!members.includes(state.user.uid)) {
    await fsMod.updateDoc(ref, { members: [...members, state.user.uid] });
  }
  await fsMod.setDoc(fsMod.doc(db, "users", state.user.uid),
    { householdId: hid, email: state.user.email || "" });
  state.householdId = hid;
  subscribeHousehold(); renderAuth(); renderAll();
}
async function fbSaveTx(tx) {
  const { db, fsMod } = state.fb;
  const { id, photo, ...rest } = tx; // 照片不存 Firestore（避免文件過大）；需要時改用 Firebase Storage
  const data = { ...rest, hasPhoto: !!photo, updatedAt: Date.now() };
  if (id && !id.startsWith("demo-") && !id.startsWith("local-")) {
    await fsMod.setDoc(fsMod.doc(db, "households", state.householdId, "transactions", id), data);
  } else {
    await fsMod.addDoc(fsMod.collection(db, "households", state.householdId, "transactions"), data);
  }
}
async function fbDeleteTx(id) {
  const { db, fsMod } = state.fb;
  await fsMod.deleteDoc(fsMod.doc(db, "households", state.householdId, "transactions", id));
}
async function fbSaveBudgets(month) {
  const { db, fsMod } = state.fb;
  await fsMod.setDoc(fsMod.doc(db, "households", state.householdId, "budgets", month), state.budgets[month]);
}

// ---------- CRUD（本機 / Firebase 共用介面）----------
async function saveTx(tx) {
  if (state.mode === "firebase") {
    if (!state.user) { alert("請先用 Google 登入 · Please sign in first"); return false; }
    if (!state.householdId) { alert("請先建立或加入家庭 · Create or join a household first"); return false; }
    await fbSaveTx(tx); // onSnapshot 會更新畫面
  } else {
    const i = state.transactions.findIndex(t => t.id === tx.id);
    if (i >= 0) state.transactions[i] = tx; else state.transactions.push(tx);
    saveLocal(); renderAll();
  }
  return true;
}
async function deleteTx(id) {
  if (state.mode === "firebase") { if (state.householdId) await fbDeleteTx(id); }
  else { state.transactions = state.transactions.filter(t => t.id !== id); saveLocal(); renderAll(); }
}
async function persistBudgets() {
  if (state.mode === "firebase") { if (state.user && state.householdId) await fbSaveBudgets(state.month); }
  else saveLocal();
}

async function persistRecurring() {
  if (state.mode === "firebase") {
    if (!state.user || !state.householdId) return;
    const { db, fsMod } = state.fb;
    await fsMod.setDoc(fsMod.doc(db, "households", state.householdId, "budgets", "_recurring"),
      { items: state.recurring });
  } else saveLocal();
}
/** 每月到扣款日自動產生固定項目紀錄。產生過的月份記在範本上，
 *  所以當月紀錄被刪掉也不會重生；紀錄 id 固定，重跑不會重複。 */
async function maybeGenerateRecurring() {
  if (state._generating) return;
  if (state.mode === "firebase" && (!state.householdId || !state._txLoaded || !state._budLoaded)) return;
  const today = new Date().toISOString().slice(0, 10);
  const jobs = [];
  for (const tpl of state.recurring) {
    for (const due of recurringDue(tpl, today)) jobs.push({ tpl, ...due });
  }
  if (!jobs.length) return;
  state._generating = true;
  try {
    for (const { tpl, month, date } of jobs) {
      const id = `rec-${tpl.id}-${month}`;
      if (!state.transactions.some(t => t.id === id)) {
        await saveTx({
          id, merchant: tpl.name, date, amount: round2(tpl.amount), currency: "EUR",
          bereich: tpl.bereich, kategorie: tpl.kategorie,
          legacy: LEGACY_SUGGEST[tpl.kategorie] || "住",
          payer: tpl.payer || "shared", split: tpl.split || "shared",
          note: "🔁 固定項目自動產生 · recurring", items: [], photo: "",
          demo: false, recurringId: tpl.id
        });
      }
      if (!tpl.lastGeneratedMonth || month > tpl.lastGeneratedMonth) tpl.lastGeneratedMonth = month;
    }
    await persistRecurring();
    renderAll();
  } catch (e) {
    banner("固定項目自動產生失敗：" + e.message, false);
  } finally { state._generating = false; }
}

// ---------- 小工具 UI helpers ----------
const $ = (sel) => document.querySelector(sel);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, c =>
  ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const fmtEUR = (n) => (Number(n) || 0).toLocaleString("de-DE", { style: "currency", currency: "EUR" });
const fmtAmt = (n, cur = "EUR") => (Number(n) || 0).toLocaleString("de-DE",
  { style: "currency", currency: cur === "TWD" ? "TWD" : cur });
function banner(msg, ok) {
  const el = $("#modeBanner");
  el.textContent = msg;
  el.className = "banner" + (ok ? " ok" : "");
}
function renderAuth() {
  const area = $("#authArea");
  if (state.mode === "local") { area.innerHTML = ""; return; }
  if (state.user && state.householdId) {
    area.innerHTML = `<span class="auth-user">👤 ${esc(state.user.displayName || state.user.email)}</span>
      <span class="auth-user" title="把邀請碼給家人，用自己的 Google 帳號登入後輸入即可加入同一份帳">🏠 邀請碼 Invite: <code>${esc(state.householdId)}</code></span>
      <button class="auth-btn" id="copyInviteBtn">複製 Copy</button>
      <button class="auth-btn" id="signOutBtn">登出 Sign out</button>`;
    $("#copyInviteBtn").onclick = async () => {
      try { await navigator.clipboard.writeText(state.householdId); alert("邀請碼已複製 · Invite code copied"); }
      catch { prompt("邀請碼 Invite code:", state.householdId); }
    };
    $("#signOutBtn").onclick = () => state.fb.authMod.signOut(state.fb.auth);
  } else if (state.user) {
    area.innerHTML = `<span class="auth-user">👤 ${esc(state.user.displayName || state.user.email)}</span>
      <button class="auth-btn" id="createHouseholdBtn">🏠 建立家庭 Create household</button>
      <input id="joinCode" type="text" placeholder="邀請碼 Invite code" style="max-width:150px">
      <button class="auth-btn" id="joinHouseholdBtn">加入 Join</button>
      <button class="auth-btn" id="signOutBtn">登出 Sign out</button>`;
    $("#createHouseholdBtn").onclick = async () => {
      try { await createHousehold(); } catch (e) { alert("建立失敗 Failed: " + e.message); }
    };
    $("#joinHouseholdBtn").onclick = async () => {
      try { await joinHousehold($("#joinCode").value); } catch (e) { alert("加入失敗 Failed: " + e.message); }
    };
    $("#signOutBtn").onclick = () => state.fb.authMod.signOut(state.fb.auth);
  } else {
    area.innerHTML = `<button class="auth-btn" id="signInBtn">🔐 Google 登入 Sign in</button>`;
    $("#signInBtn").onclick = async () => {
      try {
        await state.fb.authMod.signInWithPopup(state.fb.auth, new state.fb.authMod.GoogleAuthProvider());
      } catch (e) { alert("登入失敗 Sign-in failed: " + e.message); }
    };
  }
}
function makeChart(id, config) {
  const el = document.getElementById(id);
  if (!el || typeof Chart === "undefined") return;
  state.charts[id]?.destroy();
  state.charts[id] = new Chart(el, config);
}
const BLUES = ["#16449f", "#1e5be0", "#4d84f0", "#7fabf5", "#a9c6fa", "#c9cddd",
  "#2f7fe0", "#5b9bd5", "#8fb8e8", "#bcd3f2", "#3565c4", "#6b93d6", "#9db9e4", "#c3d5f0", "#dbe7ff"];

// ---------- 儀表板 Dashboard ----------
function renderDashboard() {
  const budgets = budgetsFor(state.month);
  const ist = computeIST(state.transactions, state.month);
  const totals = blockTotals(ist, budgets);
  const outflows = round2(totals.Rechnungen.ist + totals.Ausgaben.ist +
    totals.Ersparnisse.ist + totals.Schulden.ist);
  const uebrig = round2(totals.Einnahmen.ist - outflows);
  $("#summaryGrid").innerHTML = `
    <div class="summary-box"><div class="label">收入 IST · Einnahmen</div><div class="value">${fmtEUR(totals.Einnahmen.ist)}</div></div>
    <div class="summary-box"><div class="label">支出合計 · Outflows Ausgaben gesamt</div><div class="value">${fmtEUR(outflows)}</div></div>
    <div class="summary-box ${uebrig >= 0 ? "pos" : "neg"}"><div class="label">剩餘 · Übrig Leftover</div><div class="value">${fmtEUR(uebrig)}</div></div>`;

  $("#budgetBlocks").innerHTML = BEREICHE.map(b => `
    <div class="card block">
      <div class="block-head"><span>${b.toUpperCase()}</span><span class="zh">${BEREICH_ZH[b]}</span></div>
      <table>
        <tr><th>Kategorie 分類</th><th class="num">BUDGET 預算</th><th class="num">IST 實際</th><th class="num">差 Diff</th></tr>
        ${CATEGORIES[b].map(k => {
          const bud = Number(budgets[b][k] || 0), v = ist[b][k] || 0;
          const pct = bud > 0 ? Math.min(100, v / bud * 100) : (v > 0 ? 100 : 0);
          return `<tr>
            <td>${esc(k)}<div class="bar"><div class="${bud > 0 && v > bud ? "over" : ""}" style="width:${pct}%"></div></div></td>
            <td class="num"><input class="budget-input" type="number" step="0.01" min="0"
              data-bereich="${b}" data-kat="${esc(k)}" value="${bud}" aria-label="Budget ${esc(k)}"></td>
            <td class="num">${fmtEUR(v)}</td>
            <td class="num">${fmtEUR(round2(bud - v))}</td></tr>`;
        }).join("")}
        <tr class="total"><td>合計 Total Gesamt</td><td class="num">${fmtEUR(totals[b].budget)}</td>
          <td class="num">${fmtEUR(totals[b].ist)}</td><td class="num">${fmtEUR(round2(totals[b].budget - totals[b].ist))}</td></tr>
      </table>
    </div>`).join("");

  document.querySelectorAll(".budget-input").forEach(inp => {
    inp.addEventListener("change", async () => {
      budgetsFor(state.month)[inp.dataset.bereich][inp.dataset.kat] = Number(inp.value) || 0;
      await persistBudgets(); renderDashboard();
    });
  });

  makeChart("chartBudgetIst", {
    type: "bar",
    data: {
      labels: CATEGORIES.Ausgaben,
      datasets: [
        { label: "BUDGET 預算", data: CATEGORIES.Ausgaben.map(k => budgets.Ausgaben[k] || 0), backgroundColor: "#9aa7c7" },
        { label: "IST 實際", data: CATEGORIES.Ausgaben.map(k => ist.Ausgaben[k] || 0), backgroundColor: "#1e5be0" }
      ]
    },
    options: { indexAxis: "y", responsive: true, maintainAspectRatio: false,
      plugins: { legend: { position: "bottom" } } }
  });
  makeChart("chartOverview", {
    type: "doughnut",
    data: {
      labels: ["Rechnungen 帳單", "Ausgaben 支出", "Ersparnisse 儲蓄", "Schulden 債務"],
      datasets: [{ data: [totals.Rechnungen.ist, totals.Ausgaben.ist, totals.Ersparnisse.ist, totals.Schulden.ist],
        backgroundColor: BLUES.slice(0, 4) }]
    },
    options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { position: "bottom" } } }
  });
}

// ---------- 統計 Statistics（食衣住行育樂）----------
function renderStats() {
  const anchor = $("#anchorDate").value || new Date().toISOString().slice(0, 10);
  const range = periodRange(state.period, anchor);
  const inP = state.transactions.filter(t => inRange(t, range) &&
    t.bereich !== "Einnahmen" && (t.currency || "EUR") === "EUR");
  const totals = legacyTotals(state.transactions, range);

  makeChart("chartPie", {
    type: "pie",
    data: { labels: LEGACY_GROUPS.map(g => LEGACY_LABEL[g]),
      datasets: [{ data: LEGACY_GROUPS.map(g => totals[g]), backgroundColor: BLUES }] },
    options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { position: "bottom" } } }
  });

  // 趨勢：依期間切桶 buckets by day (day/week/month) or month (year)
  const buckets = [];
  if (state.period === "year" || state.period === "quarter") {
    const m0 = state.period === "year" ? 1 : Math.floor(new Date(anchor + "T12:00:00").getMonth() / 3) * 3 + 1;
    for (let m = m0; m < m0 + (state.period === "year" ? 12 : 3); m++) buckets.push(anchor.slice(0, 4) + "-" + String(m).padStart(2, "0"));
  } else {
    const cur = new Date(range[0] + "T12:00:00"), end = new Date(range[1] + "T12:00:00");
    while (cur <= end) { buckets.push(cur.toISOString().slice(0, 10)); cur.setDate(cur.getDate() + 1); }
  }
  const lineGroups = ["食", "衣", "住", "行"];
  makeChart("chartLine", {
    type: "line",
    data: {
      labels: buckets.map(b => b.slice(5)),
      datasets: lineGroups.map((g, i) => ({
        label: LEGACY_LABEL[g], borderColor: BLUES[i * 2], backgroundColor: BLUES[i * 2] + "33",
        fill: true, tension: 0.3,
        data: buckets.map(b => round2(inP
          .filter(t => t.legacy === g && ((state.period === "year" || state.period === "quarter") ? t.date.startsWith(b) : t.date === b))
          .reduce((s, t) => s + Number(t.amount || 0), 0)))
      }))
    },
    options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { position: "bottom" } } }
  });

  // 樞紐表：分類 × 付款人
  const pivot = {};
  for (const g of LEGACY_GROUPS) pivot[g] = { rose: 0, roger: 0, shared: 0 };
  for (const t of inP) if (pivot[t.legacy]) pivot[t.legacy][t.payer] =
    round2((pivot[t.legacy][t.payer] || 0) + Number(t.amount || 0));
  $("#pivotTable").innerHTML = `
    <tr><th>分類 Category</th><th>🌸 Rose</th><th>🔵 Roger</th><th>🟢 共同 Shared</th><th>合計 Total</th></tr>
    ${LEGACY_GROUPS.map(g => {
      const r = pivot[g], tot = round2(r.rose + r.roger + r.shared);
      return `<tr><td>${LEGACY_LABEL[g]}</td><td>${fmtEUR(r.rose)}</td><td>${fmtEUR(r.roger)}</td>
        <td>${fmtEUR(r.shared)}</td><td><strong>${fmtEUR(tot)}</strong></td></tr>`;
    }).join("")}
    <tr><td><strong>合計 Total Gesamt</strong></td>${["rose", "roger", "shared"].map(p =>
      `<td><strong>${fmtEUR(LEGACY_GROUPS.reduce((s, g) => s + pivot[g][p], 0))}</strong></td>`).join("")}
      <td><strong>${fmtEUR(LEGACY_GROUPS.reduce((s, g) => s + totals[g], 0))}</strong></td></tr>`;

  const prevAnchor = (() => { const d = new Date(range[0] + "T12:00:00"); d.setDate(d.getDate() - 1); return d.toISOString().slice(0, 10); })();
  const prevRange = periodRange(state.period, prevAnchor);
  const prevTotals = legacyTotals(state.transactions, prevRange);
  const pct = (cur, prev) => prev === 0 ? (cur === 0 ? "—" : "新增") : ((cur - prev) / prev * 100).toFixed(1) + "%";
  $("#compareTable").innerHTML = `<tr><th>分類</th><th>本期 ${range[0]}~${range[1]}</th><th>上期 ${prevRange[0]}~${prevRange[1]}</th><th>差額</th><th>變化</th></tr>` +
    LEGACY_GROUPS.map(g => `<tr><td>${LEGACY_LABEL[g]}</td><td>${fmtEUR(totals[g])}</td><td>${fmtEUR(prevTotals[g])}</td><td>${fmtEUR(round2(totals[g]-prevTotals[g]))}</td><td>${pct(totals[g], prevTotals[g])}</td></tr>`).join("") +
    (() => { const c = LEGACY_GROUPS.reduce((s,g)=>s+totals[g],0), p = LEGACY_GROUPS.reduce((s,g)=>s+prevTotals[g],0);
      return `<tr><td><strong>合計</strong></td><td><strong>${fmtEUR(c)}</strong></td><td><strong>${fmtEUR(p)}</strong></td><td><strong>${fmtEUR(round2(c-p))}</strong></td><td><strong>${pct(c,p)}</strong></td></tr>`; })();
  const DAILY = 86;
  $("#spanTable").innerHTML = `<tr><th>跨度</th><th>累計開銷</th><th>日進預算累計</th><th>%</th></tr>` +
    [["本日","day"],["本週","week"],["本月","month"],["本季","quarter"],["本年","year"]].map(([label,p]) => {
      const r = periodRange(p, anchor);
      const elapsed = Math.round((new Date(anchor+"T12:00:00") - new Date(r[0]+"T12:00:00")) / 86400000) + 1;
      const sum = LEGACY_GROUPS.reduce((s,g)=>s+legacyTotals(state.transactions, r)[g],0);
      const budget = DAILY * elapsed;
      return `<tr><td>${label} ${r[0]}~${r[1]}</td><td>${fmtEUR(sum)}</td><td>${fmtEUR(budget)}</td><td>${(sum/budget*100).toFixed(1)}%</td></tr>`;
    }).join("");
  // 可摺疊分類 → 項目明細 collapsible sections drilling to records
  $("#legacySections").innerHTML = LEGACY_GROUPS.map(g => {
    const rows = inP.filter(t => t.legacy === g).sort((a, b) => b.date.localeCompare(a.date));
    return `<details class="legacy">
      <summary><span>${LEGACY_LABEL[g]}</span><span>${fmtEUR(totals[g])} · ${rows.length} 筆</span></summary>
      <div class="legacy-body">${rows.length ? rows.map(recordHtml).join("") :
        '<p class="empty">無紀錄 No records Keine Einträge</p>'}</div>
    </details>`;
  }).join("");
  bindRecordButtons($("#legacySections"));
}

// ---------- 紀錄列表 Records ----------
function recordHtml(t) {
  const items = (t.items || []).filter(i => i.name || i.amount)
    .map(i => `${esc(i.name)} ${i.amount ? fmtAmt(i.amount, t.currency) : ""}`).join(" · ");
  return `<div class="record ${PAYERS[t.payer]?.cls || ""}">
    ${t.photo ? `<img class="thumb" src="${t.photo}" alt="receipt">` : ""}
    <div class="grow">
      <div class="merchant">${esc(t.merchant)} ${t.demo ? '<span class="badge demo">Beispiel 範例</span>' : ""}</div>
      <div class="meta">${esc(t.date)} · ${PAYERS[t.payer]?.label || esc(t.payer)} ·
        ${t.split === "shared" ? "共同 Shared" : "個人 Personal"} ·
        <span class="badge">${esc(t.bereich)} / ${esc(t.kategorie)}</span>
        <span class="badge">${esc(t.legacy || "")}</span>${t.recurringId ? ' <span class="badge">🔁 固定</span>' : ""}
        ${t.note ? "<br>" + esc(t.note) : ""}${items ? "<br>" + items : ""}</div>
    </div>
    <div class="amount">${fmtAmt(t.amount, t.currency || "EUR")}</div>
    <button class="small-btn edit-btn" data-id="${esc(t.id)}" title="編輯 Edit Bearbeiten">✏️</button>
    <button class="small-btn del-btn" data-id="${esc(t.id)}" title="刪除 Delete Löschen">🗑️</button>
  </div>`;
}
function bindRecordButtons(root) {
  root.querySelectorAll(".edit-btn").forEach(b => b.onclick = () => startEdit(b.dataset.id));
  root.querySelectorAll(".del-btn").forEach(b => b.onclick = async () => {
    if (confirm("確定刪除？Delete this record? Eintrag löschen?")) await deleteTx(b.dataset.id);
  });
}
function renderHistory() {
  const q = ($("#searchInput").value || "").toLowerCase();
  const payer = $("#filterPayer").value, bereich = $("#filterBereich").value;
  const monthOnly = $("#filterMonthOnly").checked;
  const rows = state.transactions
    .filter(t => !monthOnly || inMonth(t, state.month))
    .filter(t => !payer || t.payer === payer)
    .filter(t => !bereich || t.bereich === bereich)
    .filter(t => !q || JSON.stringify(t).toLowerCase().includes(q))
    .sort((a, b) => b.date.localeCompare(a.date) || String(b.id).localeCompare(String(a.id)));
  $("#historyList").innerHTML = rows.length ? rows.map(recordHtml).join("") :
    '<p class="empty">無紀錄 No records Keine Einträge</p>';
  bindRecordButtons($("#historyList"));
}

// ---------- 分攤結算 Settlement ----------
function renderSettlement() {
  const s = computeSettlement(state.transactions, state.month);
  const curs = Object.keys(s);
  if (!curs.length) {
    $("#settlementBody").innerHTML =
      '<p class="empty">本月無共同支出紀錄 · No shared expenses this month · Keine gemeinsamen Ausgaben</p>';
    return;
  }
  $("#settlementBody").innerHTML = curs.map(cur => {
    const v = s[cur];
    const result = v.owes === "roger"
      ? `🔵 Roger 應轉給 🌸 Rose：<br>${fmtAmt(v.oweAmount, cur)}`
      : v.owes === "rose"
        ? `🌸 Rose 應轉給 🔵 Roger：<br>${fmtAmt(v.oweAmount, cur)}`
        : "✅ 已平衡 Balanced Ausgeglichen";
    return `<h4>${cur} · ${state.month}</h4>
      <div class="settle-grid">
        <div class="summary-box"><div class="label">🌸 Rose 付的共同支出 Rose paid (shared)</div>
          <div class="value">${fmtAmt(v.rosePaid, cur)}</div></div>
        <div class="summary-box"><div class="label">🔵 Roger 付的共同支出 Roger paid (shared)</div>
          <div class="value">${fmtAmt(v.rogerPaid, cur)}</div></div>
        <div class="summary-box"><div class="label">共同總額 / 每人一半 Total / each half</div>
          <div class="value">${fmtAmt(v.total, cur)} / ${fmtAmt(v.eachShare, cur)}</div></div>
      </div>
      <div class="settle-result">${result}</div>`;
  }).join("");
}

// ---------- 表單 Form ----------
function fillCategoryOptions() {
  const b = $("#f-bereich").value;
  $("#f-kategorie").innerHTML = CATEGORIES[b].map(k => `<option>${esc(k)}</option>`).join("");
  suggestLegacy();
}
function suggestLegacy() {
  const k = $("#f-kategorie").value;
  if (LEGACY_SUGGEST[k]) $("#f-legacy").value = LEGACY_SUGGEST[k];
}
function addItemRow(name = "", amount = "") {
  const div = document.createElement("div");
  div.className = "item-row";
  div.innerHTML = `<input class="item-name" placeholder="項目 Item Position" value="${esc(name)}">
    <input class="item-amount" type="number" step="0.01" min="0" placeholder="0.00" value="${amount}">
    <button type="button" class="small-btn">✕</button>`;
  div.querySelector("button").onclick = () => div.remove();
  $("#itemsList").appendChild(div);
}
function resetForm() {
  $("#recordForm").reset();
  $("#f-id").value = "";
  $("#f-date").value = new Date().toISOString().slice(0, 10);
  $("#f-currency").value = "EUR";
  $("#f-bereich").value = "Ausgaben"; fillCategoryOptions();
  $("#itemsList").innerHTML = ""; addItemRow();
  state.photoDataUrl = "";
  $("#photoPreview").hidden = true;
  $("#formTitle").textContent = "新增紀錄 · Add Record · Eintrag hinzufügen";
  $("#cancelEditBtn").hidden = true;
}
function startEdit(id) {
  const t = state.transactions.find(x => x.id === id);
  if (!t) return;
  switchView("add");
  $("#f-id").value = t.id;
  $("#f-merchant").value = t.merchant || "";
  $("#f-date").value = t.date;
  $("#f-amount").value = t.amount;
  $("#f-currency").value = t.currency || "EUR";
  $("#f-bereich").value = t.bereich; fillCategoryOptions();
  $("#f-kategorie").value = t.kategorie;
  $("#f-legacy").value = t.legacy || "樂";
  $("#f-split").value = t.split || "shared";
  document.querySelector(`input[name="payer"][value="${t.payer}"]`).checked = true;
  $("#f-note").value = t.note || "";
  $("#itemsList").innerHTML = "";
  (t.items?.length ? t.items : [{}]).forEach(i => addItemRow(i.name || "", i.amount || ""));
  state.photoDataUrl = t.photo || "";
  const img = $("#photoPreview");
  img.hidden = !state.photoDataUrl; img.src = state.photoDataUrl;
  $("#formTitle").textContent = "編輯紀錄 · Edit Record · Eintrag bearbeiten ✏️";
  $("#cancelEditBtn").hidden = false;
  window.scrollTo({ top: 0, behavior: "smooth" });
}
async function onSubmit(e) {
  e.preventDefault();
  const tx = {
    id: $("#f-id").value || "local-" + Date.now().toString(36),
    merchant: $("#f-merchant").value.trim(),
    date: $("#f-date").value,
    amount: round2(Number($("#f-amount").value)),
    currency: $("#f-currency").value,
    bereich: $("#f-bereich").value,
    kategorie: $("#f-kategorie").value,
    legacy: $("#f-legacy").value,
    split: $("#f-split").value,
    payer: document.querySelector('input[name="payer"]:checked').value,
    note: $("#f-note").value.trim(),
    items: [...document.querySelectorAll(".item-row")].map(r => ({
      name: r.querySelector(".item-name").value.trim(),
      amount: r.querySelector(".item-amount").value ? round2(Number(r.querySelector(".item-amount").value)) : null
    })).filter(i => i.name || i.amount),
    photo: state.photoDataUrl || "",
    demo: false
  };
  if (await saveTx(tx)) {
    state.month = monthKeyOf(tx.date);
    $("#monthPicker").value = state.month;
    resetForm(); switchView("history"); renderAll();
  }
}

// ---------- 收據辨識（自備端點）Receipt extraction (own backend) ----------
async function extractReceipt() {
  const endpoint = localStorage.getItem("familienbudget.endpoint") || "https://familienbudget-extract.wu1484741111.workers.dev";
  const hint = $("#extractHint");
  if (!state.photoDataUrl) { hint.textContent = "請先選照片 · Choose a photo first"; return; }
  if (!endpoint) {
    hint.textContent = "尚未設定辨識端點，請手動輸入（前端不能放 API 金鑰）。No endpoint configured — enter manually.";
    return;
  }
  hint.textContent = "辨識中… Extracting…";
  try {
    const headers = { "Content-Type": "application/json" };
    if (state.user && state.user.getIdToken) {
      headers.Authorization = "Bearer " + await state.user.getIdToken();
    }
    const res = await fetch(endpoint, {
      method: "POST", headers,
      body: JSON.stringify({ imageDataUrl: state.photoDataUrl })
    });
    if (res.status === 401) {
      let reason = "";
      try { reason = (await res.json()).reason || ""; } catch {}
      throw new Error("登入驗證失敗（" + (reason || "401") + "）· Auth failed: " + reason);
    }
    if (!res.ok) { let detail = ""; try { const j = await res.json(); detail = j.detail || j.error || j.reason || ""; } catch {} throw new Error("HTTP " + res.status + (detail ? ": " + String(detail).slice(0, 200) : "")); }
    const j = await res.json(); // {merchant,date,currency,amount,category,items:[{name,amount}]}
    if (j.merchant) $("#f-merchant").value = j.merchant;
    if (j.date) $("#f-date").value = j.date;
    if (j.currency) $("#f-currency").value = j.currency;
    if (j.amount != null) $("#f-amount").value = j.amount;
    if (j.category) {
      for (const b of BEREICHE) if (CATEGORIES[b].includes(j.category)) {
        $("#f-bereich").value = b; fillCategoryOptions(); $("#f-kategorie").value = j.category; suggestLegacy();
      }
    }
    if (Array.isArray(j.items) && j.items.length) {
      $("#itemsList").innerHTML = "";
      j.items.forEach(i => addItemRow(i.name || "", i.amount ?? ""));
    }
    hint.textContent = "已填入，請核對後儲存 · Filled in — please verify before saving";
  } catch (err) {
    hint.textContent = "辨識失敗 Extract failed: " + err.message + "（請手動輸入）";
  }
}

// ---------- 檢視切換 / 主題 Views & theme ----------
function switchView(name) {
  document.querySelectorAll(".tab").forEach(t => t.classList.toggle("active", t.dataset.view === name));
  document.querySelectorAll(".view").forEach(v => v.classList.toggle("active", v.id === "view-" + name));
  renderAll();
}
function applyTheme(theme) {
  document.documentElement.dataset.theme = theme;
  $("#themeToggle").textContent = theme === "dark" ? "☀️" : "🌙";
  localStorage.setItem("familienbudget.theme", theme);
}
function renderRecurring() {
  const el = $("#recurringList");
  if (!el) return;
  if (!state.recurring.length) {
    el.innerHTML = '<p class="empty">尚無固定項目 · No recurring items yet</p>';
    return;
  }
  el.innerHTML = state.recurring.map(t => `
    <div class="record ${PAYERS[t.payer]?.cls || "shared"}">
      <div class="grow">
        <div class="merchant">${esc(t.name)} ${t.active === false ? '<span class="badge demo">已暫停 paused</span>' : ""}</div>
        <div class="meta">每月 ${esc(t.day)} 號 · ${esc(t.startMonth)} 起 · ${PAYERS[t.payer]?.label || esc(t.payer)} ·
          ${t.split === "personal" ? "個人 Personal" : "共同 Shared"} ·
          <span class="badge">${esc(t.bereich)} / ${esc(t.kategorie)}</span></div>
      </div>
      <div class="amount">${fmtEUR(t.amount)}</div>
      <button class="small-btn rec-toggle" data-id="${esc(t.id)}" title="暫停/恢復 Pause/Resume">${t.active === false ? "▶️" : "⏸️"}</button>
      <button class="small-btn rec-del" data-id="${esc(t.id)}" title="刪除範本 Delete template">🗑️</button>
    </div>`).join("");
  el.querySelectorAll(".rec-toggle").forEach(b => b.onclick = async () => {
    const t = state.recurring.find(x => x.id === b.dataset.id);
    if (t) { t.active = t.active === false ? true : false; await persistRecurring(); renderAll(); maybeGenerateRecurring(); }
  });
  el.querySelectorAll(".rec-del").forEach(b => b.onclick = async () => {
    if (!confirm("刪除這個固定項目範本？已產生的紀錄會保留。Delete template? Generated records stay.")) return;
    state.recurring = state.recurring.filter(x => x.id !== b.dataset.id);
    await persistRecurring(); renderAll();
  });
}
function renderAll() {
  if (typeof document === "undefined") return;
  renderDashboard(); renderStats(); renderHistory(); renderSettlement(); renderRecurring();
}

// ---------- 初始化 Init ----------
async function init() {
  applyTheme(localStorage.getItem("familienbudget.theme") ||
    (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light"));
  $("#themeToggle").onclick = () =>
    applyTheme(document.documentElement.dataset.theme === "dark" ? "light" : "dark");

  $("#monthPicker").value = state.month;
  $("#anchorDate").value = new Date().toISOString().slice(0, 10);
  $("#f-bereich").innerHTML = BEREICHE.map(b => `<option value="${b}">${b} ${BEREICH_ZH[b]}</option>`).join("");
  $("#filterBereich").innerHTML = '<option value="">全部 All Alle</option>' +
    BEREICHE.map(b => `<option value="${b}">${b}</option>`).join("");
  $("#f-legacy").innerHTML = LEGACY_GROUPS.map(g => `<option value="${g}">${LEGACY_LABEL[g]}</option>`).join("");
  $("#r-bereich").innerHTML = BEREICHE.map(b => `<option value="${b}">${b} ${BEREICH_ZH[b]}</option>`).join("");
  $("#r-bereich").value = "Rechnungen";
  const fillRecurringCats = () => {
    $("#r-kategorie").innerHTML = CATEGORIES[$("#r-bereich").value].map(k => `<option>${esc(k)}</option>`).join("");
  };
  fillRecurringCats();
  $("#r-bereich").onchange = fillRecurringCats;
  $("#r-start").value = state.month;
  $("#recurringForm").onsubmit = async (e) => {
    e.preventDefault();
    if (state.mode === "firebase" && (!state.user || !state.householdId || !state._budLoaded)) {
      alert("請先登入並加入家庭，等資料載入完成 · Sign in, join the household, wait for data to load"); return;
    }
    state.recurring.push({
      id: "r" + Date.now().toString(36) + Math.random().toString(36).slice(2, 7),
      name: $("#r-name").value.trim(),
      amount: round2(Number($("#r-amount").value)),
      day: Math.min(31, Math.max(1, Number($("#r-day").value) || 1)),
      startMonth: $("#r-start").value || state.month,
      bereich: $("#r-bereich").value, kategorie: $("#r-kategorie").value,
      payer: $("#r-payer").value, split: $("#r-split").value,
      active: true, lastGeneratedMonth: ""
    });
    await persistRecurring();
    e.target.reset(); $("#r-bereich").value = "Rechnungen"; fillRecurringCats();
    $("#r-start").value = state.month;
    renderAll(); maybeGenerateRecurring();
  };
  resetForm();

  document.querySelectorAll(".tab").forEach(t => t.onclick = () => switchView(t.dataset.view));
  $("#monthPicker").onchange = (e) => { state.month = e.target.value; renderAll(); };
  document.querySelectorAll("#periodSeg button").forEach(b => b.onclick = () => {
    state.period = b.dataset.period;
    document.querySelectorAll("#periodSeg button").forEach(x => x.classList.toggle("active", x === b));
    renderStats();
  });
  $("#anchorDate").onchange = renderStats;
  $("#f-bereich").onchange = fillCategoryOptions;
  $("#f-kategorie").onchange = suggestLegacy;
  $("#addItemBtn").onclick = () => addItemRow();
  $("#recordForm").onsubmit = onSubmit;
  $("#cancelEditBtn").onclick = resetForm;
  ["searchInput", "filterPayer", "filterBereich", "filterMonthOnly"].forEach(id =>
    $("#" + id).addEventListener("input", renderHistory));

  $("#f-photo").addEventListener("change", (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      state.photoDataUrl = reader.result;
      const img = $("#photoPreview");
      img.src = state.photoDataUrl; img.hidden = false;
    };
    reader.readAsDataURL(file);
  });
  $("#endpointInput").value = localStorage.getItem("familienbudget.endpoint") || "https://familienbudget-extract.wu1484741111.workers.dev";
  $("#saveEndpointBtn").onclick = () => {
    localStorage.setItem("familienbudget.endpoint", $("#endpointInput").value.trim());
    $("#extractHint").textContent = "端點已儲存 Endpoint saved";
  };
  $("#extractBtn").onclick = extractReceipt;
  $("#clearDemoBtn").onclick = async () => {
    if (!confirm("清除所有範例資料？Clear all demo/example data?")) return;
    const demos = state.transactions.filter(t => t.demo);
    for (const t of demos) await deleteTx(t.id);
    if (state.mode === "local") { saveLocal(); renderAll(); }
  };
  $("#exportBtn").onclick = () => {
    const blob = new Blob([JSON.stringify(
      { transactions: state.transactions, budgets: state.budgets, recurring: state.recurring }, null, 2)],
      { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "familienbudget-export.json"; a.click();
    URL.revokeObjectURL(a.href);
  };
  $("#importInput").addEventListener("change", async (e) => {
    const file = e.target.files[0]; if (!file) return;
    try {
      const data = JSON.parse(await file.text());
      if (state.mode === "firebase") {
        if (!state.user) { alert("請先登入 Sign in first"); return; }
        for (const t of data.transactions || []) await fbSaveTx({ ...t, id: t.recurringId ? t.id : "" });
        const importedBudgets = { ...(data.budgets || {}) };
        if (importedBudgets._recurring) {
          state.recurring = importedBudgets._recurring.items || state.recurring;
          delete importedBudgets._recurring;
        }
        if (Array.isArray(data.recurring)) state.recurring = data.recurring;
        state.budgets = { ...state.budgets, ...importedBudgets };
        for (const m of Object.keys(importedBudgets)) {
          state.month = m; await fbSaveBudgets(m);
        }
        await persistRecurring();
      } else {
        state.transactions = data.transactions || [];
        state.budgets = data.budgets || {};
        state.recurring = data.recurring || data.budgets?._recurring?.items || [];
        delete state.budgets._recurring;
        saveLocal(); renderAll();
      }
      alert("匯入完成 Import done");
    } catch (err) { alert("匯入失敗 Import failed: " + err.message); }
  });

  if (isFirebaseConfigured()) {
    banner("Firebase 模式：請用 Google 登入，資料存於 Firestore 即時同步 · Firebase mode — sign in with Google", true);
    try { await initFirebase(); }
    catch (e) {
      banner("Firebase 初始化失敗，改用本機 Demo 模式：" + e.message, false);
      state.mode = "local"; loadLocal();
    }
  } else {
    state.mode = "local";
    loadLocal();
    banner("⚠️ Demo/本機模式 — Firebase 尚未設定，資料只存在這台裝置的瀏覽器。" +
      "填入 firebase-config.js 後自動切換雲端同步（見 README）。" +
      " Demo/local mode — Firebase not configured yet.", false);
  }
  renderAuth();
  renderAll();
  if (state.mode === "local") maybeGenerateRecurring();
}

if (typeof document !== "undefined") {
  document.addEventListener("DOMContentLoaded", init);
}
