#!/usr/bin/env python3
"""Build the find-my-phone clip for the website's #demo section.

The clips for alerts and the live map are re-encodes of the polished App Store
previews in the app monorepo. There is no such preview for the ring feature — the
store has only a raw Android QA recording — so this renders a short brand card in
the same visual language as the store previews (brand gradient, eyebrow, two-line
claim, phone running off the bottom edge, EndScene card).

The lock screen shows the exact notification copy the server sends
(`ringPayload` in supabase/functions/_shared/notifications.ts):
"Where is this phone?" / "Dana is looking for it • Family", plus a Stop ringing
row. Timeline: brand card + lock screen → the push slides in → pulses while
ringing → Stop ringing is tapped and the notification clears → the shared
"Free by default" end card.

Rendered silent at 886x1920 and scaled to 720x1560. Needs macOS (SF fonts), PIL
and the sibling app monorepo (`~/src/kinsense-monorepo/store/scripts/`). Not part
of the site build; run it only when the clip itself changes.

Usage (from kinsense-public/):
  /usr/bin/python3 build/make-ring-clip.py
  /usr/bin/python3 build/make-ring-clip.py --stills 0.4,2.2,5.6,8.5
Then extract the poster:
  ffmpeg -ss 2.2 -i videos/ring.mp4 -frames:v 1 -c:v libwebp -quality 76 videos/ring.webp
"""
import argparse
import importlib.util
import subprocess
import sys
import time
from pathlib import Path

from PIL import Image, ImageChops, ImageDraw, ImageFilter

HERE = Path(__file__).resolve().parent            # kinsense-public/build
ROOT = HERE.parent                                 # kinsense-public
SCRIPTS = ROOT.parent / "kinsense-monorepo" / "store" / "scripts"
STILLS = Path(__file__).resolve().parent / ".ring-stills"
FFMPEG = "/opt/homebrew/bin/ffmpeg"

_spec = importlib.util.spec_from_file_location("make_preview", SCRIPTS / "make-preview.py")
mp = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(mp)
ms = mp.ms

W, H, FPS = mp.W, mp.H, mp.FPS          # 886 x 1920 @ 30 fps
Ws, Hs = 1320, 2868                      # source-space lock screen, matches store shots

WHITE = (255, 255, 255, 255)
LAV = ms.LAVENDER + (255,)

BANNER_Y = 960                           # source-space y of the notification card
BANNER_H = 232
SIDE_PAD = 38
BANNER_R = 60
PILL_H = 76
PILL_GAP = 18
PILL_W = 330

RING_DUR = 7.0
END_DUR = 4.2
TOTAL = RING_DUR + END_DUR
XF = 0.40
HALF_XF = XF / 2

SLIDE_START = 0.85
SLIDE_DUR = 0.50
SLIDE_OUT_START = 4.85
SLIDE_OUT_DUR = 0.42
TAP_START = 4.58
TAP_DUR = 0.22


def rounded_mask(size, radius):
    return ms.rounded_mask(size, radius)


def lock_wallpaper():
    """Dusk-navy gradient with a soft cyan bloom behind the notification."""
    grad = Image.new("RGB", (1, Hs))
    stops = [
        (0.00, (16, 38, 88)),
        (0.32, (12, 28, 66)),
        (0.62, (7, 16, 40)),
        (1.00, (3, 6, 15)),
    ]
    for y in range(Hs):
        t = y / (Hs - 1)
        a, b = stops[0][1], stops[-1][1]
        for i in range(len(stops) - 1):
            t0, c0 = stops[i]
            t1, c1 = stops[i + 1]
            if t0 <= t <= t1:
                u = (t - t0) / (t1 - t0)
                a = tuple(int(round(c0[k] + (c1[k] - c0[k]) * u)) for k in range(3))
                break
        grad.putpixel((0, y), a)
    img = grad.resize((Ws, Hs))

    bloom = Image.new("RGBA", (Ws, Hs), (0, 0, 0, 0))
    bd = ImageDraw.Draw(bloom)
    bd.ellipse([int(Ws * 0.02), 520, int(Ws * 0.98), 1980], fill=(36, 150, 230, 110))
    bd.ellipse([int(Ws * 0.18), 760, int(Ws * 0.82), 1700], fill=(42, 230, 185, 42))
    bloom = bloom.filter(ImageFilter.GaussianBlur(150))
    return Image.alpha_composite(img.convert("RGBA"), bloom).convert("RGB")


