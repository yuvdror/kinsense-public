// POST /api/track — first-party, cookieless website analytics collector.
//
// Called by /analytics.js with a small JSON body. Stores one row in
// public.web_events through the Supabase REST API using the service role.
//
// Deliberately stored: event name, normalized page path, referrer hostname (not
// URL), the four UTM campaign fields, and the store platform for outbound store
// clicks. Never stored: cookies, IP addresses, full referrers, emails, names,
// coordinates, invite codes or affiliate codes. /join/<code> is reduced to
// /join and /r/<code> to /r by both the browser script and this handler.
//
// Env (set in the Vercel project, not here):
//   SUPABASE_URL                 https://yindkqtxilizeqjfuclg.supabase.co
//   SUPABASE_SERVICE_ROLE_KEY    server-side only; `web_events` has no public grants

const EVENTS = new Set(["pageview", "outbound_store_click"]);
const PLATFORMS = new Set(["ios", "android"]);
const MAX_BODY_BYTES = 2048;

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");

  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ ok: false });
  }

  const declaredLength = Number(req.headers["content-length"] || 0);
  if (!Number.isFinite(declaredLength) || declaredLength > MAX_BODY_BYTES) {
    return res.status(413).json({ ok: false });
  }

  let body = req.body;
  if (typeof body === "string") {
    if (body.length > MAX_BODY_BYTES) return res.status(413).json({ ok: false });
    try {
      body = JSON.parse(body);
    } catch {
      return res.status(400).json({ ok: false });
    }
  }
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return res.status(400).json({ ok: false });
  }

  const event = cleanField(body.event, 40);
  if (!EVENTS.has(event)) return res.status(400).json({ ok: false });

  const path = normalizePath(body.path);
  if (!path) return res.status(400).json({ ok: false });

  let platform = null;
  if (event === "outbound_store_click") {
    platform = cleanField(body.platform, 16);
    if (!PLATFORMS.has(platform)) return res.status(400).json({ ok: false });
  }

  const row = {
    event,
    path,
    referrer_host: cleanHost(body.referrer_host),
    utm_source: cleanField(body.utm_source, 100),
    utm_medium: cleanField(body.utm_medium, 100),
    utm_campaign: cleanField(body.utm_campaign, 100),
    utm_content: cleanField(body.utm_content, 100),
    platform,
  };

  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) {
    console.error("[track] SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY are not set");
    return res.status(503).json({ ok: false });
  }

  try {
    const response = await fetch(`${url.replace(/\/$/, "")}/rest/v1/web_events`, {
      method: "POST",
      headers: {
        apikey: key,
        Authorization: `Bearer ${key}`,
        "Content-Type": "application/json",
        Prefer: "return=minimal",
      },
      body: JSON.stringify(row),
    });
    if (!response.ok) {
      console.error(`[track] insert ${response.status}`);
      return res.status(502).json({ ok: false });
    }
    return res.status(204).end();
  } catch (err) {
    console.error(`[track] insert failed: ${err.message}`);
    return res.status(502).json({ ok: false });
  }
}

/** Lowercase, strip control characters, trim, cap length. Empty becomes null. */
function cleanField(value, max) {
  if (typeof value !== "string") return null;
  const cleaned = value.replace(/[\u0000-\u001f\u007f]/g, "").trim().toLowerCase().slice(0, max);
  return cleaned || null;
}

/** Keep only a bare hostname for the referrer, never a path or query. */
function cleanHost(value) {
  if (typeof value !== "string") return null;
  const host = value
    .toLowerCase()
    .replace(/^https?:\/\//, "")
    .split("/")[0]
    .replace(/:\d+$/, "")
    .replace(/[^a-z0-9.-]/g, "")
    .replace(/^\.+|\.+$/g, "")
    .slice(0, 255);
  return host || null;
}

/** Site-absolute path with query/hash removed and invite/affiliate code segments collapsed. */
function normalizePath(value) {
  if (typeof value !== "string") return null;
  let path = value.split(/[?#]/)[0];
  try {
    path = decodeURIComponent(path);
  } catch {
    return null;
  }
  path = path.replace(/[\u0000-\u001f\u007f]/g, "").replace(/\/{2,}/g, "/");
  if (!path.startsWith("/")) path = `/${path}`;
  if (/^\/join\/[^/]+\/?$/i.test(path)) path = "/join";
  else if (/^\/r\/[^/]+\/?$/i.test(path)) path = "/r";
  if (path.length > 1) path = path.replace(/\/+$/, "");
  if (!/^\/[A-Za-z0-9._~/-]*$/.test(path) || path.length > 200) return null;
  return path;
}
