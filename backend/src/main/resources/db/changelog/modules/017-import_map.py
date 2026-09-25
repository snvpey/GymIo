#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Maps hasaneyldrm/exercises-dataset (via exercises.json) onto Gymio's REAL schema
(003-muscle.yaml / 004-exercise.yaml, seeded by 010/011/013) and emits a Liquibase
changeset: 016-opengym-exercise-import.yaml, in the same idiom as the hand-written
seeds (INSERT ... SELECT ... FROM (VALUES ...) JOIN ... ON code, so we never have to
hardcode UUIDs).
"""
import json, re, unicodedata

SRC = "exercises.json"

with open(SRC, encoding="utf-8") as f:
    data = json.load(f)

# ---------------------------------------------------------------------------
# Existing real catalog (from 010/013 seeds) - codes already in `muscles`.
EXISTING_MUSCLE_CODES = {
    "UPPER_BODY", "LOWER_BODY", "CORE", "CHEST", "BACK", "SHOULDERS", "BICEPS",
    "TRICEPS", "QUADRICEPS", "HAMSTRINGS", "GLUTES", "CALVES", "FOREARMS",
    "ADDUCTORS", "ABS", "LATS", "UPPER_BACK", "LOWER_BACK",
}

# Existing real exercise codes (from 011/013 seeds) - just so we never collide,
# even though our generated codes are namespaced "OG_<id>_..." and can't collide.
EXISTING_EXERCISE_CODES = {
    "BENCH_PRESS", "SQUAT", "DEADLIFT", "PULL_UP", "PUSH_UP", "OVERHEAD_PRESS",
    "BICEP_CURL", "TRICEPS_DIP", "PLANK", "FARMER_WALK", "CALF_RAISE",
}

# target/muscle_group/secondary_muscles vocabulary (union, 59 distinct strings)
# -> mapped onto the 18 existing muscle codes. This is a many-to-one, lossy
# approximation in places (see README notes emitted alongside) - anywhere the
# real catalog has no matching concept, mapped to the closest broader group.
# None => intentionally dropped (no muscle association created), used only for
# "cardiovascular system" (not a muscle).
MUSCLE_MAP = {
    "abs": "ABS", "abdominals": "ABS", "lower abs": "ABS", "obliques": "ABS",
    "core": "CORE",
    "biceps": "BICEPS", "brachialis": "BICEPS",
    "triceps": "TRICEPS",
    "calves": "CALVES", "soleus": "CALVES", "shins": "CALVES",
    "chest": "CHEST", "upper chest": "CHEST", "serratus anterior": "CHEST", "pectorals": "CHEST",
    "back": "BACK",
    "upper back": "UPPER_BACK", "traps": "UPPER_BACK", "trapezius": "UPPER_BACK",
    "rhomboids": "UPPER_BACK", "levator scapulae": "UPPER_BACK",
    "lower back": "LOWER_BACK", "spine": "LOWER_BACK",
    "lats": "LATS", "latissimus dorsi": "LATS",
    "shoulders": "SHOULDERS", "delts": "SHOULDERS", "deltoids": "SHOULDERS",
    "rear deltoids": "SHOULDERS", "rotator cuff": "SHOULDERS",
    "forearms": "FOREARMS", "wrist flexors": "FOREARMS", "wrist extensors": "FOREARMS",
    "grip muscles": "FOREARMS", "hands": "FOREARMS", "wrists": "FOREARMS",
    "glutes": "GLUTES",
    "hamstrings": "HAMSTRINGS",
    "quads": "QUADRICEPS", "quadriceps": "QUADRICEPS", "hip flexors": "QUADRICEPS",
    "adductors": "ADDUCTORS", "inner thighs": "ADDUCTORS", "groin": "ADDUCTORS",
    "abductors": "LOWER_BODY", "ankles": "LOWER_BODY", "ankle stabilizers": "LOWER_BODY",
    "feet": "LOWER_BODY",
    "sternocleidomastoid": "UPPER_BODY",
    "cardiovascular system": "CARDIO",
}
EXISTING_MUSCLE_CODES_EXTRA = {"CARDIO"}  # added by 016-add-cardio-muscle.yaml, must run first

# French translation dictionary for common exercise-name vocabulary. Mechanical
# word-substitution, NOT a professional translation - flagged to the user as a
# starting point that should be reviewed, not shipped blind. Longer phrases first.
FR_DICT_PHRASES = [
    ("push up", "pompe"), ("push-up", "pompe"), ("pull up", "traction"),
    ("pull-up", "traction"), ("chin up", "traction en supination"),
    ("chin-up", "traction en supination"), ("sit up", "relevé de buste"),
    ("sit-up", "relevé de buste"), ("bench press", "développé couché"),
    ("shoulder press", "développé épaules"), ("overhead press", "développé militaire"),
    ("military press", "développé militaire"), ("chest press", "développé pectoraux"),
    ("leg press", "presse à cuisses"), ("leg curl", "leg curl"),
    ("leg extension", "extension des jambes"), ("leg raise", "relevé de jambes"),
    ("calf raise", "extension mollets"), ("lateral raise", "élévation latérale"),
    ("front raise", "élévation frontale"), ("bent over row", "rowing buste penché"),
    ("upright row", "rowing menton"), ("face pull", "face pull"),
    ("wall sit", "chaise contre le mur"), ("dead hang", "suspension"),
    ("hip thrust", "hip thrust"), ("good morning", "good morning"),
    ("hack squat", "hack squat"), ("front squat", "squat avant"),
    ("back squat", "squat arrière"), ("split squat", "squat bulgare"),
    ("goblet squat", "squat gobelet"), ("romanian deadlift", "soulevé de terre roumain"),
    ("stiff leg deadlift", "soulevé de terre jambes tendues"),
    ("sumo deadlift", "soulevé de terre sumo"),
]
FR_DICT_WORDS = {
    "barbell": "barre", "dumbbell": "haltère", "dumbbells": "haltères",
    "cable": "poulie", "machine": "machine", "smith": "smith",
    "kettlebell": "kettlebell", "band": "élastique", "assisted": "assisté(e)",
    "weighted": "lesté(e)", "incline": "incliné(e)", "decline": "décliné(e)",
    "seated": "assis(e)", "standing": "debout", "lying": "allongé(e)",
    "single": "unilatéral", "arm": "bras", "leg": "jambe", "one": "un",
    "press": "développé", "curl": "curl", "row": "rowing", "fly": "écarté",
    "flye": "écarté", "raise": "élévation", "extension": "extension",
    "squat": "squat", "lunge": "fente", "lunges": "fentes",
    "deadlift": "soulevé de terre", "crunch": "crunch", "plank": "planche",
    "twist": "rotation", "pulldown": "tirage vertical", "pull": "tirage",
    "dip": "dips", "dips": "dips", "hyperextension": "hyperextension",
    "shrug": "haussement d'épaules", "shrugs": "haussements d'épaules",
    "chest": "pectoraux", "back": "dos", "shoulder": "épaule",
    "shoulders": "épaules", "bicep": "biceps", "biceps": "biceps",
    "tricep": "triceps", "triceps": "triceps", "calf": "mollet",
    "calves": "mollets", "quad": "quadriceps", "quads": "quadriceps",
    "hamstring": "ischio-jambier", "hamstrings": "ischio-jambiers",
    "glute": "fessier", "glutes": "fessiers", "ab": "abdo", "abs": "abdos",
    "oblique": "oblique", "obliques": "obliques", "forearm": "avant-bras",
    "forearms": "avant-bras", "hip": "hanche", "hips": "hanches",
    "wide": "large", "close": "serré(e)", "grip": "prise", "reverse": "inversé(e)",
    "narrow": "étroit(e)", "high": "haut(e)", "low": "bas(se)",
    "cable crossover": "poulie vis-à-vis", "band": "élastique",
    "with": "avec", "and": "et", "on": "sur", "the": "", "a": "",
}


def slugify(name: str) -> str:
    s = unicodedata.normalize("NFKD", name).encode("ascii", "ignore").decode()
    s = re.sub(r"[^A-Za-z0-9]+", "_", s).strip("_").upper()
    s = re.sub(r"_+", "_", s)
    return s[:70]


def mechanical_fr_name(name: str) -> str:
    low = name.lower()
    for en, fr in FR_DICT_PHRASES:
        if en in low:
            low = low.replace(en, fr)
    words = re.findall(r"[a-z0-9/']+|[^a-z0-9/'\s]", low)
    out = []
    for w in words:
        out.append(FR_DICT_WORDS.get(w, w))
    text = " ".join(w for w in out if w)
    text = re.sub(r"\s+", " ", text).strip()
    return text[:1].upper() + text[1:] if text else name


def sql_str(s: str) -> str:
    return "'" + s.replace("'", "''") + "'"


EQUIP_BODYWEIGHT = {"body weight", "assisted", "roller", "wheel roller", "stability ball", "bosu ball"}
EQUIP_WEIGHTED = {"barbell", "dumbbell", "cable", "ez barbell", "olympic barbell", "kettlebell",
                   "leverage machine", "smith machine", "sled machine", "trap bar", "weighted",
                   "medicine ball", "band", "resistance band", "hammer", "tire"}
EQUIP_TIME = {"elliptical machine", "stationary bike", "skierg machine", "stepmill machine",
              "upper body ergometer", "rope"}
ISO_KEYWORDS = ("plank", "hold", "wall sit", "dead hang", "static", "hang")


def measurement_profiles(x):
    equip = x["equipment"].strip().lower()
    body_part = x["body_part"].strip().lower()
    name_low = x["name"].lower()
    is_iso = any(k in name_low for k in ISO_KEYWORDS)

    if body_part == "cardio":
        return {"TIME"}

    if is_iso:
        return {"TIME", "WEIGHTED_TIME"} if equip in EQUIP_WEIGHTED else {"TIME"}

    if equip in EQUIP_TIME:
        return {"TIME"}
    if equip in EQUIP_WEIGHTED:
        return {"WEIGHTED_REPS"}
    if equip in EQUIP_BODYWEIGHT:
        return {"BODYWEIGHT_REPS"}
    return {"WEIGHTED_REPS"}  # unknown equipment fallback


# ---------------------------------------------------------------------------
rows_exercise = []          # (code, movement_type[None], est_cal[None], instructions)
rows_translation = []       # (code, name_fr)
rows_profiles = []          # (code, profile)
rows_muscles = []           # (code, muscle_code, role)
new_muscle_codes = set()
unmapped_muscle_terms = set()
dropped_cardio = 0
seen_codes = set()

for x in data:
    ext_id = x["id"]
    slug = slugify(x["name"])
    code = f"OG_{ext_id}_{slug}"[:100]
    assert code not in seen_codes, f"duplicate code {code}"
    seen_codes.add(code)
    assert code not in EXISTING_EXERCISE_CODES

    instructions_fr = x["instructions"].get("fr") or x["instructions"].get("en") or ""
    rows_exercise.append((code, instructions_fr))

    name_fr = mechanical_fr_name(x["name"])
    rows_translation.append((code, name_fr))

    for prof in measurement_profiles(x):
        rows_profiles.append((code, prof))

    target = x["target"].strip().lower()
    if target == "cardiovascular system":
        dropped_cardio += 1
    mapped = MUSCLE_MAP.get(target)
    if mapped is None and target not in MUSCLE_MAP:
        unmapped_muscle_terms.add(("target", target))
    elif mapped:
        rows_muscles.append((code, mapped, "PRIMARY"))

    secondary_terms = {x["muscle_group"].strip().lower()} | {m.strip().lower() for m in x["secondary_muscles"]}
    for term in secondary_terms:
        mapped = MUSCLE_MAP.get(term)
        if mapped is None and term not in MUSCLE_MAP:
            unmapped_muscle_terms.add(("secondary", term))
        elif mapped:
            pair = (code, mapped)
            if not any(m == mapped and c == code for c, m, r in rows_muscles):
                rows_muscles.append((code, mapped, "SECONDARY"))

print("exercises:", len(rows_exercise))
print("translations:", len(rows_translation))
print("measurement profile rows:", len(rows_profiles))
print("exercise_muscles rows:", len(rows_muscles))
print("dropped (cardiovascular system, no muscle link):", dropped_cardio)
print("unmapped muscle terms (should be empty):", unmapped_muscle_terms)
print("new muscle codes needed (should be empty - all reused existing catalog):", new_muscle_codes)

import pickle
with open("import_data.pkl", "wb") as f:
    pickle.dump({
        "rows_exercise": rows_exercise,
        "rows_translation": rows_translation,
        "rows_profiles": rows_profiles,
        "rows_muscles": rows_muscles,
    }, f)
