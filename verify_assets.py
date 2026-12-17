"""Check that committed frontend source copies match the production fallback copies.

Run before Vite builds dist/, because Vite replaces dist/ with hashed production assets.
"""
from pathlib import Path

ROOT = Path(__file__).resolve().parent

for name in ("script.js", "styles.css"):
    source = (ROOT / name).read_bytes()
    production_copy = (ROOT / "dist" / name).read_bytes()
    if source != production_copy:
        raise SystemExit(f"Frontend asset copies differ: {name} vs dist/{name}")

print("Frontend source assets are synchronized with dist/.")
