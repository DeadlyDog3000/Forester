"""A realistic head for one of the cast, from MPFB (MakeHuman for Blender; its base mesh, skins, eyes, brows, lashes,
teeth and hair are CC0, the ARKit face units and visemes too), to stand in for the modelled head on their rig.

    blender -b -P reckoning/tools/blender/mpfb_head.py -- sister [--preview out.png] [--blend out.blend]
    blender -b -P reckoning/tools/blender/mpfb_head.py -- m1 --glb reckoning/models/faces/m1.glb   (a crowd face)

Needs the MPFB extension and the MakeHuman system assets, faceunits01 and visemes02 installed into MPFB's user data.
Builds the whole person, then keeps the head and neck (and the eyes, brows, lashes, teeth, tongue and hair on it),
with the 52 ARKit face shapes and the visemes as shape keys, to be exported as <name>_head.glb.
"""
import math
import os
import sys

import bpy
from mathutils import Vector

ARGS = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
NAME = ARGS[0] if ARGS else "sister"
OPT = {ARGS[i]: ARGS[i + 1] for i in range(1, len(ARGS) - 1) if ARGS[i].startswith("--")}

# who they are: MakeHuman's phenotype (0..1 sliders: gender 0 = a woman, 1 a man; age 0.5 = 25, 1.0 = 90), their skin,
# eyes, brows and hair (asset folders in MPFB's data), a beard or moustache if they have one, and a few of the face's own
# sliders so no two of them have the average face. Hair under a hat is short, so it stays under the hat.
def ph(g, age, weight=0.5, muscle=0.5, height=0.5):
    return {"gender": g, "age": age, "muscle": muscle, "weight": weight, "proportions": 0.55, "height": height,
            "cupsize": 0.45, "firmness": 0.5, "race": {"asian": 0.0, "caucasian": 1.0, "african": 0.0}}


CAST = {
    "sister": dict(ph=ph(0.0, 0.44, 0.42), skin="toigo_light_skin_female_freckles", iris="grey", brows="eyebrow001", lashes="eyelashes01",
                   hair="rehmanpolanski_hair_bun_brown",
                   targets={"nose-scale-vert-incr": 0.25, "nose-width2-decr": 0.3, "mouth-lowerlip-volume-incr": 0.3,
                            "l-cheek-bones-incr": 0.35, "r-cheek-bones-incr": 0.35, "head-oval": 0.3,
                            "l-eye-height2-incr": 0.15, "r-eye-height2-incr": 0.15}),
    "brother": dict(ph=ph(1.0, 0.47, 0.45, 0.55), skin="toigo_light_skin_male_freckles", iris="grey", brows="eyebrow010", lashes="eyelashes02",
                    hair="short02",
                    targets={"nose-scale-vert-incr": 0.2, "nose-width2-decr": 0.15, "chin-jaw-drop-decr": 0.0, "head-oval": 0.2,
                             "l-cheek-bones-incr": 0.2, "r-cheek-bones-incr": 0.2, "mouth-lowerlip-volume-incr": 0.15}),
    "father": dict(ph=ph(1.0, 0.68, 0.6, 0.6), skin="jartur69_middleage_slavic_male_with_genitals_and_beard", iris="brown", brows="eyebrow011",
                   lashes="eyelashes02", hair="short04", beards=["grinsegold_beard_sigmund_wip"],
                   targets={"nose-scale-vert-incr": 0.35, "nose-width2-incr": 0.15, "head-square": 0.35, "chin-jaw-drop-incr": 0.2,
                            "l-eye-height2-decr": 0.15, "r-eye-height2-decr": 0.15}),
    "jakob": dict(ph=ph(1.0, 0.92, 0.4, 0.4), skin="old_caucasian_male", iris="brownlight", brows="eyebrow012", lashes="eyelashes02",
                  hair="short01", beards=["rehmanpolanski_beard_viking"],
                  targets={"nose-scale-vert-incr": 0.5, "nose-scale-depth-incr": 0.3, "head-oval": 0.2, "l-cheek-bones-incr": 0.4,
                           "r-cheek-bones-incr": 0.4}),
    "magistrate": dict(ph=ph(1.0, 0.86, 0.75, 0.4), skin="onlytheghosts_old_eurasian_male", iris="lightblue", brows="eyebrow006",
                       lashes="eyelashes02", hair=None, beards=["rehmanpolanski_moustache_viking", "grinsegold_beard_sigmund_wip"],
                       targets={"nose-scale-vert-incr": 0.4, "nose-hump-incr": 0.4, "head-round": 0.3, "chin-prominent-incr": 0.2}),
    "watchman": dict(ph=ph(1.0, 0.64, 0.55, 0.7), skin="middleage_caucasian_male", iris="brown", brows="eyebrow009", lashes="eyelashes02",
                     hair="short02", beards=["rehmanpolanski_beard_viking"],
                     targets={"nose-width2-incr": 0.3, "nose-flaring-incr": 0.2, "head-square": 0.5, "chin-width-incr": 0.3}),
    "albers": dict(ph=ph(0.0, 0.88, 0.62), skin="old_caucasian_female", iris="bluegreen", brows="eyebrow003", lashes="eyelashes01",
                   hair="rehmanpolanski_hair_bun_brown",
                   targets={"nose-scale-vert-incr": 0.3, "head-round": 0.4, "mouth-scale-horiz-decr": 0.2}),
}
# the crowd's faces: everyone without a face of their own — townsfolk, settlers, soldiers, raiders, bots and the other
# players — gets one of these, picked by the game (js/face.js) for their sex, age and skin. Each man carries a
# moustache and a beard of his own, which the game keeps or leaves off as the man is bearded or not. Lighter than the
# cast's: only the face shapes the game plays (blinks, glances, the brows and smile at rest, the visemes), and their
# textures kept apart in models/faces/, shared between them (see CROWD_TEX below)
def race(eu, af=0.0, asi=0.0):
    return {"caucasian": eu, "african": af, "asian": asi}


