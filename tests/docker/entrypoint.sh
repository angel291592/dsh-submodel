#!/usr/bin/env bash
set -euo pipefail

export DSH_HOME="${DSH_HOME:-/data/dsh}"
PROFILE="${DSH_PROFILE:-web}"
PLUGIN_SPEC="${DSH_PLUGIN_SPEC:-/plugin}"
CONTAINER_PORT="${DSH_CONTAINER_PORT:-51880}"
PUBLIC_PORT="${DSH_PUBLIC_PORT:-$CONTAINER_PORT}"
PUBLIC_HOST="${DSH_PUBLIC_HOST:-127.0.0.1}"
MODE="${1:-web}"

log() { printf '[dsh-docker] %s\n' "$*" >&2; }

VERIFY_WORK=""
VERIFY_PID=""

cleanup_verify() {
  if [ -n "${VERIFY_PID:-}" ]; then
    kill "$VERIFY_PID" 2>/dev/null || true
    wait "$VERIFY_PID" 2>/dev/null || true
  fi
  if [ -n "${VERIFY_WORK:-}" ]; then
    rm -rf "$VERIFY_WORK"
  fi
}

ensure_profile() {
  mkdir -p "$DSH_HOME"
  if [ ! -f "$DSH_HOME/profiles/$PROFILE/package.json" ]; then
    dsh --profile "$PROFILE" --dump-config >/dev/null
    if [ -n "${DSH_SEED_PATCH:-}" ] && [ -f "$DSH_SEED_PATCH" ]; then
      cp "$DSH_SEED_PATCH" "$DSH_HOME/profiles/$PROFILE/cordis.patch.yml"
      log "seeded profile patch from $DSH_SEED_PATCH"
    fi
  fi
  if [ -n "${DSH_SEED_CREDENTIALS:-}" ] && [ -f "$DSH_SEED_CREDENTIALS" ] && [ ! -f "$DSH_HOME/.credentials.yaml" ]; then
    cp "$DSH_SEED_CREDENTIALS" "$DSH_HOME/.credentials.yaml"
    chmod 600 "$DSH_HOME/.credentials.yaml"
    log "seeded credentials file"
  fi
}

install_plugin() {
  log "installing plugin: $PLUGIN_SPEC"
  local install_log
  install_log="$(mktemp)"
  if ! dsh plugin --profile "$PROFILE" add "$PLUGIN_SPEC" >"$install_log" 2>&1; then
    log "plugin installation failed"
    cat "$install_log" >&2
    rm -f "$install_log"
    exit 1
  fi
  rm -f "$install_log"
  local version="unknown"
  local plugin_dir="$DSH_HOME/profiles/$PROFILE/node_modules/dsh-submodel"
  if [ -f "$plugin_dir/package.json" ]; then
    version="$(PLUGIN_DIR="$plugin_dir" node -e "try{console.log(require(process.env.PLUGIN_DIR + '/package.json').version)}catch{console.log('unknown')}")"
  fi
  log "dsh-submodel installed (version: $version)"
}

container_ip() {
  node -e "const os=require('node:os');for(const rows of Object.values(os.networkInterfaces()))for(const row of rows||[])if(row.family==='IPv4'&&!row.internal){process.stdout.write(row.address);process.exit(0)}process.stdout.write('127.0.0.1')"
}

server_url() {
  local out_file="$1"
  grep -o 'dsh web: http://[^[:space:]]*' "$out_file" | head -n 1 | sed 's/^dsh web: //'
}

start_web() {
  ensure_profile
  install_plugin
  local ip
  ip="$(container_ip)"
  log "DSH $PROFILE ($(dsh --version)) listening on ${ip}:${CONTAINER_PORT}, advertised as http://${PUBLIC_HOST}:${PUBLIC_PORT}"
  exec dsh --profile "$PROFILE" --host "$ip" --port "$CONTAINER_PORT" --no-open \
    --public-url "http://${PUBLIC_HOST}:${PUBLIC_PORT}" \
    --trusted-host "${PUBLIC_HOST}:${PUBLIC_PORT}"
}

verify() {
  VERIFY_WORK="$(mktemp -d)"
  export DSH_HOME="$VERIFY_WORK/home"
  PROFILE="web"
  mkdir -p "$DSH_HOME"
  VERIFY_PID=""
  trap cleanup_verify EXIT

  log "verify: DSH $(dsh --version) (expected ${DSH_TEST_VERSION:-unknown})"
  if [ -n "${DSH_TEST_VERSION:-}" ] && [ "$(dsh --version)" != "$DSH_TEST_VERSION" ]; then
    log "verify: DSH version mismatch"
    exit 1
  fi
  ensure_profile
  install_plugin

  local composed
  composed="$(dsh --profile "$PROFILE" --dump-config 2>/dev/null)"
  if ! printf '%s\n' "$composed" | grep -q '^  name: dsh-submodel$'; then
    log "verify: dsh-submodel bundle missing from composed config"
    exit 1
  fi
  if ! printf '%s\n' "$composed" | grep -q '^- id: submodel$'; then
    log "verify: submodel row missing from composed config"
    exit 1
  fi
  log "verify: composed config includes dsh-submodel row"

  if [ -f /plugin/package.json ] && [ -f "$DSH_HOME/profiles/$PROFILE/node_modules/dsh-submodel/package.json" ]; then
    local expected actual
    expected="$(node -p "require('/plugin/package.json').version")"
    actual="$(node -p "require(process.env.DSH_HOME + '/profiles/web/node_modules/dsh-submodel/package.json').version")"
    if [ "$expected" != "$actual" ]; then
      log "verify: installed plugin version $actual != source version $expected"
      exit 1
    fi
    log "verify: installed plugin version $actual matches source"
  fi

  for file in lib/index.js lib/delegation.js lib/watchdog.js client.js; do
    if [ -f "/plugin/$file" ]; then
      node --check "/plugin/$file"
    fi
  done
  log "verify: source syntax checks passed"

  local out="$VERIFY_WORK/web.out.log" err="$VERIFY_WORK/web.err.log"
  dsh --profile "$PROFILE" --host 127.0.0.1 --port 18599 --no-open >"$out" 2>"$err" &
  VERIFY_PID=$!
  local ready=0
  for _ in $(seq 1 80); do
    if grep -q 'dsh web:' "$out" 2>/dev/null; then ready=1; break; fi
    if ! kill -0 "$VERIFY_PID" 2>/dev/null; then break; fi
    sleep 0.5
  done
  if [ "$ready" -ne 1 ]; then
    log "verify: web server did not become ready"
    cat "$out" >&2 || true
    cat "$err" >&2 || true
    exit 1
  fi
  node /opt/dsh-test/verify-web.mjs "$out" "$err"
  log "verify: PASS"
}

case "$MODE" in
  web) start_web ;;
  verify) verify ;;
  bash|shell) exec bash ;;
  *) log "unknown mode: $MODE"; exit 2 ;;
esac
