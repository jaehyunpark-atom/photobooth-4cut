#!/bin/sh
# 사용: ./bump-version.sh 3   (배포 전에 실행)
# GitHub Pages는 파일을 10분 캐시하므로, 주소의 ?v= 번호를 올려 폰/브라우저가 새 파일을 받게 한다.
set -e
V="$1"; [ -n "$V" ] || { echo "사용법: $0 <버전번호>"; exit 1; }
cd "$(dirname "$0")"
sed -i -E "s#(style\.css|js/app\.js)\?v=[0-9A-Za-z]+#\1?v=$V#" index.html
sed -i -E "s#(\./(effects|editor|layouts|frames|assets)\.js)\?v=[0-9A-Za-z]+#\1?v=$V#" js/app.js js/editor.js
grep -n "?v=" index.html js/*.js
