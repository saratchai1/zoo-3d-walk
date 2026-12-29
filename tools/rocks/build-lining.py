"""Build optional rock lining from the same rock-vertices.bin as build-rocks.py.
Additional dependencies scikit-image and fast-simplification. Units in metres.
"""
from pathlib import Path
import struct
import numpy as np
from scipy.spatial import cKDTree
from scipy.ndimage import distance_transform_edt, gaussian_filter
from skimage.measure import marching_cubes
from fast_simplification import simplify


def scans():
    data = Path("rock-vertices.bin").read_bytes()
    pos = 0
    while pos < len(data):
        n, length, count = struct.unpack_from("<III", data, pos)
        pos += 12
        xyz, rgb = np.frombuffer(data, "<f4", length*2, pos).reshape(2,-1,3)
        pos += length*8
        yield n, xyz, rgb, np.frombuffer(data, "<u4", count, pos).reshape(-1,3)
        pos += count*4


def lining(n, v, c, t):
    # Use all three dimensions. Short-range closing retains through passages.
    edges = np.vstack([t[:,[0,1]],t[:,[1,2]],t[:,[2,0]]])
    edges, count = np.unique(np.sort(edges,axis=1),axis=0,return_counts=True)
    border = edges[count==1]
    if not len(border) or len(t)<8:
        return
    pitch = .105 if len(v)>1800 else .075
    r = .49 if n in (1,2,3,4,5,6,7,10,22,31) else .29
    if n in (1,2,3,4):
        r = .92 if n in (2,4) else .7
    base = v.min(0)-r-.5
    if n == 4:
        base[1] -= 1
    # Oversample the triangle interiors before distance transforms.
    samples = np.vstack([v, v[edges].mean(1), v[t].mean(1)])
    if n == 4:
        # Carry only the west pier down to the bank. Do not bridge the throat.
        pier = samples[(samples[:,0]<144) & (samples[:,1]>1.4) & (samples[:,1]<1.85)]
        y = np.arange(-.92,1.58,pitch)
        foot = np.repeat(pier[::3],len(y),axis=0)
        foot[:,1] = np.tile(y,len(pier[::3]))
        samples = np.vstack([samples,foot])
    ij = np.rint((samples-base)/pitch).astype(int)
    mask = np.zeros(ij.max(0)+int((r+.5)/pitch),bool)
    mask[tuple(ij.T)] = True
    grown = distance_transform_edt(~mask) <= r/pitch
    field = gaussian_filter(distance_transform_edt(grown).astype('f'),.95)
    iso = (r-(.086 if n in (1,2,4,6) else .036))/pitch
    if field.max()<=iso:
        return
    points, faces, _, _ = marching_cubes(field,iso,gradient_direction="ascent")
    points = points*pitch+base
    # Only retain a narrow margin beside actual open scan edges.
    rim = np.vstack([v[np.unique(border)],v[border].mean(1)])
    dist = cKDTree(rim).query(points)[0]
    faces = faces[dist[faces].min(1)<max(.46,r+.06)]
    if not len(faces):
        return
    keep, ids = np.unique(faces,return_inverse=True)
    points, faces = simplify(points[keep].astype(float),ids.reshape(-1,3).astype('i'),
                             target_reduction=.79,agg=5)
    # Keep the soffit above the surveyed pedestrian clearance at R004.
    if n==4:
        throat = (points[:,0]>144.5)&(points[:,0]<146.48)
        points[throat,1] = np.maximum(points[throat,1],3.01)
    tree = cKDTree(v)
    dd,ii = tree.query(points,6)
    weights = 1/(dd+.05)**2
    weights /= weights.sum(1,keepdims=True)
    color = np.einsum("ij,ijk->ik",weights,c[ii])
    assert len(points)<65536
    return points, color, faces


def footings():
    # Continue only the already reconstructed back walls down below local grade.
    raw = Path("africa-rocks.bin").read_bytes()
    pos = 0
    while pos < len(raw):
        n, length, count = struct.unpack_from("<III",raw,pos)
        pos += 12
        xyz = np.frombuffer(raw,"<i2",length*3,pos).reshape(-1,3)*.01
        rgb = np.frombuffer(raw,"<u2",length*3,pos+6*length).reshape(-1,3)/65535
        pos += 12*length
        faces = np.frombuffer(raw,"<u2",count,pos).reshape(-1,3)
        pos += 2*count
        if n not in (3,5,7,10,22):
            continue
        grade = .04 if n==3 else .53
        # Last wall ring and any coincident edge pairs in it.
        edges = np.vstack([faces[:,[0,1]],faces[:,[1,2]],faces[:,[2,0]]])
        edges = edges[(np.abs(xyz[edges,1]-grade)<.006).all(1)]
        ids,p = np.unique(edges,return_inverse=True)
        p = p.reshape(-1,2)
        pts = xyz[ids].copy()
        pts[:,1] = -1.35
        a,b = p.T
        k = len(ids)
        tri = np.vstack([np.stack([b,a,a+k],1),np.stack([a+k,b+k,b],1)])
        yield n,np.vstack([xyz[ids],pts]),np.vstack([rgb[ids],rgb[ids]*.64]),tri


if __name__ == "__main__":
    total = pieces = triangles = 0
    with open("africa-lining.bin","wb") as out:
        for n,v,c,t in scans():
            total += 1
            patch = lining(n,v,c,t)
            if patch is None:
                continue
            points,color,faces = patch
            pieces += 1
            triangles += len(faces)
            out.write(struct.pack("<III",n,len(points),faces.size))
            out.write(np.rint(points*100).astype("<i2").tobytes())
            out.write(np.rint(np.clip(color,0,1)*65535).astype("<u2").tobytes())
            out.write(faces.astype("<u2").tobytes())
        for n,points,color,faces in footings():
            out.write(struct.pack("<III",n,len(points),faces.size))
            out.write(np.rint(points*100).astype("<i2").tobytes())
            out.write(np.rint(color*65535).astype("<u2").tobytes())
            out.write(faces.astype("<u2").tobytes())
    print(total, pieces, triangles, Path(out.name).stat().st_size)
