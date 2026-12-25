"""
Generates optimized, seamless looping Midnight Stadium hero videos
(stadium-hero.mp4 & stadium-hero.webm) from a verified night cricket stadium photograph.
"""
import math
import os
import subprocess
from PIL import Image, ImageEnhance, ImageDraw

OUT_DIR = os.path.join(os.path.dirname(__file__), "..", "client", "public", "assets")
SRC_IMG = "/tmp/barsapara.jpg"
W, H = 1280, 720
FPS = 24
DURATION = 6
TOTAL_FRAMES = FPS * DURATION


def main():
    os.makedirs(OUT_DIR, exist_ok=True)
    base = Image.open(SRC_IMG).convert("RGBA")
    # Oversize slightly so we can perform subtle seamless push-pull motion
    oversize_w, oversize_h = int(W * 1.06), int(H * 1.06)
    base = base.resize((oversize_w, oversize_h), Image.Resampling.LANCZOS)
    base = ImageEnhance.Color(base).enhance(0.85)
    base = ImageEnhance.Contrast(base).enhance(1.12)
    base = ImageEnhance.Brightness(base).enhance(0.68)

    # Midnight navy color grade overlay (#080F1C)
    tint = Image.new("RGBA", (W, H), (8, 15, 28, 105))

    # Particle seeds for drifting floodlight embers
    motes = [
        ((i * 197) % W, (i * 89) % H, 1.4 + (i % 3) * 0.7, (i % 7) + 1)
        for i in range(28)
    ]

    mp4_path = os.path.join(OUT_DIR, "stadium-hero.mp4")
    webm_path = os.path.join(OUT_DIR, "stadium-hero.webm")
    raw_mp4 = "/tmp/stadium-hero-raw.mp4"

    cmd = [
        "ffmpeg", "-y",
        "-f", "rawvideo",
        "-vcodec", "rawvideo",
        "-s", f"{W}x{H}",
        "-pix_fmt", "rgb24",
        "-r", str(FPS),
        "-i", "-",
        "-c:v", "libx264",
        "-preset", "slow",
        "-crf", "26",
        "-pix_fmt", "yuv420p",
        "-movflags", "+faststart",
        mp4_path,
    ]
    proc = subprocess.Popen(cmd, stdin=subprocess.PIPE, stderr=subprocess.DEVNULL)

    for f in range(TOTAL_FRAMES):
        phase = (f / TOTAL_FRAMES) * 2.0 * math.pi
        # Seamless sinusoidal crop offset
        dx = int((math.sin(phase) * 0.5 + 0.5) * (oversize_w - W))
        dy = int((math.cos(phase) * 0.5 + 0.5) * (oversize_h - H))
        frame = base.crop((dx, dy, dx + W, dy + H)).copy()
        frame = Image.alpha_composite(frame, tint)

        # Subtle pulsing floodlight glow at upper stadium towers
        overlay = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        draw = ImageDraw.Draw(overlay)
        pulse = 0.5 + 0.5 * math.sin(phase)
        glow_alpha = int(22 + 16 * pulse)
        draw.ellipse((W * 0.12 - 220, -120, W * 0.12 + 220, 260), fill=(77, 214, 200, glow_alpha))
        draw.ellipse((W * 0.88 - 220, -120, W * 0.88 + 220, 260), fill=(184, 243, 107, glow_alpha))

        for mx, my, r, speed in motes:
            y = (my - (f / TOTAL_FRAMES) * H * 0.35 * (speed / 4.0)) % H
            x = (mx + math.sin(phase + mx * 0.02) * 14) % W
            alpha = int(45 + 35 * math.sin(phase + my))
            color = (184, 243, 107, max(15, alpha)) if speed % 2 == 0 else (230, 189, 112, max(15, alpha))
            draw.ellipse((x - r, y - r, x + r, y + r), fill=color)

        frame = Image.alpha_composite(frame, overlay).convert("RGB")
        proc.stdin.write(frame.tobytes())

    proc.stdin.close()
    proc.wait()

    # Create optimized WebM (VP9) from the MP4
    subprocess.run(
        [
            "ffmpeg", "-y", "-i", mp4_path,
            "-c:v", "libvpx-vp9", "-crf", "36", "-b:v", "0",
            "-row-mt", "1", "-an", webm_path,
        ],
        stderr=subprocess.DEVNULL,
        check=True,
    )
    print("MP4:", os.path.getsize(mp4_path), "bytes | WebM:", os.path.getsize(webm_path), "bytes")


if __name__ == "__main__":
    main()