def cph(g, age, weight=0.5, muscle=0.5, rc=None):
    d = ph(g, age, weight, muscle); d["race"] = rc or race(1.0); return d


CROWD = {
    "m1": dict(ph=cph(1.0, 0.42, 0.4, 0.5), skin="young_caucasian_male", iris="grey", brows="eyebrow010", lashes="eyelashes02", hair="short02",
               beards=["rehmanpolanski_beard_viking", "rehmanpolanski_moustache_viking"], age="young",
               targets={"head-oval": 0.3, "nose-scale-vert-incr": 0.2, "l-cheek-bones-incr": 0.25, "r-cheek-bones-incr": 0.25, "chin-prominent-incr": 0.2}),
    "m2": dict(ph=cph(1.0, 0.46, 0.5, 0.6), skin="toigo_light_skin_male_bronze", iris="brown", brows="eyebrow007", lashes="eyelashes02", hair="short04",
               beards=["grinsegold_beard_sigmund_wip", "rehmanpolanski_moustache_viking"], age="young",
               targets={"head-square": 0.4, "nose-width2-incr": 0.25, "chin-width-incr": 0.3, "mouth-lowerlip-volume-incr": 0.2}),
    "m3": dict(ph=cph(1.0, 0.6, 0.7, 0.55), skin="middleage_caucasian_male", iris="brownlight", brows="eyebrow011", lashes="eyelashes02", hair="short01",
               beards=["rehmanpolanski_beard_viking", "rehmanpolanski_moustache_viking"], age="mid",
               targets={"head-round": 0.4, "nose-scale-depth-incr": 0.2, "nose-flaring-incr": 0.3, "l-eye-height2-decr": 0.15, "r-eye-height2-decr": 0.15}),
    "m4": dict(ph=cph(1.0, 0.58, 0.42, 0.65), skin="middleage_caucasian_male", iris="blue", brows="eyebrow009", lashes="eyelashes02", hair="short01",
               beards=["rehmanpolanski_beard_viking", "rehmanpolanski_moustache_viking"], age="mid",
               targets={"head-oval": 0.4, "nose-hump-incr": 0.4, "nose-scale-vert-incr": 0.3, "chin-jaw-drop-incr": 0.2, "l-cheek-bones-incr": 0.4, "r-cheek-bones-incr": 0.4}),
    "m5": dict(ph=cph(1.0, 0.74, 0.55, 0.5), skin="jartur69_middleage_slavic_male_with_genitals_and_beard", iris="green", brows="eyebrow012", lashes="eyelashes02", hair="short04",
               beards=["grinsegold_beard_sigmund_wip", "rehmanpolanski_moustache_viking"], age="mid",
               targets={"head-square": 0.3, "nose-scale-vert-incr": 0.35, "nose-width2-incr": 0.2, "mouth-scale-horiz-decr": 0.15}),
    "m6": dict(ph=cph(1.0, 0.9, 0.45, 0.4), skin="old_caucasian_male", iris="lightblue", brows="eyebrow006", lashes="eyelashes02", hair="short01",
               beards=["rehmanpolanski_beard_viking", "rehmanpolanski_moustache_viking"], age="old",
               targets={"head-oval": 0.25, "nose-scale-vert-incr": 0.45, "nose-hump-incr": 0.3, "l-cheek-bones-incr": 0.35, "r-cheek-bones-incr": 0.35}),
    "m7": dict(ph=cph(1.0, 0.52, 0.5, 0.55, race(0.6, 0.1, 0.3)), skin="young_caucasian_male2", iris="brown", brows="eyebrow008", lashes="eyelashes02", hair="short02",
               beards=["grinsegold_beard_sigmund_wip", "rehmanpolanski_moustache_viking"], age="young",
               targets={"nose-hump-incr": 0.5, "nose-scale-vert-incr": 0.3, "head-oval": 0.3, "chin-prominent-incr": 0.2}),
    "m8": dict(ph=cph(1.0, 0.55, 0.5, 0.6, race(0.2, 0.8, 0.0)), skin="middleage_african_male", iris="brown", brows="eyebrow009", lashes="eyelashes02", hair="short02",
               beards=["rehmanpolanski_beard_viking", "rehmanpolanski_moustache_viking"], age="mid", dark=True,
               targets={"head-round": 0.2, "chin-width-incr": 0.2}),
    "m9": dict(ph=cph(1.0, 0.82, 0.62, 0.45), skin="jartur69_old_slavic_male_with_genitals_and_beard", iris="grey", brows="eyebrow011", lashes="eyelashes02", hair="short04",
               beards=["rehmanpolanski_beard_viking", "rehmanpolanski_moustache_viking"], age="old",
               targets={"head-round": 0.35, "nose-scale-horiz-incr": 0.3, "nose-flaring-incr": 0.3, "chin-jaw-drop-incr": 0.2}),
    # (the men of the Woodlands' nations: no beard, the head shaved or the hair their outfit's own — see face.js)
    "n1": dict(ph=cph(1.0, 0.45, 0.4, 0.65, race(0.35, 0.05, 0.6)), skin="young_asian_male", iris="brown", brows="eyebrow001", lashes="eyelashes02", hair=None,
               age="young", native=True, targets={"l-cheek-bones-incr": 0.6, "r-cheek-bones-incr": 0.6, "nose-hump-incr": 0.4, "head-oval": 0.3, "chin-prominent-incr": 0.3}),
    "n2": dict(ph=cph(1.0, 0.62, 0.5, 0.6, race(0.3, 0.05, 0.65)), skin="middleage_asian_male", iris="brown", brows="eyebrow009", lashes="eyelashes02", hair=None,
               age="mid", native=True, targets={"l-cheek-bones-incr": 0.5, "r-cheek-bones-incr": 0.5, "nose-scale-vert-incr": 0.35, "head-square": 0.3}),
    "f1": dict(ph=cph(0.0, 0.4, 0.4), skin="young_caucasian_female", iris="blue", brows="eyebrow001", lashes="eyelashes01", hair="rehmanpolanski_hair_bun_brown", age="young",
               targets={"head-oval": 0.35, "nose-scale-vert-decr": 0.2, "mouth-lowerlip-volume-incr": 0.3, "l-cheek-bones-incr": 0.3, "r-cheek-bones-incr": 0.3}),
    "f2": dict(ph=cph(0.0, 0.45, 0.5), skin="toigo_light_skin_female_freckles", iris="green", brows="eyebrow002", lashes="eyelashes01", hair="ponytail01", age="young",
               targets={"head-round": 0.3, "nose-width2-incr": 0.15, "chin-prominent-decr": 0.2}),
    "f3": dict(ph=cph(0.0, 0.58, 0.55), skin="middleage_caucasian_female", iris="brownlight", brows="eyebrow003", lashes="eyelashes01", hair="rehmanpolanski_hair_bun_brown", age="mid",
               targets={"head-square": 0.25, "nose-hump-incr": 0.3, "nose-scale-vert-incr": 0.2, "mouth-scale-horiz-decr": 0.15}),
    "f4": dict(ph=cph(0.0, 0.64, 0.68), skin="middleage_caucasian_female", iris="grey", brows="eyebrow004", lashes="eyelashes01", hair="ponytail01", age="mid",
               targets={"head-round": 0.45, "nose-width2-incr": 0.25, "l-cheek-bones-incr": 0.2, "r-cheek-bones-incr": 0.2}),
    "f5": dict(ph=cph(0.0, 0.86, 0.55), skin="old_caucasian_female", iris="blue", brows="eyebrow003", lashes="eyelashes01", hair="rehmanpolanski_hair_bun_brown", age="old",
               targets={"head-oval": 0.3, "nose-scale-vert-incr": 0.3, "mouth-scale-horiz-decr": 0.1}),
    "f6": dict(ph=cph(0.0, 0.5, 0.5, 0.5, race(0.25, 0.75, 0.0)), skin="middleage_african_female", iris="brown", brows="eyebrow001", lashes="eyelashes01", hair="rehmanpolanski_hair_bun_brown",
               age="mid", dark=True, targets={"head-oval": 0.2, "l-cheek-bones-incr": 0.3, "r-cheek-bones-incr": 0.3}),
    "f7": dict(ph=cph(0.0, 0.5, 0.42, 0.5, race(0.35, 0.05, 0.6)), skin="young_asian_female", iris="brown", brows="eyebrow002", lashes="eyelashes01", hair="rehmanpolanski_hair_bun_brown",
               age="young", native=True, targets={"l-cheek-bones-incr": 0.5, "r-cheek-bones-incr": 0.5, "head-oval": 0.3}),
}
CROWD_ON = NAME in CROWD
P = CROWD[NAME] if CROWD_ON else CAST[NAME]
DATA = os.path.expanduser("~/Library/Application Support/Blender/5.2/extensions/.user/blender_org/mpfb/data")


