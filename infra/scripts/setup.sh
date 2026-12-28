#!/usr/bin/env bash
# Makes a fresh machine with Ubuntu LTS the shop's server (016 FR-009). Run as root, from the repository:
#   git clone https://github.com/<account>/<repository>.git /opt/dar-khadija
#   /opt/dar-khadija/infra/scripts/setup.sh
# The first time it stops when the settings have to be filled in; then it is run again. It can run at any time: what is
# done already stays as it is. docs/08-operations.md goes through it step by step.
. "$(dirname "$0")/lib.sh"
export DEBIAN_FRONTEND=noninteractive NEEDRESTART_SUSPEND=1

# --- Is this the right machine? ---------------------------------------------------------------------------------------
[ "$(id -u)" = 0 ] || fail "Run it as root: sudo $0"
[ "$INFRA" = /opt/dar-khadija/infra ] || fail "The repository has to be in /opt/dar-khadija."
# shellcheck source=/dev/null
. /etc/os-release
[[ "${ID:-} ${VERSION:-}" == "ubuntu "*LTS* ]] || fail "This needs Ubuntu LTS. Here is ${PRETTY_NAME:-something else}."
# The trial run on a developer's machine knows better.
if [ -z "${DK_TRIAL:-}" ]; then
  [ "$(uname -m)" = x86_64 ] || fail "SQL Server runs only on x86 processors. This one is $(uname -m)."
  [ "$(nproc)" -ge 4 ] || fail "The shop needs 4 processor cores. Here are $(nproc)."
  [ "$(awk '/MemTotal/ { print int($2 / 1000000) }' /proc/meminfo)" -ge 15 ] || fail "The shop needs 16 GB of memory."
fi
# Later the shop itself takes some of it.
[ -e "$DK_STATE/live-release" ] || [ "$(df --output=avail -BG /var | tail -n 1 | tr -dc 0-9)" -ge 40 ] \
  || fail "The disk needs at least 40 GB of free space."

# --- The system ---------------------------------------------------------------------------------------------------------
say "Time and updates"
# Everything below that names a time means Cairo.
timedatectl set-timezone Africa/Cairo
apt-get update --quiet=2
apt-get install --quiet=2 --yes ca-certificates curl git openssl ufw unattended-upgrades >/dev/null
write_file /etc/apt/apt.conf.d/52dar-khadija <<'END'
// Security updates install themselves. When one needs a restart, it happens at 5 in the morning in Cairo.
APT::Periodic::Update-Package-Lists "1";
APT::Periodic::Unattended-Upgrade "1";
Unattended-Upgrade::Remove-Unused-Kernel-Packages "true";
Unattended-Upgrade::Automatic-Reboot "true";
Unattended-Upgrade::Automatic-Reboot-WithUsers "true";
Unattended-Upgrade::Automatic-Reboot-Time "05:00";
END
chmod 644 /etc/apt/apt.conf.d/52dar-khadija

# Redis asks for it, or writing the bags of guests to disk can fail when memory is short.
write_file /etc/sysctl.d/60-dar-khadija.conf <<<'vm.overcommit_memory = 1'
sysctl --quiet --load /etc/sysctl.d/60-dar-khadija.conf

if ! command -v docker >/dev/null; then
  say "Docker"
  install -d -m 755 /etc/apt/keyrings
  curl --fail --silent --show-error --location https://download.docker.com/linux/ubuntu/gpg --output /etc/apt/keyrings/docker.asc
  chmod 644 /etc/apt/keyrings/docker.asc
  echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.asc] https://download.docker.com/linux/ubuntu $VERSION_CODENAME stable" \
    >/etc/apt/sources.list.d/docker.list
  chmod 644 /etc/apt/sources.list.d/docker.list
  apt-get update --quiet=2
  apt-get install --quiet=2 --yes docker-ce docker-ce-cli containerd.io docker-compose-plugin >/dev/null
fi
if [ ! -e /etc/docker/daemon.json ]; then
  # The shop goes on while Docker itself is updated.
  write_file /etc/docker/daemon.json <<<'{ "live-restore": true, "log-driver": "json-file", "log-opts": { "max-size": "10m", "max-file": "14" } }'
  systemctl restart docker
fi
systemctl enable --quiet --now docker

# --- Who may come in ----------------------------------------------------------------------------------------------------
say "Sign-in with keys only"
keys=""
while IFS=: read -r _ _ _ _ _ home _; do
  if [ "$home" != /home/deploy ] && [ -s "$home/.ssh/authorized_keys" ]; then keys=yes; fi
done </etc/passwd
[ -n "$keys" ] || fail "Nobody has a key here yet, and without a password you would lock yourself out. Add yours first: ssh-copy-id"
write_file /etc/ssh/sshd_config.d/00-dar-khadija.conf <<'END'
PasswordAuthentication no
KbdInteractiveAuthentication no
PermitRootLogin prohibit-password
X11Forwarding no
END
chmod 644 /etc/ssh/sshd_config.d/00-dar-khadija.conf
sshd -t || fail "SSH does not accept its settings. They are not in use yet: /etc/ssh/sshd_config.d/00-dar-khadija.conf"
systemctl reload ssh 2>/dev/null || systemctl reload sshd

