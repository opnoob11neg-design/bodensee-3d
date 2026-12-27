# 波登湖 3D 離線地圖

腓特烈港、拉芬斯堡、康士坦茲、林道一帶的 3D 地圖，裝到手機後沒有網路也能看。

- `docs/`：網頁本體（GitHub Pages 從這裡發布）
- `tools/extract.py`：從 Protomaps 與 Mapterhorn 的遠端檔只抓需要的範圍
- `tools/places.py`：產生地點卡 `docs/places.json`，要改地點就改這支
- `tools/pack.py [raw 資料夾]`：切割圖資並更新離線快取清單，改完任何檔案都要跑一次
- `tools/test.mjs <截圖資料夾>`：用 Chrome 測下載、斷網重開、GPS

圖資：© OpenStreetMap contributors（ODbL）、Protomaps、Mapterhorn（https://mapterhorn.com/attribution）。程式庫：MapLibre GL JS、PMTiles、Protomaps Basemaps。

## 授權

自己寫的程式用 MIT（見 `LICENSE`）。下面這些不在內，照各自原本的授權：

- 圖資和由圖資產生的檔案（`docs/data/`、`docs/places.json`、`docs/near.json`、`docs/streets.json`）：© OpenStreetMap contributors，ODbL；地形來源見 Mapterhorn 的標示頁
- `docs/vendor/`：MapLibre GL JS、PMTiles、Protomaps Basemaps
- `docs/fonts/`：Noto Sans
- `docs/sprites/`：Protomaps Basemaps
