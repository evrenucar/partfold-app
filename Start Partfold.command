#!/bin/zsh
# Start Partfold on the same origin as the original workspace.
set -eu
cd "${0:A:h}/App"
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
export PARTFOLD_PORT=4318
export PARTFOLD_TRIAL_PORT=4319
trial=false
server_args=()
if [[ "${1:-}" == "--sync-demo" ]]; then
  trial=true
  server_args=(--sync-demo)
  shift
  while [[ "${1:-}" == "--peer" && $# -ge 2 ]]; do
    server_args+=(--peer "$2")
    shift 2
  done
  if [[ $# -gt 1 || ( $# -gt 0 && "${1:-}" != "--check" ) ]]; then
    print -u2 "Use --sync-demo followed by optional --peer links and --check."
    exit 1
  fi
fi
port=$PARTFOLD_PORT
if $trial; then port=$PARTFOLD_TRIAL_PORT; fi
address="http://127.0.0.1:$port"
partfold_ready() {
  if $trial; then
    [[ "$(curl -fs --max-time 2 --noproxy '*' "$address/api/version")" == "sync-trial-1" ]] &&
    curl -fs --max-time 2 --noproxy '*' "$address/app.mjs" | cmp -s public/app.mjs -
    return
  fi
  [[ "$(curl -fs --max-time 2 --noproxy '*' "$address/api/version")" == "folder-1" ]] &&
  curl -fs --max-time 2 --noproxy '*' "$address/kit" | cmp -s public/index.html - &&
  curl -fs --max-time 2 --noproxy '*' "$address/app.mjs" | cmp -s public/app.mjs -
}
partfold_links() {
  local private_url=""
  for try in {1..15}; do
    private_url=$(curl -fs --max-time 2 --noproxy '*' "$address/api/preview" || true)
    if [[ -n "$private_url" ]]; then break; fi
    sleep 0.1
  done
  if $trial; then
    if [[ "$private_url" == https://*.ts.net:14444 ]] &&
       curl -fs --max-time 8 --noproxy '*' "$private_url/app.mjs" | cmp -s public/app.mjs -; then
      print "Private sync trial on Tailscale · example data only"
      print "  $private_url/sync"
      return 0
    fi
    print -u2 "Waiting for Tailscale. Use your installed trial offline. Your live folder is separate."
    if [[ "${1:-}" == "--check" ]]; then return 1; fi
    return 0
  fi
  if [[ "$private_url" == https://*.ts.net:14443 ]]; then
    print "Private Partfold on Tailscale"
    print "  $private_url/"
    print "  $private_url/kit   (separate photo demo)"
    if ! curl -fs --max-time 8 --noproxy '*' "$private_url/kit" | cmp -s public/index.html -; then
      print -u2 "Private preview unreachable. Check that Tailscale is connected with the same account on both devices."
      if [[ "${1:-}" == "--check" ]]; then return 1; fi
    fi
    return 0
  fi
  print "Tailscale Serve is unavailable. Use this Mac-only address only for local access. Its storage is separate."
  print "  $address/"
  if [[ "${1:-}" == "--check" ]]; then return 1; fi
}
if partfold_ready; then
  print "Partfold is already running."
  if $trial && (( ${#server_args} > 1 )); then print "Restart the trial to change its peer list."; fi
  partfold_links "${1:-}"
  exit 0
fi
if [[ "${1:-}" == "--check" ]]; then
  print -u2 "Partfold is unavailable or another app is listening on port $port."
  exit 1
fi
if $trial && ! command -v git >/dev/null; then
  print -u2 "The sync trial uses Git. Install Git and reopen this launcher."
  exit 1
fi
if ! command -v node >/dev/null; then
  print -u2 "Node.js is missing. Install Node.js 22 or newer and reopen this launcher."
  exit 1
fi
node server.mjs --tailscale "${server_args[@]}" &
pid=$!
trap 'kill "$pid" 2>/dev/null || true' EXIT
trap 'exit 0' INT TERM HUP
for attempt in {1..40}; do
  if ! kill -0 "$pid" 2>/dev/null; then break; fi
  if partfold_ready; then
    partfold_links
    print "Leave this window open while working. Press Control-C to stop the server."
    wait "$pid"
    exit 0
  fi
  sleep 0.1
done
print -u2 "Could not start Partfold on port $port. Check the error above. Your browser data has not been changed."
exit 1
