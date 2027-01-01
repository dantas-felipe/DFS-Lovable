#!/usr/bin/env python3
"""Converte modelos AC3D do FlightGear (FGData, GPL-2.0) em GLB. Uso: ac2glb.py entrada.ac pasta_das_texturas saida.glb
Mantém as coordenadas do AC3D (x = comprimento, y = altura, z = lateral), em metros."""
import io, json, struct, sys
import numpy as np
from PIL import Image

def parse(path):
    it = iter(open(path, encoding='latin-1').read().split('\n'))
    assert next(it).startswith('AC3D')
    mats, objs = [], []
    def obj(off):
        o = {'name': '', 'v': [], 's': [], 'crease': 61.0, 'tex': None}; loc = np.zeros(3); rot = np.eye(3); kids = 0
        for line in it:
            p = line.split()
            if not p: continue
            k = p[0]
            if k == 'name': o['name'] = line.split('"')[1]
            elif k == 'texture': o['tex'] = line.split('"')[1]
            elif k == 'crease': o['crease'] = float(p[1])
            elif k == 'loc': loc = np.array(p[1:4], float)
            elif k == 'rot': rot = np.array(p[1:10], float).reshape(3, 3)
            elif k == 'data':
                n = int(p[1]); got = 0
                while got < n: got += len(next(it)) + 1
            elif k == 'numvert': o['v'] = [next(it).split()[:3] for _ in range(int(p[1]))]
            elif k == 'numsurf':
                for _ in range(int(p[1])):
                    flags = int(next(it).split()[1], 16); mat = 0; q = next(it).split()
                    if q[0] == 'mat': mat = int(q[1]); q = next(it).split()
                    refs = [next(it).split() for _ in range(int(q[1]))]
                    o['s'].append((flags, mat, [(int(a), float(b), float(c)) for a, b, c in refs]))
            elif k == 'kids': kids = int(p[1]); break
        v = np.array(o['v'], float).reshape(-1, 3) @ rot + loc + off
        o['v'] = v
        if len(v) and o['s']: objs.append(o)
        for _ in range(kids):
            line = next(it)
            while not line.startswith('OBJECT'): line = next(it)
            obj(off + loc)
    for line in it:
        if line.startswith('MATERIAL'):
            p = line.split('"')[2].split(); mats.append({'rgb': [float(x) for x in p[1:4]], 'trans': float(p[-1])})
        elif line.startswith('OBJECT'): obj(np.zeros(3)); break
    return mats, objs

def build(o):   # triângulos com normais suavizadas até o ângulo "crease"
    tris, uvs, mats = [], [], []
    for flags, mat, r in o['s']:
        if flags & 0xF: continue
        for i in range(1, len(r) - 1):
            t = [r[0], r[i], r[i + 1]]; tris.append([x[0] for x in t]); uvs.append([(x[1], 1 - x[2]) for x in t]); mats.append(mat)
    tris = np.array(tris); v = o['v']
    fn = np.cross(v[tris[:, 1]] - v[tris[:, 0]], v[tris[:, 2]] - v[tris[:, 0]]); ln = np.linalg.norm(fn, axis=1, keepdims=True); unit = fn / np.maximum(ln, 1e-12)
    faces = {}
    for f, t in enumerate(tris):
        for i in t: faces.setdefault(tuple(np.round(v[i], 4)), []).append(f)
    cos = np.cos(np.radians(o['crease']))
    nr = np.zeros((len(tris), 3, 3))
    for f, t in enumerate(tris):
        for c, i in enumerate(t):
            near = [g for g in faces[tuple(np.round(v[i], 4))] if unit[g] @ unit[f] >= cos]
            n = fn[near].sum(0) if near else unit[f]; l = np.linalg.norm(n); nr[f, c] = n / l if l > 1e-12 else unit[f]
    return v[tris], nr, np.array(uvs), np.array(mats)

