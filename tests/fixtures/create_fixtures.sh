#!/usr/bin/env bash
# GitPilot Test Fixture Creator
# Creates all test repository fixtures needed for integration tests.
# Run from the project root: bash tests/fixtures/create_fixtures.sh

set -euo pipefail

FIXTURES_DIR="${1:-tests/fixtures/repos}"
mkdir -p "$FIXTURES_DIR"

GIT="git"
GIT_USER_NAME="Test User"
GIT_USER_EMAIL="test@gitpilot.test"

git_init() {
  local dir="$1"
  rm -rf "$dir"
  mkdir -p "$dir"
  $GIT init "$dir"
  $GIT -C "$dir" config user.name "$GIT_USER_NAME"
  $GIT -C "$dir" config user.email "$GIT_USER_EMAIL"
  $GIT -C "$dir" config core.autocrlf false
}

git_commit() {
  local dir="$1"
  local msg="$2"
  $GIT -C "$dir" add -A
  $GIT -C "$dir" commit -m "$msg"
}

# ─── repo-clean ───────────────────────────────────────────────────────────────
# Clean working tree, multiple branches, tags

echo "Creating repo-clean..."
CLEAN="$FIXTURES_DIR/repo-clean"
git_init "$CLEAN"

mkdir -p "$CLEAN/src"
echo "fn main() {}" > "$CLEAN/src/main.rs"
echo "# GitPilot Test Repo" > "$CLEAN/README.md"
echo "*.log" > "$CLEAN/.gitignore"
git_commit "$CLEAN" "Initial commit"

$GIT -C "$CLEAN" checkout -b feature/login
echo "fn login() {}" > "$CLEAN/src/login.rs"
git_commit "$CLEAN" "Add login feature"

$GIT -C "$CLEAN" checkout main || $GIT -C "$CLEAN" checkout master
$GIT -C "$CLEAN" tag v1.0.0

$GIT -C "$CLEAN" checkout -b release/1.1
echo "pub const VERSION: &str = \"1.1.0\";" > "$CLEAN/src/version.rs"
git_commit "$CLEAN" "Bump version to 1.1"

$GIT -C "$CLEAN" checkout main || $GIT -C "$CLEAN" checkout master
echo "repo-clean created."

# ─── repo-dirty ───────────────────────────────────────────────────────────────
# Mixed staged/unstaged/untracked files with various statuses

echo "Creating repo-dirty..."
DIRTY="$FIXTURES_DIR/repo-dirty"
git_init "$DIRTY"

mkdir -p "$DIRTY/src"
echo "fn main() {}" > "$DIRTY/src/main.rs"
echo "fn helper() {}" > "$DIRTY/src/helper.rs"
echo "const MSG: &str = \"hello\";" > "$DIRTY/src/constants.rs"
echo "# README" > "$DIRTY/README.md"
git_commit "$DIRTY" "Initial commit"

# Modified staged
echo "fn main() { println!(\"modified\"); }" > "$DIRTY/src/main.rs"
$GIT -C "$DIRTY" add src/main.rs

# New file staged
echo "pub fn new_fn() {}" > "$DIRTY/src/new_feature.rs"
$GIT -C "$DIRTY" add src/new_feature.rs

# Modified unstaged
echo "fn helper() { /* modified */ }" > "$DIRTY/src/helper.rs"

# Deleted file staged
$GIT -C "$DIRTY" rm src/constants.rs

# Untracked file
echo "some notes" > "$DIRTY/notes.txt"

echo "repo-dirty created."

# ─── repo-conflict ────────────────────────────────────────────────────────────
# Pre-configured merge conflict state

echo "Creating repo-conflict..."
CONFLICT="$FIXTURES_DIR/repo-conflict"
git_init "$CONFLICT"

echo "fn greet() { \"hello\" }" > "$CONFLICT/src.rs"
git_commit "$CONFLICT" "Initial commit"

$GIT -C "$CONFLICT" checkout -b branch-a
echo "fn greet() { \"hello from branch-a\" }" > "$CONFLICT/src.rs"
git_commit "$CONFLICT" "Branch A change"

$GIT -C "$CONFLICT" checkout main || $GIT -C "$CONFLICT" checkout master
echo "fn greet() { \"hello from main\" }" > "$CONFLICT/src.rs"
git_commit "$CONFLICT" "Main change"

# Trigger conflict (this will fail, which is what we want)
$GIT -C "$CONFLICT" merge branch-a || true
echo "repo-conflict created (in conflict state)."

# ─── repo-stash ───────────────────────────────────────────────────────────────
# Multiple stash entries

echo "Creating repo-stash..."
STASH="$FIXTURES_DIR/repo-stash"
git_init "$STASH"

echo "fn main() {}" > "$STASH/main.rs"
git_commit "$STASH" "Initial commit"

echo "fn main() { /* wip 1 */ }" > "$STASH/main.rs"
$GIT -C "$STASH" stash push -m "WIP: work in progress 1"

echo "fn main() { /* wip 2 */ }" > "$STASH/main.rs"
echo "untracked.rs" > "$STASH/untracked.rs"
$GIT -C "$STASH" stash push -m "WIP: work in progress 2" --include-untracked

echo "repo-stash created."

# ─── repo-unicode ─────────────────────────────────────────────────────────────
# Files with non-ASCII names (CJK, emoji, accents)

echo "Creating repo-unicode..."
UNICODE="$FIXTURES_DIR/repo-unicode"
git_init "$UNICODE"

mkdir -p "$UNICODE/src"
echo "// テスト" > "$UNICODE/src/テスト.rs"
echo "// données" > "$UNICODE/src/données.rs"
echo "// emoji" > "$UNICODE/src/emoji_🚀.rs"
git_commit "$UNICODE" "Add unicode-named files"

echo "repo-unicode created."

# ─── repo-rename ──────────────────────────────────────────────────────────────
# Files with renames

echo "Creating repo-rename..."
RENAME="$FIXTURES_DIR/repo-rename"
git_init "$RENAME"

echo "fn old_name() {}" > "$RENAME/old_name.rs"
echo "fn helper() {}" > "$RENAME/helper.rs"
git_commit "$RENAME" "Initial commit"

$GIT -C "$RENAME" mv old_name.rs new_name.rs
echo "fn old_name() { /* modified */ }" > "$RENAME/new_name.rs"
$GIT -C "$RENAME" add new_name.rs
echo "repo-rename created."

# ─── repo-binary ──────────────────────────────────────────────────────────────
# Binary files in changeset

echo "Creating repo-binary..."
BINARY="$FIXTURES_DIR/repo-binary"
git_init "$BINARY"

# Create a minimal 1x1 PNG (binary)
printf '\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR\x00\x00\x00\x01\x00\x00\x00\x01\x08\x02\x00\x00\x00\x90wS\xde\x00\x00\x00\x0cIDATx\x9cc\xf8\x0f\x00\x00\x01\x01\x00\x05\x18\xd8N\x00\x00\x00\x00IEND\xaeB`\x82' > "$BINARY/image.png"
echo "fn main() {}" > "$BINARY/main.rs"
git_commit "$BINARY" "Add binary and text files"

# Modify binary file
printf '\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR\x00\x00\x00\x02\x00\x00\x00\x02\x08\x02\x00\x00\x00' > "$BINARY/image.png"
echo "repo-binary created."

echo ""
echo "All fixtures created successfully in $FIXTURES_DIR"
echo ""
echo "Fixture list:"
ls -la "$FIXTURES_DIR"
