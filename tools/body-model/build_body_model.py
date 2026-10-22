"""
Modèle musculaire 3D de Gymio (KAN-71), généré avec Blender.

Construit une silhouette stylisée où chaque groupe musculaire est un objet séparé, nommé par son
code métier (CHEST, BICEPS...) : c'est ce nom qui fait le lien avec la table `muscles` du backend.
Le reste du corps (tête, mains, articulations...) est l'objet BODY, jamais sélectionnable.

Sorties (dans ce dossier, sauf la dernière) :
  - gymio_body.blend : à ouvrir dans Blender pour retoucher les formes à la main ;
  - gymio_body.glb   : export glTF standard (aperçu, autres outils) ;
  - ../../frontend/src/components/body3d/bodyModelData.ts : données compactes chargées par l'app.

Lancer :
  blender --background --python build_body_model.py           (Blender installé)
  python build_body_model.py                                  (module pip `bpy`)

Si tu retouches gymio_body.blend dans Blender, relance avec --from-blend pour réexporter sans
reconstruire les formes :
  blender --background gymio_body.blend --python build_body_model.py -- --from-blend

Repère : Blender Z vers le haut, personnage face à -Y. L'export app passe en Y vers le haut,
face à +Z (repère three.js) : (x, y, z) Blender -> (x, z, -y).
"""

import base64
import json
import math
import os
import struct
import sys

import bpy
import bmesh

HERE = os.path.dirname(os.path.abspath(__file__))
APP_DATA = os.path.normpath(os.path.join(HERE, "..", "..", "frontend", "src", "components", "body3d", "bodyModelData.ts"))

# (nom, centre côté gauche x>0, demi-axes, rotation en degrés (x, y, z), symétrique)
# Le corps neutre BODY ne doit jamais être plus gros qu'un muscle posé dessus, sinon le muscle
# disparaît dedans : les muscles dépassent de 5 à 15 mm.
BODY_PARTS = [
    ("head", (0.0, 0.0, 1.665), (0.095, 0.11, 0.125), (0, 0, 0), False),
    ("neck", (0.0, 0.005, 1.515), (0.055, 0.055, 0.075), (0, 0, 0), False),
    ("torso", (0.0, 0.0, 1.235), (0.165, 0.1, 0.27), (0, 0, 0), False),
    ("waist", (0.0, 0.0, 1.03), (0.135, 0.09, 0.12), (0, 0, 0), False),
    ("pelvis", (0.0, 0.0, 0.93), (0.155, 0.1, 0.1), (0, 0, 0), False),
    ("upper_arm", (0.245, 0.0, 1.235), (0.042, 0.042, 0.15), (0, 6, 0), True),
    ("elbow", (0.265, 0.0, 1.085), (0.036, 0.036, 0.036), (0, 0, 0), True),
    ("forearm", (0.282, 0.0, 0.95), (0.034, 0.034, 0.13), (0, 4, 0), True),
    ("hand", (0.3, -0.005, 0.765), (0.032, 0.018, 0.065), (0, 4, 0), True),
    ("thigh", (0.088, 0.0, 0.67), (0.065, 0.065, 0.23), (0, -2, 0), True),
    ("knee", (0.088, -0.01, 0.45), (0.048, 0.048, 0.05), (0, 0, 0), True),
    ("shin", (0.088, 0.0, 0.26), (0.042, 0.042, 0.2), (0, 0, 0), True),
    ("foot", (0.088, -0.045, 0.035), (0.04, 0.095, 0.032), (0, 0, 0), True),
]

MUSCLES = {
    "CHEST": [((0.078, -0.082, 1.335), (0.082, 0.038, 0.068), (0, 12, 0), True)],
    "SHOULDERS": [((0.212, -0.005, 1.375), (0.058, 0.06, 0.072), (0, 18, 0), True)],
    "BICEPS": [((0.25, -0.03, 1.215), (0.034, 0.03, 0.088), (0, 6, 0), True)],
    "TRICEPS": [((0.249, 0.032, 1.225), (0.034, 0.032, 0.1), (0, 6, 0), True)],
    "FOREARMS": [((0.283, -0.012, 0.985), (0.037, 0.034, 0.1), (0, 4, 0), True)],
    "ABS": [((0.0, -0.088, 1.12), (0.064, 0.026, 0.135), (0, 0, 0), False)],
    "CORE": [((0.118, -0.055, 1.095), (0.036, 0.04, 0.105), (0, -8, 0), True)],
    "LATS": [((0.112, 0.06, 1.215), (0.07, 0.04, 0.135), (0, -14, 0), True)],
    "UPPER_BACK": [
        ((0.065, 0.078, 1.38), (0.075, 0.032, 0.085), (0, 0, 0), True),
        ((0.045, 0.03, 1.48), (0.06, 0.035, 0.04), (0, 25, 0), True),
    ],
    "LOWER_BACK": [((0.038, 0.083, 1.035), (0.036, 0.022, 0.085), (0, 0, 0), True)],
    "GLUTES": [((0.072, 0.07, 0.9), (0.074, 0.058, 0.08), (0, 0, 0), True)],
    "QUADRICEPS": [((0.092, -0.032, 0.665), (0.058, 0.044, 0.19), (0, -2, 0), True)],
    "HAMSTRINGS": [((0.09, 0.036, 0.665), (0.054, 0.038, 0.18), (0, -2, 0), True)],
    "ADDUCTORS": [((0.038, -0.004, 0.72), (0.03, 0.038, 0.12), (0, 8, 0), True)],
    "CALVES": [((0.09, 0.03, 0.3), (0.044, 0.038, 0.11), (0, 0, 0), True)],
}

