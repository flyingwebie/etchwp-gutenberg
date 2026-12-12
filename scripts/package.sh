#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
project="$PWD"
version=$(node -p "require('./package.json').version")
grep -qF "const VERSION = '$version';" etchwp-gutenberg.php
grep -qF " * Version: $version" etchwp-gutenberg.php
temp=$(mktemp -d)
trap 'rm -rf "$temp"' EXIT
slug=etchwp-gutenberg
dest="$temp/$slug"
mkdir -p "$dest/assets" "$project/dist"
cp etchwp-gutenberg.php LICENSE README.md "$dest/"
cp assets/editor.css assets/canvas.css assets/canvas.js assets/editor.js assets/builder.js "$dest/assets/"
cp -R src includes package.json package-lock.json "$dest/"
for dep in parse5 entities; do
    printf '\n%s\n\n' "$dep"
    cat "node_modules/$dep/LICENSE"
done > "$dest/THIRD-PARTY-NOTICES.txt"
cd "$temp"
export COPYFILE_DISABLE=1
zip -qrX plugin.zip "$slug" -x '*.DS_Store' '*/._*'
unzip -tq plugin.zip
mv plugin.zip "$project/dist/$slug-$version.zip"
echo "Created dist/$slug-$version.zip"
