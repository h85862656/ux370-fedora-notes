# ASUS ZenBook UX370UAR + Fedora 疑難排解筆記

紀錄這台 UX370UAR 在 Fedora 上遇到過的問題、規劃中的項目與修復方式。
主要目的：重灌系統、或未來更新後問題復發時，可以直接查閱，不用重新診斷一次。

## 硬體/系統資訊

- 機型：ASUS ZenBook UX370UAR
- 系統：Fedora 45（2026-12-01 從 Fedora 44 升級）
- 桌面環境：GNOME Shell 51.1（2026-12-01 確認）

## 項目清單 Issues

所有項目（不管原本是 bug 還是想新增的功能/設定）都當成同一種東西看待，用「狀態」分類，
實體檔案也放在對應狀態的資料夾底下：

```
issues/to-do/        待處理 To-do
issues/in-progress/  進行中 In Progress
issues/complete/     已完成 Complete
issues/blocked/      卡住待討論 Blocked
issues/on-hold/      暫緩 On Hold
```

狀態改變時，檔案要跟著 `git mv` 到對應資料夾（不是只改檔案內文字），這樣 `ls issues/*/ ` 就能一眼看到全貌。

上面五個是狀態的完整清單，不是「一定存在的資料夾清單」——git 不追蹤空資料夾，所以目前沒有任何項目的狀態（`blocked/`）在 repo 裡看不到對應資料夾，第一次有項目要搬進去時 `git mv` 會自動建立。

| # | 項目 Item | 狀態 Status | 詳細內容 Details |
|---|---|---|---|
| 04 | 1TB SSD 磁碟空間調整（雙系統，⚠️ 破壞性） | 進行中 In Progress | [issues/in-progress/04-ssd-repartition.md](issues/in-progress/04-ssd-repartition.md)（分割調整完成，雙系統開機都驗證通過；04f 休眠、休眠按鈕、暫停 3 小時自動轉休眠都完成，Fedora 休眠時可安全進 Windows；2026-12-01 新配置整碟備份完成並驗證、升級 Fedora 45，2026-12-03 重測全部通過；剩還原方式頁面、D 槽交接檔；之後 04g 討論） |
| 08 | Chrome 關機沒等到正常結束，顯示「意外結束」 | 進行中 In Progress | [issues/in-progress/08-chrome-shutdown-grace-period.md](issues/in-progress/08-chrome-shutdown-grace-period.md) |
| 01b | 省電模式下開機，輸入法圖示消失、無法切換中英文 | 待處理 To-do | [issues/to-do/01b-power-saver-ime-icon.md](issues/to-do/01b-power-saver-ime-icon.md) |
| 02a | 觸控輸入無法自動彈出虛擬鍵盤 → 手動按鈕呼叫/關閉 | 待處理 To-do | [issues/to-do/02a-virtual-keyboard-button.md](issues/to-do/02a-virtual-keyboard-button.md) |
| 02b | 研究 Fedora 能否讀到翻轉鉸鏈角度感測器訊號 | 待處理 To-do | [issues/to-do/02b-hinge-angle-sensor.md](issues/to-do/02b-hinge-angle-sensor.md) |
| 05 | 確認側邊音量鍵是否正常 | 暫緩 On Hold | [issues/on-hold/05-volume-key-check.md](issues/on-hold/05-volume-key-check.md)（2026-12-04 確認正常；核心 7.2 起每次開機都正常，又壞再接著查） |
| 06 | 側邊指紋辨識 Goodix GXFP3200 (SPI) 無官方驅動 | 待處理 To-do | [issues/to-do/06-fingerprint-reader.md](issues/to-do/06-fingerprint-reader.md) |
| 09 | LINE 擴充套件像 PWA 一樣獨立顯示在工作列 | 待處理 To-do | [issues/to-do/09-line-extension-standalone-icon.md](issues/to-do/09-line-extension-standalone-icon.md) |
| 00 | 電池瓦數顯示錯誤（GNOME 擴充功能） | 已完成 Complete | [issues/complete/00-battery-wattage-display.md](issues/complete/00-battery-wattage-display.md)（上游已在 v23 修好，2026-07-20） |
| 01a | Shift 單擊切換中英文偶爾失效（掉鍵） | 已完成 Complete | [issues/complete/01a-shift-key-drop.md](issues/complete/01a-shift-key-drop.md)（上游已在 ibus-chewing 2.2.0 修好，門檻改成 500ms，2026-07-20；2026-12-01 升級 Fedora 45 時隨官方套件裝上，不用再手動修） |
| 02c | 新增手動按鈕：一鍵進入/退出平板模式 | 已完成 Complete | [issues/complete/02c-tablet-mode-button.md](issues/complete/02c-tablet-mode-button.md) |
| 02d | 平板模式下自動關觸控板 + 自動旋轉開關按鈕 | 已完成 Complete | [issues/complete/02d-tablet-mode-peripherals.md](issues/complete/02d-tablet-mode-peripherals.md)（三個目標都由 02c + GNOME 內建自動滿足，無需開發） |
| 03 | Claude Code 完成/等待回覆時跳出系統通知 | 已完成 Complete | [issues/complete/03-claude-code-notifications.md](issues/complete/03-claude-code-notifications.md) |
| 07 | 觸控板雙指捲動速度太快，想調慢 30% | 已完成 Complete | [issues/complete/07-touchpad-scroll-speed.md](issues/complete/07-touchpad-scroll-speed.md)（已安裝 WSF，實際落點 0.15；Ptyxis 終端機減速幅度較小，屬已知限制，使用者接受現況） |
| 10 | Chrome 點了沒反應，完全打不開（無視窗、無錯誤訊息） | 已完成 Complete | [issues/complete/10-chrome-hostname-lock.md](issues/complete/10-chrome-hostname-lock.md)（根源是 NetworkManager 主機名稱漂移；已回報 Chromium，NetworkManager 待註冊帳號後補留言） |
| 11 | 隱藏系統選單裡的「深色模式」按鈕 | 已完成 Complete | [issues/complete/11-hide-dark-mode-toggle.md](issues/complete/11-hide-dark-mode-toggle.md) |

