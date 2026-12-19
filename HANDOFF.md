# 交接文件：第四幕：毀滅城堡 — 深淵守望者 · 阿爾莫切（Godot 4 小遊戲）

> 給接手的 Claude／開發者：
> **2026-12-19 更新：守衛已移到長方形四邊（上下各 4、左右各 3，面向場內）；長槍改由該側守衛走到槍道位置投出；新增 `tests/test_gameplay.gd`（25 項規則測試全過）。**
> **美術方向：不再朝「複製 Lost Ark 原作角色／UI／場景」進行（見第 10 節），改走原創美術。**
> 這份文件記錄需求、已做決策、目前程式碼狀態、已知問題與下一步建議。

---

## 1. 任務背景與目前結論

使用者要求依他提供的 Lost Ark 影片，做一個可玩的「深淵守望者 阿爾莫切」討伐小遊戲，並多次補充規則。最終規則見第 2 節。

- 原始影片：`%USERPROFILE%\Downloads\第四幕开荒过了_游戏热门视频.mp4`（1920×1080、30fps，約 724 秒，直播錄影，外圍有直播疊圖）
- 使用者指定參考時間：**0:58**（俯視長方形石廳、緋紅法陣地板）與 **1:26 左右**（沙塵／旋風與場地外圍）。
- 使用者對畫面要求：**「畫面盡量完全一樣」**，後續明確表示：
  - 場地是**長方形**，不是我最初做的圓形舞台。
  - 人物要是 Lost Ark 的 3D 模型風格，不是我畫的卡通／向量小人。
  - HUD 要是原作風格。
  - **NPC 原本是在長方形場地的邊邊（外圍／四邊），不是散在場內。**
- 經過多次往返，使用者接受了兩件事：
  1. 用他提供的影片截圖當素材重做（選項：「用影片截圖當素材重做」）。
  2. 從純網頁改成 **Godot 4 專案**（他電腦其實有 Godot，只是不在 PATH）。
- 但最新 Godot 視覺版仍被使用者否定（「老歌 你做得太爛了吧 跟原本遊戲完全不一樣」），尤其 NPC 站位也錯。
- 最後使用者選擇 **「先停下來」**，並補充「NPC 原本是在長方形的邊邊」。
- **重要：不要聲稱目前版本已經「一模一樣」。目前只是玩法骨架 + 影片地板貼圖 + 手繪向量角色/HUD，視覺上仍是同人山寨感。**

---

## 2. 最終需求與規則（使用者確認過的版本）

### 操作
- **行走**：按住滑鼠左鍵或右鍵朝游標移動；左／右鍵可在設定中切換（預設左鍵）。
- **Space**：短距衝刺（約 156px、0.16 秒），**6 秒冷卻**。
- **G**：格擋。普通手裡劍飛行中會隨機變成**金黃色**，地上顯示它的路徑；玩家要走到它的路徑前方，在它逼近時按 G 格擋（姿態約 0.36 秒）。成功後該手裡劍消失，**掉落盾牌**。
- **Q**：撿起盾牌後**按住 Q 集氣 1.2 秒**，集滿瞬間**自動朝游標方向射出**。
  - 集氣期間**不能移動**，但可以移動滑鼠調整瞄準方向。
  - 放開 Q（未集滿）＝取消集氣。
  - 集氣期間被守衛或長槍擊飛暈眩＝**中斷集氣**，要重新按住 Q。
  - 被一般手裡劍命中不會中斷集氣（除非第 5 次死亡）。

### 生死與通關
- **碰到 BOSS 一次即死**。
- 被手裡劍（普通或黃金）命中 **5 次死亡**（每次命中 +1 印記；HUD 以 0/5 顯示）。
- 盾牌**命中 BOSS 2 次通關**。
- 盾牌發射後，不論**命中 BOSS** 或**落空撞牆**，都掉在**命中點／撞牆點**；玩家必須走過去撿回，再射下一次。只有 2 次命中都完成才通關。
- **BOSS 被盾牌命中後會在原地失衡等待**。使用者要求「看影片看 BOSS 停多久」。我觀看影片約 1:18 命中、約 1:20.5 才重新移動，因此目前設定 **2.6 秒**（`BOSS_STAGGER_TIME = 2.6`），可調。
- 無生存計時；純粹「盾牌命中 BOSS 兩次通關」。

### 敵人／NPC
- **BOSS 深淵守望者・阿爾莫切**：
  - 投擲手裡劍：扇形、環形、螺旋／十字等彈幕模式。
  - 本身會旋轉：進入旋刃風暴，旋轉追擊並發射螺旋手裡劍；碰到即死。
  - 第一階段 → 第一擊後進入第二階段（速度／密度提高）。
- **深淵守衛 NPC**：靠太近會「往內戳」；命中會把玩家**擊飛＋暈眩一段時間不能動**。
  - **⚠ 使用者最後更正：NPC 應在長方形場地的邊邊／外圍，不是目前程式碼寫的場內六個點。**
- **長槍**：場地上下左右不定期飛來，有預警；命中同樣**擊飛＋暈眩**。

### 使用者對原作的補充（查證）
- 原作為 Lost Ark 第 4 幕 Gate 2「深淵守望者 阿爾莫切 / Armoche」。
- 420 血線「Shield Throw / Beyblade」機制：
  - 外圍士兵（NPC）會在遠處丟標槍、靠近時用矛戳人。
  - 白色盾分裂，其中一個撞牆後變金色；Just Guard（G）後變成可撿起的盾。
  - 撿起（原作用 G）後按住 Q 集氣丢回 BOSS，命中一定次數（普通 1 次、困難 2 次）後 BOSS 進入 groggy。