SEGMENTS = 20
RINGS = 12


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def ellipsoid(bm, center, radii, rotation_deg):
    """Ajoute une sphère UV déformée en ellipsoïde dans le bmesh donné."""
    from mathutils import Euler, Matrix

    geom = bmesh.ops.create_uvsphere(bm, u_segments=SEGMENTS, v_segments=RINGS, radius=1.0)
    verts = geom["verts"]
    scale = Matrix.Diagonal((radii[0], radii[1], radii[2], 1.0))
    rot = Euler(tuple(math.radians(a) for a in rotation_deg), "XYZ").to_matrix().to_4x4()
    move = Matrix.Translation(center)
    bmesh.ops.transform(bm, matrix=move @ rot @ scale, verts=verts)


def build_object(name, parts):
    bm = bmesh.new()
    for center, radii, rotation, mirrored in parts:
        ellipsoid(bm, center, radii, rotation)
        if mirrored:
            cx, cy, cz = center
            rx, ry, rz = rotation
            ellipsoid(bm, (-cx, cy, cz), radii, (rx, -ry, -rz))
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    for poly in mesh.polygons:
        poly.use_smooth = True
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(obj)
    return obj


def build_scene():
    clear_scene()
    build_object("BODY", [(c, r, rot, m) for _, c, r, rot, m in BODY_PARTS])
    for code, parts in MUSCLES.items():
        build_object(code, parts)

    body_mat = bpy.data.materials.new("Body")
    body_mat.diffuse_color = (0.55, 0.55, 0.58, 1.0)
    muscle_mat = bpy.data.materials.new("Muscle")
    muscle_mat.diffuse_color = (0.75, 0.72, 0.72, 1.0)
    for obj in bpy.context.scene.objects:
        obj.data.materials.append(body_mat if obj.name == "BODY" else muscle_mat)


def triangulated_buffers(obj):
    """Positions (repère three.js) et indices triangulés d'un objet, sans les modifier."""
    depsgraph = bpy.context.evaluated_depsgraph_get()
    evaluated = obj.evaluated_get(depsgraph)
    mesh = evaluated.to_mesh()
    bm = bmesh.new()
    bm.from_mesh(mesh)
    bmesh.ops.triangulate(bm, faces=bm.faces[:])
    bm.verts.index_update()
    world = obj.matrix_world
    positions = []
    for v in bm.verts:
        p = world @ v.co
        positions.extend((round(p.x, 4), round(p.z, 4), round(-p.y, 4)))
    indices = [v.index for f in bm.faces for v in f.verts]
    bm.free()
    evaluated.to_mesh_clear()
    return positions, indices


def export_app_data():
    meshes = {}
    for obj in sorted(bpy.context.scene.objects, key=lambda o: o.name):
        if obj.type != "MESH":
            continue
        positions, indices = triangulated_buffers(obj)
        if len(positions) // 3 > 65535:
            raise RuntimeError(f"{obj.name} : trop de sommets pour des indices 16 bits")
        meshes[obj.name] = {
            "positions": base64.b64encode(struct.pack(f"<{len(positions)}f", *positions)).decode("ascii"),
            "indices": base64.b64encode(struct.pack(f"<{len(indices)}H", *indices)).decode("ascii"),
        }

    os.makedirs(os.path.dirname(APP_DATA), exist_ok=True)
    with open(APP_DATA, "w", encoding="utf-8", newline="\n") as out:
        out.write("// Généré par tools/body-model/build_body_model.py (Blender), ne pas modifier à la main.\n")
        out.write("// Chaque entrée : positions Float32 (x, y, z, repère three.js) et indices Uint16, en base64.\n")
        out.write("// Clé = code du muscle côté backend, BODY = reste du corps (non sélectionnable).\n")
        out.write("export const BODY_MODEL_MESHES: Record<string, { positions: string; indices: string }> = ")
        out.write(json.dumps(meshes, indent=2))
        out.write(";\n")
    return meshes


def main():
    from_blend = "--from-blend" in sys.argv
    if not from_blend:
        build_scene()
        bpy.ops.wm.save_as_mainfile(filepath=os.path.join(HERE, "gymio_body.blend"))
    bpy.ops.export_scene.gltf(filepath=os.path.join(HERE, "gymio_body.glb"), export_format="GLB", export_yup=True)
    meshes = export_app_data()
    print("Objets exportés :", ", ".join(meshes))


main()