### 檔案格式說明

每個項目一個檔案，內容依情況包含：
- 狀態 / 認領視窗
- 目標（想達成什麼結果）
- 背景（為什麼要做、已知線索）
- 症狀 / 如何重現（如果本質是 bug）
- 根本原因（如果本質是 bug）
- 修復方式（含指令）、修復是否會被系統更新覆蓋掉、上游回報連結（如果已修復）
- 進度與發現
- **資源佔用（CPU / RAM / 續航）——這一項不分情況都要有**

最後那項是固定要求：只要這個項目實際動了系統（裝東西、改設定、加背景服務、加擴充套件），檔案裡就要有一段列出**施做後**對 CPU、RAM、續航這三項各自的影響，不能只寫「功能會動」。如果做法完全沒有增加負擔，也要寫清楚為什麼沒有（例如「執行一次就結束，沒有計時器也沒有背景行程」），不能省略不寫。判斷準則見下方「共同背景知識」。

⚠️ **這條規則是 2026-08-05 才新增的，暫時不追溯既往**：在那之前完成的項目檔案沒有這一段是正常的，不算缺漏，也不需要專程回頭補。如果之後有視窗因為別的原因重新動到那些舊檔案，可以順手補上，但不強制。（已補的：[02c](issues/complete/02c-tablet-mode-button.md)、[02d](issues/complete/02d-tablet-mode-peripherals.md)、[11](issues/complete/11-hide-dark-mode-toggle.md)。）

### 共同背景知識（每個視窗開始前都該先讀）