- 參考攻略：
  - `https://maxroll.gg/lost-ark/kazeros-raids/kazeros-raid-armoche-gate-2-guide`
  - namu wiki `카제로스 레이드/파멸의 성채`（420 血線段落）

---

## 3. 環境與檔案位置

- 專案根目錄：`D:\code\LostArkGame`
- 使用者 Godot：`D:\tools\godot\Godot_v4.8-stable_win64.exe`（console 版：`...\Godot_v4.8-stable_win64_console.exe`）
- Godot 版本：`4.8.stable.official.6b1d9928d`
- 匯出模板已存在：`%USERPROFILE%\AppData\Roaming\Godot\export_templates\4.8.stable\windows_release_x86_64.exe` 等。
- **尚未建立 `export_presets.cfg`，也尚未匯出 `.exe`。**

### 檔案樹

```
D:\code\LostArkGame\
  project.godot              Godot 4 專案設定（1600×900，canvas_items/keep，GL Compatibility）
  main.tscn                  根節點 Node2D + scripts/game.gd
  scripts\
    game.gd                  全部遊戲邏輯、輸入、狀態機、生成、音效、存檔、除錯快照
    world_draw.gd            世界層繪製：地板預警、粒子、提示、光環、小地圖、準星
    ui_draw.gd               HUD、主選單、暫停、結算
    ui_canvas.gd             CanvasLayer 上的 UI 繪製節點（不受鏡頭震動影響）
    minis.gd                 角色／BOSS／守衛／盾／手裡劍的向量繪圖（**目前最大問題來源**）
  assets\
    bg_stage.png             1600×900 背景：由影片 0:58 地板裁切、inpaint、加上外框/講台
    sfx\*.wav                21 個程式合成音效
    ref\                     參考影片截圖與工作檔（有 .gdignore，Godot 不掃描）
      frame_58_0.png         0:58 原始 1920×1080 參考截圖
      ref.mp4                原始影片複本（385MB，可刪）
      work\                  inpaint 中間檔
  tools\
    build_bg.py              由 assets/ref/frame_58_0.png 產生 assets/bg_stage.png（OpenCV/numpy）
    build_sfx.py             產生 assets/sfx/*.wav（numpy/wave）
    .gdignore
  tests\
    capture_menu.gd          開啟場景、抓主選單 1600×900 截圖到 tests/out/menu.png
    capture_play.gd          自動開始遊戲、抓 idle 遊玩截圖到 tests/out/play_idle.png
    out\menu.png             目前主選單截圖
    out\play_idle.png        目前遊玩 idle 截圖（最後一次成功畫面）
  _legacy_web\               最早期純網頁版（index.html/styles.css/game.js/js/），已廢棄，僅供參考
  HANDOFF.md                 本文件
```

### 常用指令（PowerShell）

```powershell
# 匯入資源
& 'D:\tools\godot\Godot_v4.8-stable_win64_console.exe' --headless --path . --import

# 執行專案（視窗）
& 'D:\tools\godot\Godot_v4.8-stable_win64.exe' --path .

# 抓主選單 / 遊玩 idle 截圖（會開視窗，抓 viewport texture）
& 'D:\tools\godot\Godot_v4.8-stable_win64_console.exe' --path . -s res://tests/capture_menu.gd --resolution 1600x900
& 'D:\tools\godot\Godot_v4.8-stable_win64_console.exe' --path . -s res://tests/capture_play.gd --resolution 1600x900
```

> 註：在 PowerShell 中 Godot 會把 `WARNING: 2D MSAA is not yet supported for GLES3` 印到 stderr，PowerShell 會顯示成錯誤、exit code 可能為 1，但截圖仍會成功儲存。若要乾淨，可移除 `project.godot` 的 `anti_aliasing/quality/msaa_2d=1`。

---

## 4. 目前 Godot 版實際狀態

### 已可運作／已寫好
- 1600×900 固定邏輯舞台，自動縮放（`canvas_items` + keep）。
- 長方形可遊玩範圍：`AX0=288, AY0=92, AX1=1312, AY1=752`（1024×660）。
- 背景 `assets/bg_stage.png`：用影片 0:58 的俯視地板（裁切 425,282 → 1322,830）inpaint 掉角色/UI、縮放到 1052×678、加上程式畫的暗金/哥德式外框、南側矮牆、暗紅環境光；已有影片質感。
- 遊戲邏輯（GDScript 字典狀態，非 typed class）：
  - 玩家：行走、衝刺（冷卻）、集氣（鎖移動／可瞄準）、自動發射盾牌、印記、暈眩／擊飛。
  - BOSS：三種彈幕模式、旋刃風暴（追擊＋螺旋手裡劍）、畫面預警、受擊失衡 2.6 秒、第二階段。
  - 手裡劍：普通／金黃覺醒（飛行 32px 後依距離檢查變色）、G 格擋半徑 112px、格擋成功掉盾。
  - 盾牌：飛行命中 BOSS 線段判定、撞牆落在牆邊、命中 BOSS 掉在命中點附近、撿取、第二擊通關。
  - 守衛：偵測 136px、蓄力、戳刺命中擊飛暈眩（直線矩形判定）。
  - 長槍：上下左右預警、3 支長槍、命中擊飛暈眩。
  - 結算：勝利／失敗原因、最佳時間存檔（`user://armoche_save.cfg`，ConfigFile）。
  - 音效：`assets/sfx/*.wav`，`_setup_sfx()` 動態建立 player 池。
