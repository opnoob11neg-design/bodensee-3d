#!/usr/bin/env bash
# 用法: bash tools/ship.sh        先提交，再從乾淨副本跑完整測試，全過才推上線，並驗線上版（約 10 分鐘，一次只能跑一個）
# 最後一行是 SHIPPED 才算完成。FAILED 表示沒上線；LIVE-FAILED 表示已上線但線上檢查沒過。
set -u; unset ONLY; B=https://opnoob11neg-design.github.io/bodensee-3d; HERE=$(cd "$(dirname "$0")/.." && pwd)
[ -z "$(git -C "$HERE" status --porcelain --untracked-files=no)" ] || { echo 還有沒提交的修改; echo FAILED; exit 1; }
W=$(mktemp -d); git clone -q "$HERE" "$W/c" && cd "$W/c" || { echo FAILED; exit 1; }
git remote set-url origin "$(git -C "$HERE" remote get-url origin)"; git fetch -q origin || { echo 連不上 GitHub; echo FAILED; exit 1; }
git merge-base --is-ancestor origin/main HEAD || { echo 線上有別的更新，要先合併; echo FAILED; exit 1; }
for t in test-hours test-favs test-route; do node tools/$t.mjs > "$W/$t.txt" 2>&1 || { tail -3 "$W/$t.txt"; echo FAILED; exit 1; }; done
node tools/test.mjs "$W" > "$W/full.txt" 2>&1; R=$?; echo "通過 $(grep -c ^PASS "$W/full.txt")"; grep "FAIL\|失敗\|Error" "$W/full.txt" | cut -c1-300
[ $R = 0 ] || { echo "明細 $W/full.txt"; echo FAILED; exit 1; }
git push -q origin HEAD:main || { echo FAILED; exit 1; }
V=$(grep -o "VER = '[^']*" docs/sw.js | cut -c8-); ok=; for i in $(seq 1 60); do curl -s -m 6 "$B/sw.js?$i$RANDOM" | grep -qF "$V" && ok=1 && echo "已上線 $V" && break; sleep 4; done
[ "$ok" ] && node tools/test.mjs "$W" $B/ > "$W/live.txt" 2>&1; R=$?; echo "線上通過 $(grep -c ^PASS "$W/live.txt" 2>/dev/null)"; grep "FAIL\|失敗\|Error" "$W/live.txt" 2>/dev/null | cut -c1-300
[ "$ok" ] && [ $R = 0 ] && { echo SHIPPED; exit 0; }; echo "明細 $W/live.txt"; echo LIVE-FAILED; exit 1
