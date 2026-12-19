#!/bin/sh
set -eu

install -d -m 2770 -o 10001 -g ejudge /provisioning/inbox /provisioning/status

for value in "$EJUDGE_API_TOKEN" "$EJUDGE_API_KEY_SECRET"; do
  case "$value" in *[!A-Za-z0-9_-]*|'') echo 'Invalid Ejudge key format' >&2; exit 1 ;; esac
  [ "${#value}" -eq 43 ] || exit 1
done

mysql_query() {
  MYSQL_PWD="$EJUDGE_MYSQL_PASSWORD" mysql --batch --skip-column-names \
    --host=mariadb --user=ejudge --database=ejudge
}

# The official image installs contest 1 and its service administrator on first boot.
# Install a contest-scoped key in this stack's private, dedicated database.
mysql_query <<SQL
INSERT INTO apikeys (token, secret, user_id, contest_id, create_time, all_contests, role_id)
SELECT '$EJUDGE_API_TOKEN', '$EJUDGE_API_KEY_SECRET', user_id, 1, NOW(), 0, 6
FROM logins WHERE login = 'ejudge'
ON DUPLICATE KEY UPDATE role_id = VALUES(role_id);
SQL

reply=$(curl --silent --show-error --fail --max-time 20 \
  -H "Authorization: Bearer AQAA$EJUDGE_API_TOKEN" \
  'http://ejudge/cgi-bin/master?json=1&action=get-problem-json&contest_id=1&short_name=A')
if ! printf '%s' "$reply" | grep -Eq '"ok"[[:space:]]*:[[:space:]]*true'; then
  echo 'The Ejudge contest or API key did not pass the readiness check.' >&2
  printf '%s\n' "$reply" >&2
  exit 1
fi
echo 'Ejudge contest 1 and the demo API key are ready.'