- UI：選單、暫停、結算、HUD（左上副本資訊、上方 BOSS 血條、左側玩家/印記面板、右側小地圖/目標、底部 4 槽技能列）全部用 Godot `_draw` 自繪。
- 玩家辨識：右側初始位置 `(1218, 478)`；頭頂有金色「你」徽章、青色名字、青色名牌／血條、腳下青色光環、青色地面光暈；右側小地圖用青色箭頭。
- 已知目前截圖（`tests/out/play_idle.png`）可以正常顯示：
  - 長方形地板與外框、BOSS 與 6 個守衛、右側玩家。
  - HUD 各區塊、小地圖、技能列、callout。

### 尚未驗證／很可能有 bug
- **除了主選單與 idle 畫面之外，沒有做任何真實玩法測試**（沒有戰鬥整合測試、沒有合成輸入測試、沒有匯出測試）。`tests/` 只有兩個截圖腳本。
- 需逐一驗證：
  - 滑鼠左／右鍵設定與按住行走（Godot 滑鼠事件座標與 `viewport` 座標是否一致）。
  - 右鍵行走時 `click_rects` 不應被觸發；選單／暫停／結算按鈕點擊。
  - Q 集氣 1.2 秒自動發射、提早放開取消、集氣中 Space 被拒、暈眩中斷集氣、暈眩後是否需重新按 Q。
  - G 格擋成功／太早／太晚、blockLock、黃金手裡劍掉盾位置是否安全（不重疊 BOSS、不超出場地）。
  - 盾牌命中 BOSS 第一擊：hp 2→1、phase 2、stagger 2.6s、盾牌 ground 在命中點；撿回再射第二擊 → `ending` → `over` → 勝利面板與最佳時間。
  - 盾牌失手撞牆：掉在牆邊、可撿回、不卡在牆外。
  - BOSS 碰撞即死；第 5 次手裡劍命中死亡；死亡後結算。
  - 守衛戳刺與長槍命中擊飛暈眩；擊飛路徑避開 BOSS 的 `_compute_knock_target`。
  - 暫停時 `_process` 不更新、`Esc` 切換、焦點失去時的處理。
- `hitstop` 在 `_process` 的消耗方式（`hitstop -= raw` 後該幀不更新玩法）需確認沒有殘留卡住。
- `jolt_timers` 只在 `_update_effects` 裡遞減；UI jolt 動畫是否正常需測。
- `sfx("throw")` 等音效名稱要對照 `_setup_sfx` 清單（`throw`、`gold`、`block`、`shield_throw`、`cc`、`boss_hit`、`victory`、`death` 等）。
- HP 條、印記 pips、Q/G 槽文字在真實戰鬥中是否溢位／遮擋（文字寬度僅目測）。
- `tests/capture_menu.gd`、`capture_play.gd` 內的 `await process_frame` 每次跑 6~30 幀即退出；可作為後續測試腳本模板。

---

## 5. 目前畫面為什麼被使用者否定

1. **角色是手繪向量卡通，不是 Lost Ark 3D 模型**
   - `scripts/minis.gd` 用多邊形、橢圓、漸層色塊畫出 3/4 站姿小人。
   - BOSS 是紫金配色、有可愛紫眼與菱形核心的插畫風騎士；玩家是銀藍配色；守衛是金色圓頭小人。
   - 使用者要的是原作 3D 角色模型、服裝、武器、光影；這差距不是再調色就會消失。
2. **HUD 是自繪向量 UI，不是原作 UI**
   - 目前是重新設計的「暗金 Lost Ark 風」面板，不是原作的技能圖示列、寶石、血條、隊伍列表、DPS 面板、原生字體與佈局。
   - 左下/右下角落、原作頂部華麗 UI、底部多排技能圖示等都不同。
3. **NPC 站位理解錯**
   - 目前守衛用橢圓分佈在場內（`GUARD_RX=292, GUARD_RY=182`，中心 `(800,422)`）。
   - 使用者更正：**NPC 應在長方形場地的四邊／外圍（像原作外圍士兵），不是場內六個**。
   - 需重做守衛位置與行為呈現：
     - 視覺站位在長方形四邊／邊框上或外圍。
     - 靠太近時往內戳（方向朝場內）。
     - 也應有外圍士兵丟標槍／長槍的視覺（目前長槍是從上下左右邊界直接生成，沒有「士兵」在邊邊）。
4. **玩家角色在最初版本不顯眼**
   - 已改善：頭頂金色「你」徽章、青色名字「Lv.60 見習討伐者」、青色腳環與地面光暈、生成在右側空曠區、小地圖青色箭頭。
   - 但使用者尚未認可整體畫面。
5. **背景仍是拼貼感**
   - `bg_stage.png` 的地板來自影片截圖，但中央 inpaint 區有模糊補丁，且上面另外畫了一個過於乾淨的向量法陣；部分角色／名牌 inpaint 殘影仍在。
   - 外框與環境光也是程序生成，與影片原生場景不完全相同。

---

## 6. 如果使用者之後要求繼續：建議方向

> 先再次確認使用者要什麼、是否願意提供素材。**不要直接又開始手繪角色與 UI，然後宣稱更像。**

### 方案 A（唯一有機會真正做到「幾乎一樣」）：使用真實素材
向使用者索取或讓他指定可用素材：
- Lost Ark 角色／BOSS 模型或高品質去背 PNG、UI 圖、技能圖示、字型。
- 或使用者本機遊戲客戶端內可用的 asset（注意版權與可行性，由使用者自行決定）。
- 把 `minis.gd` 的角色繪製全部換成 Sprite2D / 素材圖，HUD 改用原作 UI 圖切片 + 動態文字覆蓋，才可能視覺等同原作。

### 方案 B：影片截圖「完整換皮」
- 用 `assets/ref/frame_58_0.png`（或影片其他乾淨幀）裁切真實遊戲畫面（不含直播主畫面、webcam、禮物橫幅）。
- 直接使用影片裁出的角色貼圖（需去背）與 UI 切片；需要有耐心做遮罩。
- 仍要注意：可動角色是 2D 剪紙，不會等於 3D 模型；必須先讓使用者接受這點。

