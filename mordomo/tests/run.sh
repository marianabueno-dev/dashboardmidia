#!/usr/bin/env bash
# Roda os testes de segurança: emuladores do Firebase + servidor local + tests/security.test.mjs.
# Precisa de Java (para o emulador do Firestore). Uso: npm test
set -euo pipefail
cd "$(dirname "$0")/.."
LOG=$(mktemp -d)
cleanup() { kill "${DEV:-}" 2>/dev/null || true; kill "${EMU:-}" 2>/dev/null || true; }
trap cleanup EXIT
npx -y firebase-tools@15 emulators:start --project demo-casa --only auth,firestore > "$LOG/emu.log" 2>&1 & EMU=$!
for i in $(seq 1 90); do grep -q "All emulators ready" "$LOG/emu.log" && break; sleep 2; done
grep -q "All emulators ready" "$LOG/emu.log" || { cat "$LOG/emu.log"; exit 1; }
node tests/devserver.mjs > "$LOG/dev.log" 2>&1 & DEV=$!
for i in $(seq 1 30); do curl -s -o /dev/null http://127.0.0.1:5055/ && break; sleep 1; done
node tests/security.test.mjs || { echo "--- log do servidor ---"; tail -40 "$LOG/dev.log"; exit 1; }