def asset(sub, d, ext):
    """An asset by its folder: the .mhclo (or .mhmat) in it."""
    f = [x for x in os.listdir(os.path.join(DATA, sub, d)) if x.endswith(ext)]
    return os.path.join(DATA, sub, d, f[0])



def log(*a):
    print("[mpfb_head]", *a, flush=True)


def build():
    from bl_ext.blender_org.mpfb.services.humanservice import HumanService
    from bl_ext.blender_org.mpfb.services.targetservice import TargetService
    from bl_ext.blender_org.mpfb.services.faceservice import FaceService
    from bl_ext.blender_org.mpfb.services.assetservice import AssetService

    for o in list(bpy.data.objects): bpy.data.objects.remove(o)
    info = {
        "phenotype": P["ph"], "targets": [], "rig": "", "proxy": "",
        "eyes": "high-poly/high-poly.mhclo", "eyebrows": asset("eyebrows", P["brows"], ".mhclo"), "eyelashes": asset("eyelashes", P["lashes"], ".mhclo"),
        "hair": asset("hair", P["hair"], ".mhclo") if P.get("hair") else "",
        "teeth": "teeth_base/teeth_base.mhclo", "tongue": "tongue01/tongue01.mhclo",
        "skin_mhmat": asset("skins", P["skin"], ".mhmat"), "skin_material_type": "MAKESKIN", "eyes_material_type": "MAKESKIN",
        "clothes": [], "clothes_material_type": "MAKESKIN", "alternative_materials": {},
    }
    st = HumanService.get_default_deserialization_settings()
    st.update({"subdiv_levels": 0, "load_clothes": False, "scale": 0.1})
    body = HumanService.deserialize_from_dict(info, st)
    for t, v in P["targets"].items():
        path = TargetService.target_full_path(t)
        if path: TargetService.load_target(body, path, weight=v)
        else: log("no target", t)
    # (a beard, a moustache: MakeHuman's are "clothes", fitted to the face like the brows)
    for bd in P.get("beards", []):
        HumanService.add_mhclo_asset(asset("clothes", bd, ".mhclo"), body, asset_type="Clothes", subdiv_levels=0, material_type="MAKESKIN")
    # the face's shapes: ARKit's 52 and the visemes, carried onto the eyes, brows, lashes, teeth and tongue
    FaceService.load_targets(body, load_microsoft_visemes=False, load_meta_visemes=True, load_arkit_faceunits=True)
    FaceService.interpolate_targets(body)
    dress(body)
    log("built", body.name, len(body.data.vertices), "verts;", len(body.data.shape_keys.key_blocks) if body.data.shape_keys else 0, "shape keys")
    return body


