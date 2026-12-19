"""
Génère les pages HTML publiques des textes légaux à partir de docs/legal/*.md (GYM-112).
Servies par l'API sans connexion :
  https://gymio-api.onrender.com/legal/politique-confidentialite.html
  https://gymio-api.onrender.com/legal/cgu.html
  https://gymio-api.onrender.com/legal/support.html (URL d'assistance de la fiche App Store)
À relancer après chaque modification des .md :  pip install markdown && python3 tools/legal/build_legal_html.py
"""
import pathlib

import markdown

ROOT = pathlib.Path(__file__).resolve().parents[2]
SRC = ROOT / "docs" / "legal"
OUT = ROOT / "backend" / "src" / "main" / "resources" / "static" / "legal"
PAGES = {
    "POLITIQUE_CONFIDENTIALITE.md": ("politique-confidentialite.html", "Politique de confidentialité de GymIo"),
    "CGU.md": ("cgu.html", "Conditions générales d'utilisation de GymIo"),
    "SUPPORT.md": ("support.html", "Assistance GymIo"),
}
TEMPLATE = """<!DOCTYPE html>
<html lang="fr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{title}</title>
<style>
:root {{ color-scheme: light dark; }}
body {{ margin: 0 auto; max-width: 760px; padding: 32px 20px 64px; font: 16px/1.6 -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; }}
h1 {{ font-size: 28px; line-height: 1.2; }}
h2 {{ font-size: 20px; margin-top: 2em; }}
table {{ border-collapse: collapse; width: 100%; font-size: 14px; display: block; overflow-x: auto; }}
th, td {{ border: 1px solid #8884; padding: 6px 8px; text-align: left; vertical-align: top; }}
a {{ color: inherit; }}
</style>
</head>
<body>
{body}
</body>
</html>
"""


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    for source, (target, title) in PAGES.items():
        text = (SRC / source).read_text(encoding="utf-8")
        for other, (other_target, _) in PAGES.items():
            text = text.replace(f"]({other})", f"]({other_target})")
        body = markdown.markdown(text, extensions=["tables"])
        (OUT / target).write_text(TEMPLATE.format(title=title, body=body), encoding="utf-8")
        print("écrit", OUT / target)


if __name__ == "__main__":
    main()
