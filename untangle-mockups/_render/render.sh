#!/bin/bash
# usage: ./render.sh s1-a s2-b ...  -> ../images/<id>.png（2388x1668）に書き出して最適化
# 事前に別ターミナルで: node serve.js
cd "$(dirname "$0")"
OUT="$(cd ../images && pwd)"
for id in "$@"; do node shoot.js "$id" "$OUT/$id.png" 2>&1 | grep -v "GPU stall"; python3 opt.py "$OUT/$id.png"; done
