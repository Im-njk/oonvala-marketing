#!/usr/bin/env bash
# Publish this folder to one environment.
#   tools/deploy.sh test   → github.com/Im-njk/oonvale-test      → https://test.oonvale.in
#   tools/deploy.sh prod   → github.com/Im-njk/oonvala-marketing → https://oonvale.in
# Each repo keeps its own CNAME; the test site also gets a robots.txt that blocks search engines.
# Always deploy to test first, check it, then deploy the same commit to prod.
set -euo pipefail
ENV="${1:-}"; SRC="$(cd "$(dirname "$0")/.." && pwd)"
case "$ENV" in
  test) REPO=https://github.com/Im-njk/oonvale-test.git;       DOMAIN=test.oonvale.in ;;
  prod) REPO=https://github.com/Im-njk/oonvala-marketing.git;  DOMAIN=oonvale.in ;;
  *) echo "usage: tools/deploy.sh test|prod"; exit 1 ;;
esac
MSG="$(git -C "$SRC" log -1 --pretty=%s 2>/dev/null || echo update) [$(git -C "$SRC" rev-parse --short HEAD 2>/dev/null || echo local)]"
WORK="$(mktemp -d)"; trap 'rm -rf "$WORK"' EXIT
git clone -q --depth 1 "$REPO" "$WORK/site"
find "$WORK/site" -mindepth 1 -maxdepth 1 ! -name .git -exec rm -rf {} +
tar -C "$SRC" --exclude=.git --exclude=CNAME --exclude=robots.txt -cf - . | tar -C "$WORK/site" -xf -
echo "$DOMAIN" > "$WORK/site/CNAME"
touch "$WORK/site/.nojekyll"
if [ "$ENV" = test ]; then printf 'User-agent: *\nDisallow: /\n' > "$WORK/site/robots.txt"; fi
cd "$WORK/site"
git add -A
if git diff --cached --quiet; then echo "$ENV: nothing to deploy"; exit 0; fi
git -c user.name="${DEPLOY_NAME:-Oonvale deploy}" -c user.email="${DEPLOY_EMAIL:-deploy@oonvale.in}" commit -qm "$MSG"
git push -q origin HEAD:main
echo "$ENV: deployed → https://$DOMAIN"