def dress(body):
    """The iris and the hair's own colour, as the cast list has them (MPFB's defaults are brown eyes, black hair)."""
    D = os.path.expanduser("~/Library/Application Support/Blender/5.2/extensions/.user/blender_org/mpfb/data")
    for o in bpy.data.objects:
        if o.type != "MESH": continue
        n = o.name.lower()
        for slot in o.material_slots:
            m = slot.material
            if not m or not m.node_tree: continue
            for nd in m.node_tree.nodes:
                if nd.type != "TEX_IMAGE" or not nd.image: continue
                f = os.path.basename(nd.image.filepath).lower()
                if f.endswith("_eye.png"):
                    nd.image = bpy.data.images.load(os.path.join(D, "eyes/materials", P["iris"] + "_eye.png"))


def look(body):
    """A three-quarter portrait, lit as an overcast afternoon with a low key from the side, to judge the face by."""
    sc = bpy.context.scene
    sc.render.engine = "BLENDER_EEVEE"
    sc.render.resolution_x, sc.render.resolution_y = 900, 1100
    eyes = [o for o in bpy.data.objects if o.type == "MESH" and "-poly" in o.name.lower()]
    eye_z = sum((e.matrix_world @ v.co).z for e in eyes for v in e.data.vertices) / max(1, sum(len(e.data.vertices) for e in eyes))
    log("eyes at", round(eye_z, 3), [e.name for e in eyes])
    cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam")); sc.collection.objects.link(cam); sc.camera = cam
    cam.data.lens = 85
    tgt = Vector((0, 0, eye_z - 0.03))
    cam.location = tgt + Vector((0.38, -1.05, 0.03))
    cam.rotation_euler = (tgt - cam.location).to_track_quat("-Z", "Y").to_euler()
    key = bpy.data.objects.new("key", bpy.data.lights.new("key", "AREA")); sc.collection.objects.link(key)
    key.data.energy = 60; key.data.size = 0.6; key.location = (0.9, -0.8, eye_z + 0.5)
    key.rotation_euler = (Vector((0, 0, eye_z)) - key.location).to_track_quat("-Z", "Y").to_euler()
    rim = bpy.data.objects.new("rim", bpy.data.lights.new("rim", "AREA")); sc.collection.objects.link(rim)
    rim.data.energy = 40; rim.data.size = 0.4; rim.location = (-0.6, 0.7, eye_z + 0.3)
    rim.rotation_euler = (Vector((0, 0, eye_z)) - rim.location).to_track_quat("-Z", "Y").to_euler()
    w = bpy.data.worlds.new("w"); sc.world = w; w.use_nodes = True
    w.node_tree.nodes["Background"].inputs[0].default_value = (0.42, 0.45, 0.5, 1); w.node_tree.nodes["Background"].inputs[1].default_value = 0.6
    sc.view_settings.view_transform = "AgX"
    sc.render.filepath = OPT["--preview"]
    bpy.ops.render.render(write_still=True)
    log("preview", OPT["--preview"])


