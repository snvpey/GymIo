"""
Corps Gymio v2 : base MakeHuman (CC0) musclée, en gris, avec relief des muscles sculpté par script.

Etapes :
  1. charge le maillage MakeHuman + cibles (homme jeune, musclé, sec) ;
  2. abaisse les bras (rotation pondérée par les poids du squelette MakeHuman) ;
  3. lisse la tête pour un visage neutre de mannequin ;
  4. subdivise, découpe la surface en zones anatomiques (règles sur les repères osseux) ;
  5. creuse les séparations entre muscles et bombe chaque muscle -> relief "lisse et défini".

Données MakeHuman (CC0) nécessaires, à cloner une fois :
  git clone --depth 1 --filter=blob:none --sparse https://github.com/makehumancommunity/makehuman.git mh
  cd mh && git sparse-checkout set makehuman/data/3dobjs makehuman/data/targets/macrodetails makehuman/data/rigs

Lancer (Blender 5.x ou module pip bpy) :
  MH_DATA=chemin/vers/mh/makehuman/data OUT_DIR=. blender --background --python build_body_v2.py -- front back
  Options après "--" : vues à rendre (front, back, side, tq, tqb, zoom:angle:hauteur:distance),
  --debug (couleurs par zone), --no-render.

Chaque zone anatomique porte un groupe (code muscle backend ou BODY), stocké dans l'attribut
"zone" du maillage : c'est ce qui servira ensuite aux zones cliquables.
"""
import heapq
import json
import math
import os
import sys

import bpy
import bmesh
from mathutils import Matrix, Vector

MH = os.environ.get("MH_DATA", "/home/claude/mh/makehuman/data")
OUT = os.environ.get("OUT_DIR", "/home/claude/work/out")
os.makedirs(OUT, exist_ok=True)

MACRO = f"{MH}/targets/macrodetails"
# GYM-155 : BODY_VARIANT=female construit la variante féminine avec les mêmes zones et groupes.
VARIANT = os.environ.get("BODY_VARIANT", "male")
if VARIANT not in ("male", "female"):
    raise SystemExit(f"BODY_VARIANT inconnu : {VARIANT}")
TARGETS = [
    (f"{MACRO}/african-{VARIANT}-young.target", 1 / 3),
    (f"{MACRO}/asian-{VARIANT}-young.target", 1 / 3),
    (f"{MACRO}/caucasian-{VARIANT}-young.target", 1 / 3),
    (f"{MACRO}/universal-{VARIANT}-young-maxmuscle-averageweight.target", 0.7),
    (f"{MACRO}/universal-{VARIANT}-young-maxmuscle-minweight.target", 0.3),
    (f"{MACRO}/height/{VARIANT}-young-maxmuscle-averageweight-maxheight.target", 0.25),
    (f"{MACRO}/proportions/{VARIANT}-young-maxmuscle-averageweight-idealproportions.target", 1.0),
]
BODY_VERTS = 13380
ARM_DROP_DEG = 16.0

# Sous-zone anatomique -> (groupe cliquable, amplitude du relief en m)
ZONES = {
    "pec": ("CHEST", 0.0105),
    "delt_front": ("SHOULDERS", 0.008),
    "delt_side": ("SHOULDERS", 0.009),
    "delt_rear": ("SHOULDERS", 0.008),
    "biceps": ("BICEPS", 0.0085),
    "brachialis": ("BICEPS", 0.004),
    "triceps_long": ("TRICEPS", 0.007),
    "triceps_lat": ("TRICEPS", 0.007),
    "forearm_flex": ("FOREARMS", 0.005),
    "forearm_ext": ("FOREARMS", 0.005),
    "brachioradialis": ("FOREARMS", 0.006),
    "abs_1": ("ABS", 0.0055),
    "abs_2": ("ABS", 0.0055),
    "abs_3": ("ABS", 0.0055),
    "abs_4": ("ABS", 0.005),
    "oblique": ("CORE", 0.0045),
    "serratus": ("CORE", 0.0035),
    "traps": ("UPPER_BACK", 0.007),
    "infraspinatus": ("UPPER_BACK", 0.0045),
    "teres": ("UPPER_BACK", 0.0035),
    "lats": ("LATS", 0.0075),
    "erector": ("LOWER_BACK", 0.0065),
    "glute_max": ("GLUTES", 0.008),
    "glute_med": ("GLUTES", 0.003),
    "rectus_fem": ("QUADRICEPS", 0.011),
    "vastus_lat": ("QUADRICEPS", 0.011),
    "vastus_med": ("QUADRICEPS", 0.012),
    "adductors": ("ADDUCTORS", 0.006),
    "biceps_fem": ("HAMSTRINGS", 0.009),
    "semitend": ("HAMSTRINGS", 0.009),
    "gastro_med": ("CALVES", 0.011),
    "gastro_lat": ("CALVES", 0.01),
    "soleus": ("CALVES", 0.004),
    "tibialis": ("BODY", 0.004),
    "body": ("BODY", 0.0),
}
ZONE_NAMES = list(ZONES)

