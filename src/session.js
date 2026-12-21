// Session stored in an AES-GCM encrypted, HttpOnly cookie. No server-side session store.

const COOKIE = "tablero_session";
const MAX_AGE_S = 60 * 60 * 24 * 7;

let keyPromise;
function key(secret) {
  keyPromise ??= crypto.subtle
    .digest("SHA-256", Buffer.from(secret))
    .then((d) => crypto.subtle.importKey("raw", d, "AES-GCM", false, ["encrypt", "decrypt"]));
  return keyPromise;
}

export function getCookie(req, name) {
  for (const part of (req.headers.cookie ?? "").split(";")) {
    const [k, ...v] = part.trim().split("=");
    if (k === name) return v.join("=");
  }
  return null;
}

export function cookie(name, value, maxAge) {
  return `${name}=${value}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${maxAge}`;
}

export async function sealSession(session, secret) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const data = Buffer.from(JSON.stringify({ ...session, exp: Date.now() + MAX_AGE_S * 1000 }));
  const ct = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await key(secret), data);
  return cookie(COOKIE, Buffer.concat([iv, Buffer.from(ct)]).toString("base64url"), MAX_AGE_S);
}

export async function readSession(req, secret) {
  const raw = getCookie(req, COOKIE);
  if (!raw) return null;
  try {
    const bytes = Buffer.from(raw, "base64url");
    const pt = await crypto.subtle.decrypt(
      { name: "AES-GCM", iv: bytes.subarray(0, 12) },
      await key(secret),
      bytes.subarray(12),
    );
    const s = JSON.parse(Buffer.from(pt).toString());
    return s.exp > Date.now() ? s : null;
  } catch {
    return null;
  }
}

export function clearSession() {
  return cookie(COOKIE, "", 0);
}
