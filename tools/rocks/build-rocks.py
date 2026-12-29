"""Reconstruct illustrative Africa rock crowns from web LiDAR and aerial trace.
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
        n, length, count = struct.unpack_from("<III", data, pos)
        pos += 12
        xyz, rgb = np.frombuffer(data, "<f4", length * 2, pos).reshape(2, -1, 3)
        pos += 8 * length
        meshes[n] = xyz, rgb, np.frombuffer(data, "<u4", count, pos).reshape(-1, 3)
        pos += 4 * count
    return meshes


d = read_scan()
# Incomplete backs near the water. Local x,z from the December aerial
# registration, constrained at the scanned wall. Keep the channel open.
outlines = {
    5: [(178.8,119.8),(179.1,123.9),(181.1,130.5),(180.2,130.8),
        (177.8,125.7),(162.9,125.1),(157.6,134.5),(157.1,134.1),
        (162.3,124),(162.4,120.6),(170.7,120),(176,119.7)],
    7: [(197.6,109.5),(198,115.45),(200.9,115.4),(201.3,110.2),(199,109.3)],
    10: [(198.1,115.1),(200.6,115.1),(200.4,121.8),(199.4,125.5),
         (197.7,126.7),(195,126.5),(194.6,124.6),(196.8,122.9),(198,122.3)],
    22: [(142.2,126.6),(145.4,126.4),(146,128),(145,129.6),
         (144.5,130.7),(141.6,130.6),(141.6,129.5)],
}
out = []
for n, h in [(1, 7), (2, 6), (4, 3.6), (3, 4), (5, 2.4), (7, 7), (10, 4), (22, 2.4)]:
    v, col, _ = d[n]
    if n == 22:
        v, col = [np.vstack([a,b]) for a,b in zip((v,col), d[31][:2])]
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
    if n in outlines:
        path = np.round((np.array(outlines[n])-base)/unit).astype("int32")
        assert path.min() >= 0 and (path.max(0)<H.shape).all()
        inside = cv2.fillPoly(np.zeros_like(H, "uint8"),[path[:,::-1].copy()],1).astype(bool)
        inside = cv2.erode(inside.astype("uint8"),disk(2)).astype(bool)
    edge = distance_transform_edt(~inside)
    if n in outlines:
        edge = edge * 2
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
    if n == 3 or n in outlines:
        pad = np.zeros_like(H)
        pad[fill] = z - relief
        z = (
            gaussian_filter(pad, 4)[fill] / gaussian_filter(fill.astype(float), 4)[fill]
            + relief * 1.25
        )
        if n in outlines:
            z += 0.25 * (edge[fill]/6)**2
        z -= np.clip((0.33 - dist[:, 0]) * 1.55, 0, 0.45)
    vtx = np.column_stack([q[:, 0], z, q[:, 1]])
    ids = np.full_like(H, -1, dtype="int32")
    ids[fill] = np.arange(len(q))
    a, b, e, f = [
        u.ravel() for u in [ids[:-1, :-1], ids[1:, :-1], ids[:-1, 1:], ids[1:, 1:]]
    ]
    tri = np.vstack([np.stack([a, e, b], 1), np.stack([b, e, f], 1)])
    tri = tri[tri.min(1) >= 0]
    if n == 3 or n in outlines:
        # The inferred rear face was not scanned. Approximate its back down to nominal grade.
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
            grade = 0.04 if n == 3 else 0.53
            pts[:, 1] = origin[:, 1] * (1 - j / 13) + grade*j/13
            wave = np.sin(pts[:, 0] * 2 + pts[:, 2] * 2 + pts[:, 1] * 1.2)
            pts[:, 2] += (0.025 if n in outlines else 0.075) * wave
            pts[:, 0] += (0.026 if n in outlines else 0.064) * np.cos(
                pts[:, 0] * 2 + pts[:, 2] * 1.9 + pts[:, 1] * 0.7
            )
            inset = np.clip(1 - dist[rid, 0], 0, 1) * 1.5 * np.clip(j * 0.58, 0, 1)
            wave2 = np.sin(pts[:, 2] * 2.9 + pts[:, 0] * 2.2 + 0.8 * np.sin(pts[:, 1]))
            if n in outlines:
                inset *= .21
                wave2 *= .43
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

# Rasterize the actual triangles (not just vertices) at 25 mm per cell.
# The building and the gazebo have open footprints, not missing stone.
def close_pinholes(n, scan, patch):
    v,c,t = scan
    base = v[:,::2].min(0) - 5
    shape = np.ceil((v[:,::2].max(0)-base+5)*40).astype(int)[::-1]
    mask = np.zeros(shape,np.uint8)
    for points,_,faces in [scan,patch]:
        xy = np.rint((points[:,::2]-base)*40).astype("int32")
        for tri in xy[faces]:
            cv2.fillConvexPoly(mask,tri,1)
    gaps,k = label(binary_fill_holes(mask) & (mask==0))
    sizes = np.bincount(gaps.ravel())
    valid = np.flatnonzero(sizes >= 4)
    valid = valid[valid != 0]
    for j in valid:
        if sizes[j] < 1600*10:
            continue
        center = np.argwhere(gaps==j).mean(0)[::-1]/40 + base
        assert (n==1 and np.linalg.norm(center-[153,79.5])<1) or (
            n==15 and np.linalg.norm(center-[143.7,112.9])<1)
        valid = valid[valid!=j]
    if not len(valid):
        return patch
    holes = np.isin(gaps,valid)
    # Two cells of overlap. Resample the upper envelope on both sides.
    fill = cv2.dilate(holes.astype("uint8"), disk(3)).astype(bool)
    q = np.argwhere(fill)[:,::-1] / 40 + base
    xyz = np.vstack([v,patch[0]])
    rgb = np.vstack([c,patch[1]])
    dist,idx = cKDTree(xyz[:,::2]).query(q,min(len(xyz),24))
    heights = xyz[idx,1]
    high = heights.max(1,keepdims=True)
    weights = (heights>high-0.45) / (dist+.06)**3
    weights /= weights.sum(1,keepdims=True)
    z = (weights*heights).sum(1)
    z += .025 - .065*(distance_transform_edt(~holes)[fill]/3)**2
    extra = np.column_stack([q[:,0],z,q[:,1]])
    colors = np.einsum("ij,ijk->ik",weights,rgb[idx])
    ids = np.full(shape,-1,"int32")
    ids[fill] = np.arange(len(q)) + len(patch[0])
    a,b,c,e = (u.ravel() for u in (ids[:-1,:-1],ids[1:,:-1],ids[:-1,1:],ids[1:,1:]))
    faces = np.vstack([np.stack([a,b,c],1),np.stack([b,e,c],1)])
    faces = faces[faces.min(1)>=0]
    print("seams",n,len(valid),round(holes.sum()/1600,4))
    return tuple(np.vstack(pair) for pair in zip(patch,(extra,colors,faces)))

caps = {n:(v,c,t) for n,v,c,t in out}
out = []
for n,scan in sorted(d.items()):
    empty = (np.empty((0,3)), np.empty((0,3)), np.empty((0,3),dtype=int))
    v,c,t = close_pinholes(n,scan,caps.get(n,empty))
    if len(t):
        assert len(v)<65536 and np.abs(v).max()<327
        out.append((n,v,c,t))
print("inspected", len(d), "patched",len(out))

with open("africa-rocks.bin", "wb") as fp:
    for n, v, c, t in out:
        fp.write(np.array([n, len(v), t.size], "<u4").tobytes())
        fp.write(np.round(v * 100).astype("<i2").tobytes())
        fp.write(np.round(np.clip(c, 0, 1) * 65535).astype("<u2").tobytes())
        fp.write(t.astype("<u2").tobytes())


# Independently test the centimetre-quantised output, including small seams
# introduced at the cap boundaries. Exclude only the two known courtyards.
def verify_projection():
    raw = Path("africa-rocks.bin").read_bytes()
    offset = 0
    patches = {}
    while offset < len(raw):
        n, length, count = struct.unpack_from("<III", raw, offset)
        offset += 12
        points = np.frombuffer(raw, "<i2", 3 * length, offset).reshape(-1,3)*.01
        offset += 12 * length
        faces = np.frombuffer(raw,"<u2",count,offset).reshape(-1,3)
        offset += 2 * count
        patches[n] = points, faces
    exclusions = {1: [153,79.5], 15: [143.7,112.9]}
    for n,(points,_,faces) in d.items():
        base = points[:,::2].min(0) - 5
        dims = np.ceil((points[:,::2].max(0)-base+5)*40).astype(int)[::-1]
        mask = np.zeros(dims,np.uint8)
        for xyz,indices in [(points,faces)] + ([patches[n]] if n in patches else []):
            xy = np.rint((xyz[:,::2]-base)*40).astype("int32")
            assert xy.min()>=0 and (xy.max(0)<dims[::-1]).all()
            for tri in xy[indices]:
                cv2.fillConvexPoly(mask,tri,1)
        gaps,_ = label(binary_fill_holes(mask) & (mask==0))
        for j in np.flatnonzero(np.bincount(gaps.ravel())[1:]>=4)+1:
            center = np.argwhere(gaps==j).mean(0)[::-1]/40 + base
            assert n in exclusions and np.linalg.norm(center-exclusions.pop(n))<1, (n,center)
    assert len(d)==192 and not exclusions
    print("All 192 projected meshes checked at 25 mm, two non-rock openings retained")


verify_projection()