def lock_base():
    """Lock screen before the ring notification arrives."""
    img = lock_wallpaper()
    d = ImageDraw.Draw(img)

    # Minimal status bar: carrier wordmark on the left, battery on the right.
    d.text((72, 62), "TribeSentry", font=ms.font(38, "Semibold"), fill=(255, 255, 255, 205))
    bx1, by1 = Ws - 78, 96
    d.rounded_rectangle([bx1 - 74, by1 - 22, bx1, by1], 11, outline=(255, 255, 255, 150), width=4)
    d.rounded_rectangle([bx1 - 67, by1 - 15, bx1 - 12, by1 - 7], 4, fill=(255, 255, 255, 215))
    d.rounded_rectangle([bx1 + 4, by1 - 14, bx1 + 11, by1 - 8], 3, fill=(255, 255, 255, 140))

    # Date + big clock, as on the iOS lock screen.
    date = "Friday, December 25"
    df = ms.font(56, "Semibold")
    dw = d.textlength(date, font=df)
    d.text(((Ws - dw) / 2, 356), date, font=df, fill=(255, 255, 255, 220))
    clock = "1:38"
    cf = ms.font(252, "Bold")
    cw = d.textlength(clock, font=cf)
    d.text(((Ws - cw) / 2, 420), clock, font=cf, fill=WHITE)

    # Subtle ringing glyph under the clock, two arcs either side of a bell-less dot.
    return img


def banner_box():
    bx, by = SIDE_PAD, BANNER_Y
    bw, bh = Ws - SIDE_PAD * 2, BANNER_H
    px, py, pw, ph = bx, by + bh + PILL_GAP, PILL_W, PILL_H
    return bx, by, bw, bh, px, py, pw, ph


def add_notification(src):
    """Composite the ring push + Stop ringing action pill onto the lock screen."""
    img = src.convert("RGBA")
    bx, by, bw, bh, px, py, pw, ph = banner_box()

    shadow = Image.new("RGBA", (Ws, Hs), (0, 0, 0, 0))
    ImageDraw.Draw(shadow).rounded_rectangle(
        [bx, by + 12, bx + bw, by + bh + 12], BANNER_R, fill=(0, 0, 0, 105))
    img = Image.alpha_composite(img, shadow.filter(ImageFilter.GaussianBlur(20)))

    region = img.crop((bx, by, bx + bw, by + bh)).filter(ImageFilter.GaussianBlur(28))
    veil = Image.new("RGBA", (bw, bh), (255, 255, 255, 234))
    card = Image.alpha_composite(region, veil)
    img.paste(card, (bx, by), rounded_mask((bw, bh), BANNER_R))

    d = ImageDraw.Draw(img)
    ic = 94
    icon = Image.open(ms.ICON).convert("RGBA").resize((ic, ic), Image.LANCZOS)
    img.paste(icon, (bx + 34, by + 34), rounded_mask((ic, ic), 22))

    tx = bx + 34 + ic + 26
    title = "\U0001F4E3 Where is this phone?"
    head, rest = title.split(" ", 1)
    ep = 40
    em = ms.emoji_image(head, ep)
    img.paste(em, (tx, by + 42), em)
    d.text((tx + ep + 12, by + 38), rest, font=ms.font(41, "Semibold"), fill=(0, 0, 0))
    d.text((tx, by + 112), "Dana is looking for it \u2022 Family",
           font=ms.font(38, "Regular"), fill=(110, 110, 115))
    nf = ms.font(33, "Regular")
    d.text((bx + bw - 34 - d.textlength("now", font=nf), by + 44), "now",
           font=nf, fill=(142, 142, 147))

    # Stop ringing action row, as an expanded notification shows it.
    pill_alpha = 255
    overlay = Image.new("RGBA", (Ws, Hs), (0, 0, 0, 0))
    od = ImageDraw.Draw(overlay)
    od.rounded_rectangle([px, py, px + pw, py + ph], ph // 2, fill=(255, 255, 255, 52),
                         outline=(255, 255, 255, 96), width=2)
    # stop square glyph (like the lock-screen stop control)
    sx, sy, ss = px + 38, py + (ph - 30) // 2, 30
    od.rounded_rectangle([sx, sy, sx + ss, sy + ss], 7, fill=(255, 255, 255, 225))
    sf = ms.font(35, "Semibold")
    od.text((sx + ss + 20, py + 17), "Stop ringing", font=sf, fill=(255, 255, 255, 240))
    img = Image.alpha_composite(img, overlay)
    return img.convert("RGB")


