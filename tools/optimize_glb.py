#!/usr/bin/env python3
"""Remove exact duplicate embedded images from a GLB and compact its BIN chunk.

This preserves mesh, node, material, texture and accessor definitions. Only
identical image payloads and the bufferViews made redundant by those duplicates
are removed.
"""
import argparse
import hashlib
import json
import os
import struct


def optimize(source, destination, report_path):
    with open(source, "rb") as f:
        data = f.read()

    if len(data) < 20:
        raise ValueError("GLB is truncated")
    magic, version, total = struct.unpack_from("<4sII", data, 0)
    if magic != b"glTF" or version != 2 or total != len(data):
        raise ValueError("Invalid GLB header")

    offset = 12
    doc = None
    bin_data = None
    while offset < len(data):
        if offset + 8 > len(data):
            raise ValueError("Truncated GLB chunk header")
        length, kind = struct.unpack_from("<I4s", data, offset)
        offset += 8
        chunk = data[offset:offset + length]
        if len(chunk) != length:
            raise ValueError("Truncated GLB chunk")
        offset += length
        if kind == b"JSON":
            doc = json.loads(chunk.decode("utf-8").rstrip(" \0"))
        elif kind == b"BIN\0":
            bin_data = chunk

    if doc is None or bin_data is None:
        raise ValueError("GLB must contain JSON and BIN chunks")
    if len(doc.get("buffers", [])) != 1:
        raise ValueError("Expected one embedded GLB buffer")

    old_images = doc.get("images", [])
    old_views = doc.get("bufferViews", [])
    image_keys = {}
    image_map = {}
    unique_images = []
    canonical_image_view = {}

    for old_index, image in enumerate(old_images):
        if "bufferView" not in image:
            raise ValueError("Found an image that is not embedded in a bufferView")
        view_index = image["bufferView"]
        view = old_views[view_index]
        start = view.get("byteOffset", 0)
        payload = bin_data[start:start + view["byteLength"]]
        if len(payload) != view["byteLength"]:
            raise ValueError("Image bufferView is out of bounds")
        key = (image.get("mimeType", ""), len(payload), hashlib.sha256(payload).digest())
        if key not in image_keys:
            new_index = len(unique_images)
            image_keys[key] = new_index
            unique_images.append(dict(image))
            canonical_image_view[new_index] = view_index
        image_map[old_index] = image_keys[key]

    for texture in doc.get("textures", []):
        if "source" in texture:
            texture["source"] = image_map[texture["source"]]
    doc["images"] = unique_images
    for new_index, image in enumerate(doc["images"]):
        image["bufferView"] = canonical_image_view[new_index]

    used_views = set()
    for accessor in doc.get("accessors", []):
        if "bufferView" in accessor:
            used_views.add(accessor["bufferView"])
        sparse = accessor.get("sparse", {})
        for key in ("indices", "values"):
            if key in sparse and "bufferView" in sparse[key]:
                used_views.add(sparse[key]["bufferView"])
    for image in doc.get("images", []):
        used_views.add(image["bufferView"])

    # Do not silently drop bufferViews referenced by a non-core extension.
    def find_view_refs(value, path="$"):
        if isinstance(value, dict):
            for key, child in value.items():
                if key == "bufferView" and isinstance(child, int):
                    yield (path + "." + key, child)
                yield from find_view_refs(child, path + "." + key)
        elif isinstance(value, list):
            for index, child in enumerate(value):
                yield from find_view_refs(child, f"{path}[{index}]")

    known_paths = []
    for index, accessor in enumerate(doc.get("accessors", [])):
        if "bufferView" in accessor:
            known_paths.append((f"$.accessors[{index}].bufferView", accessor["bufferView"]))
        sparse = accessor.get("sparse", {})
        for key in ("indices", "values"):
            if key in sparse and "bufferView" in sparse[key]:
                known_paths.append((f"$.accessors[{index}].sparse.{key}.bufferView", sparse[key]["bufferView"]))
    for index, image in enumerate(doc.get("images", [])):
        known_paths.append((f"$.images[{index}].bufferView", image["bufferView"]))
    all_refs = list(find_view_refs(doc))
    known_set = set(known_paths)
    unexpected = [ref for ref in all_refs if ref not in known_set]
    if unexpected:
        raise ValueError("Unsupported bufferView references: " + repr(unexpected[:10]))

    new_binary = bytearray()
    new_views = []
    view_map = {}
    for old_index, view in enumerate(old_views):
        if old_index not in used_views:
            continue
        while len(new_binary) % 4:
            new_binary.append(0)
        start = view.get("byteOffset", 0)
        payload = bin_data[start:start + view["byteLength"]]
        if len(payload) != view["byteLength"]:
            raise ValueError("bufferView is out of bounds")
        new_view = dict(view)
        new_view["byteOffset"] = len(new_binary)
        view_map[old_index] = len(new_views)
        new_views.append(new_view)
        new_binary.extend(payload)

    for accessor in doc.get("accessors", []):
        if "bufferView" in accessor:
            accessor["bufferView"] = view_map[accessor["bufferView"]]
        sparse = accessor.get("sparse", {})
        for key in ("indices", "values"):
            if key in sparse and "bufferView" in sparse[key]:
                sparse[key]["bufferView"] = view_map[sparse[key]["bufferView"]]
    for image in doc.get("images", []):
        image["bufferView"] = view_map[image["bufferView"]]

    doc["bufferViews"] = new_views
    doc["buffers"][0]["byteLength"] = len(new_binary)
    json_chunk = json.dumps(doc, separators=(",", ":"), ensure_ascii=False).encode("utf-8")
    while len(json_chunk) % 4:
        json_chunk += b" "
    while len(new_binary) % 4:
        new_binary.append(0)

    total_length = 12 + 8 + len(json_chunk) + 8 + len(new_binary)
    with open(destination, "wb") as f:
        f.write(struct.pack("<4sII", b"glTF", 2, total_length))
        f.write(struct.pack("<I4s", len(json_chunk), b"JSON"))
        f.write(json_chunk)
        f.write(struct.pack("<I4s", len(new_binary), b"BIN\0"))
        f.write(new_binary)

    result = {
        "source": os.path.basename(source),
        "optimized": os.path.basename(destination),
        "source_bytes": len(data),
        "optimized_bytes": total_length,
        "reduction_percent": round((1 - total_length / len(data)) * 100, 2),
        "images_before": len(old_images),
        "images_after": len(unique_images),
        "buffer_views_before": len(old_views),
        "buffer_views_after": len(new_views),
        "meshes": len(doc.get("meshes", [])),
        "nodes": len(doc.get("nodes", [])),
        "materials": len(doc.get("materials", [])),
        "animations": len(doc.get("animations", [])),
    }
    with open(report_path, "w", encoding="utf-8") as f:
        json.dump(result, f, indent=2, ensure_ascii=False)
    print(json.dumps(result, indent=2, ensure_ascii=False))


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--input", required=True)
    parser.add_argument("--output", required=True)
    parser.add_argument("--report", required=True)
    args = parser.parse_args()
    optimize(args.input, args.output, args.report)

