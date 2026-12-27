#!/bin/sh
set -e

echo "[backend] Running pending database migrations for DB_TYPE=${DB_TYPE:-mysql}..."
node ./node_modules/typeorm/cli.js -d dist/database/data-source.js migration:run

echo "[backend] Starting NestJS server..."
exec node dist/main.js
