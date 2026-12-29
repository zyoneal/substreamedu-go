#!/usr/bin/env bash
# Dumps the three databases and shared media. Usage: backup.sh [label]
set -euo pipefail
umask 077
root=${SSE_BACKUPS:-/var/backups/substreamedu}
label=${1:-daily}
[[ $label =~ ^[a-z]+$ ]] || { echo "Bad label" >&2; exit 2; }
mkdir -p "$root/$label"
tmp=$(mktemp -d "$root/$label/.partial.XXXXXX")
trap 'rm -rf "$tmp"' EXIT
for db in sse_iam substreamedu_dictionary substreamedu_media; do
  docker exec substreamedu-postgres pg_dump -U postgres -Fc "$db" >"$tmp/$db.dump"
  docker exec -i substreamedu-postgres pg_restore --list <"$tmp/$db.dump" | grep -c 'TABLE DATA' >/dev/null
done
# Exit code 1 only means that a file changed while it was read; the site keeps running.
tar -C "${SSE_MEDIA:-/srv/substreamedu/shared_media}" -czf "$tmp/media.tar.gz" . || [ $? -eq 1 ]
(cd "$tmp" && sha256sum -- *.dump media.tar.gz >SHA256SUMS)
mv "$tmp" "$root/$label/$(date -u +%Y%m%dT%H%M%SZ)"
trap - EXIT
# Timestamp names sort by age: keep the newest 14 of each label.
find "$root/$label" -mindepth 1 -maxdepth 1 -type d -name '2*' | sort -r | tail -n +15 | xargs -r rm -rf --
echo "Backup complete: $label"