REGION_OF_BONE = {
    "upperarm01": "uarm", "upperarm02": "uarm",
    "lowerarm01": "farm", "lowerarm02": "farm",
    "wrist": "hand",
    "shoulder01": "shoulder", "clavicle": "shoulder",
    "spine01": "torso", "spine02": "torso", "spine03": "torso", "spine04": "torso", "spine05": "torso",
    "breast": "torso",
    "pelvis": "pelvis", "root": "pelvis",
    "upperleg01": "thigh", "upperleg02": "thigh",
    "lowerleg01": "shin", "lowerleg02": "shin",
    "foot": "foot",
    "neck01": "neck", "neck02": "neck", "neck03": "neck",
}


def region_for_bone(bone):
    base = bone.split(".")[0]
    if base in REGION_OF_BONE:
        return REGION_OF_BONE[base]
    if base.startswith(("finger", "metacarpal")):
        return "hand"
    if base.startswith("toe"):
        return "foot"
    return "head"


# ---------------------------------------------------------------- chargement

def read_base():
    verts, faces, group = [], [], None
    joint_idx = {}
    with open(f"{MH}/3dobjs/base.obj") as f:
        for line in f:
            if line.startswith("v "):
                verts.append([float(x) for x in line.split()[1:4]])
            elif line.startswith("g "):
                group = line.split()[1]
            elif line.startswith("f "):
                idx = [int(p.split("/")[0]) - 1 for p in line.split()[1:]]
                if group == "body":
                    faces.append(idx)
                elif group.startswith("joint-"):
                    joint_idx.setdefault(group, set()).update(idx)
    for path, weight in TARGETS:
        with open(path) as f:
            for line in f:
                if not line.strip() or line.startswith("#"):
                    continue
                i, dx, dy, dz = line.split()
                v = verts[int(i)]
                v[0] += float(dx) * weight
                v[1] += float(dy) * weight
                v[2] += float(dz) * weight
    to_blender = lambda v: Vector((v[0] / 10, -v[2] / 10, v[1] / 10))
    co = [to_blender(verts[i]) for i in range(BODY_VERTS)]
    min_z = min(c.z for c in co)
    for c in co:
        c.z -= min_z
    joints = {}
    for name, idx in joint_idx.items():
        c = sum((to_blender(verts[i]) for i in idx), Vector()) / len(idx)
        c.z -= min_z
        joints[name] = c
    return co, faces, joints


def read_weights():
    raw = json.load(open(f"{MH}/rigs/default_weights.mhw"))["weights"]
    regions = [dict() for _ in range(BODY_VERTS)]
    for bone, pairs in raw.items():
        region = region_for_bone(bone)
        for i, w in pairs:
            if i < BODY_VERTS:
                regions[i][region] = regions[i].get(region, 0.0) + w
    return regions


# ---------------------------------------------------------------- déformations

def drop_arms(co, regions, joints):
    """Rapproche les bras du corps : rotation autour de l'épaule, pondérée par le skinning."""
    for side, sign in (("l", 1), ("r", -1)):
        pivot = joints[f"joint-{side}-shoulder"].copy()
        rot = Matrix.Rotation(math.radians(ARM_DROP_DEG) * sign, 4, "Y")
        for i, c in enumerate(co):
            if c.x * sign <= 0:
                continue
            r = regions[i]
            w = r.get("uarm", 0) + r.get("farm", 0) + r.get("hand", 0) + 0.45 * r.get("shoulder", 0)
            if w <= 0:
                continue
            moved = pivot + (rot @ (c - pivot).to_4d()).to_3d()
            co[i] = c.lerp(moved, min(w, 1.0))
        for name in ("elbow", "hand", "hand-2", "hand-3"):
            key = f"joint-{side}-{name}"
            joints[key] = pivot + (rot @ (joints[key] - pivot).to_4d()).to_3d()


def neighbors(nverts, faces):
    nb = [set() for _ in range(nverts)]
    for f in faces:
        n = len(f)
        for k in range(n):
            a, b = f[k], f[(k + 1) % n]
            nb[a].add(b)
            nb[b].add(a)
    return [list(s) for s in nb]


