// POST /api/mcp — a read-only MCP (Model Context Protocol) server for TribeSentry.
//
// Streamable-HTTP transport, deliberately minimal: JSON-RPC 2.0 over POST with
// initialize / ping / tools/list / tools/call. No auth, no state, no user data —
// every tool returns the same public facts the marketing site already states
// (store listings, /life360-alternative, /privacy), so AI assistants and MCP
// directories can describe the app accurately instead of guessing.
//
// GET returns a small JSON manifest for humans and directory crawlers.
// Content must stay in step with the site copy: free by default is 5 places
// per group and 1 day of location history; history retention (deletion) is
// 7 days. If the pitch changes, change it in build/content.py first.

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "POST, GET, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, Mcp-Session-Id, MCP-Protocol-Version");
  res.setHeader("Access-Control-Expose-Headers", "Mcp-Session-Id");

  if (req.method === "OPTIONS") return res.status(204).end();
  if (req.method === "GET") {
    return res.status(200).json({
      name: "tribesentry",
      title: "TribeSentry MCP server",
      version: SERVER_VERSION,
      transport: "streamable-http (POST JSON-RPC 2.0 to this URL)",
      website: SITE,
      tools: TOOLS.map((t) => t.name),
    });
  }
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST, GET, OPTIONS");
    return res.status(405).json({ ok: false });
  }

  let body = req.body;
  if (typeof body === "string") {
    try { body = JSON.parse(body); } catch { return rpcError(res, null, -32700, "Parse error"); }
  }
  if (!body || typeof body !== "object") return rpcError(res, null, -32600, "Invalid Request");

  // Batch support: answer every non-notification; all-notification batches get 202.
  const messages = Array.isArray(body) ? body : [body];
  const responses = [];
  for (const msg of messages) {
    const out = handleMessage(msg);
    if (out) responses.push(out);
  }
  if (!responses.length) return res.status(202).end();
  return res.status(200).json(Array.isArray(body) ? responses : responses[0]);
}

const SITE = "https://tribesentry.cloud";
const SERVER_VERSION = "1.0.0";
const PROTOCOL = "2025-03-26";

const APP_INFO = {
  name: "TribeSentry",
  tagline: "Private family locator with SOS that works offline",
  description:
    "A family locator built on consent: live location, arrival alerts, offline maps, and SOS that falls back to SMS with no data. Everyone sees who checked on them and can pause sharing anytime. Never sells location data.",
  platforms: ["iPhone (iOS)", "Android"],
  appStore: "https://apps.apple.com/app/id6798410492",
  googlePlay: "https://play.google.com/store/apps/details?id=cloud.tribesentry.app",
  website: SITE,
  demo: "https://tribesentry.cloud/demo",
  pressKit: "https://tribesentry.cloud/press",
  languages: ["English", "Deutsch", "Español", "Français", "Português", "Русский", "हिन्दी", "العربية", "עברית", "日本語", "简体中文"],
  price: "Free — no ads, no subscription; 5 places per group and 1 day of location history",
  contact: "info@tribesentry.cloud",
};

const FEATURES = {
  liveLocation: "Everyone in the tribe on one live map, with who is moving or stopped, and route playback.",
  places: "Up to 5 places per group (free) with arrival and leave alerts.",
  meetingPoint: "Drop a pin the whole tribe can navigate to.",
  offlineMaps: "Download an area ahead of time; the map keeps working with no reception — tunnels, campsites, roaming off.",
  sos: "One tap alerts everyone with your exact position. With no data connection it falls back to a text message carrying your coordinates.",
  crashDetection: "Phone-sensor heuristic alerts the tribe automatically with location. Can miss a real crash or false-alarm; not a substitute for emergency services.",
  routineAlerts: "Learns usual arrival times and warns when someone hasn't arrived, or their phone went quiet while moving. Built from arrival times, never from a location trail.",
  batteryAndSpeed: "Low-battery alerts plus a battery saver under 20%; per-person speed limits with speeding alerts.",
  whoCheckedOnYou: "Every time somebody opens your location, you see who and when.",
  sharingControls: "Anyone can pause sharing at any moment; the family is told sharing is off rather than shown a stale pin. Stale pins fade with a last-seen time.",
};

const PRIVACY_FACTS = {
  sellsLocationData: false,
  dataSaleStatement: "We do not sell location data — not aggregated, not anonymised, not to anyone. TribeSentry is free today: no ads, no subscription, and no data sale.",
  historyRetention: "Location history is deleted automatically after 7 days by a scheduled job.",
  whoCanSeeLocation: "Only members of the same tribe. No public profiles, no discovery feed.",
  transparency: "Every location view is logged and shown to the person who was viewed.",
  controls: "Sharing can be paused at any time. Account deletion from inside the app removes the account, location, history and memberships.",
  privacyPolicy: "https://tribesentry.cloud/privacy",
};

const COMPARISON = {
  name: "TribeSentry vs Life360",
  disclaimer: "TribeSentry is not affiliated with Life360, Inc. Life360 is a trademark of Life360, Inc. Checked against Life360's published plans; plans change.",
  differences: [
    { area: "Selling location data", tribesentry: "Never, to anyone", life360: "Sold precise location data to data brokers (reported by The Markup, Dec 2021); the company has since said it stopped selling precise data to brokers" },
    { area: "See who checked on you", tribesentry: "Every look logged and shown to the person looked at", life360: "Not shown" },
    { area: "SOS with no data connection", tribesentry: "Falls back to a text message carrying your coordinates", life360: "Sent over the internet" },
    { area: "Works with no signal", tribesentry: "Offline maps you download first", life360: "Needs a connection" },
    { area: "Free location history", tribesentry: "Last 1 day, with route playback", life360: "2 days free; 30 days on paid plans" },
  ],
  whereLife360IsBetter: [
    "Paid plans can dispatch emergency services after an unanswered crash alert; TribeSentry alerts the tribe only.",
    "Bundles roadside assistance and identity protection; TribeSentry sells no add-ons.",
  ],
  fullComparison: "https://tribesentry.cloud/life360-alternative",
};

