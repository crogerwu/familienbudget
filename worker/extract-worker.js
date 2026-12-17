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

// 本機驗證 Firebase ID token（JWT 簽章），不用 identitytoolkit lookup：
// Firebase Web API key 若有網站來源限制，Worker 從伺服器端呼叫 lookup 會被擋，造成已登入仍 401。
const FIREBASE_PROJECT = "familienbudget-4e519";
let jwksCache = null;
async function getJwks() {
  if (jwksCache && jwksCache.exp > Date.now()) return jwksCache.keys;
  const res = await fetch("https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com");
  const data = await res.json();
  jwksCache = { keys: data.keys || [], exp: Date.now() + 3600_000 };
  return jwksCache.keys;
}
function b64urlToBytes(str) {
  str = str.replace(/-/g, "+").replace(/_/g, "/");
  while (str.length % 4) str += "=";
  const bin = atob(str);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes;
}
async function verifyUser(request) {
  const auth = request.headers.get("Authorization") || "";
  const idToken = auth.replace(/^Bearer\s+/i, "");
  if (!idToken) return { error: "no_token" };
  const parts = idToken.split(".");
  if (parts.length !== 3) return { error: "bad_token" };
  let header, payload;
  try {
    header = JSON.parse(new TextDecoder().decode(b64urlToBytes(parts[0])));
    payload = JSON.parse(new TextDecoder().decode(b64urlToBytes(parts[1])));
  } catch { return { error: "bad_token" }; }
  if (payload.aud !== FIREBASE_PROJECT ||
      payload.iss !== "https://securetoken.google.com/" + FIREBASE_PROJECT)
    return { error: "wrong_project" };
  if (!payload.exp || payload.exp * 1000 < Date.now()) return { error: "token_expired" };
  const jwk = (await getJwks()).find(k => k.kid === header.kid);
  if (!jwk) return { error: "unknown_key" };
  const key = await crypto.subtle.importKey("jwk", jwk,
    { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["verify"]);
  const ok = await crypto.subtle.verify("RSASSA-PKCS1-v1_5", key,
    b64urlToBytes(parts[2]), new TextEncoder().encode(parts[0] + "." + parts[1]));
  if (!ok) return { error: "bad_signature" };
  const email = (payload.email || "").toLowerCase();
  if (!ALLOWED_EMAILS.includes(email)) return { error: "not_allowlisted", email };
  return { email };
}

export default {
  async fetch(request, env) {
    const origin = request.headers.get("Origin") || "";
    if (request.method === "OPTIONS") return new Response(null, { headers: cors(origin) });
    if (request.method !== "POST") return json({ error: "POST only" }, 405, origin);
    if (!env.GEMINI_API_KEY) return json({ error: "GEMINI_API_KEY secret not set" }, 500, origin);

    const authResult = await verifyUser(request);
    if (!authResult.email) return json({ error: "unauthorized", reason: authResult.error }, 401, origin);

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