def smooth_nipples(co, faces, radius=0.036):
    """Variante féminine : efface les tétons des cibles MakeHuman, la poitrine garde son volume.
    Autour de la pointe de chaque sein, la surface est remplacée par une quadrique ajustée sur
    l'anneau juste autour (la courbe du sein), puis un léger lissage fond la jonction."""
    import numpy as np
    height = max(c.z for c in co)
    nb = neighbors(len(co), faces)
    for side in (1, -1):
        chest = [i for i, c in enumerate(co) if 0.04 < side * c.x < 0.17 and 0.66 * height < c.z < 0.80 * height]
        tip = co[min(chest, key=lambda i: co[i].y)].copy()  # le plus en avant (face vers -Y)
        dist = {i: (co[i] - tip).length for i in chest}
        ring = [i for i in chest if radius < dist[i] < 1.7 * radius and co[i].y - tip.y < 0.06]
        A = np.array([[1, co[i].x - tip.x, co[i].z - tip.z, (co[i].x - tip.x) ** 2,
                       (co[i].x - tip.x) * (co[i].z - tip.z), (co[i].z - tip.z) ** 2] for i in ring])
        coef, *_ = np.linalg.lstsq(A, np.array([co[i].y for i in ring]), rcond=None)
        surface = lambda c: float(coef @ np.array([1, c.x - tip.x, c.z - tip.z, (c.x - tip.x) ** 2,
                                                   (c.x - tip.x) * (c.z - tip.z), (c.z - tip.z) ** 2]))
        disk = [i for i in chest if dist[i] < radius]
        for i in disk:
            w = 1 - smoothstep(0.7 * radius, radius, dist[i])
            co[i].y += (surface(co[i]) - co[i].y) * w  # ramené sur la courbe du sein
        for _ in range(20):
            moved = {}
            for i in disk:
                w = 1 - smoothstep(0.5 * radius, 1.2 * radius, dist[i])
                if nb[i]:
                    avg = sum((co[j] for j in nb[i]), Vector()) / len(nb[i])
                    moved[i] = co[i].lerp(avg, 0.4 * w)
            for i, c in moved.items():
                co[i] = c


def head_weights(co, regions, joints):
    neck_top = joints["joint-neck"].z
    return [regions[i].get("head", 0) * max(0.0, min(1.0, (c.z - neck_top) / 0.05)) for i, c in enumerate(co)]


def neutral_head(obj, head_weight):
    """Tête de mannequin : la tête MakeHuman (visage, bouche, orbites) est retirée au-dessus du cou
    et remplacée par une tête lisse modélisée ici, posée sur le cou comme sur un mannequin d'atelier."""
    me = obj.data
    bm = bmesh.new()
    bm.from_mesh(me)
    bm.verts.ensure_lookup_table()
    head = [v for v in bm.verts if head_weight[v.index] > 0.95]
    xs = sorted(v.co.x for v in head)
    ys = sorted(v.co.y for v in head)
    zs = sorted(v.co.z for v in head)
    pick = lambda arr, q: arr[int(q * (len(arr) - 1))]
    top = zs[-1]
    width = pick(xs, 0.97) - pick(xs, 0.03)      # sans les oreilles
    front, back = pick(ys, 0.02), ys[-1]
    a = width / 2 * 0.93
    b = (back - front) / 2 * 0.9
    c = 0.117
    center = Vector((0.0, (front + back) / 2 + 0.006, top - c))

    # Coupe plane et nette du cou, inclinée (plus basse devant, sous le menton), cachée dans la tête.
    p_back = Vector((0, back - 0.02, center.z - 0.85 * c))
    p_front = Vector((0, front + 0.045, center.z - 1.2 * c))
    slope = (p_back - p_front)
    plane_no = Vector((0, -slope.z, slope.y)).normalized()
    if plane_no.z < 0:
        plane_no = -plane_no
    geom = [v for v in bm.verts if abs(v.co.x) < 0.16 and v.co.z > p_front.z - 0.08]
    geom += list({e for v in geom for e in v.link_edges})
    geom += list({f for v in geom if isinstance(v, bmesh.types.BMVert) for f in v.link_faces})
    bmesh.ops.bisect_plane(bm, geom=geom, plane_co=p_front, plane_no=plane_no, clear_outer=True)
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context="VERTS")

    def head_point(n):
        horiz = Vector((n.x, n.y, 0))
        rho = horiz.length
        if n.z < 0:
            # Bas de tête en superellipse : la mâchoire reste large plus longtemps, dessous plat.
            rho = (1 - abs(n.z) ** 3) ** (1 / 3)
        h = horiz.normalized() * rho if horiz.length > 1e-6 else Vector()
        jaw = smoothstep(-0.1, -0.9, n.z)
        face = max(0.0, -h.y)
        sx = a * (1 - 0.12 * jaw)
        sy = b * (1 - 0.1 * jaw * (1 - face)) * (1 + 0.22 * jaw * max(0.0, h.y))
        sz = c if n.z >= 0 else c * 1.3
        p = Vector((h.x * sx, h.y * sy, n.z * sz))
        p.y -= 0.01 * jaw * face
        return p

    sphere = bmesh.ops.create_uvsphere(bm, u_segments=64, v_segments=40, radius=1.0)
    for v in sphere["verts"]:
        v.co = center + head_point(v.co.normalized())
    for f in bm.faces:
        f.smooth = True
    bm.to_mesh(me)
    bm.free()
    me.update()


# ---------------------------------------------------------------- zones anatomiques

def smoothstep(a, b, x):
    t = max(0.0, min(1.0, (x - a) / (b - a)))
    return t * t * (3 - 2 * t)


