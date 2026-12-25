"""One-time import from the original Markdown bundles. Existing files are never overwritten."""
import argparse
import json
import shutil
from pathlib import Path

try:
    import tomllib
except ImportError:
    import tomli as tomllib

ROOT = Path(__file__).resolve().parent


def migrate(source):
    for path in sorted((source / "posts").glob("*/index.md")):
        slug = path.parent.name.lower()
        _, header, body = path.read_text(encoding="utf-8-sig").split("+++", 2)
        meta = tomllib.loads(header)
        if meta.get("draft"):
            continue
        for field in ("date", "lastmod"):
            if field in meta:
                meta[field] = meta[field].isoformat()
        destination = ROOT / "content" / f"{slug}.md"
        destination.parent.mkdir(exist_ok=True)
        with destination.open("x", encoding="utf-8", newline="\n") as output:
            output.write("---\n" + json.dumps(meta, ensure_ascii=False, indent=2) + "\n---" + body)
        for image in path.parent.iterdir():
            if image.name != "index.md" and image.is_file():
                target = ROOT / "static" / "posts" / slug / image.name
                target.parent.mkdir(parents=True, exist_ok=True)
                with image.open("rb") as src, target.open("xb") as dest:
                    shutil.copyfileobj(src, dest)
        print(slug)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("source", type=Path)
    migrate(parser.parse_args().source)
