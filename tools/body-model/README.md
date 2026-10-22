# Modèle musculaire 3D (KAN-71)

Silhouette 3D stylisée générée avec Blender, un objet par groupe musculaire. Le nom de chaque
objet est le code du muscle côté backend (`CHEST`, `BICEPS`...). `BODY` est le reste du corps,
jamais sélectionnable.

| Fichier | Rôle |
|---|---|
| `build_body_model.py` | script Blender qui construit le modèle et exporte tout |
| `gymio_body.blend` | modèle à retoucher dans Blender |
| `gymio_body.glb` | export glTF (aperçu, autres outils) |
| `frontend/src/components/body3d/bodyModelData.ts` | données chargées par l'app (généré) |

## Regénérer depuis le script

```bash
blender --background --python build_body_model.py
# ou avec le module pip : pip install bpy && python build_body_model.py
```

## Retoucher le modèle dans Blender

1. Ouvrir `gymio_body.blend`, modifier les formes (sculpt, edit mode...).
2. Garder un objet par muscle et ne pas renommer les objets : le nom fait le lien avec le backend.
   Un nouveau muscle doit porter un code qui existe dans la table `muscles`.
3. Sauvegarder, puis réexporter sans reconstruire les formes :

```bash
blender --background gymio_body.blend --python build_body_model.py -- --from-blend
```

Contraintes de l'export app : moins de 65 535 sommets par objet (indices 16 bits), et un fichier
`bodyModelData.ts` raisonnable (aujourd'hui ~370 Ko). Repère : le script convertit de Blender
(Z vers le haut, face à -Y) vers three.js (Y vers le haut, face à +Z).