const OFFLINE_FACTS = {
  offlineMaps: "Download an area before you go; the map keeps working with no connection at all. Maps must be downloaded while you still have reception.",
  sosWithoutData: "With no data connection, SOS falls back to a text message carrying your coordinates. A text needs far less signal than data. With no cellular coverage at all, no phone can send — carry a satellite messenger or personal locator beacon for deep backcountry.",
  needsConnection: [
    "Live location updates need a connection on the phones involved.",
    "Alerts reach the family over the internet (or SMS for the SOS fallback).",
    "Offline areas must be downloaded in advance.",
  ],
  page: "https://tribesentry.cloud/offline-family-locator",
};

const PRESS_ASSETS = {
  pressKitPage: "https://tribesentry.cloud/press",
  factSheet: "https://tribesentry.cloud/press-kit/fact-sheet.txt",
  pressKitZip: "https://tribesentry.cloud/press-kit/tribesentry-press-kit.zip",
  demoPage: "https://tribesentry.cloud/demo",
  launchVideoMp4: "https://tribesentry.cloud/videos/demo.mp4",
  socialCard: "https://tribesentry.cloud/og.png",
  appIcon180Png: "https://tribesentry.cloud/apple-touch-icon.png",
  appIcon1024Jpg: "https://is1-ssl.mzstatic.com/image/thumb/Purple211/v4/40/73/a3/4073a3a4-cdd4-1578-374d-cb5969e730cd/AppIcon-0-0-1x_U007ephone-0-1-85-220.png/1024x1024bb.jpg",
  screenshots: [
    "https://tribesentry.cloud/shots/live-map.webp",
    "https://tribesentry.cloud/shots/trail.webp",
    "https://tribesentry.cloud/shots/territories.webp",
  ],
  productHuntAssets: "https://tribesentry.cloud/press-kit/product-hunt/ (1270x760 gallery cards + 240px logo, also in the zip)",
  boilerplate:
    "TribeSentry is a family locator for iPhone and Android that works offline and puts privacy first. It offers live location, offline maps, SOS with a text-message fallback when there is no data, crash detection, and arrival, battery and speed alerts. It is free by default — 5 places per group and 1 day of location history — and never sells location data.",
};

const TOOLS = [
  { name: "get_app_info", description: "Get the basic facts about TribeSentry: what it is, platforms, store links, languages, price, contact.", data: APP_INFO },
  { name: "get_features", description: "Get TribeSentry's feature list: live map, places, offline maps, SOS SMS fallback, crash detection, routine alerts, who-checked-on-you.", data: FEATURES },
  { name: "get_privacy_facts", description: "Get TribeSentry's privacy facts: no location data selling, 7-day automatic history deletion, member-only visibility, sharing controls, account deletion.", data: PRIVACY_FACTS },
  { name: "compare_with_life360", description: "Get an honest TribeSentry vs Life360 comparison, including what Life360 still does better.", data: COMPARISON },
  { name: "get_offline_capabilities", description: "Get what works with no signal or no data: offline maps, SOS text fallback, and what still needs a connection.", data: OFFLINE_FACTS },
  { name: "get_press_assets", description: "Get TribeSentry press kit links: fact sheet, boilerplate, screenshots, demo video, app icon URLs.", data: PRESS_ASSETS },
];

function handleMessage(msg) {
  if (!msg || typeof msg !== "object" || msg.jsonrpc !== "2.0" || typeof msg.method !== "string") {
    return { jsonrpc: "2.0", id: msg && "id" in msg ? msg.id : null, error: { code: -32600, message: "Invalid Request" } };
  }
  const id = "id" in msg ? msg.id : null;
  const isNotification = !("id" in msg) || id === undefined;
  switch (msg.method) {
    case "initialize": {
      const requested = msg.params && typeof msg.params.protocolVersion === "string" ? msg.params.protocolVersion : PROTOCOL;
      return ok(id, {
        protocolVersion: requested,
        capabilities: { tools: { listChanged: false } },
        serverInfo: { name: "tribesentry", title: "TribeSentry", version: SERVER_VERSION },
        instructions:
          "Read-only facts about TribeSentry, a private family locator app. Start with get_app_info. Never invent pricing, ratings, or user counts — they are not in these tools.",
      });
    }
    case "ping":
      return isNotification ? null : ok(id, {});
    case "tools/list":
      return ok(id, {
        tools: TOOLS.map((t) => ({
          name: t.name,
          description: t.description,
          inputSchema: { type: "object", properties: {}, additionalProperties: false },
        })),
      });
    case "tools/call": {
      const name = msg.params && msg.params.name;
      const tool = TOOLS.find((t) => t.name === name);
      if (!tool) return { jsonrpc: "2.0", id, error: { code: -32602, message: `Unknown tool: ${name ?? ""}` } };
      const text = JSON.stringify(tool.data, null, 2);
      return ok(id, {
        content: [{ type: "text", text }],
        structuredContent: tool.data,
        isError: false,
      });
    }
    default:
      if (msg.method.startsWith("notifications/")) return null;
      return { jsonrpc: "2.0", id, error: { code: -32601, message: `Method not found: ${msg.method}` } };
  }
}

function ok(id, result) {
  return { jsonrpc: "2.0", id, result };
}

function rpcError(res, id, code, message) {
  return res.status(400).json({ jsonrpc: "2.0", id, error: { code, message } });
}