### 不改視覺時，至少要先修的明確需求
1. **守衛移到長方形四邊／外圍**
   - 例如沿左／右牆、上／下牆排列；方向向場內。
   - `make_guards()`、`GUARD_RX / GUARD_RY`、`_update_guards`、`_draw_guard_lane`、小地圖守衛點同步調整。
   - 可能要重算玩家初始位置與守衛偵測半徑，避免一開場就被戳。
   - 長槍／標槍來源可改成由邊上的守衛／士兵丟出。
2. 將「玩法邏輯」與「美術」分離，讓接手者可以只換 `minis.gd` 與 `ui_draw.gd`，不動 `game.gd` 規則。
3. 補上完整自動測試（見第 4 節）與 Windows `.exe` 匯出。
4. 主選單 guide 卡片高度（178px）內文字偏少、空白多，可縮小；但這是次要。

---

## 7. 關鍵程式資料（接手速查）

### 座標／常數（`game.gd` 頂部）
- 舞台：`1600×900`
- 可遊玩長方形：`AX0=288, AY0=92, AX1=1312, AY1=752`；`AW=1024, AH=660`；中心 `ACX=800, ACY=422`
- 背景地板顯示區：`ROOM_X=274, ROOM_Y=78, ROOM_W=1052, ROOM_H=678`
- 玩家：`PLAYER_SPEED=272`, `PLAYER_R=12`, 初始 `(1218,478)`；`DASH_DIST=156`, `DASH_TIME=0.16`, `DASH_COOLDOWN=6.0`
- Q：`CHARGE_TIME=1.2`；盾速 `SHIELD_SPEED=730`, `SHIELD_R=13`
- BOSS：`BOSS_R=57`, `BOSS_R_SPIN=64`, `BOSS_STAGGER_TIME=2.6`, `BOSS_HIT_KNOCK=82`
- 黃金手裡劍：`GOLD_R=18`, `GOLD_BLOCK_RADIUS=112`, `BLOCK_STANCE=0.36`, `GOLD_TURN_TRAVEL=32`, `GOLD_MIN_DIST=92`
- 無敵／暈眩：`HIT_INVULN=1.0`, `STUN_AFTER_INVULN=0.45`, `CC_IMMUNE_TIME=1.0`
- 守衛：`GUARD_COUNT=6`, `GUARD_RX=292, GUARD_RY=182`（**目前錯，需移到邊邊**）, `GUARD_DETECT=136`, `GUARD_REACH=238`, `GUARD_LANE_HALF=32`, `GUARD_HIT_HALF=25`, `GUARD_KNOCK=205`, `GUARD_STUN=1.25`
- 長槍：`SPEAR_LANE_HALF=33`, `SPEAR_HIT_HALF=20`, `SPEAR_COUNT=3`, `SPEAR_SPEED=900`, `SPEAR_SPACING=146`
- `CFG[1]`／`CFG[2]`：各階段 BOSS 速度、攻擊冷卻、彈幕數、守衛蓄力、長槍間隔等，全部集中在 `game.gd` 頂部。
- 存檔：`SAVE_PATH = "user://armoche_save.cfg"`

### 主要狀態機（`game.gd`）
- `state`: `"menu" | "playing" | "paused" | "ending" | "over"`
- `boss.state`: `"idle" | "throwTele" | "spinTele" | "spin" | "recover" | "stagger" | "dying"`
- `guard.state`: `"idle" | "windup" | "thrust" | "recover"`
- `shield.state`: `"none" | "ground" | "carried" | "flying"`
- 重要函式：
  - `_start_game() / _pause_game() / _resume_game() / _enter_menu() / _start_ending() / _finalize_result()`
  - `_update_player()`, `_update_boss()`, `_update_guards()`, `_update_spears()`, `_update_shield_entity()`, `_update_shurikens()`
  - `_on_q_down()/_on_q_up()/_fire_shield()`, `_on_g_down()/_block_success()`, `_try_dash()`
  - `_handle_shield_boss_hit()`, `_apply_stun()`, `_compute_knock_target()`
  - `debug_snap()`（不是正式 API，但可用於測試除錯回傳狀態）

### 渲染管線
- `game.gd::_draw()`：畫 `BG_TEX`（多 24px 邊界供鏡頭震動）→ `DrawWorld.draw_world(self,self)`。
- `ui_canvas.gd::_draw()`（CanvasLayer，layer=5）：`DrawWorld.draw_screen_fx` → `DrawUI.draw_hud` → 遊玩中 `DrawWorld.draw_cursor` → `DrawUI.draw_overlays`；並在 overlay 繪製時註冊 `game.click_rects`。
- 鏡頭震動：`game.gd::_process` 設定根節點 `position`（世界層位移），UI CanvasLayer 不動。
- `DrawWorld.draw_world` 圖層順序：
  1. `draw_ambient_mist`（暖色沙霧光暈，使用 `glow_tex`）
  2. `draw_floor_telegraphs`：長槍預警 → 黃金路徑 → 守衛偵測圈／戳刺預警 → BOSS 危險圈 → BOSS 投擲預告
  3. `draw_ground_shield`（地面盾牌、光柱、名牌）
  4. `draw_player_ground_fx`（玩家青色光暈、衝刺殘影、Q 集氣環、G 格擋 112px 結界）
  5. `draw_particles(under=true)`（沙塵）
  6. 守衛 `Minis.draw_guard` + `draw_guard_ui`
  7. `Minis.draw_boss` + `draw_boss_ui`
  8. `draw_shurikens`、`draw_lances`
  9. `Minis.draw_player` + `draw_player_ui`（「你」徽章、青色名字、5 格血條）
  10. `draw_flying_shield`
  11. `draw_particles(false)`、`draw_rings`、`draw_texts`
  12. `draw_world_prompts`、`draw_aim_line`