def main(src, png, out):
    mats, objs = parse(src)
    bin_, views, accs, meshes, nodes, used = bytearray(), [], [], [], [], {}
    def view(data, target=None):
        while len(bin_) % 4: bin_.append(0)
        d = {'buffer': 0, 'byteOffset': len(bin_), 'byteLength': len(data)}
        if target: d['target'] = target
        views.append(d); bin_.extend(data); return len(views) - 1
    def acc(a, typ, ct, target, minmax=False):
        d = {'bufferView': view(a.tobytes(), target), 'componentType': ct, 'count': len(a), 'type': typ}
        if minmax: d['min'], d['max'] = a.min(0).tolist(), a.max(0).tolist()
        accs.append(d); return len(accs) - 1
    for o in objs:
        pos, nr, uv, mt = build(o); prims = []
        for m in sorted(set(mt.tolist())):
            sel = mt == m
            key = np.concatenate([pos[sel].reshape(-1, 3), nr[sel].reshape(-1, 3), uv[sel].reshape(-1, 2)], 1).astype(np.float32)
            uniq, inv = np.unique(key, axis=0, return_inverse=True)
            used.setdefault((m, o['tex']), len(used))
            prims.append({'attributes': {'POSITION': acc(uniq[:, :3].copy(), 'VEC3', 5126, 34962, True), 'NORMAL': acc(uniq[:, 3:6].copy(), 'VEC3', 5126, 34962), 'TEXCOORD_0': acc(uniq[:, 6:].copy(), 'VEC2', 5126, 34962)},
                          'indices': acc(inv.astype(np.uint16 if len(uniq) < 65536 else np.uint32).ravel(), 'SCALAR', 5123 if len(uniq) < 65536 else 5125, 34963), 'material': used[(m, o['tex'])]})
        meshes.append({'primitives': prims}); nodes.append({'name': o['name'], 'mesh': len(meshes) - 1})
        print(o['name'], 'tri', len(pos), 'min', o['v'].min(0).round(2), 'max', o['v'].max(0).round(2))
    import os
    images, textures, idx, materials = [], [], {}, []
    for (m, tex), _ in sorted(used.items(), key=lambda x: x[1]):
        s = mats[m]; glass = s['trans'] > 0
        md = {'name': 'vidro' if glass else 'pintura', 'doubleSided': True, 'pbrMetallicRoughness': {'metallicFactor': 0.0, 'roughnessFactor': 0.15 if glass else 0.6}}
        if glass: md['alphaMode'] = 'BLEND'; md['pbrMetallicRoughness']['baseColorFactor'] = s['rgb'] + [1 - s['trans']]
        elif tex:
            if tex not in idx:
                im = Image.open(os.path.join(png, tex)).convert('RGB'); b = io.BytesIO(); im.save(b, 'PNG', optimize=True)
                idx[tex] = len(images); images.append({'bufferView': view(b.getvalue()), 'mimeType': 'image/png'}); textures.append({'source': idx[tex], 'sampler': 0})
            md['pbrMetallicRoughness']['baseColorTexture'] = {'index': idx[tex]}
        else: md['pbrMetallicRoughness']['baseColorFactor'] = s['rgb'] + [1]
        materials.append(md)
    doc = {'asset': {'version': '2.0', 'generator': 'ac2glb.py', 'copyright': 'FlightGear FGData, GPL-2.0'}, 'scene': 0, 'scenes': [{'nodes': list(range(len(nodes)))}],
           'nodes': nodes, 'meshes': meshes, 'materials': materials, 'textures': textures, 'samplers': [{'magFilter': 9729, 'minFilter': 9987, 'wrapS': 10497, 'wrapT': 10497}],
           'images': images, 'accessors': accs, 'bufferViews': views, 'buffers': [{'byteLength': len(bin_)}]}
    j = json.dumps(doc, separators=(',', ':')).encode(); j += b' ' * (-len(j) % 4); bin_.extend(b'\0' * (-len(bin_) % 4))
    open(out, 'wb').write(struct.pack('<4sII', b'glTF', 2, 28 + len(j) + len(bin_)) + struct.pack('<I4s', len(j), b'JSON') + j + struct.pack('<I4s', len(bin_), b'BIN\0') + bytes(bin_))

main(*sys.argv[1:4])