class RingScene:
    """Brand card over a lock screen; the ring push slides in, pulses, then the
    Stop ringing row is tapped and the notification clears."""

    def __init__(self):
        self.text_layer = mp.brand_text_layer_custom(
            "FIND MY PHONE", ["Lost phone?", "Make it ring."]
        )
        g = mp.brand_geometry(self.text_layer[1])
        self.x0, self.y0 = g["x0"], g["y0"]
        self.inner_w, self.radius, self.bezel = g["inner_w"], g["radius"], g["bezel"]

        under_src = lock_base()
        with_src = add_notification(under_src)
        self.under = mp.brand_frame("ring", under_src, self.text_layer)
        self.with_frame = mp.brand_frame("ring", with_src, self.text_layer)

        # Slide sprite = what the notification + pill add over the bare lock screen.
        sprite, pos = mp.diff_sprite(self.under, self.with_frame, threshold=2, feather=1.2, pad=24)
        # Complete the mask with the banner + pill boxes, same reasoning as NoteScene.
        bx, by, bw, bh, px, py, pw, ph = banner_box()
        k = self.inner_w / Ws
        # sprite is in output coordinates; build the completion in output space.
        sx0, sy0 = pos
        sw, sh = sprite.size
        K = 4
        cm = Image.new("L", (sw * K, sh * K), 0)
        cd = ImageDraw.Draw(cm)
        cd.rounded_rectangle(
            [(self.x0 + bx * k - sx0) * K, (self.y0 + by * k - sy0) * K,
             (self.x0 + (bx + bw) * k - sx0) * K, (self.y0 + (by + bh) * k - sy0) * K],
            int(round(BANNER_R * k * K)), fill=255)
        cd.rounded_rectangle(
            [(self.x0 + px * k - sx0) * K, (self.y0 + py * k - sy0) * K,
             (self.x0 + (px + pw) * k - sx0) * K, (self.y0 + (py + ph) * k - sy0) * K],
            int(round(ph * 0.5 * k * K)), fill=255)
        cm = cm.resize((sw, sh), Image.LANCZOS)
        sprite.putalpha(ImageChops.lighter(cm, sprite.getchannel("A")))
        self.sprite, self.pos = sprite, pos

        self.screen_mask = Image.new("L", (W, H), 0)
        screen_h = H - self.y0
        self.screen_mask.paste(rounded_mask((self.inner_w, screen_h), max(1, self.radius - self.bezel)),
                               (self.x0, self.y0))

        # Output-space banner box for the pulse outline and tap highlight.
        self.k = k
        self.bx, self.by = self.x0 + bx * k, self.y0 + by * k
        self.bw, self.bh = bw * k, bh * k
        self.br = BANNER_R * k
        self.px, self.py = self.x0 + px * k, self.y0 + py * k
        self.pw, self.ph = pw * k, ph * k
        # The pulse wraps the banner and the Stop ringing row together, so its
        # expanding outline never cuts across the action pill.
        self.pulse_bottom = self.py + self.ph

    def _layer_at(self, dy):
        layer = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        layer.paste(self.sprite, (self.pos[0], self.pos[1] + dy))
        layer.putalpha(ImageChops.multiply(layer.getchannel("A"), self.screen_mask))
        return layer

    def _pulses(self, frame, t):
        if t < SLIDE_START + SLIDE_DUR or t > TAP_START:
            return frame
        layer = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        d = ImageDraw.Draw(layer)
        period = 0.9
        elapsed = t - (SLIDE_START + SLIDE_DUR)
        for i in range(2):
            p = ((elapsed + i * period / 2) % period) / period
            grow = 5 + 34 * mp.ease_out_cubic(p)
            alpha = int(150 * (1 - p) ** 1.7)
            if alpha <= 0:
                continue
            d.rounded_rectangle(
                [self.bx - grow, self.by - grow, self.bx + self.bw + grow, self.pulse_bottom + grow],
                self.br + grow, outline=(200, 248, 242, alpha), width=3)
        return Image.alpha_composite(frame.convert("RGBA"), layer).convert("RGB")

    def _tap(self, frame, t):
        if not (TAP_START <= t <= SLIDE_OUT_START + 0.08):
            return frame
        p = mp.clamp01((t - TAP_START) / TAP_DUR)
        alpha = int(110 * (1.0 - abs(p - 0.25) * 1.2)) if p < 0.8 else int(40 * (1 - p))
        if alpha <= 0:
            return frame
        layer = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        ImageDraw.Draw(layer).rounded_rectangle(
            [self.px, self.py, self.px + self.pw, self.py + self.ph],
            self.ph / 2, fill=(255, 255, 255, alpha))
        return Image.alpha_composite(frame.convert("RGBA"), layer).convert("RGB")

    def render(self, t):
        if t < SLIDE_START:
            return self.under
        if t < SLIDE_START + SLIDE_DUR:
            p = mp.ease_out_cubic((t - SLIDE_START) / SLIDE_DUR)
            travel = self.pos[1] + self.sprite.height + 40
            dy = int(round(-travel * (1.0 - p)))
            frame = self.under.copy()
            layer = self._layer_at(dy)
            frame.paste(layer, (0, 0), layer)
            return frame
        if t < SLIDE_OUT_START:
            frame = self._tap(self._pulses(self.with_frame, t), t)
            return frame
        if t < SLIDE_OUT_START + SLIDE_OUT_DUR:
            p = mp.ease_in_out((t - SLIDE_OUT_START) / SLIDE_OUT_DUR)
            travel = self.pos[1] + self.sprite.height + 40
            dy = int(round(-travel * p))
            frame = self.under.copy()
            layer = self._layer_at(dy)
            frame.paste(layer, (0, 0), layer)
            return frame
        return self.under