- `ui_draw.gd` 的 `t_right`、`wrap_text` 是自訂 helper（不要改回 `tr`、`wrap`，會撞 Godot 內建名稱）。
- `project.godot` 的 `[debug]` 關閉了嚴格推論警告（`treat_warnings_as_errors=false` 等），因為 Godot 4.8 會把 Variant 推論警告當錯；腳本內大量用 `=` 而非 `:=`。

### 音效清單（`_setup_sfx()`）
`click, dash, dash_deny, throw, gold, charge_start, charge_tick1..3, charge_ready, charge_cancel, shield_throw, shield_land, block, block_deny, pickup, hurt, cc, boss_hit, death, victory`

---

## 8. 使用者互動紀錄（重要，避免重犯）

- 最初要求：依影片 0:58／1:26 做小遊戲，滑鼠操作、Space 衝刺 6s CD、BOSS 丟手裡劍／自身旋轉、碰 BOSS 即死、手裡劍 5 次死、NPC 靠太近戳飛暈眩、上下左右長槍擊飛暈眩。
- 補充 1：滑鼠可設左／右鍵行走；有手裡劍會變黃色，要走到路徑前方按 G 阻擋，阻擋後掉盾牌。
- 補充 2：撿起盾牌後按住 G 瞄準發射，擊中 BOSS 兩次通關；沒中或命中後都要撿回再射。
- 補充 3：發射鍵改 Q，要按住集氣到滿才發射（選：集滿瞬間自動發射，集氣 1.2 秒）；集氣不能移動但可調方向；被會擊倒暈眩的東西打到會中斷集氣，要重新集。
- 補充 4：BOSS 被盾牌擊中後原地等待，看影片判斷（約 2.6 秒）。
- 視覺回饋：圓形場地錯（要長方形）、人物模組不像、找不到玩家、畫面完全不一樣、最後「NPC 在長方形邊邊」。
- 平台：使用者有 Godot 4.8，選了「改用 Godot 4 做」。
- 最後選擇：**先停下來**。

---

## 9. 建議回覆使用者的方式

- 先承認目前版本只是玩法原型／同人視覺，不要辯解。
- 若使用者再給方向，先確認：
  1. 是否願意提供真實素材（最關鍵）。
  2. 是否接受 2D 影片截圖剪紙（非 3D）。
  3. 是否先只修規則與守衛外圍站位，不談美術。
- 沒拿到新指示前，不要繼續花時間重畫；目前的截圖與程式碼已存於上述路徑。


---

## 10. 2026-12-19 進度與方向

### 已完成
- 守衛：`make_guards()` 依 `GUARD_SIDES`（top 4 / right 3 / bottom 4 / left 3）站在牆線外 `GUARD_WALL_INSET=6`，`hx/hy` 為家位置、`tx/ty` 為目標位置，`GUARD_SLIDE_SPEED=300` 沿牆滑動。
- `GUARD_REACH` 238 → 176（三個檔案同步），`PLAYER_START` 改為 `(1090,500)`，開場不會被戳。
- 長槍：`_spawn_spear_wave()` 為每條槍道指派該側最近的守衛（狀態 `aim`、走到槍道），`_launch_lances()` 時該守衛進入 `recover` 並走回原位。warn 字典多了 `guard` 欄位。
- 守衛名牌只在 aim / windup / thrust / recover 時顯示，避免 14 個名牌擠滿畫面。
- `game.gd` 新增 `test_mouse`（測試用游標覆寫，正常遊玩為 null）。
- 測試：`Godot_console --headless --path . -s res://tests/test_gameplay.gd`（exit code 0 = 全過）。

### 美術方向
- 依開發規範，不做特定既有遊戲的重製（角色、美術、UI、場景外觀、名稱）。因此「畫面跟 Lost Ark 一模一樣」、從影片摳原作角色／UI 當素材，這條路不再進行。
- 可以做：同類玩法（盾牌反擊、黃金飛刃格擋、外圍士兵）＋原創美術、原創名稱，或使用者自己擁有的素材。
- 待辦：把 `bg_stage.png`（取自影片的原作地板）換成原創場地；把 BOSS／地名改成原創名稱；角色改用原創精緻 sprite。


## 11. 2026-12-19（續）玩法對照原作重做

依影片 0:50–1:38 逐幀與 maxroll 攻略（x420 Shield Throw）修正：
- BOSS：旋轉形態在場內直線移動、碰牆反彈（DVD 標誌式），`boss_speed` 150/168；`_move_boss_bounce()`。外觀改為紅色旋風（`Minis.draw_boss_vortex`），失衡時才顯示本體。
- 丟盾：每 `throw_every`（7s/6s）秒，`throwTele` 0.7s 後白盾分裂成 `DISC_COUNT=6` 個大型旋轉手裡劍（半徑 30）向外放射，碰牆反彈、存活 `DISC_LIFE=10.5s`。
- 黃金：每次丟盾指定一個候選，**第一次撞牆時**變金（不再是飛行中隨機變色）；金盾存活 `GOLD_LIFE=9s`。
- 撿盾：改成站在盾牌旁 `PICKUP_RANGE=52` 內按 **G** 撿起（原作操作），走過去不會自動撿。
- 藍色光球：每 6–9 秒生成（最多 3 顆、存活 14 秒），踩到清除手裡劍印記（原作的 bleed cleanse）。
- 盾牌命中 BOSS 後白色手裡劍不再全清，只清金盾與長槍預警。
- 背景 `tools/build_bg.py` 改為完全程序生成（石板＋裂縫＋沙堆＋原創符文），不再讀取影片截圖。
- 測試：`tests/test_gameplay.gd` 36 項全過；`tests/capture_action.gd` 擷取戰鬥中畫面到 `tests/out/play_action.png`。

