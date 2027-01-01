#!/usr/bin/env bash
# 用法: bash tools/ship.sh        先提交，再從乾淨副本跑完整測試，全過才推上線，並驗線上版（約 10 分鐘，一次只能跑一個）
# 最後一行是 SHIPPED 才算完成。FAILED 表示沒上線；LIVE-FAILED 表示已上線但線上檢查沒過。
set -u; unset ONLY; B=https://opnoob11neg-design.github.io/bodensee-3d; HERE=$(cd "$(dirname "$0")/.." && pwd)
[ -z "$(git -C "$HERE" status --porcelain --untracked-files=no)" ] || { echo 還有沒提交的修改; echo FAILED; exit 1; }
[ "$(df -Pk "${TMPDIR:-/tmp}" | awk 'NR==2{print $4}')" -gt 3000000 ] || { echo 硬碟空間不到 3 GB，先清出空間; echo FAILED; exit 1; }
W=$(mktemp -d); trap 'cd /; rm -rf "${W:?}/c"' EXIT; git clone -q "$HERE" "$W/c" && cd "$W/c" || { echo FAILED; exit 1; }
git remote set-url origin "$(git -C "$HERE" remote get-url origin)"; git fetch -q origin || { echo 連不上 GitHub; echo FAILED; exit 1; }
git merge-base --is-ancestor origin/main HEAD || { echo 線上有別的更新，要先合併; echo FAILED; exit 1; }
for t in test-hours test-favs test-route test-download; do node tools/$t.mjs > "$W/$t.txt" 2>&1 || { tail -3 "$W/$t.txt"; echo FAILED; exit 1; }; done
# 十三段分兩條同時跑（再多這台電腦會撐不住），合起來就是完整測試；每段都要自己寫出「全部通過」才算
lane() { local n=$1 p; shift; mkdir -p "$W/s$n"; for p; do SLOT=$n ONLY=$p timeout 900 node tools/test.mjs "$W/s$n" > "$W/part-$p.txt" 2>&1; grep -q "^全部通過" "$W/part-$p.txt" || echo "FAIL 這一段沒有跑完或沒過 $p" >> "$W/part-$p.txt"; done; }
A="tap mine back find ctl hrs way"; Z="home rest route fav swipe safe"; lane 1 $A & lane 2 $Z & wait
for p in $A $Z; do cat "$W/part-$p.txt"; done > "$W/full.txt"; echo "通過 $(grep -c ^PASS "$W/full.txt")"
BAD=$(grep "FAIL\|失敗\|Error" "$W/full.txt" | cut -c1-300); [ "$BAD" ] && { echo "$BAD"; echo "明細 $W/full.txt"; echo FAILED; exit 1; }
git push -q origin HEAD:main || { echo FAILED; exit 1; }
V=$(grep -o "VER = '[^']*" docs/sw.js | cut -c8-); ok=; for i in $(seq 1 60); do curl -s -m 6 "$B/sw.js?$i$RANDOM" | grep -qF "$V" && ok=1 && echo "已上線 $V" && break; sleep 4; done
[ "$ok" ] && node tools/test.mjs "$W" $B/ > "$W/live.txt" 2>&1; R=$?; echo "線上通過 $(grep -c ^PASS "$W/live.txt" 2>/dev/null)"; grep "FAIL\|失敗\|Error" "$W/live.txt" 2>/dev/null | cut -c1-300
[ "$ok" ] && [ $R = 0 ] && { echo SHIPPED; exit 0; }; echo "明細 $W/live.txt"; echo LIVE-FAILED; exit 1
