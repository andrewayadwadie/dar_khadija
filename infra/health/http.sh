#!/usr/bin/env bash
# Healthy: this container answers 200. For the images, which have neither curl nor wget.
# healthy <port> <path>
set -euo pipefail
exec 3<>"/dev/tcp/127.0.0.1/$1"
printf 'GET %s HTTP/1.1\r\nHost: localhost\r\nConnection: close\r\n\r\n' "$2" >&3
read -r -t 7 _ status _ <&3
[ "$status" = 200 ]