# The workflows sign in as "deploy", whose key opens remote.sh and nothing else.
id deploy >/dev/null 2>&1 || useradd --create-home --shell /bin/bash deploy
mkdir -p "$DK_SETTINGS" "$DK_STATE"
[ -e "$DK_SETTINGS/deploy-key.pub" ] || ssh-keygen -q -t ed25519 -N '' -C github-actions -f "$DK_SETTINGS/deploy-key"
install -d -m 700 -o deploy -g deploy /home/deploy/.ssh
write_file /home/deploy/.ssh/authorized_keys <<<"restrict,command=\"sudo -n $INFRA/scripts/remote.sh \\\"\$SSH_ORIGINAL_COMMAND\\\"\" $(cat "$DK_SETTINGS/deploy-key.pub")"
chown deploy:deploy /home/deploy/.ssh/authorized_keys
write_file /etc/sudoers.d/dar-khadija <<<"deploy ALL=(root) NOPASSWD: $INFRA/scripts/remote.sh"
chmod 440 /etc/sudoers.d/dar-khadija
visudo --check --quiet >/dev/null || { rm /etc/sudoers.d/dar-khadija; fail "sudo does not accept its settings."; }

say "Firewall"
# Docker opens the ports of its containers past ufw. These rules stand in the chain that Docker leaves to us, so that they
# hold for containers too: whatever comes from outside reaches only the three ports of Caddy, also if one day a container
# publishes another one by mistake.
for version in "" 6; do
  file="/etc/ufw/after$version.rules"
  sed -i '/^# BEGIN dar-khadija/,/^# END dar-khadija/d' "$file"
  cat >>"$file" <<'END'
# BEGIN dar-khadija
*filter
:DOCKER-USER - [0:0]
-A DOCKER-USER -i docker0 -j RETURN
-A DOCKER-USER -i br-+ -j RETURN
-A DOCKER-USER -m conntrack --ctstate RELATED,ESTABLISHED -j RETURN
-A DOCKER-USER -p tcp -m conntrack --ctorigdstport 80 --ctdir ORIGINAL -j RETURN
-A DOCKER-USER -p tcp -m conntrack --ctorigdstport 443 --ctdir ORIGINAL -j RETURN
-A DOCKER-USER -p udp -m conntrack --ctorigdstport 443 --ctdir ORIGINAL -j RETURN
-A DOCKER-USER -j DROP
COMMIT
# END dar-khadija
END
done
ufw default deny incoming >/dev/null
ufw default allow outgoing >/dev/null
for port in $(sshd -T | awk '$1 == "port" { print $2 }'); do ufw allow "$port/tcp" >/dev/null; done
for port in 80/tcp 443/tcp 443/udp; do ufw allow "$port" >/dev/null; done
ufw --force enable >/dev/null
ufw reload >/dev/null

# --- The shop -----------------------------------------------------------------------------------------------------------
say "Settings"
if ! "$INFRA/scripts/settings.sh"; then
  echo
  echo "Fill them in and run this again:  nano $DK_SETTINGS/shop.env"
  exit 3
fi
for place in shop tools; do
  [ -e "$DK_STATE/caddy/$place-password.caddy" ] || "$INFRA/scripts/shop.sh" password "$place"
done
"$INFRA/scripts/data.sh"

# Express takes 4 cores, but of one processor only. Some rented machines show each core as a processor of its own.
cores="$(sql_value "SELECT COUNT(*) FROM sys.dm_os_schedulers WHERE status = 'VISIBLE ONLINE'")"
[ "$cores" -ge 4 ] || [ -n "${DK_TRIAL:-}" ] || fail "SQL Server uses $cores of the $(nproc) cores, because this machine shows \
them as $(lscpu | awk '/^Socket/ { print $2 }') processors. Ask the provider for 4 cores in one processor (\"1 socket, 4 cores\"), or take another machine."

say "Backups"
install -m 644 "$INFRA"/systemd/* /etc/systemd/system/
systemctl daemon-reload
# The first restore test is due within a week. Until then nothing has stayed away.
[ -e "$DK_STATE/drill-ok" ] || touch "$DK_STATE/drill-ok"
for timer in "$INFRA"/systemd/*.timer; do systemctl enable --quiet --now "$(basename "$timer")"; done

say "The server is ready"
if [ -z "$(live_release)" ]; then
  cat <<END

What GitHub's environment "production" needs from here:
  SERVER_KEY           the whole text of $DK_SETTINGS/deploy-key
  SERVER_KNOWN_HOSTS   <name or address of this server> $(cut -d ' ' -f 1,2 /etc/ssh/ssh_host_ed25519_key.pub)
Keep outside the server, or nobody can open the backups when it is lost:
  BACKUP_PASSWORD from $DK_SETTINGS/secrets.env, and the other BACKUP_ settings from $DK_SETTINGS/shop.env
Then start the workflow "Release" in GitHub.
END
fi
