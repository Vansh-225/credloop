"""Render the GitHub social preview card for CredLoop.

Builds a self-contained HTML card (real CredLoop wordmark pulled from the app's
own header SVG, gold tile icon, dashboard shot) and screenshots it with headless
Edge at 1280x640. Deterministic and local - no network, no API key.

    python scripts/social-preview.py
    -> assets/social-preview.png   (1280x640)
"""

import base64
import pathlib
import subprocess
import sys
import tempfile

ROOT = pathlib.Path(__file__).resolve().parent.parent
ICON = ROOT / "src" / "composer" / "icon.png"
# Prefer the dedicated card capture (consumer app pinned in "Send to"); fall back to
# the README shot, whose bottom caption strip is trimmed below.
CARD_SHOT = ROOT / "assets" / "social-preview-shot.png"
DASH = ROOT / "assets" / "credloop" / "dashboard.png"
OUT = ROOT / "assets" / "social-preview.png"
SHOT_WIDTH = 600

EDGE = [
    r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe",
    r"C:\Program Files\Microsoft\Edge\Application\msedge.exe",
]

CARD = """<!doctype html>
<html><head><meta charset="utf-8">
<style>
  * { margin:0; padding:0; box-sizing:border-box; }
  body {
    width:1280px; height:640px; overflow:hidden; position:relative;
    background:
      radial-gradient(760px 520px at 12% 8%, rgba(226,146,110,.16), transparent 62%),
      radial-gradient(700px 480px at 96% 92%, rgba(60,110,220,.14), transparent 60%),
      linear-gradient(180deg,#0a0f1c 0%,#040917 100%);
    font-family:'Segoe UI',system-ui,sans-serif;
  }
  .frame { position:absolute; inset:0; border:2px solid #1c2436; }

  .left { position:absolute; left:84px; top:0; height:640px; width:520px; display:flex;
          flex-direction:column; justify-content:center; }

  .lockup { display:flex; align-items:center; gap:10px; }
  .tile { width:52px; height:52px; flex:none; }
  .tile img { width:100%; display:block; }
  .word { height:44px; width:auto; margin-left:-6px; }
  .dot { fill:#ecc455; }
  .hook { margin-top:34px; font-size:41px; line-height:1.22; font-weight:600; color:#f3f6fc;
          letter-spacing:-.5px; }
  .hook em { font-style:normal; color:#f0c24b; }
  .rule { width:104px; height:4px; background:#d4af37; border-radius:2px; margin-top:26px; }
  .sub { margin-top:22px; font-size:23px; line-height:1.45; color:#94a3b8; }

  /* height is computed per capture so the frame aspect matches the image */
  .shot { position:absolute; right:62px; top:50%; transform:translateY(-50%);
          width:600px; height:__SHOT_H__px; border-radius:16px; overflow:hidden;
          border:1px solid #2c364e; box-shadow:0 30px 70px rgba(0,0,0,.7); }
  .shot img { width:100%; display:block; }
</style></head>
<body>
<div class="frame"></div>

<div class="left">
  <div class="lockup">
    <div class="tile"><img src="__ICON__" alt=""></div>
    <svg class="word" viewBox="-0.5 0 962.5 100" xmlns="http://www.w3.org/2000/svg" fill="#d1a184">
      __GLYPHS__
    </svg>
  </div>

  <div class="hook">Let agents use your APIs.<br><em>Keep keys out of<br>config files.</em></div>
  <div class="rule"></div>
  <div class="sub">An encrypted local vault and proxy for AI apps on Windows.</div>
</div>

<div class="shot"><img src="__SHOT__" alt=""></div>
</body></html>
"""


def find_edge():
    for path in EDGE:
        if pathlib.Path(path).exists():
            return path
    sys.exit("Edge not found - install Microsoft Edge or edit EDGE in this script")


def shot_size(path):
    """PNG width/height straight from the IHDR chunk - no imaging library needed."""
    blob = path.read_bytes()
    if blob[:8] != b"\x89PNG\r\n\x1a\n":
        sys.exit(f"not a PNG: {path}")
    width = int.from_bytes(blob[16:20], "big")
    height = int.from_bytes(blob[20:24], "big")
    return width, height


def main():
    shot_path = CARD_SHOT if CARD_SHOT.exists() else DASH
    for src in (ICON, shot_path):
        if not src.exists():
            sys.exit(f"missing source image: {src}")

    width, height = shot_size(shot_path)
    # dashboard.png carries a caption strip at the bottom; the card capture does not.
    visible = height - 38 if shot_path == DASH else height
    frame_h = round(SHOT_WIDTH * visible / width)

    icon = base64.b64encode(ICON.read_bytes()).decode()
    shot = base64.b64encode(shot_path.read_bytes()).decode()
    source = (ROOT / "src/composer/index.html").read_text(encoding="utf8")
    glyphs = source.split('<svg class="brand-glyphs"', 1)[1].split('>', 1)[1].split('</g>', 1)[0] + '</g>'
    html = CARD.replace("__GLYPHS__", glyphs).replace("__ICON__", "data:image/png;base64," + icon) \
               .replace("__SHOT__", "data:image/png;base64," + shot) \
               .replace("__SHOT_H__", str(frame_h))

    with tempfile.TemporaryDirectory() as tmp:
        page = pathlib.Path(tmp) / "card.html"
        page.write_text(html, encoding="utf-8")
        out = OUT
        subprocess.run([
            find_edge(), f"--user-data-dir={tmp}/profile", "--headless=new", "--disable-gpu", "--hide-scrollbars",
            "--force-device-scale-factor=1", "--window-size=1280,640",
            f"--screenshot={out}", page.as_uri(),
        ], check=True, timeout=180)

    print(f"wrote {OUT.relative_to(ROOT)}  {OUT.stat().st_size // 1024} KB  1280x640")


if __name__ == "__main__":
    main()