# the face's moving shapes kept (ARKit's 52 less the eyes' looking, which the game does by turning the eyes; and the
# visemes, the mouth's shapes for speech)
FACE = set("""browDownLeft browDownRight browInnerUp browOuterUpLeft browOuterUpRight cheekPuff cheekSquintLeft cheekSquintRight
  eyeBlinkLeft eyeBlinkRight eyeSquintLeft eyeSquintRight eyeWideLeft eyeWideRight jawForward jawLeft jawOpen jawRight mouthClose
  mouthDimpleLeft mouthDimpleRight mouthFrownLeft mouthFrownRight mouthFunnel mouthLeft mouthLowerDownLeft mouthLowerDownRight
  mouthPressLeft mouthPressRight mouthPucker mouthRight mouthRollLower mouthRollUpper mouthShrugLower mouthShrugUpper
  mouthSmileLeft mouthSmileRight mouthStretchLeft mouthStretchRight mouthUpperUpLeft mouthUpperUpRight noseSneerLeft noseSneerRight
  viseme_CH viseme_DD viseme_E viseme_FF viseme_I viseme_O viseme_PP viseme_RR viseme_SS viseme_TH viseme_U viseme_aa viseme_kk
  viseme_nn""".split())
# where the game's head has its eyes (Blender's frame: up +Z, front -Y), and how far below them the neck goes into the collar
# (a crowd face: only those the game plays — see liveFace in js/face.js)
CROWD_FACE = set("""eyeBlinkLeft eyeBlinkRight eyeSquintLeft eyeSquintRight browInnerUp mouthSmileLeft mouthSmileRight jawOpen
  viseme_CH viseme_DD viseme_E viseme_FF viseme_I viseme_O viseme_PP viseme_RR viseme_SS viseme_TH viseme_U viseme_aa viseme_kk
  viseme_nn""".split())