尚未做：玩家與守衛的造型重繪、仍與使用者確認的規則差異（長槍方向原作多為左右兩側；原作守衛/長槍也會疊流血印記）。


## 12. 依影片實測的尺寸與速度（1 影片像素 ≈ 1 遊戲單位）

| 項目 | 影片實測 | 遊戲設定 |
|---|---|---|
| 場地內緣 | 約 1040×640 | `AX0..AX1=280..1320`, `AY0..AY1=102..742`（ROOM 266,88,1068,668） |
| 角色身高 | 約 30–35 | `minis.gd` `CS=0.5`（玩家）、`GS=0.52`（守衛） |
| 角色移速 | 連續移動約 250–280/s | `PLAYER_SPEED=272`（未改） |
| BOSS 旋風半徑 | 約 65–70 | `BOSS_R_SPIN=64` |
| BOSS 移速 | 淨位移約 145–155/s | `boss_speed=150`（兩階段相同） |
| 手裡劍半徑 | 約 38 | `SHURIKEN_R=GOLD_R=38` |
| 藍球半徑 | 約 35 | `ORB_R=34` |
| 長槍預警帶寬 | 約 70 | `SPEAR_LANE_HALF=33` |
| 長槍預警時間 | 約 1.5 s | `spear_warn` 1.5 / 1.4 |

量測方法：ffmpeg 抽 0:60–1:16 每 0.2 秒一幀，OpenCV 以顏色門檻追蹤直播主頭上的綠色標記與紅色旋風。手裡劍移速（160/172）尚未實測。
使用者確認：長槍維持上下左右四方向；不做流血。

使用者確認（2026-12-19）：藍色光球維持「踩到清空全部手裡劍印記」，對應原作解除流血。


## 13. 第二輪實測（取代第 12 節中與此衝突的數值）

注意：直播主自己的角色沒有名牌；綠色小圖示是跟隨的寵物，位置會晃動/瞬移，不能拿來量移速或衝刺。

| 項目 | 實測 | 設定 |
|---|---|---|
| 玩家移速 | 名牌追蹤：隊友 120–150/s（SkaterFist 穩定 148） | `PLAYER_SPEED=148` |
| 白色手裡劍速度 | 1.2 s 內 (860,570)→(685,750)，約 210/s | `disc_speed=210` |
| 黃金手裡劍速度 | 未觀測到飛行片段；原作是 6 個之一撞牆變金，採同速 | `gold_speed=210` |
| 手裡劍大小 | 發亮外環半徑約 45 | `SHURIKEN_R=GOLD_R=45` |
| 藍球大小 | 半徑約 30 | `ORB_R=30` |
| BOSS 速度 | 第一階段約 150/s；第二階段約 210/s | `boss_speed` 150 / 210 |
| 命中後 | 擊退約 80，1:18.0 命中→1:19.4 重新移動 | `BOSS_HIT_KNOCK=82`、`BOSS_STAGGER_TIME=1.4`（原 2.6 為目測，錯） |
| 集氣 | 集氣條 1:15.90 開始、1:16.42 滿，約 0.52 s；滿後停留約 0.6 s 才射出 | `CHARGE_TIME=0.52`，仍為集滿自動射出（待使用者確認） |
| 長槍 | 槍尖每 0.1 s 約 47 → 470/s；槍身約 150；每條槍道 1 支；同時 3–4 條 | `SPEAR_SPEED=470`、`SPEAR_LEN=150`、`SPEAR_COUNT=1`，每波 2–3（一階）/3–4（二階）條，間距 120 |
| 盾牌飛行速度 | 兩次射盾都在 BOSS 旁約 150 內出手，一兩幀就命中，量不到 | `SHIELD_SPEED=730`（未改） |
| Space 衝刺距離 | 自己角色無標記，量不到 | `DASH_DIST=156`（未改） |

## 14. 2026-12-19 效能、游標、守衛、手裡劍規則

- 效能：每幀 30 ms → 約 17 ms（中位數 60 FPS）。主因是 14 個守衛每幀重畫（9 ms）。背景改為 `scripts/bg_node.gd`（z -2，只畫一次），守衛改為 `scripts/guard_node.gd`（z -1，動作中才每幀重畫，站著時每 0.2 秒錯開更新）。`project.godot` 已移除 2D MSAA。量測：`tests/measure_fps.gd`（可加 `-- noparticles|nodiscs|noui|noworld`）。
- 游標：改用硬體游標 `assets/cursor.png` / `cursor_charge.png`（`_update_hw_cursor()`），不再由 `ui_canvas` 每幀自畫。
- 守衛：警戒起手時轉向玩家（`_aim_guard`，最多偏離正面 70°），貼牆站在兩個守衛之間也會被戳；起手後約 0.6 秒可躲。擊飛加強：hitstop、火花、沙塵、拖尾、頭上暈眩星星與倒數環。
- 手裡劍（使用者指定）：BOSS 只在開場丟一次白盾分裂 6 個，整場反彈不消失；打到玩家不消失，同一個手裡劍 1 秒內不重複傷害（`sh.hit_cd`），不同手裡劍各自計算；不再有命中後的全域無敵。第一個撞牆的白色手裡劍變金；金的沒擋到也繼續飛，直到被格擋。
- 測試：`tests/test_gameplay.gd` 42 項全過；`tests/capture_stun.gd` 擷取被戳中畫面。

