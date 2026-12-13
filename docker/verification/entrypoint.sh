#!/bin/sh
set -eu

# Keep the lockfile-installed Linux ARM64 dependency tree separate from the
# read-only task Worktree. Node resolves packages through NODE_PATH and npm
# scripts resolve executables through PATH.
export PATH="/opt/stagent-runtime/node_modules/.bin:/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin"
export NODE_PATH="/opt/stagent-runtime/node_modules"

# The preinstalled Linux dependency tree is valid only for the exact manifests
# used at image build time. A changed lockfile requires a new image digest.
if [ ! -f /work/package.json ] || [ ! -f /work/package-lock.json ]; then
  echo "E_VERIFICATION_IMAGE_LOCK_MISMATCH: package manifests are missing" >&2
  exit 125
fi
actual_lock_digest=$(cd /work && sha256sum package.json package-lock.json | sha256sum | cut -d ' ' -f1)
expected_lock_digest=$(cat /opt/stagent-runtime/lockfiles.sha256)
if [ "$actual_lock_digest" != "$expected_lock_digest" ]; then
  echo "E_VERIFICATION_IMAGE_LOCK_MISMATCH: rebuild the verification image for this package.json/package-lock.json pair" >&2
  exit 125
fi

# DockerHost overlays this path with an ephemeral tmpfs so package resolution
# from /work uses the image's Linux ARM64 dependency tree, never host node_modules.
if [ ! -d /work/node_modules ]; then
  echo "E_VERIFICATION_NODE_MODULES_OVERLAY_MISSING: /work/node_modules tmpfs is required" >&2
  exit 125
fi
for runtime_entry in /opt/stagent-runtime/node_modules/* /opt/stagent-runtime/node_modules/.[!.]*; do
  [ -e "$runtime_entry" ] || [ -L "$runtime_entry" ] || continue
  entry_name=${runtime_entry##*/}
  if [ ! -e "/work/node_modules/$entry_name" ] && [ ! -L "/work/node_modules/$entry_name" ]; then
    ln -s "$runtime_entry" "/work/node_modules/$entry_name"
  fi
done

# Secret values are mounted as files. Docker receives only namespaced path
# variables; this entrypoint materializes the corresponding environment
# variables in-process without placing secret values in docker argv/env.
for file_key in $(env | cut -d= -f1 | grep '^STAGENT_SECRET_FILE_' || true); do
  key=${file_key#STAGENT_SECRET_FILE_}
  case "$key" in
    ''|[!A-Za-z_]*|*[!A-Za-z0-9_]*)
      echo "invalid secret environment key" >&2
      exit 125
      ;;
  esac
  secret_path=$(printenv "$file_key")
  if [ -z "$secret_path" ] || [ ! -r "$secret_path" ]; then
    echo "E_VERIFICATION_SECRET_MOUNT_MISSING: granted secret file is unavailable" >&2
    exit 125
  fi
  secret_value=$(cat "$secret_path" || { echo "E_VERIFICATION_SECRET_MOUNT_MISSING: secret file read failed" >&2; exit 125; }; printf '.')
  secret_value=${secret_value%.}
  export "$key=$secret_value"
  unset "$file_key"
done

if [ "$#" -eq 0 ]; then
  echo "verification command argv is required" >&2
  exit 125
fi
exec "$@"
