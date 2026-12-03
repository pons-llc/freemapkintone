#!/bin/bash
# mapKintone Free版のパッケージ化 → plugin.zip
# 秘密鍵（*.private.ppk）は通常版とは別。初回は鍵を生成する（=通常版とは別のプラグインID）。
set -e
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
KEY="$SCRIPT_DIR/free.private.ppk"

if [ ! -f "$KEY" ]; then
  echo "🔑 秘密鍵がないので生成します: $KEY"
  openssl genrsa -traditional -out "$KEY" 1024 2>/dev/null || openssl genrsa -out "$KEY" 1024
fi

cli-kintone plugin pack \
  --input "$SCRIPT_DIR/src/manifest.json" \
  --private-key "$KEY" \
  --output "$SCRIPT_DIR/plugin.zip"

echo "✅ Plugin packed successfully: $SCRIPT_DIR/plugin.zip"
ls -lh "$SCRIPT_DIR/plugin.zip"