## 15. Q 改為「集滿後放開才射出」
- 依影片：第一次丟盾集氣條 75.90→76.42 s 集滿，維持滿格到 ~77.0 s 才黃閃射出 → 原作是放開 Q 射出。
- `_update_player`：集氣到 `CHARGE_TIME` 後停在滿格（charge_step 3，播 charge_ready + 「集滿！放開 Q 射出」），不再自動射擊；三段提示音改為 CHARGE_TIME 的 33%/66%/100%。
- `_on_q_up`：charge ≥ CHARGE_TIME → `_fire_shield()`；未集滿放開 → 取消（「未集滿・取消」），盾留在手上。
- UI／提示文字全改為「集滿後放開 Q 射出」。測試 43/43 通過。
- 盾牌飛行速度：使用者確認與手裡劍相同 → `SHIELD_SPEED` = 210（影片：77.03 s 放開、78.0 s 命中，距離約 200 px，吻合）。之前追蹤的 600 px/s 光軌不是盾牌。飛行逾時 3.2→8 s。
- 修正：BOSS 硬直結束時 `throw_cd` 被重設為 1.4 → 每次命中後會再丟一批手裡劍。改為 INF，整場只丟開場那一次（新增測試）。
- 黃金手裡劍：原作沒有路線提示 → 移除地面路線帶／箭頭／軌跡（`_draw_gold_lane` 不再呼叫）與頭上「黃金手裡劍」文字，只保留本體變金色。

## 16. 印記來源、手裡劍不再淡出、集氣重測
- 守衛戳刺／長槍命中：除擊飛暈眩外 +1 印記（使用者要求），5 印記死亡；左側面板改名「深淵印記」。
- Bug：繪圖仍用舊 DISC_LIFE 10.5 s / GOLD_LIFE 9 s 淡出 → 手裡劍 10 秒後隱形但仍會打人。已移除（常數也刪），只保留出生淡入。`tests/capture_discs_late.gd` 驗證 13 秒後 6 顆可見。
- 小地圖的黃金手裡劍方向線移除。
- 集氣條逐格重測（ref 75.86→76.43 s 填滿 265 px）≈ 0.56 s → CHARGE_TIME 0.56，文字改「0.6 秒」。原影片集滿後又按住 0.6 s 才於 77.03 s 丟出（按下到丟出共 ~1.17 s）。第二次丟盾畫面上找不到集氣條。
- 玩家血量（影片右下 382064 上限）：76.5→78.0 與 78.5→79.0 各掉 ~53k（14%），來源未確認；使用者表示不做血量，只算印記。
- 使用者要求：CHARGE_TIME → 1.2 s（原作按下到丟出約 1.17 s；0.56 太簡單）。文字「1.2 秒」。
- G 格擋改為只在黃金手裡劍路徑正前方有效：`_in_gold_path()` = 手裡劍正朝玩家飛（along 0..112）且橫向偏移 ≤ GOLD_R+PLAYER_R(57)。移除 112 半徑的格擋範圍圓圈與「按 G 格擋！」接近提示，改為角色身上的小格擋光效。
- 長槍波重做（實測 ref 68.4–70.7 s）：一波 4 條道 = 兩組雙道（寬 67、組內縫 40）＋中間約 93 px 安全空檔（使用者截圖確認），外側兩道來自同一面牆、內側兩道來自對面牆（SPEAR_LANE_OFFSETS）；鮮紅帶從牆面長出 1.35 s 橫越全場，滿後停 0.85 s（spear_warn 2.2），長槍出手瞬間紅帶消失。命中寬度 SPEAR_HIT_HALF 20→33。間隔 phase1 5.0–6.5 s、phase2 4.0–5.5 s。影片 40–95 s 只看到這一波大型紅帶，間隔為推估。小地圖也跟著紅帶生長。
- 效能：手裡劍每顆 ~25 條 AA 弧線是掉幀主因（nodiscs p95 17.7 vs base 27 ms）。改為預烘貼圖 `assets/disc_white.png` / `disc_gold.png`（`tools/build_disc.py` 產生，192px、盤半徑 45）以 draw_set_transform 旋轉繪製；長槍紅帶移除逐點紋理。結果 base avg 17.0 / p95 17.4 ms，長槍波中 p95 19.9 ms（≈60 FPS）。`tests/measure_fps.gd -- spears` 可連續測長槍波。
- 藍色光球：走過去即吃（不需按鍵、0 印記也會吃掉），有印記則全部清除。

## 17. 效能大改、畫面放大、生命取代印記顯示
- 使用者兩個螢幕皆 59.95 Hz → 240 FPS 看不到；目標是 60 Hz 不掉幀。
- 瓶頸不是邏輯（0.08 ms）而是 ~2000 draw calls / 8000 canvas 指令：
  1. 所有 draw_line/arc/polyline 關閉逐線 antialias（每條 AA 線各自一個 draw call），改開 `msaa_2d=2`（4x）。
  2. 14 個守衛改畫進 `GuardLayer` SubViewport（UPDATE_ONCE，只有守衛有變化時重繪），主畫面只貼一張圖。
  3. HUD 畫進 `HudLayer` SubViewport，戰鬥中 30 Hz 更新（HUD_HZ），選單/結算每幀；全螢幕閃光移到 `scripts/screen_fx_node.gd` 每幀畫。
  4. 手裡劍預烘貼圖（見 16 節）。
  結果（未鎖幀）：一般 3.8 ms（~265 FPS）、長槍波 6.4 ms；60 Hz vsync 下 max 17.1 ms 不掉幀。`tests/measure_fps.gd -- <mode> novsync` 可測未鎖幀。
