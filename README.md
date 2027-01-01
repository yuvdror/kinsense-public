# kinsense-public

Every public static page for the **TribeSentry** app. Deployed on **Vercel** (previously
GitHub Pages).

| Path | What it is |
|---|---|
| `index.html` | Marketing landing page, English — **generated** |
| `de/`, `es/`, `fr/`, `pt/`, `ru/`, `hi/`, `ar/`, `he/`, `ja/`, `zh/` | The same page in 10 more languages — **generated** |
| [`offline-family-locator.html`](offline-family-locator.html) | Search-intent guide: offline maps, SOS without data, limits — `/offline-family-locator` |
| [`private-family-locator.html`](private-family-locator.html) | Search-intent guide: privacy and consent — `/private-family-locator` |
| [`life360-alternative.html`](life360-alternative.html), `<code>/life360-alternative.html` | Search-intent Life360 comparison in all 11 languages — **generated** from `build/life360.py` |
| [`free-family-location-sharing.html`](free-family-location-sharing.html) | Search-intent guide: what free means — `/free-family-location-sharing` |
| [`partners.html`](partners.html) | Outreach page for potential partners — `/partners` |
| [`press.html`](press.html) | Press kit and media contact — `/press` |
| [`demo.html`](demo.html) | Interactive no-sign-up walkthrough: stepper over the three demo clips — `/demo` |
| [`eta.html`](eta.html) | Public ETA viewer for share links — `/eta/<token>`, noindex, polls `/api/eta` |
| [`press-kit/`](press-kit) | Plain-text fact sheet and zip of brand assets/screenshots/clips |
| [`llms.txt`](llms.txt) | Concise product summary and key links for AI crawlers |
| [`style.css`](style.css) | Shared stylesheet for the marketing pages |
| [`videos/`](videos) | Silent demo clips, WebP posters, the hero background loop, and the 16:9 launch video (`demo.mp4`) |
| [`analytics.js`](analytics.js) | First-party, cookieless pageview and store-click tracker |
| [`api/track.mjs`](api/track.mjs) | Serverless collector that writes `web_events` to Supabase |
| [`api/r.mjs`](api/r.mjs) | Serverless affiliate landing redirector |
| [`api/eta.mjs`](api/eta.mjs) | Serverless ETA resolver for `/eta/<token>` share links (hash-only lookup, minimal status JSON) |
| [`privacy.html`](privacy.html) | Privacy policy — also served at `/privacy` |
| [`auth-callback.html`](auth-callback.html) | Password-recovery / email-confirmation landing page |
| `sitemap.xml`, `robots.txt` | **Generated** |
| [`vercel.json`](vercel.json) | Routing + security headers |
| [`build/`](build) | Content source and generator (not deployed) |

Vercel serves the directory as-is — the generator runs locally and its output is
committed, so there is no build step or dependency on the hosting side.

## The marketing pages

All 11 language pages are generated from one content file, because they have to stay in
step and because `hreflang` only works if every page links to every other one. Both go
stale immediately if maintained by hand. The 11-locale Life360 comparison
(`/life360-alternative` and `/<code>/life360-alternative`) is generated the same way
from [`build/life360.py`](build/life360.py), including its own language cluster.

```bash
python3 build/generate.py   # rewrite the pages from build/content.py + build/life360.py
python3 build/check.py      # markup, links, hreflang reciprocity, sitemap
```

**Edit [`build/content.py`](build/content.py) and [`build/life360.py`](build/life360.py),
never the generated HTML** — it carries a "do not edit" banner and is overwritten on the
next run.

`check.py` reads the rewrites out of `vercel.json` when it resolves links, so it fails if
the routing config and the pages ever disagree. It also parses every JSON-LD block, so a
broken structured-data snippet fails the check instead of silently disappearing. Run it
before pushing.

