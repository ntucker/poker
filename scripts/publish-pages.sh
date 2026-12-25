#!/usr/bin/env bash
# Publishes the site to the gh-pages branch, which GitHub Pages serves.
#   publish-pages.sh <folder> ""                  the main site, at the root (keeps pr-preview/)
#   publish-pages.sh <folder> pr-preview/pr-<N>   a pull request's preview
#   publish-pages.sh "" pr-preview/pr-<N>         remove that preview
# Needs GITHUB_TOKEN. Written for this repository's SHA-256 commits, which
# off-the-shelf Pages actions reject.
set -euo pipefail
src="$1"
target="$2"
[ -z "$src" ] || src="$(cd "$src" && pwd)"
auth="AUTHORIZATION: basic $(printf 'x-access-token:%s' "$GITHUB_TOKEN" | base64 -w0)"
url="$GITHUB_SERVER_URL/$GITHUB_REPOSITORY"
built="$(git rev-parse HEAD)" # the commit checked out and exported
work="$(mktemp -d)"
cd "$work"

# Another job can push between our fetch and push; then start again from its commit.
for attempt in 1 2 3 4 5; do
  rm -rf "$work"/{*,.[!.]*} 2>/dev/null || true
  git init -q --object-format=sha256 .
  git config user.name 'github-actions[bot]'
  git config user.email '41898282+github-actions[bot]@users.noreply.github.com'
  if git -c http.extraheader="$auth" fetch -q --depth=1 "$url" gh-pages 2>/dev/null; then
    git checkout -q -B gh-pages FETCH_HEAD
  else
    git checkout -q --orphan gh-pages
  fi

  if [ -z "$target" ]; then
    find . -mindepth 1 -maxdepth 1 ! -name .git ! -name pr-preview -exec rm -rf {} +
    cp -aL "$src"/. ./
  else
    rm -rf "$target"
    if [ -n "$src" ]; then mkdir -p "$target" && cp -aL "$src"/. "$target"/; fi
  fi
  touch .nojekyll

  git add -A
  git diff --cached --quiet && { echo "gh-pages already up to date"; exit 0; }
  git commit -q -m "Publish ${target:-site} from $built"
  if git -c http.extraheader="$auth" push -q "$url" gh-pages; then
    echo "Published ${target:-the site} to gh-pages"
    exit 0
  fi
  echo "gh-pages moved; retrying ($attempt)"
  sleep $((attempt * 3))
done
echo "Could not publish to gh-pages" >&2
exit 1
