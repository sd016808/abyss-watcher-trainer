# 深淵守望者 阿爾莫切 — 盾牌機制練習器

非官方的粉絲練習小遊戲，用來熟悉「第四幕：毀滅城堡」深淵守望者的**黃金手裡劍格擋、撿盾、集氣射擊與長槍閃避**機制。

**▶ 直接在瀏覽器玩：** https://sd016808.github.io/abyss-watcher-trainer/

**⬇ Windows 免安裝版：** 到 [Releases](https://github.com/sd016808/abyss-watcher-trainer/releases/latest) 下載 zip，解壓後執行 `AbyssWatcherTrainer.exe`。


![戰鬥畫面](docs/images/fight.jpg)

---

## 畫面

| 大廳（標準討伐／無盡挑戰） | 開場：BOSS 舉起白盾 |
|---|---|
| ![大廳](docs/images/menu.jpg) | ![開場](docs/images/fight_start.jpg) |
| **戰鬥中：手裡劍、黃金手裡劍、守衛長槍** | **暫停／設定（Esc）** |
| ![戰鬥](docs/images/fight.jpg) | ![暫停](docs/images/pause.jpg) |

## 玩法

BOSS 會丟出白盾，分裂成 6 個在場內反彈的手裡劍，其中一個撞牆後變成**黃金手裡劍**。

1. **格擋**：走到黃金手裡劍的路徑正前方，在它逼近時按 **G** 格擋，盾牌「深淵壁壘」會掉落。
2. **撿盾**：走到盾牌旁按 **G** 撿起。
3. **集氣射擊**：按住 **Q** 集氣 0.5 秒，集滿後放開，盾牌朝游標射出。集氣時不能移動，但可以移動滑鼠調方向；被擊暈會中斷。
4. 盾牌**命中 BOSS 2 次**即通關，每次射出後都要去落點撿回來。

同時要躲開：

- **BOSS 本體**：在場內旋轉反彈，碰到一次即死。
- **手裡劍、守衛戳刺、長槍**：每次扣 1 格生命（共 5 格），並會擊飛和暈眩。守衛站在場地四邊，太靠近會被往內猛戳；他們也會從牆邊投出長槍，地上會先出現紅色預警線。

### 無盡挑戰

大廳的紫色「**無盡挑戰**」按鈕：盾擊不會封印 BOSS，一直打到倒下為止，看能命中 BOSS 幾次。

- 第 1 次命中後 BOSS 進入第二階段，之後每次命中再加速 5%（BOSS 移動、攻擊間隔、長槍頻率），第 9 次命中達到最高速度。
- 倒下時結算命中次數，並保存「無盡最佳」紀錄。
- 無限生命在無盡模式中不適用。

![無盡挑戰結算](docs/images/endless_result.jpg)

### 無限生命

想專心練機制，可以在選單或暫停畫面開啟「無限生命」（此模式不列入最佳紀錄）。

| 按鍵 | 動作 |
|---|---|
| 滑鼠左鍵／右鍵（可設定） | 按住朝游標移動 |
| Space | 短距衝刺（冷卻 6 秒，衝刺瞬間無敵） |
| G | 格擋黃金手裡劍／撿起盾牌 |
| Q | 按住集氣，集滿後放開射出盾牌 |
| Esc | 暫停／設定 |

---

## 專案結構

同一套遊戲有兩個版本，**玩法邏輯是逐行對應的兩份程式碼**，改玩法時兩邊都要改：

| | 桌面版（Windows） | 網頁版 |
|---|---|---|
| 引擎 | Godot 4.8（GDScript） | PixiJS 8（WebGL／WebGPU）+ Vite |
| 原始碼 | `scripts/` | `web/src/` |
| 遊戲邏輯 | `scripts/game.gd` | `web/src/game.js` |
| 繪圖 | `world_draw.gd`、`minis.gd`、`ui_draw.gd` | `world_draw.js`、`minis.js`、`ui_draw.js` |

```
scripts/      Godot 版：遊戲邏輯、繪圖、各圖層節點
web/          PixiJS 網頁版
  src/gfx.js    仿 Godot CanvasItem 的即時繪圖層（整層合併成一次 draw call）
  src/text.js   文字量測與字串貼圖快取
  src/main.js   進入點：圖層、輸入、主迴圈、效能統計
assets/       背景、盾牌、游標、音效、字型（Noto 子集）
tools/        產生背景、盾牌圖、音效、字型子集的 Python 腳本
tests/        Godot 無頭測試（test_gameplay.gd）與截圖腳本
HANDOFF.md    詳細的設計筆記與數值說明
```

所有美術都是程式即時繪製的向量圖形，加上少量自製圖片，**不含原作的任何美術、音樂或模型素材**。

### 建置網頁版

push 到 `main` 且有改到 `web/` 時，GitHub Actions（`.github/workflows/pages.yml`）會自動建置並部署到 GitHub Pages。本機開發：

```bash
cd web
npm install
npm run dev          # 本機開發伺服器
npx vite build       # 輸出到 build/web-pixi/
```

網址參數：`?perf=1` 顯示幀率／draw call，`?renderer=webgpu` 改用 WebGPU，`?hitstop=0` 關閉命中停頓。

### 桌面版

用 Godot 4.8 開啟專案根目錄，執行或匯出 Windows 版。測試：

```bash
godot --headless --path . -s res://tests/test_gameplay.gd   # exit code 0 = 全過
```

### 字型

新增中文字串後，要重新執行 `python tools/subset_fonts.py`：它會掃描 `scripts/` 和 `web/src/` 用到的字，產生字型子集（Godot 用 TTF、網頁版用 WOFF2，需要 `pip install fonttools brotli`），否則會缺字。

---

## 為什麼網頁版從 Godot 改成 PixiJS

Godot 的網頁匯出（WebGL2 相容模式、wasm 單執行緒）在這種大量向量圖形的畫面上，每幀要 180–200 次 draw call，戰鬥中會偶發長幀卡頓。改寫成 PixiJS 後，每個圖層的所有圖形合併進同一張貼圖集和同一個頂點緩衝，整個畫面只要約 14 次 draw call。

| 同一台電腦、Chrome、戰鬥中 | Godot 網頁版 | PixiJS 版 |
|---|---|---|
| 卡頓幀（超過 20 ms）／每秒 | 5–9 | 0 |
| 最慢一幀 | 50–64 ms | 約 18 ms |
| 每幀 draw call | 186–202 | 14 |
| 不鎖幀 fps | 約 57 | 約 536 |
| 首次下載 | 約 34 MB | 約 1.4 MB（其中約 0.9 MB 載完即可開玩，音效在背景載入） |

幀率跟隨螢幕更新率（60／144／240 Hz 都可以）。

---

## 聲明

本專案為非官方粉絲作品，與遊戲開發商及營運商無關，不含原作的美術、音樂或模型素材。

- 網頁版：[PixiJS](https://pixijs.com/)（MIT License）、[earcut](https://github.com/mapbox/earcut)（ISC License）
- 桌面版：[Godot Engine](https://godotengine.org/)（MIT License）
- 字型：Noto Sans TC、Noto Serif TC（SIL Open Font License 1.1），已依遊戲使用字元做子集化
