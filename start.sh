#!/usr/bin/env bash
cd "$(dirname "$0")"
if [ ! -f node_modules/express/package.json ] || [ ! -f node_modules/vite/package.json ]; then
  npm install || exit 1
fi
node server.js
