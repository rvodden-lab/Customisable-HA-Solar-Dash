"""Build an allowlisted manual-install ZIP from the already bundled module."""
from pathlib import Path
import json
import zipfile

root = Path(__file__).resolve().parent.parent
output = root / "dist" / "customisable-solar-card.zip"
files = [
    root / "dist" / "customisable-solar-card.js",
    root / "README.md",
    root / "LICENSE",
    root / "NOTICE",
    root / "docs" / "configuration.md",
    root / "docs" / "image-packs.md",
    root / "docs" / "image-prompts.md",
    root / "docs" / "release.md",
    root / "docs" / "images" / "desktop.png",
    root / "docs" / "images" / "mobile.png",
    root / "CHANGELOG.md",
    root / "examples" / "basic.yaml",
    root / "examples" / "two-inverters.yaml",
    root / "examples" / "image-pack-catalog.json",
    root / "assets" / "equipment" / "PROVENANCE.md",
]
for file in files:
    if not file.is_file() or file.is_symlink():
        raise SystemExit(f"Missing or symlinked release file: {file.relative_to(root)}")
    file.resolve().relative_to(root)
output.parent.mkdir(exist_ok=True)
with zipfile.ZipFile(output, "w", compression=zipfile.ZIP_DEFLATED) as archive:
    for file in files:
        name = "customisable-solar-card.js" if file.parent.name == "dist" else file.relative_to(root).as_posix()
        info = zipfile.ZipInfo(name, date_time=(2026, 1, 1, 0, 0, 0))
        info.compress_type = zipfile.ZIP_DEFLATED
        info.external_attr = 0o644 << 16
        archive.writestr(info, file.read_bytes())
version = json.loads((root / "package.json").read_text())["version"]
print(f"Built {output} ({output.stat().st_size} bytes); version {version}")
print("Local development artifact only. No upload, installation or release was performed.")