if CROWD_ON: FACE = FACE & CROWD_FACE
EYES_AT = {"jakob": Vector((0.0, 0.0205, 1.645))}   # (he stoops: his head further forward over his chest; the rest as below)
EYES_AT_ALL = Vector((0.0, -0.0755, 1.645))
NECK_BELOW = 0.26


def bake_shape(o):
    """The body's own shape (sex, age, the face's own sliders) made the mesh itself; only the face's moving shapes kept."""
    sk = o.data.shape_keys
    if not sk: return
    kb = sk.key_blocks; basis = kb[0]; n = len(o.data.vertices)
    old = [basis.data[i].co.copy() for i in range(n)]
    new = [c.copy() for c in old]
    for k in kb[1:]:
        if k.name in FACE or k.value == 0: continue
        for i in range(n): new[i] += (k.data[i].co - old[i]) * k.value
    for k in kb[1:]:
        if k.name in FACE:
            for i in range(n): k.data[i].co = new[i] + (k.data[i].co - old[i])
            k.value = 0.0
    for i in range(n): basis.data[i].co = new[i]; o.data.vertices[i].co = new[i]
    for k in list(kb[1:]):
        if k.name not in FACE: o.shape_key_remove(k)


def cut(o, keep):
    import bmesh
    bm = bmesh.new(); bm.from_mesh(o.data); bm.verts.ensure_lookup_table()
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if not keep(v)], context="VERTS")
    bm.to_mesh(o.data); bm.free()


def shift(o, fn):
    """Move every vertex (and every shape of it) by fn(vertex)."""
    d = [fn(v) for v in o.data.vertices]
    for i, v in enumerate(o.data.vertices): v.co += d[i]
    if o.data.shape_keys:
        for k in o.data.shape_keys.key_blocks:
            for i in range(len(d)): k.data[i].co += d[i]


