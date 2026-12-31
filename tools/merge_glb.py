#!/usr/bin/env python3
"""Merge two self-contained glTF 2.0 binary files without changing either model's local coordinates."""
import json
import struct
import sys
from pathlib import Path

ARRAYS = (
    "accessors", "bufferViews", "images", "samplers", "textures",
    "materials", "meshes", "nodes", "skins", "animations", "cameras",
)

def read_glb(path):
    data = Path(path).read_bytes()
    if len(data) < 20:
        raise ValueError(f"{path}: GLB muito pequeno")
    magic, version, total = struct.unpack_from("<4sII", data, 0)
    if magic != b"glTF" or version != 2 or total != len(data):
        raise ValueError(f"{path}: cabeçalho GLB inválido")
    offset, doc, binary = 12, None, b""
    while offset < len(data):
        size, kind = struct.unpack_from("<I4s", data, offset)
        offset += 8
        chunk = data[offset:offset + size]
        if len(chunk) != size:
            raise ValueError(f"{path}: chunk truncado")
        offset += size
        if kind == b"JSON":
            doc = json.loads(chunk.decode("utf-8").rstrip(" \0"))
        elif kind == b"BIN\0":
            binary = chunk
    if doc is None:
        raise ValueError(f"{path}: JSON ausente")
    return doc, binary

def add_offset(obj, key, offset):
    if isinstance(obj, dict) and isinstance(obj.get(key), int):
        obj[key] += offset

def remap_texture_infos(value, offset):
    if isinstance(value, dict):
        for key, child in value.items():
            if key in {"baseColorTexture", "metallicRoughnessTexture", "normalTexture",
                       "occlusionTexture", "emissiveTexture"} and isinstance(child, dict):
                add_offset(child, "index", offset)
            else:
                remap_texture_infos(child, offset)
    elif isinstance(value, list):
        for child in value:
            remap_texture_infos(child, offset)

def merge(base_path, cockpit_path, output_path):
    a, abin = read_glb(base_path)
    b, bbin = read_glb(cockpit_path)
    for label, doc in (("exterior", a), ("cockpit", b)):
        if doc.get("buffers") and doc["buffers"][0].get("uri"):
            raise ValueError(f"{label}: buffer externo não permitido")
        if any("uri" in image for image in doc.get("images", [])):
            raise ValueError(f"{label}: textura externa não permitida")

    merged_bin = bytearray(abin)
    while len(merged_bin) % 4:
        merged_bin.append(0)
    bin_offset = len(merged_bin)
    merged_bin.extend(bbin)

    offsets = {name: len(a.get(name, [])) for name in ARRAYS}
    for view in b.get("bufferViews", []):
        view["byteOffset"] = view.get("byteOffset", 0) + bin_offset
    for accessor in b.get("accessors", []):
        add_offset(accessor, "bufferView", offsets["bufferViews"])
    for image in b.get("images", []):
        add_offset(image, "bufferView", offsets["bufferViews"])
    for texture in b.get("textures", []):
        add_offset(texture, "sampler", offsets["samplers"])
        add_offset(texture, "source", offsets["images"])
    for material in b.get("materials", []):
        remap_texture_infos(material, offsets["textures"])
    for mesh in b.get("meshes", []):
        for primitive in mesh.get("primitives", []):
            if "attributes" in primitive:
                primitive["attributes"] = {k: v + offsets["accessors"] for k, v in primitive["attributes"].items()}
            add_offset(primitive, "indices", offsets["accessors"])
            add_offset(primitive, "material", offsets["materials"])
            for target in primitive.get("targets", []):
                for key in target:
                    target[key] += offsets["accessors"]
    for node in b.get("nodes", []):
        for key in ("mesh", "skin", "camera"):
            add_offset(node, key, offsets[{"mesh":"meshes","skin":"skins","camera":"cameras"}[key]])
        if "children" in node:
            node["children"] = [v + offsets["nodes"] for v in node["children"]]
    for skin in b.get("skins", []):
        if "inverseBindMatrices" in skin:
            skin["inverseBindMatrices"] += offsets["accessors"]
        if "skeleton" in skin:
            skin["skeleton"] += offsets["nodes"]
        skin["joints"] = [v + offsets["nodes"] for v in skin.get("joints", [])]
    for animation in b.get("animations", []):
        for sampler in animation.get("samplers", []):
            sampler["input"] += offsets["accessors"]
            sampler["output"] += offsets["accessors"]
        for channel in animation.get("channels", []):
            channel["sampler"] += offsets["samplers"]
            target = channel.get("target", {})
            add_offset(target, "node", offsets["nodes"])
    for scene in b.get("scenes", []):
        scene["nodes"] = [v + offsets["nodes"] for v in scene.get("nodes", [])]

    for name in ARRAYS:
        a[name] = a.get(name, []) + b.get(name, [])
    a.setdefault("scenes", [{"nodes": []}])
    a["scenes"][0]["nodes"] = a["scenes"][0].get("nodes", []) + [
        n + offsets["nodes"] for n in b.get("scenes", [{}])[b.get("scene", 0)].get("nodes", [])
    ]
    a["scene"] = 0
    a["buffers"] = [{"byteLength": len(merged_bin)}]
    a["extensionsUsed"] = sorted(set(a.get("extensionsUsed", [])) | set(b.get("extensionsUsed", [])))
    a["extensionsRequired"] = sorted(set(a.get("extensionsRequired", [])) | set(b.get("extensionsRequired", [])))
    a.pop("asset", None) if False else None
    a["asset"] = {"version": "2.0", "generator": "DFS ATR72 complete-model merger"}
    encoded = json.dumps(a, separators=(",", ":"), ensure_ascii=False).encode("utf-8")
    encoded += b" " * ((4 - len(encoded) % 4) % 4)
    binary = bytes(merged_bin)
    binary += b"\0" * ((4 - len(binary) % 4) % 4)
    total = 12 + 8 + len(encoded) + 8 + len(binary)
    out = struct.pack("<4sII", b"glTF", 2, total)
    out += struct.pack("<I4s", len(encoded), b"JSON") + encoded
    out += struct.pack("<I4s", len(binary), b"BIN\0") + binary
    Path(output_path).write_bytes(out)
    print(f"GLB unido: {Path(output_path).stat().st_size:,} bytes; "
          f"{len(a.get('meshes', []))} meshes; {len(a.get('materials', []))} materiais; "
          f"{len(a.get('images', []))} texturas; {len(a.get('nodes', []))} nós")

if __name__ == "__main__":
    if len(sys.argv) != 4:
        raise SystemExit("Uso: merge_glb.py exterior.glb cockpit.glb saida.glb")
    merge(*sys.argv[1:])
