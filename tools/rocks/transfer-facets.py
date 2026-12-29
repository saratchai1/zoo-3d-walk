"""Transfer local LiDAR facets onto the closed mesh without modifying any faces.
Run beside rock-vertices.bin and africa-lining.bin after build-lining.py.
"""
from pathlib import Path
import numpy as np
from scipy.spatial import cKDTree
import struct


def unit(n):
    return n / np.maximum(1e-9, np.linalg.norm(n, axis=-1, keepdims=True))


def normals(p, t):
    a, b, c = p[t].transpose(1, 0, 2)
    f = np.cross(b-a, c-a)
    n = np.zeros_like(p)
    for index in t.T:
        np.add.at(n, index, f)
    return unit(n)


def parts(name, source):
    buf = Path(name).read_bytes()
    pos = 0
    while pos < len(buf):
        i, n, k = struct.unpack_from("<III", buf, pos)
        pos += 12
        if source:
            p = np.frombuffer(buf, "<f4", n, pos).reshape(-1, 3)
            pos += 8*n
        else:
            p = np.frombuffer(buf, "<i2", 3*n, pos).reshape(-1, 3)*.01
            pos += 12*n
        t = np.frombuffer(buf, "<u4" if source else "<u2", k, pos).reshape(-1, 3)
        pos += k*(4 if source else 2)
        yield i,p,t


source = {i:(p,t) for i,p,t in parts("rock-vertices.bin", True)}
seen = set()
with open("africa-facets.bin", "wb") as out:
    for i,p,t in parts("africa-lining.bin", False):
        n = normals(p,t)
        if i not in seen:
            seen.add(i)
            v,f = source[i]
            dist, ix = cKDTree(v).query(p, min(7,len(v)))
            surf = normals(v,f)[ix]
            dot = (surf*n[:,None]).sum(2)
            # Preserve creases by avoiding samples from the opposite face.
            weights = np.sign(dot)*np.abs(dot)**1.4/(dist+.036)**3
            target = unit(np.einsum("ijk,ij->ik", surf, weights))
            strength = .52*np.clip((.51-dist[:,0])/.31,0,1)
            n = unit(n+(target-n)*strength[:,None])
        # Quantisation can collapse a short edge. Use the nearest valid facet.
        missing = np.linalg.norm(n,axis=1)<.5
        if missing.any():
            n[missing] = n[~missing][cKDTree(p[~missing]).query(p[missing])[1]]
        assert np.isfinite(n).all()
        out.write(np.rint(n*127).astype("i1").tobytes())
print(len(seen), "rock surfaces")