# a crowd face's textures: each saved once into models/faces/ under the asset's own name, and shared by every face that
# uses it — the skin, the eyes, the hair and beards — at the size a face in a crowd needs
CROWD_TEX = {"skin": 2048, "hair": 1024, "beard": 1024, "tash": 512, "eyes": 512, "brows": 256, "lashes": 256, "teeth": 512, "tongue": 256}


def crowd_tex(part, img):
    import re
    src = bpy.path.abspath(img.filepath)
    stem = re.sub(r"[^a-z0-9]+", "_", os.path.splitext(os.path.basename(src))[0].lower()).strip("_")
    alpha = part in ("hair", "beard", "tash", "brows", "lashes", "eyes")
    name = f"{part}_{stem}.{'png' if alpha else 'jpg'}"
    dst = os.path.join(FACES, name)
    if not os.path.exists(dst):
        c = bpy.data.images.load(src); c.pixels[0]
        sz = CROWD_TEX.get(part, 1024)
        if c.size[0] > sz: c.scale(sz, max(1, round(c.size[1] * sz / c.size[0])))
        c.file_format = "PNG" if alpha else "JPEG"
        if alpha: c.save(filepath=dst)
        else: c.save(filepath=dst, quality=86)
        log("texture", name, c.size[:])
    return name


def crowd_note(out, tex):
    """The face's entry in models/faces/faces.json: who it suits, and its textures."""
    import json
    f = os.path.join(FACES, "faces.json")
    j = json.load(open(f)) if os.path.exists(f) else {"_help": "Made by tools/blender/mpfb_head.py; read by js/face.js", "heads": {}}
    j["heads"][NAME] = {"file": os.path.basename(out), "sex": "f" if P["ph"]["gender"] < 0.5 else "m", "age": P.get("age", "mid"),
                        "dark": bool(P.get("dark")), "native": bool(P.get("native")), "hair": P.get("hair"), "tex": tex}
    json.dump(j, open(f, "w"), indent=1, sort_keys=True)


FACES = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "models", "faces")