- 世界畫面放大：`WORLD_ZOOM 1.12`、`WORLD_OFFSET (-96,-28.6)`（只是鏡頭，遊戲座標/速度/大小不變）。`mouse_pos`=螢幕座標（HUD/選單），`mouse_world`=世界座標（走路/瞄準）；測試的 test_mouse 是世界座標。
- 移除左側玩家面板與右側討伐目標面板（資訊與 BOSS 條/技能列重複）；小地圖縮小到右上角。
- 使用者：頭上血條即代表 5 次命中，不需要「印記」顯示 → 所有文字改稱「生命」（內部仍用 player.marks 計數，生命 = 5 - marks）；藍球 = 生命回滿。
- 守衛戳刺／長槍在 CC 免疫期間命中：不再擊飛，但仍扣 1 生命（`_add_npc_mark`）。之前免疫期間完全不算。
- 黃金手裡劍：盤子撞牆 2–3 次後才可能變金（`gold_after_bounces`，每次投擲隨機 2 或 3），不再第一次撞牆就變。
- 使用者要求預設關閉垂直同步：project.godot `window/vsync/vsync_mode=0`（未設 max_fps 上限）。
- 長槍波只走左右（使用者：上下方向太簡單）：`_spawn_spear_wave` 固定 vertical=false。
- 盾牌命中 BOSS 後不會立刻落地：新狀態 `shield.state == "pending"`，`SHIELD_DROP_DELAY 1.5 s`（ref 78.5 s 命中、~80.0 s 地上才出現），期間不可撿、只在落點顯示「深淵壁壘」名稱標籤（同原作只剩名牌）。沒打中撞牆的盾牌仍立即落地。
- 藍色回血光球移除（使用者：難度太低）：不再呼叫 `_update_orbs`，生命不會回復。

## 18. 發布（2026-12-19）
- 字型改為內建 `assets/fonts/NotoSansTC-subset.ttf`、`NotoSerifTC-subset.ttf`（OFL，依 scripts 內使用字元子集化；`game.gd::_setup_fonts` 用 FontVariation 設 wght）。網頁版沒有系統字型，否則中文會變方框。**新增中文字串時要重新跑子集化**（pyftsubset，字元來源 scripts/*.gd），否則新字會缺字。
- `build/.gdignore` 防止 Godot 把匯出檔當資源匯入。
- 匯出：`godot --headless --path . --export-release "Web" build/web/index.html`、`"Windows Desktop" build/windows/AbyssWatcherTrainer.exe`。
- 網頁版：GitHub repo `sd016808/abyss-watcher-trainer`（只放 web 匯出檔，不含原始碼與 assets/ref），本機 git 工作目錄為 `build/site/`；更新方式：把 `build/web/*` 複製到 `build/site/` → commit → push，Pages 自動更新。網址 https://sd016808.github.io/abyss-watcher-trainer/
- Windows 版：Release v1.0 附 `AbyssWatcherTrainer-win64.zip`。
- 網頁版 GLES3 不支援 2D MSAA，邊緣會略有鋸齒（console 會有 warning，無害）。

## 19. 依 Act 4 指南影片校正（YouTube uCSCgZkRQDA，約 410–455 s；影片未放入專案）
比例尺：長槍紅道寬 90 px（影片）= 67 單位 → 0.744 單位/px；手裡劍 282 px/s × 0.744 ≈ 210，與既有值一致。
- 集氣：施放條「방패 던지기」0→滿 約 0.5 s（兩次量測 423.0–423.5、448.0–448.5）→ `CHARGE_TIME = 0.5`。
- 盾牌飛行：約 300–330 px/s ≈ 240 單位/s（約手裡劍 1.15×）→ `SHIELD_SPEED = 240`。
- BOSS 移速：第一次盾擊前約 200 px/s（≈150），之後穩定 290–300 px/s（≈220）→ 第二階段 `boss_speed = 220`。
- 手裡劍在兩階段量到的速度無明顯差異（相機會跟隨角色，誤差大），維持 210。
- 暈眩時間：影片中找不到可靠的被擊中片段，維持原值。
- 瞄準指示改成原作樣式：角色前方 4 個灰白大箭頭（約 30–320 單位），畫面下方「盾牌投擲」施放條；移除腳下集氣圈與頭上集氣文字。
- Space 衝刺期間無敵（`dash_iframes()`）：手裡劍、守衛戳刺、長槍都不會命中。
- 新增中文字後執行 `python tools/subset_fonts.py` 重新子集化字型。

## 20. 網頁版效能（2026-12-19）
網頁版（WebGL2 + 單執行緒 wasm）每個 draw call 成本遠高於桌面版，原本戰鬥中 45–75 fps 且有卡頓。量測工具：`tests/drawcall_breakdown.gd`（各區塊 draw call 數）、遊戲內 `perf_last`（網頁版每秒寫到 `window.__perf`，可在瀏覽器 console 查看）。
- 粒子改成依類型分批繪製（光暈 → 核心點 `dot_tex` → 火花線 → 碎片），88 → 3 draw calls。
- 守衛：原本 14 個共用一張快取，任何一個動就重繪全部（約 980 draw calls，且每 0.2 s 的待機擺動幾乎每幀觸發）。現在每個守衛有自己跟隨位置的 SubViewport（`GUARD_VP_SIZE`），只重繪變動的那個（約 70）。網頁版關閉待機擺動，活動中的守衛 30 Hz 更新。
- HUD：網頁版戰鬥中 12 Hz（`HUD_HZ_WEB`）；選單／暫停／結算 30 Hz（`OVERLAY_HZ_WEB`），有輸入時立即重繪。施放條移到每幀繪製的 screen_fx 層。
- 結果（RTX 4060 筆電、Chrome、不鎖幀）：選單 193 fps；戰鬥 137–153 fps，p95 約 14 ms；150% 縮放（2400×1350）亦相同。桌面版平均 3.96 → 3.11 ms。