- **電源模式對應**：GNOME 的省電/平衡/效能三檔，實際是靠 `tuned-ppd`（不是 `power-profiles-daemon`）映射到 tuned profile：`power-saver→powersave`、`balanced→balanced(-battery)`、`performance→throughput-performance`。對應表本身就是系統上的 `/etc/tuned/ppd.conf`，直接看那個檔案即可（2026-08-05 重新確認：`tuned-ppd` active、`power-profiles-daemon` inactive，且電池供電時 `balanced` 會再細分成 `balanced-battery`）。注意 [issues/complete/01a-shift-key-drop.md](issues/complete/01a-shift-key-drop.md) 只用到「省電模式會讓 CPU 效能狀態變低」這個結論，並沒有記錄這張對應表。
- **電池充電上限不穩定（2026-12-01 記錄，使用者暫不處理）**：充電上限是 GNOME「設定 → 電源」的「保護電池健康」（透過 UPower，低於 75% 才開始充、充到 80% 停止；`/sys/class/power_supply/BAT0/charge_control_end_threshold` 也顯示 80）。實際上**有時會停、有時不會**：2026-12-01 插電充到 80% 後繼續充到 92%（11/26、11/27 的電量紀錄也出現過 85%、94%）；使用者把這個設定關掉再打開後，就停止充電（92%，`Not charging`）。2026-12-03 插著電暫停時是 82% 還在充，轉休眠（斷電）後到早上充到 100%。原因還沒查。順帶記錄電池健康度：目前充滿容量 29.48 Wh／出廠 39.04 Wh＝76%，充放電 378 次。
- **Fedora 45 升級（2026-12-01）造成的修正**：從 Fedora 44 升級到 45（GNOME Shell 50.6 → 51.1、systemd 259 → 262、密碼鑰匙圈 gnome-keyring → oo7，舊資料自動搬移）。**GNOME 51 會停用所有只標示支援到 50 的擴充套件**，這次被停用的有：[00](issues/complete/00-battery-wattage-display.md) 電池瓦數、[02c](issues/complete/02c-tablet-mode-button.md) 平板模式按鈕、[11](issues/complete/11-hide-dark-mode-toggle.md) 隱藏深色模式、[04f](issues/in-progress/04-ssd-repartition.md) 休眠按鈕。修正方式都一樣：在各自 `metadata.json` 的 `shell-version` 加上 `"51"`，登出再登入；程式本身不用改（[GNOME 51 的移植說明](https://gjs.guide/extensions/upgrading/gnome-shell-51.html)列出的改變它們都沒用到）。04f 的休眠與雙系統保護設定升級後都還在，2026-12-03 全部重測通過（見 04f「Fedora 45 重測」）。同一次升級也把新酷音 `ibus-chewing` 從 2.1.7 升到 2.2.0，這版已經內建 [01a](issues/complete/01a-shift-key-drop.md) 的 Shift 修復（門檻 500ms），不用再手動修。04 以外的已完成項目在 2026-12-02～03 全部複查過：00、02c、11 加上 `"51"` 後正常；01a、02d、03、07、10 不需要修正，實測正常；各檔案都有一段「Fedora 45 升級後複查」。IBus 訊息 `Set global engine failed`：升級後幾乎每次開機都會出現（4 次出現 3 次），中文輸入正常，觀察中。這則訊息 F44 就有（2026-06-08 起保留的 224 次開機裡出現過 10 次），不是升級才新出現的，只是變得比較常見；可能跟 [01b](issues/to-do/01b-power-saver-ime-icon.md) 有關，見該檔案。**下次升級 Fedora（GNOME 52）會再遇到同樣的事**：先看「擴充功能」App 裡哪些顯示版本過舊，照同樣方式處理
- **已知但尚未深入診斷的舊觀察**：之前測試 Shift 掉鍵問題時，曾發現「接電源或不接電源、只要電源模式是省電，重開機到 GNOME 桌面時，輸入法中英切換圖示不會顯示，也點不到、Shift 也切不了」——這是 [issues/to-do/01b-power-saver-ime-icon.md](issues/to-do/01b-power-saver-ime-icon.md) 的現象，判斷可能跟掉鍵是不同成因。
- **側邊音量鍵的時好時壞歷史**：剛裝好 Fedora 時側邊音量鍵一開始是失效的；後來某次開機發現變正常了，當時判斷可能是某次系統更新順便修好的（沒有確認是哪次更新、也沒有深究原因）；再之後又失效了一次（同樣懷疑可能又是某次更新造成，沒有實際證據），而且這次沒有再自己恢復，才因此開了 [issues/on-hold/05-volume-key-check.md](issues/on-hold/05-volume-key-check.md) 這個項目要實際分析解決。**2026-12-04 更新**：系統紀錄顯示，以前其實是「每次開機隨機決定側邊鍵能不能用」（核心 7.0、7.1 只有四到五成的開機成功），從核心 7.2（2026-10-23）起每次都成功；目前正常，項目改為暫緩，細節見 05。
- **同款硬體參考筆記**：見下方「參考資料」。跟 [issues/to-do/02b-hinge-angle-sensor.md](issues/to-do/02b-hinge-angle-sensor.md)（Hinge Sensor）、[issues/to-do/06-fingerprint-reader.md](issues/to-do/06-fingerprint-reader.md)（指紋辨識無驅動）直接相關。
- **平板模式的觸發機制**：GNOME 判斷「現在是不是平板模式」的依據是 kernel 的 `SW_TABLET_MODE` 開關訊號（不是 logind 的 `TabletMode` 屬性——這台沒有；也不是硬體的 Tablet Mode Switch 裝置——這台也沒有，`/proc/bus/input/devices` 只有 Lid Switch）。只要有任何輸入裝置回報這個訊號，mutter 就會進入平板模式（停用內建鍵盤/觸控板、啟用自動旋轉與螢幕鍵盤）。[issues/complete/02c-tablet-mode-button.md](issues/complete/02c-tablet-mode-button.md) 已經用 `python3-evdev` 建立虛擬裝置實作出可用的開關 daemon，控制介面是通用的 `SET 0`/`SET 1`/`TOGGLE`/`STATUS`，[issues/to-do/02b-hinge-angle-sensor.md](issues/to-do/02b-hinge-angle-sensor.md) 做出來後可以直接當成另一個觸發來源接上去，不需要重做這一層。平板模式下自動旋轉偶爾會在暫停醒來後失效一陣子（旋轉服務沒回應，關掉平板模式再打開即可），見 [04f「Fedora 45 重測」](issues/in-progress/04-ssd-repartition.md)。
- **每個項目都要交代資源佔用（CPU / RAM / 續航）**：這是筆電，使用者明確在意背景程式吃 CPU、吃 RAM、吃電池。**任何項目在「進度與發現」裡都要說明你的做法對這三項的影響，不能只寫「功能會動」**；如果做法會增加負擔，要講清楚增加多少、為什麼值得（2026-08-05 新增的規則，不追溯既往，說明見上方「檔案格式說明」）。已經累積出來的判斷準則：
  - 真正耗電的是**週期性喚醒 CPU**（計時器、輪詢），不是「行程存在」本身。阻塞在 `accept()` / `poll()` 等待的行程不會被排到 CPU 上執行，使用率是 0 而不是「很低」。
  - 需要有東西常駐持有資源時，優先考慮 **systemd socket activation**：平常完全不啟動、零佔用，有人用到才喚醒，閒置自動結束。做法見 [issues/complete/02c-tablet-mode-button.md](issues/complete/02c-tablet-mode-button.md)。
  - 避免「每隔一段時間去問一次狀態」的輪詢設計，改成「有變化時才主動通知」的事件式設計。02c 就為此**刻意放棄**了一個會讓每次打開系統選單都喚醒 daemon 的同步做法，見該檔案「已知限制與後續」。
  - GNOME Shell 擴充套件：只在 `enable()` 執行一次就結束的（例如 [issues/complete/11-hide-dark-mode-toggle.md](issues/complete/11-hide-dark-mode-toggle.md)）成本趨近零；有計時器或長期訊號監聽的要說明為什麼非要不可。
- **repo 既有慣例**：`issues/to-do/`、`issues/in-progress/`、`issues/complete/`、`issues/blocked/`、`issues/on-hold/` 五種狀態各對應一個資料夾（沒有項目的狀態，資料夾就不會存在，見上方說明），項目本身不分「bug」還是「功能」，狀態改變就把檔案 `git mv` 到對應資料夾；`patches/` 放實際可套用的 patch 檔或完整備份檔；`reference/` 放跨平台/跨機器的參考資料（不是這台機器專屬的問題）。
- **主機名稱已固定**：2026-07-22 設定固定主機名稱為 `thomas-fedora`（pretty: `Thomas-Fedora`），起因跟細節見 [issues/complete/10-chrome-hostname-lock.md](issues/complete/10-chrome-hostname-lock.md)。之前因為沒設固定名稱，NetworkManager 會用反解 IP 動態改名，可能影響任何依賴主機名稱穩定性的程式（不只 Chrome）。
- **風險等級**：[issues/in-progress/04-ssd-repartition.md](issues/in-progress/04-ssd-repartition.md)（磁碟分割調整）具有破壞性，資料遺失風險高，處理前必須先完成備份要求，見該檔案說明。

### 多視窗協作規則

給多個平行執行的 Claude Code 視窗協作用，每個視窗認領一個項目、獨立處理，完成後回填對應檔案並推送。

1. 開始前先 `git pull`，確認拿到的是最新版本，避免跟其他視窗的認領/更新衝突。
2. 選一個在 `issues/to-do/` 底下的項目，`git mv` 到 `issues/in-progress/`，打開對應檔案把「狀態」改成 `進行中 In Progress`，並在「認領視窗」欄位填上「日期 / 這次任務內容當標題」（例如 `2026-07-10 / 觸控板捲動速度調整`），**先 commit 這個認領動作（mv + 改狀態）再開始做事**，降低跟其他視窗撞題目的機率。
3. 處理過程中衍生的診斷紀錄、patch、腳本，比照既有的 `patches/` 慣例存檔。
4. 完成後（或卡住需要討論時）：
   - 把檔案 `git mv` 到對應的新狀態資料夾（`issues/complete/`、`issues/blocked/`、`issues/on-hold/`）
   - 檔案內「狀態」欄位同步改成 `已完成 Complete` / `卡住待討論 Blocked` / `暫緩 On Hold`
   - 在「進度與發現」欄位寫清楚做了什麼、發現什麼、還有什麼要注意，並連結新增的檔案
   - **一定要交代這個做法對 CPU / RAM / 續航的影響**（判斷準則見上方「共同背景知識」）
   - 同步更新 README 上面總表裡這個項目的「狀態」欄位跟連結路徑
5. `git add` + `commit`（commit message 標明項目編號）+ `push`。
6. 如果 push 時發現別的視窗也改了同一個檔案（包括這份 README 的表格）導致衝突，正常解衝突即可，不要整份用自己的版本覆蓋過去。
7. 新增待補項目時：在 `issues/to-do/` 資料夾建立新檔案（比照既有檔案格式：狀態 / 認領視窗 / 目標 / 背景 / 進度與發現），編號接續目前最大的號碼往下加（不要留空號、也不要重複用已經刪除/搬移過的舊編號），並在上面總表新增一列。

**狀態選項**：`待處理 To-do` / `進行中 In Progress` / `已完成 Complete` / `卡住待討論 Blocked` / `暫緩 On Hold`

## 參考資料

- [shahmir-k/ASUS-ZenBook-Flip-S-UX370UAR](https://github.com/shahmir-k/ASUS-ZenBook-Flip-S-UX370UAR) — 同款硬體（UX370UAR）在 Linux Mint/Cinnamon 上的設定筆記。目前還沒實際處理過跟他一樣的問題，先放著當參考。桌面環境相關部分（Fn 鍵重對應等）不適用 GNOME，但硬體層級的內容未來可能用得到：
  - 電池充電上限 85%（透過 `asus-nb-wmi` 的 `charge_control_end_threshold`，理論上與桌面環境/發行版無關）
  - CPU undervolt（需搭配停用 microcode 更新以繞過 Plundervolt/CVE-2019-11157 緩解措施）
