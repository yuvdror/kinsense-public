// GET /api/eta?token=<token> — public resolver for ETA share links.
//
// The token from tribesentry.cloud/eta/<token> arrives here; only its SHA-256
// hash is stored (eta_shares), so this handler hashes the presented token and
// looks the row up. Invalid, expired and revoked links all get the same 404 —
// no oracle for probing. The response is deliberately minimal: the member's
// display name, whether they're at the shared place / en route / away, the
// distance and a rough ETA when they're actually heading there, and when the
// fix was recorded. No trail, no history, no other members.
//
// Env (same pair /api/track already uses): SUPABASE_URL,
// SUPABASE_SERVICE_ROLE_KEY.
import { createHash } from "node:crypto";

const TOKEN_RE = /^[A-Za-z0-9_-]{32,64}$/;
const GONE = { error: "This link has expired or was revoked" };

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("Access-Control-Allow-Origin", "*");
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return res.status(405).json({ ok: false });
  }
  const token = String(req.query?.token ?? "");
  if (!TOKEN_RE.test(token)) return res.status(404).json(GONE);

  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) {
    console.error("[eta] SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY are not set");
    return res.status(503).json({ error: "Not configured" });
  }
  const base = url.replace(/\/$/, "");
  const headers = { apikey: key, Authorization: `Bearer ${key}` };
  const hash = createHash("sha256").update(token).digest("hex");

  try {
    const shareRes = await fetch(
      `${base}/rest/v1/eta_shares?select=member_id,place_id,expires_at,revoked_at&token_hash=eq.${hash}&limit=1`,
      { headers },
    );
    if (!shareRes.ok) return res.status(502).json({ error: "Internal server error" });
    const shares = await shareRes.json();
    const share = shares?.[0];
    if (!share || share.revoked_at || new Date(share.expires_at).getTime() <= Date.now()) {
      return res.status(404).json(GONE);
    }

    const [profileRes, locRes] = await Promise.all([
      fetch(`${base}/rest/v1/profiles?select=display_name&id=eq.${share.member_id}&limit=1`, { headers }),
      fetch(`${base}/rest/v1/locations?select=latitude,longitude,stationary,speed,updated_at,heading&user_id=eq.${share.member_id}&limit=1`, { headers }),
    ]);
    const profiles = profileRes.ok ? await profileRes.json() : [];
    const locations = locRes.ok ? await locRes.json() : [];
    const memberName = profiles?.[0]?.display_name ?? "A family member";
    const loc = locations?.[0] ?? null;

    let place = null;
    let presenceSince = null;
    if (share.place_id) {
      const [placeRes, presenceRes] = await Promise.all([
        fetch(`${base}/rest/v1/places?select=id,name,latitude,longitude,radius_meters&id=eq.${share.place_id}&limit=1`, { headers }),
        fetch(`${base}/rest/v1/place_presence?select=entered_at&user_id=eq.${share.member_id}&place_id=eq.${share.place_id}&limit=1`, { headers }),
      ]);
      place = placeRes.ok ? (await placeRes.json())?.[0] ?? null : null;
      const presence = presenceRes.ok ? await presenceRes.json() : [];
      presenceSince = presence?.[0]?.entered_at ?? null;
      if (!place) return res.status(404).json(GONE);
    } else {
      // Status-only link: name the place they're currently inside, if any.
      const presenceRes = await fetch(
        `${base}/rest/v1/place_presence?select=entered_at,places(name)&user_id=eq.${share.member_id}&limit=1`,
        { headers },
      );
      const presence = presenceRes.ok ? await presenceRes.json() : [];
      if (presence?.[0]) {
        place = { name: presence[0].places?.name ?? null };
        presenceSince = presence[0].entered_at ?? null;
      }
    }

    if (!loc) {
      return res.status(200).json({
        memberName,
        placeName: place?.name ?? null,
        status: "not_sharing",
        distanceMeters: null,
        speedKmh: null,
        etaMinutes: null,
        updatedAt: null,
        expiresAt: share.expires_at,
      });
    }

    const speedKmh = !loc.stationary && typeof loc.speed === "number" && loc.speed > 0.5
      ? Math.round(loc.speed * 3.6)
      : null;

    let status = loc.stationary ? "stopped" : "moving";
    let distanceMeters = null;
    let etaMinutes = null;
    if (place && typeof place.latitude === "number") {
      distanceMeters = Math.round(haversineMeters(loc, place));
      const radius = place.radius_meters ?? 150;
      if (presenceSince || distanceMeters <= radius) {
        status = "at_place";
      } else if (speedKmh != null && typeof loc.heading === "number") {
        const bearing = bearingDegrees(loc, place);
        const diff = Math.abs(((bearing - loc.heading + 540) % 360) - 180);
        if (diff <= 50) {
          status = "en_route";
          etaMinutes = Math.max(1, Math.round(distanceMeters / (loc.speed * 60)));
        } else {
          status = "away";
        }
      } else {
        status = "away";
      }
    } else if (place?.name) {
      status = "at_place";
    }

    return res.status(200).json({
      memberName,
      placeName: place?.name ?? null,
      status,
      distanceMeters,
      speedKmh,
      etaMinutes,
      since: presenceSince,
      updatedAt: loc.updated_at,
      expiresAt: share.expires_at,
    });
  } catch (err) {
    console.error("[eta] lookup failed:", err);
    return res.status(502).json({ error: "Internal server error" });
  }
}

function haversineMeters(a, b) {
  const R = 6371000;
  const rad = Math.PI / 180;
  const dLat = (b.latitude - a.latitude) * rad;
  const dLng = (b.longitude - a.longitude) * rad;
  const h = Math.sin(dLat / 2) ** 2 +
    Math.cos(a.latitude * rad) * Math.cos(b.latitude * rad) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

function bearingDegrees(from, to) {
  const rad = Math.PI / 180;
  const y = Math.sin((to.longitude - from.longitude) * rad) * Math.cos(to.latitude * rad);
  const x = Math.cos(from.latitude * rad) * Math.sin(to.latitude * rad) -
    Math.sin(from.latitude * rad) * Math.cos(to.latitude * rad) * Math.cos((to.longitude - from.longitude) * rad);
  return ((Math.atan2(y, x) / rad) + 360) % 360;
}
