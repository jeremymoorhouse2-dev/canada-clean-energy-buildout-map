"""Insert a public Mapbox web token into the static deployment artifact.

The source repository intentionally keeps mapbox_token null. GitHub Actions
supplies MAPBOX_PUBLIC_TOKEN as a repository secret for the deployment build.
The resulting public web asset necessarily exposes the token to browsers;
restrict the token's permitted URLs in Mapbox before promoting the preview.
"""

import json
import os
from pathlib import Path


def main() -> None:
    token = os.environ.get("MAPBOX_PUBLIC_TOKEN", "").strip()
    if not token.startswith("pk."):
        raise SystemExit("MAPBOX_PUBLIC_TOKEN must be a public Mapbox pk. token")

    path = Path("dist/data/map-config.json")
    config = json.loads(path.read_text(encoding="utf-8"))
    if not config.get("mapbox_style"):
        raise SystemExit("Missing mapbox_style in map-config.json")

    config["mapbox_token"] = token
    path.write_text(json.dumps(config, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")


if __name__ == "__main__":
    main()
