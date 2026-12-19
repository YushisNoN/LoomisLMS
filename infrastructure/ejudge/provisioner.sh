#!/bin/sh
set -eu

# ej-import-contest scans this directory while loading the contest's language
# configuration. Some ejudge images do not create it in the provisioner container.
mkdir -p /home/ej-compile-spool
chown ejudge:ejudge /home/ej-compile-spool
# With no explicit compile_server_id, the importer looks up its own hostname.
compile_server_id=$(cat /proc/sys/kernel/hostname)
compile_server_config_dir="/home/ej-compile-spool/$compile_server_id/config/dir"
mkdir -p "$compile_server_config_dir"
ln -sfn /home/judges/compile/conf/compile.cfg "$compile_server_config_dir/compile.cfg"
chown -R ejudge:ejudge "/home/ej-compile-spool/$compile_server_id"

while true; do
  for packet in /provisioning/inbox/*.cfg; do
    [ -f "$packet" ] || continue
    name=$(basename "$packet" .cfg)
    case "$name" in *[!a-f0-9-]*) continue ;; esac
    if runuser -u ejudge -- /opt/ejudge/libexec/ejudge/bin/ej-import-contest "$packet"; then
      mkdir -p /provisioning/processed
      mv "$packet" "/provisioning/processed/$name.cfg"
      mv "/provisioning/inbox/$name.zip" /provisioning/processed/
      echo "Imported $name"
    else
      rc=$?
      echo "Import $name failed (exit $rc)" >&2
      if [ ! -s "/provisioning/status/$name.status" ]; then
        echo "Importer exited with code $rc" >> "/provisioning/status/$name.log"
        echo "$rc" > "/provisioning/status/$name.status"
      fi
      mkdir -p /provisioning/failed
      mv "$packet" "/provisioning/failed/$name.cfg"
      mv "/provisioning/inbox/$name.zip" /provisioning/failed/ 2>/dev/null || true
    fi
    # ej-import-contest names backup directories with second precision.
    sleep 1
  done
  sleep 2
done
