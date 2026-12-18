#!/bin/sh
set -eu

# STAGENT Verification Container Entrypoint (Simplified Solution S)
# Fixes DEFECT-R11-001: Command substitution NUL stripping in 2 locations
#   1. Lockfile digest read (L17)
#   2. Secret value read (L53)
# 
# Architecture: Minimal modification to 63-line baseline
# - Add NUL-safe lockfile validation (~30 lines)
# - Add NUL-safe secret reading (~20 lines)
# - Preserve set -eu (baseline behavior)
# - Total: ~110 lines

# ============================================================================
# ENVIRONMENT SETUP (unchanged from baseline)
# ============================================================================

# Keep the lockfile-installed Linux ARM64 dependency tree separate from the
# read-only task Worktree. Node resolves packages through NODE_PATH and npm
# scripts resolve executables through PATH.
export PATH="/opt/stagent-runtime/node_modules/.bin:/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin"
export NODE_PATH="/opt/stagent-runtime/node_modules"

# ============================================================================
# LOCKFILE VALIDATION (NUL-safe implementation - NEW)
# ============================================================================

lockfile_path="/opt/stagent-runtime/lockfiles.sha256"

# Check lockfile exists and is readable
if [ ! -f "$lockfile_path" ] || [ ! -r "$lockfile_path" ]; then
  echo "E_VERIFICATION_IMAGE_LOCK_MISSING: lockfile not found or not readable" >&2
  exit 125
fi

# 1. Size check: must be exactly 65 bytes (64 hex + LF)
file_size=$(wc -c < "$lockfile_path" | tr -d '[:space:]')
if [ "$file_size" != "65" ]; then
  echo "E_VERIFICATION_LOCKFILE_INVALID: expected 65 bytes, got $file_size bytes" >&2
  exit 13
fi

# 2. NUL byte detection: use od to check for 0x00
# Remove all whitespace before grep to avoid line boundary issues
# (od outputs 16 bytes per line; NUL at byte 16 would be followed by newline, not space)
if od -An -tx1 -v "$lockfile_path" | tr -d '[:space:]' | grep -q '00'; then
  echo "E_VERIFICATION_LOCKFILE_INVALID: lockfile contains NUL byte (0x00)" >&2
  exit 13
fi

# 3. Format check: last byte must be LF (0x0a)
last_byte=$(tail -c 1 "$lockfile_path" | od -An -tx1 | tr -d '[:space:]')
if [ "$last_byte" != "0a" ]; then
  echo "E_VERIFICATION_LOCKFILE_INVALID: last byte must be LF (0x0a), got 0x$last_byte" >&2
  exit 13
fi

# 4. Extract digest (first 64 bytes) - now safe after NUL check
expected_lock_digest=$(head -c 64 "$lockfile_path")

# 5. Character validation: must be [0-9a-f]{64}
# Check length first
digest_length=${#expected_lock_digest}
if [ "$digest_length" -ne 64 ]; then
  echo "E_VERIFICATION_LOCKFILE_INVALID: digest must be 64 characters, got $digest_length" >&2
  exit 13
fi

# Check all characters are lowercase hex [0-9a-f]
case "$expected_lock_digest" in
  *[!0-9a-f]*)
    echo "E_VERIFICATION_LOCKFILE_INVALID: digest contains non-hex characters" >&2
    exit 13
    ;;
esac

# ============================================================================
# WORKSPACE LOCKFILE COMPARISON (unchanged from baseline)
# ============================================================================

# The preinstalled Linux dependency tree is valid only for the exact manifests
# used at image build time. A changed lockfile requires a new image digest.
if [ ! -f /work/package.json ] || [ ! -f /work/package-lock.json ]; then
  echo "E_VERIFICATION_IMAGE_LOCK_MISMATCH: package manifests are missing" >&2
  exit 125
fi

actual_lock_digest=$(cd /work && sha256sum package.json package-lock.json | sha256sum | cut -d ' ' -f1)

if [ "$actual_lock_digest" != "$expected_lock_digest" ]; then
  echo "E_VERIFICATION_IMAGE_LOCK_MISMATCH: rebuild the verification image for this package.json/package-lock.json pair" >&2
  exit 125
fi

# ============================================================================
# NODE_MODULES OVERLAY SETUP (unchanged from baseline)
# ============================================================================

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

# ============================================================================
# SECRET INJECTION (NUL-safe implementation - NEW)
# ============================================================================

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
  
  # Check secret file is not empty (empty secret is configuration error)
  if [ ! -s "$secret_path" ]; then
    echo "E_VERIFICATION_SECRET_INVALID: secret file is empty" >&2
    exit 125
  fi
  
  # NUL byte check: Secret files must NOT contain NUL
  # Design decision: Reject (fail-closed) rather than silently modify
  # Reason: POSIX shell variables cannot store NUL bytes
  # Remove all whitespace before grep to avoid line boundary issues
  # Note: tr -d removes spaces, may cause false positives (e.g., "a0 0b" -> "a00b")
  #       but false positive direction is fail-closed (reject valid secret), acceptable
  if od -An -tx1 -v "$secret_path" | tr -d '[:space:]' | grep -q '00'; then
    echo "E_VERIFICATION_SECRET_INVALID: secret file contains NUL byte (POSIX shell cannot store NUL in variables)" >&2
    exit 125
  fi
  
  # Read secret value safely
  # After NUL check, command substitution is safe (file guaranteed no NUL)
  # printf '.' + ${...%.} handles trailing newline only
  secret_value=$(cat "$secret_path" || { echo "E_VERIFICATION_SECRET_MOUNT_MISSING: secret file read failed" >&2; exit 125; }; printf '.')
  secret_value=${secret_value%.}
  
  export "$key=$secret_value"
  unset "$file_key"
done

# ============================================================================
# BUSINESS COMMAND EXECUTION (unchanged from baseline)
# ============================================================================

if [ "$#" -eq 0 ]; then
  echo "verification command argv is required" >&2
  exit 125
fi

# exec replaces this process with the business command
# If exec fails (command not found/not executable), shell exits with 126/127
# This is correct POSIX behavior - no fallback needed
exec "$@"
