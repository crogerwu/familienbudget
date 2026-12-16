// Familienbudget receipt extraction — Cloudflare Worker
// 部署 Deploy:
//   1. Cloudflare Dashboard → Workers & Pages → Create Worker，貼上本檔全部內容，Deploy
//   2. Worker → Settings → Variables and Secrets，新增 Secret：
//        GEMINI_API_KEY = 在 https://aistudio.google.com/apikey 申請的 key
//   3. 把 Worker 網址（https://xxx.workers.dev）填進 App 設定「收據辨識端點」
//
// 安全 Security: 只接受白名單 Gmail 的 Firebase 登入身分（Authorization: Bearer <idToken>），
// 並只允許 crogerwu.github.io 跨域呼叫。Gemini key 只存在 Worker secret，不進前端。

const ALLOWED_EMAILS = [
  "wu1484741111@gmail.com",
  "roger.offenschaff@gmail.com",
  "c.roger.wu@gmail.com",
  "rosepfpaper@gmail.com",
];
const ALLOWED_ORIGIN = "https://crogerwu.github.io";
// Firebase Web API key 是公開值（本來就在網站程式裡），用來驗證 ID token
const FIREBASE_API_KEY = "AIzaSyBcN0SeogKr6u3N3HHHokGfcisuC9Q52ZQ";
const GEMINI_MODEL = "gemini-2.0-flash";

const CATEGORIES = [
  "Gehalt Roger", "Gehalt Rose", "Kindergeld", "Sonstige Einnahmen",
  "Internet", "Wasserkosten", "Stromkosten", "Handyvertrag", "Fitnessstudio",
  "GEZ Beitrag", "Mietkosten", "Gaskosten", "Spotify", "Netflix", "Audible", "Amazon Prime",
  "Lebensmittel", "Lifestyle & Essen gehen", "Taxi/Fahrdienste", "Haushaltswaren",
  "Business", "Gesundheit", "Massagen/Wellness", "Kurse/Coaching", "Unterhaltung",
  "Haustierbedarf", "Kinobesuche", "Geschenke", "Kleidung", "Drogerie", "Sonstiges",
  "Winterurlaub", "Notgroschen", "Spaß Geld",
  "Autokredit", "Kreditkarte #1", "Kreditkarte #2", "Paypal Ratenzahlung", "Klarna Ratenkauf",
];

function cors(origin) {
  return {
    "Access-Control-Allow-Origin": origin === ALLOWED_ORIGIN ? origin : ALLOWED_ORIGIN,
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, Authorization",
  };
}
function json(obj, status, origin) {
  return new Response(JSON.stringify(obj), {
    status, headers: { "Content-Type": "application/json", ...cors(origin) },
  });
}

async function verifyUser(request) {
  const auth = request.headers.get("Authorization") || "";
  const idToken = auth.replace(/^Bearer\s+/i, "");
  if (!idToken) return null;
  const res = await fetch(
    `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${FIREBASE_API_KEY}`,
    { method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ idToken }) });
  if (!res.ok) return null;
  const data = await res.json();
  const email = data.users && data.users[0] && data.users[0].email;
  return email && ALLOWED_EMAILS.includes(email.toLowerCase()) ? email : null;
}

export default {
  async fetch(request, env) {
    const origin = request.headers.get("Origin") || "";
    if (request.method === "OPTIONS") return new Response(null, { headers: cors(origin) });
    if (request.method !== "POST") return json({ error: "POST only" }, 405, origin);
    if (!env.GEMINI_API_KEY) return json({ error: "GEMINI_API_KEY secret not set" }, 500, origin);

    const email = await verifyUser(request);
    if (!email) return json({ error: "unauthorized" }, 401, origin);

    let body;
    try { body = await request.json(); } catch { return json({ error: "bad json" }, 400, origin); }
    const m = /^data:(image\/[a-zA-Z.+-]+);base64,(.+)$/.exec(body.imageDataUrl || "");
    if (!m) return json({ error: "imageDataUrl missing" }, 400, origin);
    const [, mimeType, base64] = m;
    if (base64.length > 8_000_000) return json({ error: "image too large" }, 413, origin);

    const prompt = `You read a receipt photo (usually German). Reply with ONLY a JSON object, no markdown:
{"merchant": string, "date": "YYYY-MM-DD", "currency": "EUR"|"CHF"|"TWD", "amount": number (total paid, positive), "category": one of ${JSON.stringify(CATEGORIES)}, "items": [{"name": string, "amount": number}]}
Use the receipt total for amount. If a field is unreadable, use "" for strings, null for amount, [] for items. Dates on German receipts are DD.MM.YYYY.`;

    const gres = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent`,
      { method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": env.GEMINI_API_KEY },
        body: JSON.stringify({
          contents: [{ parts: [
            { text: prompt },
            { inline_data: { mime_type: mimeType, data: base64 } },
          ] }],
          generationConfig: { responseMimeType: "application/json", temperature: 0 },
        }) });
    if (!gres.ok) return json({ error: "gemini HTTP " + gres.status }, 502, origin);
    const g = await gres.json();
    const text = g.candidates?.[0]?.content?.parts?.map(p => p.text || "").join("") || "";
    try {
      const out = JSON.parse(text);
      if (!CATEGORIES.includes(out.category)) out.category = "Sonstiges";
      return json(out, 200, origin);
    } catch {
      return json({ error: "could not parse model output" }, 502, origin);
    }
  },
};
