#!/usr/bin/env python3
"""
Generates a seamless 6-second looping stadium floodlight & gaming arena background video
at client/public/arena-bg.mp4 using numpy + ffmpeg.
"""

import math
import os
import subprocess
import numpy as np

W, H = 960, 540
FPS = 30
DURATION = 6
FRAMES = FPS * DURATION
OUT_PATH = os.path.join(os.path.dirname(__file__), "..", "client", "public", "arena-bg.mp4")


def main():
    os.makedirs(os.path.dirname(OUT_PATH), exist_ok=True)
    y_grid, x_grid = np.mgrid[0:H, 0:W].astype(np.float32)

    # Precompute static deep arena gradient + perspective stadium oval
    bg_r = np.full((H, W), 7.0, dtype=np.float32)
    bg_g = np.full((H, W), 10.0, dtype=np.float32)
    bg_b = np.full((H, W), 18.0, dtype=np.float32)

    # Stadium bowl horizon glow
    cx, cy = W * 0.5, H * 0.78
    bowl = np.exp(-(((x_grid - cx) / (W * 0.48)) ** 2 + ((y_grid - cy) / (H * 0.35)) ** 2))
    bg_r += bowl * 16.0
    bg_g += bowl * 24.0
    bg_b += bowl * 46.0

    # Stadium boundary ring
    ring_dist = np.sqrt(((x_grid - W * 0.5) / (W * 0.42)) ** 2 + ((y_grid - H * 0.86) / (H * 0.22)) ** 2)
    ring = np.exp(-((ring_dist - 1.0) / 0.03) ** 2)
    bg_r += ring * 25.0
    bg_g += ring * 70.0
    bg_b += ring * 95.0

    # Seamless rising sparks
    rng = np.random.default_rng(42)
    num_sparks = 55
    sx0 = rng.uniform(0.05 * W, 0.95 * W, num_sparks)
    sy0 = rng.uniform(0, H, num_sparks)
    speed = rng.integers(1, 3, num_sparks) * (H / FRAMES)
    radius = rng.uniform(1.5, 3.2, num_sparks)
    spark_colors = np.array(
        [[245, 158, 11], [34, 211, 238], [225, 29, 72]], dtype=np.float32
    )[rng.integers(0, 3, num_sparks)]

    cmd = [
        "ffmpeg",
        "-y",
        "-f", "rawvideo",
        "-vcodec", "rawvideo",
        "-pix_fmt", "rgb24",
        "-s", f"{W}x{H}",
        "-r", str(FPS),
        "-i", "-",
        "-an",
        "-c:v", "libx264",
        "-pix_fmt", "yuv420p",
        "-crf", "24",
        "-preset", "fast",
        "-movflags", "+faststart",
        OUT_PATH,
    ]

    proc = subprocess.Popen(cmd, stdin=subprocess.PIPE, stderr=subprocess.PIPE)

    # Light sources (top-left cyan/blue floodlight, top-right gold/amber floodlight)
    l1x, l1y = W * 0.14, -20.0
    l2x, l2y = W * 0.86, -20.0

    dx1 = x_grid - l1x
    dy1 = y_grid - l1y
    ang1 = np.arctan2(dy1, dx1)
    dist1 = np.sqrt(dx1 * dx1 + dy1 * dy1)

    dx2 = x_grid - l2x
    dy2 = y_grid - l2y
    ang2 = np.arctan2(dy2, dx2)
    dist2 = np.sqrt(dx2 * dx2 + dy2 * dy2)

    for f in range(FRAMES):
        phase = 2.0 * math.pi * (f / FRAMES)
        r = bg_r.copy()
        g = bg_g.copy()
        b = bg_b.copy()

        # Left floodlight sweep (Cyan/Electric Blue)
        target1 = 1.05 + 0.18 * math.sin(phase)
        beam1 = np.exp(-((ang1 - target1) / 0.16) ** 2) * np.exp(-dist1 / (H * 0.95))
        r += beam1 * 22.0
        g += beam1 * 95.0
        b += beam1 * 135.0

        # Right floodlight sweep (Championship Gold/Crimson)
        target2 = 2.09 - 0.18 * math.cos(phase)
        beam2 = np.exp(-((ang2 - target2) / 0.16) ** 2) * np.exp(-dist2 / (H * 0.95))
        r += beam2 * 125.0
        g += beam2 * 65.0
        b += beam2 * 20.0

        # Center subtle pulse
        pulse = 0.5 + 0.5 * math.sin(phase)
        r += bowl * pulse * 8.0
        b += bowl * pulse * 14.0

        # Rising stadium sparks
        for i in range(num_sparks):
            py = (sy0[i] - f * speed[i]) % H
            px = sx0[i] + 10.0 * math.sin(phase + i)
            y0 = max(0, int(py - 4))
            y1 = min(H, int(py + 5))
            x0 = max(0, int(px - 4))
            x1 = min(W, int(px + 5))
            if y1 > y0 and x1 > x0:
                sub_d2 = (x_grid[y0:y1, x0:x1] - px) ** 2 + (y_grid[y0:y1, x0:x1] - py) ** 2
                glow = np.exp(-sub_d2 / (radius[i] ** 2)) * 0.85
                r[y0:y1, x0:x1] += glow * spark_colors[i, 0]
                g[y0:y1, x0:x1] += glow * spark_colors[i, 1]
                b[y0:y1, x0:x1] += glow * spark_colors[i, 2]

        frame = np.stack([r, g, b], axis=-1).clip(0, 255).astype(np.uint8)
        proc.stdin.write(frame.tobytes())

    proc.stdin.close()
    stderr = proc.stderr.read().decode("utf-8", errors="replace")
    ret = proc.wait()
    if ret != 0:
        raise RuntimeError(f"ffmpeg failed: {stderr}")
    size_kb = os.path.getsize(OUT_PATH) / 1024
    print(f"Generated {OUT_PATH} ({size_kb:.1f} KB)")


if __name__ == "__main__":
    main()