The hand-written English pages at the root are the three search-intent guides listed in
the table above (`free-family-location-sharing`, `offline-family-locator`,
`private-family-locator`) plus `partners` and `press`. They cross-link to each other,
to the generated comparison page and to the press kit, and each carries
`Article`/`FAQPage` or `WebPage` JSON-LD that mirrors the visible copy. The generated
comparison page carries `Article` JSON-LD in every locale, plus an English `FAQPage`
block matching its visible questions. Every generated locale page carries
`Organization`, `WebSite` and `MobileApplication` JSON-LD, plus `twitter:title`,
`twitter:description` and `theme-color`. The English home page footer gets a second row
of links to the guides, press kit and partner page; other locales do not, since those
pages are English-only.

`partners.html` is the landing page for partner outreach; `press.html` is the media kit
and links the zip in `press-kit/`. Regenerate `press-kit/tribesentry-press-kit.zip` from
the site assets if screenshots, clips or the fact sheet change — it is committed static
content, not built by the generator. `llms.txt` is a plain-text product summary and link
index at `/llms.txt` for AI crawlers; keep its facts in step with the pages.

The copy is derived from the Play Store listings in the app monorepo
(`store/listings/`), adapted for the web. If you change the pitch, change it in both —
they are separate files on purpose (store listings have field limits and policy
boilerplate that don't belong on a web page) but they should not contradict each other.

> The non-English copy has **not been reviewed by native speakers**. It reads correctly
> but idiom and keyword choice are exactly what a non-native writer gets wrong, and these
> pages are the SEO surface for those markets. Budget a native pass before promoting them.

## Video demo

The landing pages carry a `#demo` section between Features and Privacy: three
CSS-framed phones playing short muted loops from the app's own store previews.

| File | Source | What it shows |
|---|---|---|
| `videos/alerts.mp4` / `.webp` | App Store preview `store/anomaly-alerts-preview.mp4` | Late arrival, phone gone quiet, walking/driving, satellite map |
| `videos/ring.mp4` / `.webp` | Rendered by `build/make-ring-clip.py` | Lock screen ringing from "Where is this phone?", then Stop ringing |
| `videos/map.mp4` / `.webp` | App Store preview `store/homeward-preview.mp4` | Everyone on one map, and the path they took |
| `videos/hero-bg.mp4` / `.webp` | Derived from `videos/map.mp4` (16:9 centre crop, blurred) | Looping background behind the hero; poster is also its CSS fallback |
| `videos/demo.mp4` / `.webp` | Composite of `og.png` cards + the three clips (`build/demo-filters.txt`) | 30-second 16:9 launch video: upload to YouTube (unlisted) for Product Hunt's video field, or link directly; also in the press-kit zip |

The hero is a full-width section: the pitch and store buttons sit beside a
phone playing the `map` clip (same `.demo-phone` machinery as `#demo`), over
the blurred `hero-bg` loop darkened by a shade gradient. On narrow screens
the background video is never fetched — only its poster shows.

All three phone clips are 720×1560 (a 6:13 phone screen), H.264 High, `yuv420p`,
`+faststart`, no audio track, 24–30 fps, and 0.24–1.6 MB each. The WebP posters are
the same size. Every claim on screen is already in the app and the listing; the
captions are burned into the frames, so the on-screen text is **English on every
locale** — the localised subtitle says so, while the section heading, card
titles and descriptions are translated in `DEMO` in `build/content.py`.

There is no polished ring preview in the store — only a raw Android QA recording
with developer captions — so `ring.mp4` is rendered by `build/make-ring-clip.py`
in the same brand-card language as the store previews: brand gradient, "FIND MY
PHONE / Lost phone? Make it ring.", a lock screen with the exact push copy
(`ringPayload` in the app monorepo: "📣 Where is this phone?" / "Dana is looking
for it • Family"), a pulsing notification, a tapped "Stop ringing" action, and
the shared "Free by default" end card. The script is not part of the site build
and needs macOS fonts, PIL and the sibling `kinsense-monorepo` checkout; the
resulting clip is committed.

To rebuild the two re-encoded clips (run from the app monorepo root):

```bash
# alerts — 720 wide, drop audio, crf 32
ffmpeg -i store/anomaly-alerts-preview.mp4 -an -vf scale=720:-2:flags=lanczos \
  -c:v libx264 -preset veryslow -crf 32 -profile:v high -pix_fmt yuv420p \
  -movflags +faststart -g 60 /path/to/kinsense-public/videos/alerts.mp4
# map
ffmpeg -i store/homeward-preview.mp4 -an -vf scale=720:-2:flags=lanczos \
  -c:v libx264 -preset veryslow -crf 32 -profile:v high -pix_fmt yuv420p \
  -movflags +faststart -g 48 /path/to/kinsense-public/videos/map.mp4
# posters (alerts 8.3 s, map 4.6 s of the source)
ffmpeg -ss 8.3 -i store/anomaly-alerts-preview.mp4 -frames:v 1 \
  -vf scale=720:-2:flags=lanczos -c:v libwebp -quality 68 /path/to/kinsense-public/videos/alerts.webp
ffmpeg -ss 4.6 -i store/homeward-preview.mp4 -frames:v 1 \
  -vf scale=720:-2:flags=lanczos -c:v libwebp -quality 68 /path/to/kinsense-public/videos/map.webp
```

And the ring clip + poster (run from `kinsense-public/`):

```bash
/usr/bin/python3 build/make-ring-clip.py
ffmpeg -ss 2.2 -i videos/ring.mp4 -frames:v 1 -c:v libwebp -quality 76 videos/ring.webp
```

And the hero background (also from `kinsense-public/`). The window matters:
`map.mp4` opens and closes with blue brand cards, so only the street scene
between them is usable:

```bash
# 7.3 s from the street scene (source 2.5-9.8 s), 16:9 centre crop, blurred
ffmpeg -ss 2.5 -i videos/map.mp4 -t 7.3 \
  -vf "crop=720:405:0:578,scale=1280:720:flags=lanczos,gblur=sigma=16,eq=saturation=1.06:brightness=-0.05,fps=24" \
  -an -c:v libx264 -preset slow -crf 38 -profile:v high -pix_fmt yuv420p \
  -movflags +faststart videos/hero-bg.mp4
ffmpeg -ss 2.5 -i videos/hero-bg.mp4 -frames:v 1 -c:v libwebp -quality 62 videos/hero-bg.webp
# launch video: og.png card, map (2.5-9.8 s), alerts (2.5-12.5 s), ring (0.5-8.5 s), og.png card
ffmpeg -loop 1 -framerate 24 -t 3 -i og.png \
  -ss 2.5 -t 7.3 -i videos/map.mp4 \
  -ss 2.5 -t 10 -i videos/alerts.mp4 \
  -ss 0.5 -t 8 -i videos/ring.mp4 \
  -loop 1 -framerate 24 -t 3.5 -i og.png \
  -filter_complex_script build/demo-filters.txt -map '[vout]' \
  -an -c:v libx264 -preset slow -crf 30 -profile:v high -pix_fmt yuv420p -r 24 \
  -movflags +faststart videos/demo.mp4
ffmpeg -ss 8 -i videos/demo.mp4 -frames:v 1 -c:v libwebp -quality 70 videos/demo.webp
```

Behaviour, handled by the inline script at the bottom of each generated page:

- `preload="none"` — a clip is only fetched when its phone scrolls into view
  (`IntersectionObserver`, 40% visible), plays muted with `loop` + `playsinline`,
  and pauses when it leaves.
- The corner ▶/❚❚ button is the WCAG 2.2.2 pause control; it is hidden until the
  script adds `.js-demo` to `<html>` (with JS off the poster simply stays).
- Under `prefers-reduced-motion: reduce` or `navigator.connection.saveData` the
  clip does not autoplay or load; the poster shows and the button starts it.
  If autoplay is refused by the browser the poster stays with the play button.
- A user pause survives scrolling away and back (`data-user-paused`).
- The hero background loop has no button (it is decorative and `aria-hidden`):
  it plays only on viewports ≥46rem wide, pauses when the hero scrolls away,
  and never starts under reduced-motion/Save-Data — there the poster shows.

`check.py` verifies every `<source src>` and `<video poster>` resolves to a file,
so a missing clip fails the check like a broken link.

## Routing and headers

`vercel.json` has to be plain JSON — Vercel validates it against a schema and rejects
unknown keys, including the `"//"` pseudo-comments that work in some other tools. So the
reasoning lives here instead.

**`cleanUrls` is off deliberately.** With it on, Vercel 308-redirects `/auth-callback.html`
to `/auth-callback` — and that exact URL is configured in Supabase as the Site URL and in
Redirect URLs. The redirect would have to be mirrored there or password recovery breaks.
Not worth it for cosmetics; `/privacy` gets an explicit rewrite instead.

**`frame-ancestors 'none'`** matters most on `auth-callback.html`: it stops the
password-reset form being framed by another site.

**`form-action` is `'self'`, not `'none'`.** That page's submit handler calls
`preventDefault()`, so no navigation should ever happen — but if the script fails to
attach, `'self'` degrades to a harmless page reload where `'none'` would be a blocked
submit with no feedback, and password reset is an App Store 5.1.1 dependency. `'self'`
still blocks posting the password to any other origin, which is the actual threat.

**The two `'unsafe-inline'`** are load-bearing: the pages use inline `<style>`, and
`auth-callback.html` is a single inline `<script>`.

**`connect-src` is pinned to the Supabase project** that the callback posts the new
password to. If the project ref in `auth-callback.html`'s `CFG` ever changes, change it
here too — miss it and recovery fails silently.

**`style.css` gets a one-hour cache**, not a long one: the filename carries no content
hash, so a long `max-age` would strand visitors on an old stylesheet after a deploy.
`analytics.js` gets the same one-hour cache for the same reason. `/videos/*` gets a
seven-day cache (`max-age=604800`), also unversioned — if a clip or poster is replaced,
returning visitors can see the old one for up to a week unless the filename changes.

**`media-src 'self'`** is explicit in the CSP for the demo clips. It would fall back to
`default-src 'self'` anyway, but stating it keeps the video section from breaking the day
someone tightens `default-src` to a different origin.

## Website analytics and social links

`analytics.js` is a first-party, cookieless tracker. It sends `pageview` on load and
`outbound_store_click` (with `platform` `ios` or `android`) when someone taps a store
link. There are no cookies, no local/session storage, no session IDs and no IP addresses
stored; `Do Not Track` and `Global Privacy Control` opt-outs are respected. Query strings
are never sent wholesale: only `utm_source`, `utm_medium`, `utm_campaign` and
`utm_content` are kept. `/join/<code>` is collapsed to `/join` and `/r/<code>` to `/r`
in both the browser script and `api/track.mjs`, so invite and affiliate codes never
reach the table.

`api/track.mjs` writes rows to `public.web_events` (migration
`20261216000001_web_events.sql` in the app monorepo). It needs `SUPABASE_URL` and
`SUPABASE_SERVICE_ROLE_KEY` in the Vercel project — the same pair `api/r.mjs` already
uses. Without them the endpoint returns 503 and logs a config error rather than
affecting a page.

Anyone with service-role access can read the aggregates:

```sql
select date_trunc('day', created_at) as day,
       coalesce(utm_source, '(direct)') as source,
       coalesce(utm_campaign, '(none)') as campaign,
       count(*) filter (where event = 'pageview') as pageviews,
       count(*) filter (where event = 'outbound_store_click' and platform = 'ios') as ios_clicks,
       count(*) filter (where event = 'outbound_store_click' and platform = 'android') as android_clicks
  from public.web_events
 group by 1, 2, 3
 order by 1 desc, 4 desc;
```

The site's `privacy.html` currently describes the app's data practices (from
`PRIVACY.md` in the app monorepo) and does not yet mention this cookieless website
analytics; update both together if that needs to be spelled out in the policy.

**Social links** live in `SOCIAL_LINKS` in `build/generate.py`. Entries with an empty
URL are omitted from the generated footer, so filling in the handles once the accounts
exist and re-running `python3 build/generate.py` is the whole activation step. Profile
bios should use UTM links from `GTM.md`, for example
`https://tribesentry.cloud/?utm_source=instagram&utm_medium=social&utm_campaign=launch&utm_content=bio`.

**Partner and press links** should carry UTMs too so partner-driven visits show up in
`web_events`: for example
`https://tribesentry.cloud/?utm_source=<partner-slug>&utm_medium=partner&utm_campaign=<campaign>`.
`analytics.js` keeps only `utm_source`, `utm_medium`, `utm_campaign` and `utm_content`,
and records `outbound_store_click` with the referring page path.

## Deploying

Connect the repo once in the Vercel dashboard — **Add New → Project → import
`yuvdror/kinsense-public`**. Framework preset **Other**, build command **empty**, output
directory **`.`**. After that every push to `main` deploys, and pull requests get preview
URLs. No CLI and no local credentials needed.

### Attaching the domain

In **Project → Settings → Domains**, add `tribesentry.cloud` (and `www` if you want it).
Vercel will show you the exact DNS records to create.

> **Do not move the nameservers to Vercel.** IONOS is both the DNS host and the mail
> host for `tribesentry.cloud`: the `mx00/mx01.ionos.com` records that receive mail,
> the root SPF authorizing IONOS to send, `_dmarc`, and the DKIM key. Outbound auth
> mail goes through IONOS SMTP, so those records are now load-bearing for *sending*
> as well as receiving. Switching nameservers drops all of them and silently breaks
> every password-reset and email-confirmation message the app sends — which is exactly
> the flow `auth-callback.html` exists to serve. Leave DNS where it is and add only
> the A/CNAME records Vercel asks for.
>
> (This warning previously named Resend's `send.` subdomain records. Those are being
> retired — see the migration order in the monorepo's DEPLOY.md — but the conclusion
> is unchanged and now applies to more records, not fewer.)

Serving the site at `tribesentry.cloud` keeps `auth-callback.html` on the URL it already
has, so **no Supabase configuration has to change**. That is the reason to use this domain
rather than a `*.vercel.app` one.

## After the first deploy

- [ ] **Turn GitHub Pages off** (repo → Settings → Pages → Source: None). Leaving it on
      means two live copies of the privacy policy that can drift apart.
- [ ] **Update the privacy policy URL** in Play Console (*Store listing → Privacy policy*)
      and App Store Connect (*App Privacy*). It has to change no matter what: the old URL
      was `yuvdror.github.io/kinsense-public/`, and on top of the host change the policy
      also moved off the site root to `/privacy`. Both consoles allow editing this field
      without a new review.
- [ ] **Check Supabase** — *Authentication → URL Configuration*. Site URL and Redirect
      URLs should both be `https://tribesentry.cloud/auth-callback.html`. Unchanged if you
      attached that domain; update them if you deployed to a `*.vercel.app` URL instead.
- [ ] **Test a real password reset** end to end. Trigger it from the app rather than
      opening the page directly — with no URL fragment the page correctly shows its
      "link has expired" state, so opening it by hand proves nothing.
- [ ] Point the hero call-to-action in `index.html` at the real Play listing once the app
      is live; it currently jumps to the pricing section (see the `TODO` comment).

## Privacy policy source of truth

The canonical text lives in the private app repo at `PRIVACY.md`. `privacy.html` here is
the rendered public version — update it there, then regenerate this page. Filled-in
values: developer **smart-apps**, contact **info@tribesentry.cloud**, effective
**July 26, 2026**, location-history retention **7 days**, minimum age **13**.

The 7-day pruning the policy promises **is** enforced, by the nightly `pg_cron` job in
migration `20260726000001`.

Still outstanding: have the policy reviewed for the relevant jurisdictions (Israel +
EEA/UK for GDPR, California for CCPA).

## A note on `auth-callback.html`

It used to live in the app monorepo at `web/auth-callback.html`; it moved here so that all
public static content deploys from one place. It embeds the Supabase project URL and the
**publishable** key — both public by design, the same pair ships inside both mobile apps.
The recovery token arrives in the URL *fragment*, which browsers never send to a server,
so the host never sees it.

If the project ref or publishable key ever change, update them in **two** places: the
`CFG` object near the bottom of that file, and the `connect-src` directive in
[`vercel.json`](vercel.json). Miss the second and password recovery fails silently.
