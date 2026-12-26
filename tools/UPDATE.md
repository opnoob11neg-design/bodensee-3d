# 更新卡片資料的步驟

只改卡片文字：時間、電話、班次、停業、停駛公告。街道、路線、3D 和程式不改。

## 檢查（不改任何卡片）
1. `git pull --ff-only`。有沒提交的修改就停下來回報，不要覆蓋。
2. `python -X utf8 tools/check_sources.py week`（公告和緊急電話）或 `month`（全部店家）。報告在 `tools/check/report_week.md`、`report_month.md`。
3. 「有變」的逐項打開網頁確認，再跟 `docs/places.json`（緊急電話看 `docs/sos.js`）的內容比。網站改版、活動新聞、換行不同，都不算卡片要改。
4. 讀不到的網站不要繞過機器人檢查。卡片會保留舊日期，超過 92 天自動顯示「太久沒確認」。
5. 列出新舊對照表，等使用者回「可以」。

## 使用者同意後
1. 改 `tools/verified.json`（以卡片中文名為 key，可放 hours、tel、note、ok）；沒有的欄位在 `tools/places.py` 裡改。學校附近的 240 家店在 `tools/shops.json`（店倒了就刪掉那一筆；查到官網就填 `ok` 和 `url`）。沒有 `ok` 的卡，營業時間會自動藏起來。要放非官方的時間，備註必須寫明出處，再在 `verified.json` 加 `"t": 1`；卡片查證過但時間不是官方的，加 `"t": 0`。`docs/places.json` 是產生的，不直接改。緊急電話要同時改 `docs/sos.js`、`tools/card.html`、`tools/test-sos.mjs`，再跑 `node tools/card.mjs` 重做紙卡。
2. 卡片的中文名稱（zh）不改，收藏、待辦和緊急頁都靠它對應。
3. 時間寫法照現有卡片，例如「週一到週五 09:00–18:00、週六 09:00–14:00」；寫法不同，清單就認不出今天的時間。
4. 每月檢查：把 `tools/check/confirmed.json` 裡的卡片名稱，加上這次人工確認過的，連同日期（YYYY-MM-DD）寫進 `tools/dates.json`。
5. `python -X utf8 tools/places.py`，再 `python -X utf8 tools/pack.py`，提交。
6. `bash tools/ship.sh`，最後一行要是 `SHIPPED`。放背景跑，約 10 到 30 分鐘。`LIVE-FAILED` 而且只有下載沒過，多半是 GitHub 太慢，晚點再跑 `node tools/test.mjs <截圖資料夾> https://opnoob11neg-design.github.io/bodensee-3d/`。測試沒過就不上線；只有測試裡寫死的舊時間跟這次改的卡片有關時，才改測試。
7. 上線後 `python -X utf8 tools/check_sources.py week --accept`（或 `month`），把這次的網頁存成新基準。

全部沒變，或變動都跟卡片無關時，直接做第 7 步就好。每月檢查即使沒變，也要問使用者要不要更新查證日期。

## 住處附近的公車站、超市、藥局

`docs/near.json` 由 `tools/near.py` 從 OpenStreetMap 產生，查詢條件寫在檔案開頭。公車站改名或搬站時重抓一次，再跑 `tools/pack.py`。

## 開場包

`docs/data/start.bin` 是第一次打開時需要的圖資小塊，由 `node tools/start.mjs` 產生。圖資、開場位置或圖層改了就重跑，再跑 `tools/pack.py`；圖資換過卻沒重跑，`pack.py` 會擋下來。