class Limb:
    """Repère local d'un segment de membre : t le long de l'axe, phi l'angle autour (0 = devant)."""

    def __init__(self, a, b, sign):
        self.a, self.axis = a, (b - a)
        self.len = self.axis.length
        self.dir = self.axis.normalized()
        fwd = Vector((0, -1, 0))
        self.fwd = (fwd - self.dir * fwd.dot(self.dir)).normalized()
        self.lat = self.dir.cross(self.fwd).normalized()
        out = Vector((sign, 0, 0))
        if self.lat.dot(out) < 0:
            self.lat = -self.lat

    def local(self, p):
        d = p - self.a
        t = d.dot(self.dir) / self.len
        r = d - self.dir * d.dot(self.dir)
        phi = math.degrees(math.atan2(r.dot(self.lat), r.dot(self.fwd)))
        return t, phi


def torso_mid_y(co, regions):
    """Milieu avant/arrière du tronc, par tranche de 2 cm."""
    bins = {}
    for i, c in enumerate(co):
        if max(regions[i], key=regions[i].get, default="") in ("torso", "pelvis", "neck") and abs(c.x) < 0.12:
            k = int(c.z / 0.02)
            lo, hi = bins.get(k, (1e9, -1e9))
            bins[k] = (min(lo, c.y), max(hi, c.y))
    mid = {k: (lo + hi) / 2 for k, (lo, hi) in bins.items()}
    keys = sorted(mid)

    def at(z):
        k = int(z / 0.02)
        k = min(max(k, keys[0]), keys[-1])
        while k not in mid:
            k -= 1
        return mid[k]

    return at


def classify(co, regions, joints):
    mid_y = torso_mid_y(co, regions)
    J = joints
    sh_z = J["joint-l-shoulder"].z
    hip_z = J["joint-l-upper-leg"].z
    limbs = {}
    for side, sign in (("l", 1), ("r", -1)):
        limbs[(side, "uarm")] = Limb(J[f"joint-{side}-shoulder"], J[f"joint-{side}-elbow"], sign)
        limbs[(side, "farm")] = Limb(J[f"joint-{side}-elbow"], J[f"joint-{side}-hand"], sign)
        limbs[(side, "thigh")] = Limb(J[f"joint-{side}-upper-leg"], J[f"joint-{side}-knee"], sign)
        limbs[(side, "shin")] = Limb(J[f"joint-{side}-knee"], J[f"joint-{side}-ankle"], sign)
    pelvis_z = J["joint-pelvis"].z
    navel_z = pelvis_z + 0.075
    labels = []
    for i, p in enumerate(co):
        r = regions[i]
        region = max(r, key=r.get) if r else "body"
        side = "l" if p.x >= 0 else "r"
        ax = abs(p.x)
        z = p.z
        back = p.y > mid_y(z)
        label = "body"

        if region in ("head", "hand", "foot"):
            label = "body"
        elif region == "uarm" or (
            region in ("shoulder", "torso") and z > sh_z - 0.13
            and ax > (0.16 if p.y > mid_y(z) else 0.165 - 0.25 * (z - (sh_z - 0.12)))
        ):
            t, phi = limbs[(side, "uarm")].local(p)
            if t < 0.38:
                # Deltoïde, sauf le creux de l'aisselle (face interne).
                if phi < -55 and phi > -150 and t > 0.12:
                    label = "body"
                elif -55 <= phi < 40:
                    label = "delt_front"
                elif 40 <= phi < 125:
                    label = "delt_side"
                else:
                    label = "delt_rear"
            elif -75 <= phi <= 55:
                label = "biceps"
            elif 55 < phi <= 95:
                label = "brachialis"
            elif phi > 95 or phi < -150:
                label = "triceps_lat" if phi > 0 else "triceps_long"
            else:
                label = "triceps_long"
        elif region == "farm":
            t, phi = limbs[(side, "farm")].local(p)
            if t > 0.9:
                label = "body"
            elif t < 0.55 and 20 <= phi < 85:
                label = "brachioradialis"
            elif phi >= 20 or phi < -165:
                label = "forearm_ext"
            else:
                label = "forearm_flex"
        elif region in ("torso", "shoulder", "neck", "pelvis"):
            clav = sh_z - 0.03 + 0.12 * ax            # bord haut du pectoral (clavicule)
            if back:
                trap_low = J["joint-spine-3"].z + 1.75 * ax
                scap_z = sh_z - 0.12
                in_scap = ((ax - 0.105) / 0.068) ** 2 + ((z - scap_z) / 0.09) ** 2 < 1
                erector_edge = 0.04 + max(0.0, J["joint-spine-2"].z - z) * 0.35
                if z > J["joint-head"].z - 0.04:
                    label = "body"
                elif z > trap_low and ax < 0.2:
                    label = "traps"
                elif z < hip_z + 0.005:
                    label = "glute_med" if z > hip_z - 0.05 and ax > 0.06 else "glute_max"
                elif in_scap:
                    label = "infraspinatus"
                elif ax < erector_edge and z < J["joint-spine-2"].z + 0.02:
                    label = "erector"
                elif z > hip_z + 0.035 or ax < 0.1:
                    label = "lats"
                else:
                    label = "oblique"
            else:
                pec_low = sh_z - 0.225 + 0.11 * (min(ax, 0.19) / 0.19) ** 2
                if z > clav + 0.005:
                    # Devant du cou : neutre, sauf le trapèze supérieur entre cou et épaule.
                    label = "traps" if 0.06 < ax < 0.17 and z < sh_z + 0.07 else "body"
                elif z > pec_low and ax < 0.19:
                    label = "pec"
                elif z >= pec_low:
                    label = "serratus" if z < sh_z - 0.1 else "body"
                elif ax < 0.072 and z > pelvis_z - 0.01:
                    if z < navel_z:
                        label = "abs_4"
                    else:
                        k = (z - navel_z) / (pec_low - navel_z)
                        label = "abs_3" if k < 0.36 else ("abs_2" if k < 0.68 else "abs_1")
                elif z > pelvis_z:
                    label = "serratus" if z > pec_low - 0.07 and ax > 0.11 else "oblique"
                else:
                    label = "body"
            if region == "pelvis" and not back:
                label = "body" if ax < 0.11 else ("oblique" if z > pelvis_z else "body")
        elif region == "thigh":
            t, phi = limbs[(side, "thigh")].local(p)
            if back and z > hip_z - 0.155:
                label = "glute_max"
            elif t > 0.9:
                label = "body"
            elif -55 <= phi <= 22:
                label = "vastus_med" if phi < -22 and t > 0.5 else "rectus_fem"
            elif 22 < phi <= 112:
                label = "vastus_lat"
            elif -125 <= phi < -55:
                label = "adductors" if t < 0.72 else ("vastus_med" if phi > -90 else "semitend")
            elif phi > 112:
                label = "biceps_fem"
            else:
                label = "biceps_fem" if phi > 0 else "semitend"
        elif region == "shin":
            t, phi = limbs[(side, "shin")].local(p)
            if t < 0.05 or t > 0.85:
                label = "body"
            elif abs(phi) > 105 and t < 0.58:
                label = "gastro_lat" if phi > 0 else "gastro_med"
            elif abs(phi) > 70 and t < 0.8:
                label = "soleus"
            elif 0 < phi <= 70 and t < 0.75:
                label = "tibialis"
            else:
                label = "body"
        labels.append(label)
    return labels


