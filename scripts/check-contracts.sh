#!/usr/bin/env bash
# Сверяет пути `/api/v1/...` из src/api/client.ts с OpenAPI спеки.
set -euo pipefail

root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
spec_dir="${1:-${root}/spec}"
openapi="${spec_dir}/docs/contracts/openapi/daas-core.yaml"
client="${root}/src/api/client.ts"

if [[ ! -f "${client}" ]]; then
  echo "Нет файла клиента: ${client}" >&2
  exit 1
fi

if [[ ! -f "${openapi}" ]]; then
  echo "Нет OpenAPI: ${openapi}" >&2
  exit 1
fi

work="$(mktemp -d)"
trap 'rm -rf "${work}"' EXIT

python3 - "${client}" "${openapi}" "${work}" <<'PY'
import re
import sys
from pathlib import Path

client_path, openapi_path, work = sys.argv[1:]
client_text = Path(client_path).read_text(encoding="utf-8")
openapi_text = Path(openapi_path).read_text(encoding="utf-8")

found = re.findall(r"`(/api/v1/[^`\n]+)`", client_text)
client_paths: list[str] = []
seen: set[str] = set()
for path in found:
    if path not in seen:
        seen.add(path)
        client_paths.append(path)

openapi_paths = set(re.findall(r"^  (/api/v1/\S+):\s*$", openapi_text, flags=re.M))
matched = [path for path in client_paths if path in openapi_paths]

def dump(name: str, paths: list[str]) -> None:
    text = "\n".join(paths)
    if paths:
        text += "\n"
    Path(work, name).write_text(text, encoding="utf-8")

dump("client_paths.txt", client_paths)
dump("matched_paths.txt", matched)
print(
    f"путей клиента: {len(client_paths)}; путей OpenAPI /api/v1: {len(openapi_paths)}",
    file=sys.stderr,
)
PY

if ! diff -u \
  --label "openapi" \
  --label "client" \
  "${work}/matched_paths.txt" \
  "${work}/client_paths.txt"; then
  echo "В src/api/client.ts есть путь /api/v1, которого нет в OpenAPI." >&2
  exit 1
fi

if [[ ! -s "${work}/client_paths.txt" ]]; then
  echo "В src/api/client.ts нет путей /api/v1." >&2
  exit 1
fi

echo "Контракт клиента совпадает с OpenAPI."