def render_at(scenes, t):
    t = max(0.0, min(TOTAL - 1e-6, t))
    if t < RING_DUR:
        img = scenes["ring"].render(t)
        if t > RING_DUR - HALF_XF:
            nxt = scenes["end"].render(max(0.0, t - RING_DUR))
            img = Image.blend(img, nxt, mp.ease_in_out(mp.clamp01((t - (RING_DUR - HALF_XF)) / HALF_XF)))
        return img
    local = t - RING_DUR
    img = scenes["end"].render(local)
    if local < HALF_XF:
        prev = scenes["ring"].render(t)
        img = Image.blend(prev, img, mp.ease_in_out(mp.clamp01(local / HALF_XF)))
    return img


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", default=str(ROOT / "videos" / "ring.mp4"))
    ap.add_argument("--stills", default=None)
    args = ap.parse_args()

    t0 = time.time()
    scenes = {"ring": RingScene(), "end": mp.EndScene()}
    print(f"scenes ready in {time.time() - t0:.1f}s", flush=True)

    if args.stills:
        STILLS.mkdir(parents=True, exist_ok=True)
        for raw in args.stills.split(","):
            t = float(raw)
            p = STILLS / f"ring-{t:05.2f}.png"
            render_at(scenes, t).save(p, "PNG")
            print(p)
        return 0

    frame_count = int(round(TOTAL * FPS))
    cmd = [
        FFMPEG, "-y", "-loglevel", "error",
        "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{W}x{H}", "-r", str(FPS), "-i", "-",
        "-vf", f"scale=720:1560:flags=lanczos:out_color_matrix=bt709,format=yuv420p",
        "-c:v", "libx264", "-preset", "veryslow", "-crf", "30",
        "-profile:v", "high", "-g", "60", "-bf", "2",
        "-color_primaries", "bt709", "-color_trc", "bt709", "-colorspace", "bt709",
        "-color_range", "tv", "-movflags", "+faststart", args.out,
    ]
    proc = subprocess.Popen(cmd, stdin=subprocess.PIPE)
    t0 = time.time()
    for n in range(frame_count):
        frame = render_at(scenes, n / FPS)
        proc.stdin.write(frame.tobytes())
        if (n + 1) % 60 == 0:
            print(f"  frame {n + 1}/{frame_count}  ({time.time() - t0:.1f}s)", flush=True)
    proc.stdin.close()
    rc = proc.wait()
    if rc != 0:
        raise SystemExit(f"ffmpeg exited {rc}")
    print(f"wrote {args.out}  ({frame_count} frames, {TOTAL:.1f}s) in {time.time() - t0:.1f}s")
    return 0


if __name__ == "__main__":
    sys.exit(main())