def relief(co, normals, labels, nb):
    """Bombe chaque muscle et creuse les séparations (distance géodésique au bord de zone)."""
    n = len(co)
    dist = [math.inf] * n
    heap = []
    for i in range(n):
        if any(labels[j] != labels[i] for j in nb[i]):
            dist[i] = 0.0
            heap.append((0.0, i))
    heapq.heapify(heap)
    while heap:
        d, i = heapq.heappop(heap)
        if d > dist[i]:
            continue
        for j in nb[i]:
            if labels[j] != labels[i]:
                continue
            nd = d + (co[i] - co[j]).length
            if nd < dist[j]:
                dist[j] = nd
                heapq.heappush(heap, (nd, j))
    disp = []
    for i in range(n):
        amp = ZONES[labels[i]][1]
        width = 0.028 if amp >= 0.006 else 0.02
        disp.append(1.35 * amp * (smoothstep(0.0, width, dist[i]) - 0.35) if amp > 0 else 0.0)
    for _ in range(4):
        disp = [0.5 * disp[i] + 0.5 * sum(disp[j] for j in nb[i]) / len(nb[i]) if nb[i] else disp[i] for i in range(n)]
    return [co[i] + normals[i] * disp[i] for i in range(n)]


# ---------------------------------------------------------------- groupes, bordures, export app

def smooth_groups(groups, nb, iterations=14):
    """Frontières lisses : chaque groupe devient un indicateur 0/1 par sommet, on le floute sur le
    maillage (moyenne des voisins), puis chaque sommet prend le groupe au score le plus haut.
    Ça arrondit les dents de scie héritées des règles et de la grille du maillage."""
    import numpy as np

    names = sorted(set(groups))
    index = {g: k for k, g in enumerate(names)}
    n = len(groups)
    src = np.fromiter((i for i, ring in enumerate(nb) for _ in ring), dtype=np.int64)
    dst = np.fromiter((j for ring in nb for j in ring), dtype=np.int64)
    degree = np.maximum(np.bincount(src, minlength=n), 1).astype(np.float64)
    field = np.zeros((n, len(names)))
    field[np.arange(n), [index[g] for g in groups]] = 1.0
    for _ in range(iterations):
        acc = np.zeros_like(field)
        np.add.at(acc, src, field[dst])
        field = 0.5 * field + 0.5 * acc / degree[:, None]
    best = field.argmax(axis=1)
    return [names[k] for k in best], field, names