def export(body, out):
    meshes = [o for o in bpy.data.objects if o.type == "MESH"]
    for o in meshes:
        for m in list(o.modifiers): o.modifiers.remove(m)
        o.parent = None
        bake_shape(o)
    eyes = [o for o in meshes if "-poly" in o.name]
    ec = sum((v.co for e in eyes for v in e.data.vertices), Vector()) / sum(len(e.data.vertices) for e in eyes)
    zcut = ec.z - NECK_BELOW
    # the head and neck alone (none of the helpers MPFB fits clothes and hair to)
    gi = body.vertex_groups["body"].index
    inb = [any(g.group == gi and g.weight > 0.5 for g in v.groups) for v in body.data.vertices]
    # (below the jaw only the neck: a round column about its own axis, not the shoulders it runs into)
    zjaw = ec.z - 0.1
    ring = [v.co for v in body.data.vertices if inb[v.index] and zjaw - 0.06 < v.co.z < zjaw - 0.03 and abs(v.co.x) < 0.06]
    ny = sum(c.y for c in ring) / max(1, len(ring))
    # (and the jaw's underside, which on a man's longer jaw hangs below that line: anything in front of the neck's column
    #  above the throat is still the head — cut by the column, it left the brother a hole under the chin, the mouth's
    #  inside showing pink through it. The column itself wide enough to hold the whole neck, so its sides aren't notched)
    def keep(v):
        if not inb[v.index] or v.co.z <= zcut: return False
        if v.co.z > zjaw: return True
        if v.co.y < ny - 0.035 and v.co.z > ec.z - 0.17: return True
        # (and all of it down to below the collar's line, the tops of the shoulders too: the game draws them into the neck
        #  — see neckTrim in face.js — where a cut here left its stepped edge showing above the collar)
        if v.co.z > ec.z - 0.195 and math.hypot(v.co.x, v.co.y - ny) < 0.16: return True
        return math.hypot(v.co.x, v.co.y - ny) < 0.09 + max(0.0, zjaw - 0.07 - v.co.z) * 0.8
    cut(body, keep)
    for o in meshes:
        n = o.name.lower()
        # (the hair lifted a few millimetres off the scalp, which showed through it in patches)
        if any(w in n for w in ("ponytail", "braid", "bob", "short0", "long0", "afro", "bun", "hair")):
            o.data.update(); shift(o, lambda v: v.normal * 0.0025)
        if any(w in n for w in ("beard", "moustache")):
            o.data.update(); shift(o, lambda v: v.normal * 0.0012)
    # (in place: her eyes where the game's head has them)
    off = EYES_AT.get(NAME, EYES_AT_ALL) - ec
    for o in meshes: shift(o, lambda v: off)
    # plain materials the glTF carries: the colour texture (and its alpha, for brows, lashes and hair); the game shades them
    tex = {}
    parts = [("high-poly", "eyes"), ("eyebrow", "brows"), ("eyelash", "lashes"), ("teeth", "teeth"), ("tongue", "tongue")]
    for o in meshes:
        part = "skin" if o is body else next((v for k, v in parts if k in o.name), "hair")
        if any(w in o.name.lower() for w in ("beard", "moustache")):
            nb = sum(1 for x in meshes if x.name.startswith(f"{NAME}_head_beard")); part = "beard" + (str(nb + 1) if nb else "")
            # (a crowd man's moustache and beard apart, so the game can keep either)
            if CROWD_ON: part = "tash" if "moustache" in o.name.lower() else "beard"
        img = None
        for sl in o.material_slots:
            if sl.material and sl.material.node_tree:
                for nd in sl.material.node_tree.nodes:
                    if nd.type == "TEX_IMAGE" and nd.image and not img: img = nd.image
        m = bpy.data.materials.new(f"{NAME}_head_{part}")
        try: m.use_nodes = True
        except Exception: pass
        nt = m.node_tree; bsdf = nt.nodes.get("Principled BSDF")
        if CROWD_ON:
            if img: tex[part] = crowd_tex(part, img)
            o.data.materials.clear(); o.data.materials.append(m); o.name = o.data.name = f"{NAME}_head_{part}"
            continue
        if img and part not in ("brows", "lashes", "hair", "eyes") and not part.startswith("beard") and not img.filepath.lower().endswith(".jpg"):
            # (no see-through in it: stored as a JPEG, a sixth of the PNG)
            jp = os.path.join(bpy.app.tempdir or "/tmp", f"{NAME}_head_{part}.jpg")
            c = bpy.data.images.load(bpy.path.abspath(img.filepath)); c.pixels[0]
            c.file_format = "JPEG"; c.save(filepath=jp, quality=90); img = bpy.data.images.load(jp)
        if img and part == "hair" and img.size[0] > 1024:
            c = bpy.data.images.load(bpy.path.abspath(img.filepath)); c.pixels[0]; c.scale(1024, 1024)
            jp = os.path.join(bpy.app.tempdir or "/tmp", f"{NAME}_head_hair.png")
            c.file_format = "PNG"; c.save(filepath=jp); img = bpy.data.images.load(jp)
        if img:
            tx = nt.nodes.new("ShaderNodeTexImage"); tx.image = img
            nt.links.new(tx.outputs["Color"], bsdf.inputs["Base Color"])
            if part in ("brows", "lashes", "hair", "eyes") or part.startswith("beard"): nt.links.new(tx.outputs["Alpha"], bsdf.inputs["Alpha"])
        o.data.materials.clear(); o.data.materials.append(m)
        o.name = o.data.name = f"{NAME}_head_{part}"
    bpy.ops.export_scene.gltf(filepath=out, export_format="GLB", export_morph=True, export_morph_normal=False, export_apply=True,
                              export_animations=False, export_yup=True, export_image_format="NONE" if CROWD_ON else "AUTO")
    if CROWD_ON: crowd_note(out, tex)
    tot = sum(len(o.data.vertices) for o in meshes)
    log("exported", out, tot, "verts,", len(FACE), "face shapes,", round(os.path.getsize(out) / 1e6, 1), "MB")


body = build()
if "--blend" in OPT: bpy.ops.wm.save_as_mainfile(filepath=OPT["--blend"])
if "--preview" in OPT: look(body)
if "--glb" in OPT: export(body, OPT["--glb"])
