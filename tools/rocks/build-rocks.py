"""Reconstruct four illustrative Africa rock crowns from web LiDAR and aerial trace.
Run 'node extract-rocks.cjs /path/to/zoo-v2' then 'python build-rocks.py'.
Requires Playwright with Chrome, numpy, scipy and opencv-python.
Output is a new file in the current working directory.
"""

import numpy as np
import cv2
from pathlib import Path
import struct

from scipy.ndimage import (
    binary_fill_holes,
    label,
    distance_transform_edt,
    gaussian_filter,
)
from scipy.spatial import cKDTree


def read_scan():
    data = Path("rock-vertices.bin").read_bytes()
    pos = 0
    meshes = {}
    while pos < len(data):
        n, length = struct.unpack_from("<II", data, pos)
        pos += 8
        xyz, rgb = np.frombuffer(data, "<f4", length * 2, pos).reshape(2, -1, 3)
        meshes[n] = xyz, rgb
        pos += 8 * length
    return meshes


d = read_scan()
out = []
for n, h in [(1, 7), (2, 6), (4, 3.6), (3, 4)]:
    v, col = d[n]
    keep = v[:, 1] > h
    p = v[keep, ::2]
    y = v[keep, 1]
    c = col[keep]
    print(n, len(p), np.mean(c, 0), np.percentile(y, [10, 50, 95]))
    unit = 0.12
    base = p.min(0) - 2
    ij = np.round((p - base) / unit).astype(int)
    H = np.zeros(ij.max(0) + 26, np.float32)
    np.maximum.at(H, tuple(ij.T), y)

    def disk(r):
        a = np.arange(-r, r + 1)
        return ((a[:, None] ** 2 + a**2) <= r * r).astype("uint8")

    m = cv2.dilate((H > 0).astype("uint8"), disk(2))
    m = cv2.morphologyEx(m, cv2.MORPH_CLOSE, disk(2))
    holes, ct = label(binary_fill_holes(m) & ~m.astype(bool))
    for k in range(1, ct + 1):
        mask = holes == k
        if mask.sum() < 25:
            continue
        print(
            "   ",
            k,
            round(mask.sum() * unit**2, 2),
            ((np.argwhere(mask).mean(0) * unit) + base).round(1),
        )

    # use enclosed holes plus overlap with the original scans
    inside = np.isin(holes, np.flatnonzero(np.bincount(holes.ravel())[1:] > 25) + 1)
    inside = cv2.morphologyEx(inside.astype("uint8"), cv2.MORPH_CLOSE, disk(6)).astype(
        bool
    )
    if n == 3:
        # Plan silhouette traced over registered aerial image (x, z).
        poly = np.array(
            [
                [208.4, 94],
                [208.6, 99.6],
                [203.8, 99.6],
                [202.8, 98.3],
                [199.1, 98.2],
                [197.8, 96.4],
                [197.2, 99.3],
                [193, 101.5],
                [189.4, 102.9],
                [188.1, 101.3],
                [189.4, 97],
                [191.5, 93.7],
                [194.3, 90.8],
                [196.8, 91.3],
                [197.3, 96.4],
                [198.5, 95.8],
                [203.7, 95.7],
                [205.1, 94.3],
            ]
        )
        inside = cv2.fillPoly(
            np.zeros_like(H, dtype="uint8"),
            [np.rint((poly - base) / unit).astype("int32")[:, ::-1].copy()],
            1,
        ).astype(bool)
        inside = cv2.erode(inside.astype("uint8"), disk(4)).astype(bool)
    edge = distance_transform_edt(~inside)
    fill = edge <= 6
    ix = np.argwhere(fill)
    q = ix * unit + base
    rng = np.random.default_rng(100 + n)
    q += rng.uniform(-0.027, 0.027, q.shape)
    # Blend nearby upper rim points using inverse distance weighting.
    high = cv2.dilate(H, disk(5))
    sel = y > high[tuple(ij.T)] - 0.32
    dist, I = cKDTree(p[sel]).query(q, 64)
    w = 1 / (dist + 0.21) ** 4
    w /= w.sum(1, keepdims=True)
    z = (w * y[sel][I]).sum(1)
    colors = np.einsum("ij,ijk->ik", w, c[sel][I])
    colors = 0.5 * colors + 0.5 * np.median(c[sel], axis=0)
    if n != 1:
        colors = 0.38 * colors + 0.62 * np.array([0.385, 0.194, 0.135])
    # Cosmetic seeded Voronoi creases and sandstone texture.
    S = np.argwhere(np.ones_like(fill)[::13, ::12]) * [13, 12] * unit + base
    S += rng.uniform(-0.58, 0.58, S.shape)
    rr, J = cKDTree(S).query(q, 2)
    block = J[:, 0]
    cracks = np.exp(-(rr[:, 1] - rr[:, 0]) * 9)
    grain = gaussian_filter(rng.standard_normal(fill.shape), 1)[fill]
    relief = 0.09 * grain - 0.11 * cracks + rng.uniform(-0.07, 0.11, len(S))[block]
    colors *= np.clip(1 + relief - 0.24 * cracks + 0.09 * grain, 0.58, 1.15)[:, None]
    rise = distance_transform_edt(inside)[fill] * unit
    z += relief + np.minimum(0.29, 0.18 * rise) - 0.75 * (edge[fill] / 6) ** 2
    if n == 3:
        pad = np.zeros_like(H)
        pad[fill] = z - relief
        z = (
            gaussian_filter(pad, 4)[fill] / gaussian_filter(fill.astype(float), 4)[fill]
            + relief * 1.25
        )
        z -= np.clip((0.33 - dist[:, 0]) * 1.55, 0, 0.45)
    vtx = np.column_stack([q[:, 0], z, q[:, 1]])
    ids = np.full_like(H, -1, dtype="int32")
    ids[fill] = np.arange(len(q))
    a, b, e, f = [
        u.ravel() for u in [ids[:-1, :-1], ids[1:, :-1], ids[:-1, 1:], ids[1:, 1:]]
    ]
    tri = np.vstack([np.stack([a, e, b], 1), np.stack([b, e, f], 1)])
    tri = tri[tri.min(1) >= 0]
    if n == 3:
        # The R003 rear face was not scanned. Approximate its back down to nominal grade.
        edges = np.vstack([tri[:, [0, 1]], tri[:, [1, 2]], tri[:, [2, 0]]])
        _, ids, ct = np.unique(
            np.sort(edges, axis=1), return_counts=True, return_index=True, axis=0
        )
        rim = edges[ids[ct == 1]]

        depth = distance_transform_edt(fill) * unit
        grad = np.stack(np.gradient(gaussian_filter(depth, 4), unit), axis=-1)[fill]
        rid, J = np.unique(rim, return_inverse=True)
        J = J.reshape(-1, 2)
        pts = vtx[rid].copy()
        origin = pts.copy()
        prev = rim
        for j in range(1, 14):
            size = len(vtx)
            curr = size + J
            wall = np.vstack(
                [
                    np.column_stack([prev[:, 1], prev[:, 0], curr[:, 0]]),
                    np.column_stack([curr[:, 0], curr[:, 1], prev[:, 1]]),
                ]
            )

            tri = np.vstack([tri, wall])
            prev = curr
            for iteration in range(3):
                pts[J[:, 0]] = (
                    0.5 * pts[J[:, 0]]
                    + 0.25 * pts[J[:, 1]]
                    + 0.25 * pts[J[np.argsort(J[:, 1])[J[:, 0]], 0]]
                )
            pts[:, 1] = origin[:, 1] * (1 - j / 13) + 0.04
            wave = np.sin(pts[:, 0] * 2 + pts[:, 2] * 2 + pts[:, 1] * 1.2)
            pts[:, 2] += 0.075 * wave
            pts[:, 0] += 0.064 * np.cos(
                pts[:, 0] * 2 + pts[:, 2] * 1.9 + pts[:, 1] * 0.7
            )
            inset = np.clip(1 - dist[rid, 0], 0, 1) * 1.5 * np.clip(j * 0.58, 0, 1)
            wave2 = np.sin(pts[:, 2] * 2.9 + pts[:, 0] * 2.2 + 0.8 * np.sin(pts[:, 1]))
            temp = pts.copy()
            temp[:, ::2] += grad[rid] * (inset + 0.33 * wave2)[:, None]
            vtx = np.vstack([vtx, temp])
            colors = np.vstack(
                [
                    colors,
                    colors[rid]
                    * (0.93 - 0.018 * j + 0.08 * wave - 0.13 * wave2 - 0.18 * wave2**6)[
                        :, None
                    ],
                ]
            )
    print("cap", n, len(q), z.min(), z.max(), colors.mean(0))
    out.append((n, vtx, colors, tri))
with open("africa-rocks.bin", "wb") as fp:
    for n, v, c, t in out:
        fp.write(np.array([n, len(v), t.size], "<u4").tobytes())
        fp.write(np.round(v * 100).astype("<u2").tobytes())
        fp.write(np.round(np.clip(c, 0, 1) * 65535).astype("<u2").tobytes())
        fp.write(t.astype("<u2").tobytes())