def cut_group_boundaries(obj, field, names):
    """Découpe le maillage le long de la frontière lisse entre groupes : sur chaque arête dont les
    deux bouts n'ont pas le même groupe, un sommet est inséré là où les deux scores (champ flouté)
    s'égalisent, puis ces sommets sont reliés dans chaque face. La frontière devient une courbe
    nette au lieu de suivre les arêtes du maillage en escalier.
    Retourne le groupe de chaque sommet (None pour les sommets de frontière) et de chaque face."""
    me = obj.data
    bm = bmesh.new()
    bm.from_mesh(me)
    bm.verts.ensure_lookup_table()
    best = field.argmax(axis=1)
    gl = bm.verts.layers.int.new("g")
    for v in bm.verts:
        v[gl] = int(best[v.index]) if v.index < len(best) else names.index("BODY")
        v.tag = False
    rows = {v: field[v.index] if v.index < len(field) else None for v in bm.verts}
    splits = []
    for e in bm.edges:
        a, b = e.verts
        ga, gb = a[gl], b[gl]
        if ga == gb or rows[a] is None or rows[b] is None:
            continue
        da = rows[a][ga] - rows[a][gb]
        db = rows[b][ga] - rows[b][gb]
        t = da / (da - db) if da - db > 1e-9 else 0.5
        splits.append((e, a, max(0.1, min(0.9, t))))
    for e, a, t in splits:
        _, nv = bmesh.utils.edge_split(e, a, t)
        nv.tag = True
        nv[gl] = -1
    pairs = []
    for f in bm.faces:
        cut = [v for v in f.verts if v.tag]
        if len(cut) == 2:
            pairs.append(cut)
    for pair in pairs:
        bmesh.ops.connect_verts(bm, verts=pair)
    bmesh.ops.triangulate(bm, faces=bm.faces[:])
    bm.to_mesh(me)
    face_groups = []
    for f in bm.faces:
        votes = [v[gl] for v in f.verts if v[gl] >= 0]
        face_groups.append(names[max(set(votes), key=votes.count)] if votes else "BODY")
    vert_groups = [names[v[gl]] if v[gl] >= 0 else None for v in bm.verts]
    bm.free()
    me.update()
    print("frontières découpées :", len(splits), "arêtes")
    return vert_groups, face_groups


BORDER_WIDTH = 0.0055   # m, largeur du liseré de chaque côté de la frontière
BORDER_DEPTH = 0.6    # assombrissement au centre du liseré (0 = rien, 1 = noir)


def border_shade(co, groups, nb):
    """Facteur de luminosité par sommet (1 = normal) : un liseré sombre suit la frontière entre
    deux groupes musculaires. Le facteur multiplie la couleur du groupe dans l'app, donc le liseré
    reste visible que le muscle soit gris, rouge ou orange."""
    n = len(co)
    dist = [math.inf] * n
    heap = []
    for i in range(n):
        if groups[i] is None:
            dist[i] = 0.0
            heap.append((0.0, i))
    heapq.heapify(heap)
    while heap:
        d, i = heapq.heappop(heap)
        if d > dist[i] or d > BORDER_WIDTH * 2:
            continue
        for j in nb[i]:
            nd = d + (co[i] - co[j]).length
            if nd < dist[j]:
                dist[j] = nd
                heapq.heappush(heap, (nd, j))
    shade = [1 - BORDER_DEPTH * (1 - smoothstep(0.0, BORDER_WIDTH, d)) for d in dist]
    for _ in range(2):
        shade = [0.5 * shade[i] + 0.5 * sum(shade[j] for j in nb[i]) / len(nb[i]) if nb[i] else shade[i]
                 for i in range(n)]
    return shade


APP_HEIGHT = 1.80       # m, hauteur du modèle dans l'app (cadrage de la caméra)
POSITION_UNIT = 1e-4    # positions stockées en Int16, unité 0,1 mm


