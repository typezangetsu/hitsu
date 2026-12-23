#!/usr/bin/env bash
# make.sh <version> <the linux program> <folder for the packages>: the .deb (dpkg-deb) and the pacman package (makepkg in an
# Arch container; DOCKER_ON=<ssh host> uses another computer's docker).
set -euo pipefail
v=$1 bin=$(realpath "$2"); mkdir -p "$3"; out=$(realpath "$3"); cd "$(dirname "$0")"
t=$(mktemp -d); trap 'rm -rf "$t"' EXIT
install -Dm755 "$bin" "$t/deb/usr/bin/hitsu"
install -Dm644 hitsu.service "$t/deb/usr/lib/systemd/system/hitsu.service"
install -Dm644 sysusers.conf "$t/deb/usr/lib/sysusers.d/hitsu.conf"
install -Dm600 hitsu.conf "$t/deb/etc/hitsu.conf"
mkdir "$t/deb/DEBIAN"; echo /etc/hitsu.conf > "$t/deb/DEBIAN/conffiles"
cat > "$t/deb/DEBIAN/control" <<X
Package: hitsu
Version: $v
Architecture: amd64
Maintainer: zangetsu
Section: web
Priority: optional
Homepage: https://github.com/typezangetsu/hitsu
Installed-Size: $(du -sk "$t/deb/usr" | cut -f1)
Depends: libc6 (>= 2.34), libgcc-s1, passwd
Description: Self-hosted server for Hakobune
 Keeps a Hakobune library on a computer at home and serves it to every
 browser and Hakobune app on the network.
X
cat > "$t/deb/DEBIAN/postinst" <<'X'
#!/bin/sh
set -e
if [ "$1" = configure ]; then
  getent passwd hitsu >/dev/null || useradd --system --user-group --home-dir /var/lib/hitsu --no-create-home --shell /usr/sbin/nologin hitsu
  if [ -d /run/systemd/system ]; then systemctl daemon-reload; [ -z "$2" ] || systemctl try-restart hitsu.service || true; fi
  if [ -z "$2" ]; then
    echo "Start Hitsu with: sudo systemctl enable --now hitsu   (then http://<this computer's address>:8550)"
    echo "It has no sign-in yet: keep it on your home network."
  fi
fi
X
cat > "$t/deb/DEBIAN/prerm" <<'X'
#!/bin/sh
set -e
if [ "$1" = remove ] && [ -d /run/systemd/system ]; then systemctl disable --now hitsu.service || true; fi
X
chmod 755 "$t/deb/DEBIAN/postinst" "$t/deb/DEBIAN/prerm"
dpkg-deb --root-owner-group --build "$t/deb" "$out/hitsu-$v-linux.deb" >/dev/null
mkdir "$t/arch"; cp hitsu.service sysusers.conf hitsu.conf hitsu.install "$t/arch/"; cp "$bin" "$t/arch/hitsu"
sed "s/^pkgver=.*/pkgver=$v/" PKGBUILD > "$t/arch/PKGBUILD"
run() { if [ -n "${DOCKER_ON:-}" ]; then ssh "$DOCKER_ON" "$(printf '%q ' docker run --rm -i "$@")"; else docker run --rm -i "$@"; fi; }
tar -C "$t/arch" -c . | run archlinux:latest sh -ec 'exec 3>&1 >&2; pacman -Sy --noconfirm --needed fakeroot binutils >/dev/null 2>&1; useradd -m b; mkdir /b; bsdtar xf - -C /b; chown -R b /b
  cd /b; su b -c "makepkg -f --nodeps" >/dev/null; bsdtar cf - *.pkg.tar.zst >&3' | tar -C "$out" -x
ls -l "$out" | grep "hitsu-$v"