def export_app_data(obj, groups, shade, path):
    """Un maillage par groupe (code muscle backend ou BODY), repère three.js (Y haut, face +Z).
    Format compact : positions Int16, normales Int8, liseré Uint8, indices Uint16, en base64."""
    import base64
    import struct

    me = obj.data
    me.calc_loop_triangles()
    scale = APP_HEIGHT / obj.dimensions.z
    by_group = {}
    # groups = groupe de chaque face (le maillage est découpé le long des frontières).
    for tri in me.loop_triangles:
        by_group.setdefault(groups[tri.polygon_index], []).append(tuple(tri.vertices))
    meshes = {}
    for group in sorted(by_group):
        remap, order = {}, []
        indices = []
        for tri in by_group[group]:
            for v in tri:
                if v not in remap:
                    remap[v] = len(order)
                    order.append(v)
                indices.append(remap[v])
        if len(order) > 65535:
            raise RuntimeError(f"{group} : trop de sommets pour des indices 16 bits")
        pos, nor, sh = [], [], []
        for v in order:
            p = me.vertices[v].co
            nrm = me.vertices[v].normal
            pos.extend(round(x * scale / POSITION_UNIT) for x in (p.x, p.z, -p.y))
            nor.extend(max(-127, min(127, round(x * 127))) for x in (nrm.x, nrm.z, -nrm.y))
            sh.append(max(0, min(255, round(shade[v] * 255))))
        enc = lambda fmt, data: base64.b64encode(struct.pack(f"<{len(data)}{fmt}", *data)).decode("ascii")
        meshes[group] = {
            "positions": enc("h", pos),
            "normals": enc("b", nor),
            "shade": enc("B", sh),
            "indices": enc("H", indices),
        }
        print(f"  {group}: {len(order)} sommets, {len(indices) // 3} triangles")
    with open(path, "w", encoding="utf-8", newline="\n") as out:
        out.write("// Généré par tools/body-model/v2/build_body_v2.py (Blender), ne pas modifier à la main.\n")
        out.write("// Un maillage par groupe musculaire (clé = code du muscle côté backend, BODY = reste du\n")
        out.write("// corps, non sélectionnable). Repère three.js : Y vers le haut, face vers +Z.\n")
        out.write("// positions : Int16 x POSITION_UNIT m ; normals : Int8 / 127 ; shade : Uint8 / 255 (liseré\n")
        out.write("// sombre le long des frontières entre groupes) ; indices : Uint16. Tout en base64.\n")
        out.write(f"export const BODY_MODEL_POSITION_UNIT = {POSITION_UNIT};\n\n")
        out.write("export const BODY_MODEL_MESHES: Record<string, { positions: string; normals: string; shade: string; indices: string }> = ")
        out.write(json.dumps(meshes, indent=2))
        out.write(";\n")
    print("export app :", path, os.path.getsize(path) // 1024, "Ko")


# ---------------------------------------------------------------- scène

def build():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    co, faces, joints = read_base()
    regions = read_weights()
    if VARIANT == "female":
        smooth_nipples(co, faces)
    drop_arms(co, regions, joints)
    hw = head_weights(co, regions, joints)

    mesh = bpy.data.meshes.new("BODY")
    mesh.from_pydata([tuple(c) for c in co], [], faces)
    obj = bpy.data.objects.new("BODY", mesh)
    bpy.context.scene.collection.objects.link(obj)
    bpy.context.view_layer.objects.active = obj
    # Les régions du squelette passent par des groupes de sommets, interpolés par la subdivision.
    region_names = sorted({k for r in regions for k in r})
    groups = {name: obj.vertex_groups.new(name=name) for name in region_names}
    for i, r in enumerate(regions):
        for name, w in r.items():
            groups[name].add([i], w, "REPLACE")
    neutral_head(obj, hw)
    sub = obj.modifiers.new("sub", "SUBSURF")
    sub.levels = 1
    bpy.ops.object.modifier_apply(modifier="sub")

    me = obj.data
    co = [v.co.copy() for v in me.vertices]
    regions = []
    for v in me.vertices:
        regions.append({obj.vertex_groups[g.group].name: g.weight for g in v.groups if g.weight > 0})
    faces = [list(p.vertices) for p in me.polygons]
    nb = neighbors(len(co), faces)
    labels = classify(co, regions, joints)
    normals = [v.normal.copy() for v in me.vertices]
    new_co = relief(co, normals, labels, nb)
    for v, c in zip(me.vertices, new_co):
        v.co = c
    for p in me.polygons:
        p.use_smooth = True
    for g in list(obj.vertex_groups):
        obj.vertex_groups.remove(g)

    zone = me.attributes.new("zone", "INT", "POINT")
    zone.data.foreach_set("value", [ZONE_NAMES.index(l) for l in labels])
    obj["zone_names"] = json.dumps(ZONE_NAMES)
    obj["zone_groups"] = json.dumps({k: v[0] for k, v in ZONES.items()})
    me.update()
    print("sommets:", len(me.vertices), "faces:", len(me.polygons), "hauteur:", round(obj.dimensions.z, 3))
    _, field, names = smooth_groups([ZONES[l][0] for l in labels], nb)
    groups, face_groups = cut_group_boundaries(obj, field, names)
    me = obj.data
    co = [v.co.copy() for v in me.vertices]
    nb = neighbors(len(co), [list(p.vertices) for p in me.polygons])
    shade = border_shade(co, groups, nb)
    gattr = me.attributes.new("bordure", "FLOAT", "POINT")
    gattr.data.foreach_set("value", shade)
    fattr = me.attributes.new("groupe", "INT", "FACE")
    group_names = sorted(set(face_groups))
    fattr.data.foreach_set("value", [group_names.index(g) for g in face_groups])
    obj["groupes"] = json.dumps(group_names)
    print("sommets après découpe:", len(me.vertices))
    return obj, labels, face_groups, shade


PREVIEW_COLORS = {"BODY": "#6c6c72", "muscle": "#9a9aa0", "main": "#FF3B30", "sub": "#FF9500"}


def srgb_to_linear(hex_color):
    v = [int(hex_color[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    return tuple(c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4 for c in v) + (1.0,)


def preview_material(obj, groups, shade, selection):
    """Aperçu fidèle à l'app : couleur du groupe (gris, rouge primaire, orange secondaire) x liseré."""
    me = obj.data
    attr = me.color_attributes.new("apercu", "FLOAT_COLOR", "CORNER")
    for poly in me.polygons:
        g = groups[poly.index]
        if g == "BODY":
            base = PREVIEW_COLORS["BODY"]
        else:
            base = PREVIEW_COLORS.get(selection.get(g, "muscle"), PREVIEW_COLORS["muscle"])
        r, gr, b, _ = srgb_to_linear(base)
        for li in poly.loop_indices:
            k = shade[me.loops[li].vertex_index]
            attr.data[li].color = (r * k, gr * k, b * k, 1.0)
    mat = bpy.data.materials.new("Apercu")
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes["Principled BSDF"]
    bsdf.inputs["Roughness"].default_value = 0.6
    node = mat.node_tree.nodes.new("ShaderNodeVertexColor")
    node.layer_name = "apercu"
    mat.node_tree.links.new(node.outputs["Color"], bsdf.inputs["Base Color"])
    obj.data.materials.clear()
    obj.data.materials.append(mat)


def materials(obj, labels, debug):
    gray = bpy.data.materials.new("Gris")
    gray.use_nodes = True
    bsdf = gray.node_tree.nodes["Principled BSDF"]
    bsdf.inputs["Roughness"].default_value = 0.5
    if debug:
        import random
        rnd = random.Random(3)
        colors = {name: (rnd.random(), rnd.random(), rnd.random(), 1) for name in ZONE_NAMES}
        colors["body"] = (0.3, 0.3, 0.3, 1)
        attr = obj.data.color_attributes.new("dbg", "FLOAT_COLOR", "POINT")
        for i, l in enumerate(labels[:len(attr.data)]):
            attr.data[i].color = colors[l]
        node = gray.node_tree.nodes.new("ShaderNodeVertexColor")
        node.layer_name = "dbg"
        gray.node_tree.links.new(node.outputs["Color"], bsdf.inputs["Base Color"])
    else:
        bsdf.inputs["Base Color"].default_value = (0.16, 0.16, 0.17, 1)
    obj.data.materials.append(gray)


def setup_render():
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = 40
    scene.cycles.use_denoising = True
    scene.render.resolution_x = 760
    scene.render.resolution_y = 1100
    scene.view_settings.view_transform = "AgX"
    world = bpy.data.worlds.new("W")
    world.use_nodes = True
    world.node_tree.nodes["Background"].inputs[0].default_value = (0.03, 0.03, 0.035, 1)
    world.node_tree.nodes["Background"].inputs[1].default_value = 0.35
    scene.world = world

    def light(name, loc, energy, size=1.5):
        data = bpy.data.lights.new(name, "AREA")
        data.energy, data.size = energy, size
        o = bpy.data.objects.new(name, data)
        o.location = loc
        o.rotation_euler = (Vector((0, 0, 1.1)) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()
        scene.collection.objects.link(o)

    light("key", (2.2, -3.2, 3.0), 380, 1.2)
    light("keyB", (-2.2, 3.2, 3.0), 300, 1.2)
    light("fill", (-3, -2.5, 1.2), 90, 3)
    light("rimL", (-3, 1.5, 2.2), 160)
    light("rimR", (3, 1.5, 2.2), 160)
    cam_data = bpy.data.cameras.new("cam")
    cam_data.lens = 70
    cam = bpy.data.objects.new("cam", cam_data)
    scene.collection.objects.link(cam)
    scene.camera = cam
    return cam


def render(cam, name, angle_deg, height, zoom=None):
    a = math.radians(angle_deg)
    if zoom:
        center_z, dist = zoom
    else:
        center_z, dist = height * 0.5, 5.4
    cam.location = (math.sin(a) * dist, -math.cos(a) * dist, center_z + 0.05)
    cam.rotation_euler = (Vector((0, 0, center_z)) - cam.location).to_track_quat("-Z", "Y").to_euler()
    bpy.context.scene.render.filepath = f"{OUT}/{name}.png"
    bpy.ops.render.render(write_still=True)


def main():
    args = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    debug = "--debug" in args
    views = [a for a in args if not a.startswith("--")] or ["front", "back"]
    obj, labels, groups, shade = build()
    materials(obj, labels, debug)
    for a in args:
        if a.startswith("--app-data="):
            export_app_data(obj, groups, shade, a.split("=", 1)[1])
        if a.startswith("--preview="):
            # ex. --preview=BICEPS:main,CHEST:sub
            spec = a.split("=", 1)[1]
            selection = dict(item.split(":") for item in spec.split(",") if item)
            preview_material(obj, groups, shade, selection)
    height = obj.dimensions.z
    if "--no-render" not in args:
        cam = setup_render()
        angles = {"front": 0, "back": 180, "side": 90, "tq": 30, "tqb": 150}
        for v in views:
            if v.startswith("zoom"):
                _, ang, cz, d = v.split(":")
                render(cam, v.replace(":", "_"), float(ang), height, (float(cz), float(d)))
            else:
                render(cam, ("dbg_" if debug else "") + v, angles[v], height)
    bpy.ops.wm.save_as_mainfile(filepath=f"{OUT}/gymio_body.blend")


main()
