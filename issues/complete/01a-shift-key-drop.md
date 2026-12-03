# 01a. Shift 單擊切換中英文偶爾失效（掉鍵）

**狀態**：已完成 Complete
**認領視窗**：（早期檔案，未記錄；檔案建立於 2026-07-12）
**備註 Note**：上游已在 ibus-chewing 2.2.0 修好（Codeberg PR #304，2026-07-20 合併）；2026-12-01 升級 Fedora 45 時隨官方套件裝上，不用再手動修

**⚠️ 2026-12-02 更新：上游已經修好。** 2026-12-01 升級 Fedora 45 時，官方套件 `ibus-chewing` 從 2.1.7 升到 2.2.0，這版的 Shift 門檻已經是 500ms（跟本檔案的 patch 一樣），之後跟著系統更新即可。下面的「修復方式」「重建步驟」只有退回舊版時才用得到。經過見「進度追蹤」最後幾段（2026-11-20 結束實測、2026-12-02 發現上游已修好）。若未來又重現掉鍵，新開 Claude session 直接讀這個檔案即可接續，不用重新診斷。

## 症狀

使用新酷音（ibus-chewing）輸入法，單擊 Shift 切換中英文模式，在特定條件下沒反應，需要連按兩次才會切換。

## 觸發條件

- 使用電池（非接電源）
- GNOME 電源模式為「平衡」或「省電」（非「效能」模式）
- 電量越低（觀察約 40% 以下）越容易發生
- 切到「效能」模式後，不論電量多少都不會發生

## 根本原因

`ibus-chewing` 原始碼 `src/ibus-chewing-preedit.c` 的 `self_handle_shift_left`/`self_handle_shift_right`
用 `g_get_monotonic_time()` 量測 Shift 按下到放開的時間差，**寫死 200ms 門檻**（註解誤寫成 100ms），
超過門檻就視為「Shift 是組合鍵的一部分」而忽略，不會觸發中英文切換。

在省電模式/低電量時，CPU 效能狀態較低（`min_perf_pct` 無下限、EPP 偏省電、閒置狀態較深），
導致系統排程延遲增加，使用者空間量到的按鍵時間差因此更容易超過這個 200ms 的寫死門檻。

已排除的可能原因：PS/2 `serio0`/`i8042` runtime power management——此硬體上該裝置的
`runtime_status` 為 `unsupported`，代表根本沒有 runtime suspend 發生，所以不是這個機制造成的。

## 修復方式

（2026-12-02 註：上游 2.2.0 用的是同一個做法，見「上游回報」。這段保留當紀錄，萬一要在舊版上重做時使用。）

把 200ms 門檻改成 500ms（並修正過期的註解）。Patch 檔案：[`patches/ibus-chewing-shift-500ms.patch`](../../patches/ibus-chewing-shift-500ms.patch)

```diff
diff --git a/src/ibus-chewing-preedit.c b/src/ibus-chewing-preedit.c
index 33fdf7a..28a75b6 100644
--- a/src/ibus-chewing-preedit.c
+++ b/src/ibus-chewing-preedit.c
@@ -381,9 +381,9 @@ EventResponse self_handle_shift_left(IBusChewingPreEdit *self, KSym kSym,
         return EVENT_RESPONSE_IGNORE;
     }
 
-    /* Ignore the Shift key if hold more than 100 ms */
+    /* Ignore the Shift key if hold more than 500 ms */
     gint64 currTs = g_get_monotonic_time();
-    if (currTs - self->keyLastTs > 200 * G_TIME_SPAN_MILLISECOND) {
+    if (currTs - self->keyLastTs > 500 * G_TIME_SPAN_MILLISECOND) {
         return EVENT_RESPONSE_IGNORE;
     }
 
@@ -415,9 +415,9 @@ EventResponse self_handle_shift_right(IBusChewingPreEdit *self, KSym kSym,
         return EVENT_RESPONSE_IGNORE;
     }
 
-    /* Ignore the Shift key if hold more than 100 ms */
+    /* Ignore the Shift key if hold more than 500 ms */
     gint64 currTs = g_get_monotonic_time();
-    if (currTs - self->keyLastTs > 200 * G_TIME_SPAN_MILLISECOND) {
+    if (currTs - self->keyLastTs > 500 * G_TIME_SPAN_MILLISECOND) {
         return EVENT_RESPONSE_IGNORE;
     }
```

### 重建步驟（重灌後如果要重做）

```bash
sudo dnf builddep -y ibus-chewing
git clone --branch v2.1.7 https://github.com/chewing/ibus-chewing.git
cd ibus-chewing
git apply /path/to/patches/ibus-chewing-shift-500ms.patch
meson setup --prefix=/usr build
ninja -C build

# 換掉正在跑的 binary（不能直接 cp,會 "Text file busy"）
sudo cp build/src/ibus-engine-chewing /usr/libexec/ibus-engine-chewing.new
sudo mv /usr/libexec/ibus-engine-chewing.new /usr/libexec/ibus-engine-chewing
ibus restart
```

**重要：`--prefix` 一定要設 `/usr`，不是 meson 預設的 `/usr/local`！**
之前用預設 prefix 編譯過，導致翻譯檔路徑抓錯，中英文模式切換的通知彈窗變成顯示英文而不是中文。

## 更新後會被覆蓋的風險

**2026-12-01 起不適用**：現在用的是官方套件 2.2.0，修復就在套件裡，`dnf update` 不會把問題帶回來。想確認目前裝的版本有沒有修復：

```bash
objdump -d /usr/libexec/ibus-engine-chewing | grep -E '0x7a120|0x30d40'
```

出現 `0x7a120`（=500ms）是有修復的版本，出現 `0x30d40`（=200ms）是舊版。

以下是當初用自己編譯的 binary 時的說明，保留當紀錄：

**這是直接置換 `/usr/libexec/ibus-engine-chewing`，不是透過套件管理系統安裝的。**
只要 `dnf update` 更新到新版 `ibus-chewing` 套件，這個 binary 就會被官方版本蓋掉，問題可能會回來。
如果掉鍵問題重新出現，先檢查是不是最近更新過 `ibus-chewing`：

```bash
rpm -q ibus-chewing
dnf history list | grep -i chewing
```

如果是，重跑上面的「重建步驟」即可。長期來看，等上游合併這個修復後就不需要再手動處理。

## 上游回報

- GitHub issue（唯讀鏡像，已由作者確認不會處理）：https://github.com/chewing/ibus-chewing/issues/290
  - 作者 kanru 回覆：「本 repo 是唯讀模式，請至 https://codeberg.org/chewing/ibus-chewing/issues 開 issue」
- **實際追蹤處（Codeberg，主要開發現場）**：https://codeberg.org/chewing/ibus-chewing/issues/302
  - 內容與 GitHub 那則相同（中英雙語 + 診斷過程 + patch diff）
  - **狀態：已修好並關閉。** 2026-07-20 kanru 用 PR #304（https://codeberg.org/chewing/ibus-chewing/pulls/304，標題「chewing: increase the Shift tap timeout to 500 ms」）把門檻改成 500ms，同一天合併、關閉 #302，並發布 2.2.0。kanru 7/10 提過的「比照 Windows 版做成可調整設定」沒有做：2.2.0 的設定項目裡沒有這個選項，門檻直接寫死 500ms。
  - 這台機器到 2026-11-20 裝的都還是 Fedora 44 的 2.1.7（平常有在更新，但 `ibus-chewing` 從 4 月後就沒再更新過），要到 2026-12-01 升級 Fedora 45 才拿到 2.2.0。這件事 2026-12-02 複查時才發現，之前沒再回去看 issue。
- 附註：chewing/ibus-chewing 主要開發已轉移到 Codeberg，GitHub 上只留唯讀鏡像方便搜尋，之後回報進度以 Codeberg 為準

### 進度追蹤

- 2026-07-10：維護者 kanru 回覆，沒有直接接受 500ms patch，傾向比照 Windows 版做成可調整設定；質疑「整整 200ms 都執行不到」是否合理，要求提供診斷資訊（背景 CPU 負載、kernel HZ）。
- 2026-07-13：已回覆 kanru：
  - `CONFIG_HZ=1000`（推翻低 HZ 假設）
  - 測試當下背景負載輕量（8 個大多靜態分頁 + 1 個播放音樂的分頁，無其他吃重程式）
  - 提出新假設：CPU C-state（深度閒置）造成 Shift 按下到放開之間的量測時間差被灌水，跟已排除的 PS/2 runtime PM 是不同機制
  - 待電量較低、容易重現問題時，計畫加 debug log 實測真實時間差，並搭配 `turbostat`/C-state 使用量數據佐證，測完後回覆 kanru
- **2026-07-21：正式開始實測階段**，把本機暫時換回原始 200ms bug 版本並加上 debug log（patch 見 [`patches/ibus-chewing-shift-debug-log.patch`](../../patches/ibus-chewing-shift-debug-log.patch)），蒐集真實掉鍵樣本。以下依實際發生順序記錄每個階段：
  1. **重新部署 debug 版**：從乾淨的 v2.1.7 原始碼出發（**沒有**套用 500ms patch，門檻維持原本的 200ms），在 `self_handle_shift_left`/`self_handle_shift_right` 裡加上 `shift_debug_log()`，把每次判斷結果（時間差、是否被判定為掉鍵）寫進 `/tmp/shift-debug.log`。用 `meson setup --prefix=/usr build --reconfigure && ninja -C build` 編譯，換掉正在跑的 `/usr/libexec/ibus-engine-chewing`（先 cp 成 `.new` 再 mv，避免 "Text file busy"），`ibus restart` 生效。確認 `/tmp` 是 tmpfs（存在記憶體裡），純文字 log 不會累積到造成系統異常。
  2. **檢查現有 log，沒抓到明顯掉鍵**：檢視最近一小時、以及全部歷史 log，`interval-check` 分支（真正代表掉鍵的判斷）在約 60 筆紀錄中只有 2 筆超過 200ms 門檻（219.9ms、833.1ms）。使用者實際打字期間也沒感受到掉鍵，跟當初回報的 ~90% 失敗率明顯對不上，開始往下追這個落差。
  3. **排查「是不是系統更新剛好把它治好了」**：檢查 kernel/GNOME Shell/mutter/ibus 版本與更新時間軸，沒找到能直接解釋行為改變的更新紀錄；同時釐清 kanru 在 2026-07-10 的回覆只是「要求提供診斷資訊」，並未實際處理或合併任何修復，排除「上游已默默修好」的可能。
  4. **追查第二道判斷分支（`keyLast` 檢查）並修正誤判**：發現 `self_handle_shift_left/right` 除了時間差判斷外，還有一個「上一個處理的按鍵是不是 Shift」的檢查。一開始誤把這個分支也標成「DROPPED(掉鍵)」寫進 log，但這條分支其實是在過濾「Shift 是組合鍵一部分」的正常情境（大寫字母、Shift+Tab、Shift+方向鍵選取），不是使用者想切換中英文的場合。加上 log 後這個分支頻繁觸發，但使用者完全沒感覺到對應的掉鍵，兩相印證後確認這是誤判，**真正代表 bug 的只有 `interval-check` 分支**，log 裡已把兩者分開標註。
  5. **驗證目前系統上的 binary 確實是原始 200ms 版本**：用 `objdump -d` 反組譯 `/usr/libexec/ibus-engine-chewing`，在 `self_handle_shift_left/right` 裡找到比較用的常數是 `0x30d40`（=200000 µs=200ms），確認不是不小心裝成 500ms 修復版；再用 `nm -D`/`strings` 確認 `shift_debug_log`、`is_shift_toggle` 等自訂符號都在，確認這是本機客製編譯版，沒被套件更新蓋掉。
  6. **驗證 Fedora 官方套件本身沒動過原始碼**：`dnf download --source ibus-chewing` 抓到 `ibus-chewing-2.1.7-2.fc44.src.rpm`，解開後檢查 `.spec` 檔的 `%prep`/`%build`，確認沒有任何 `Patch:` 或 `sed` 之類的下游修改；把裡面附的原始碼 tarball 跟 GitHub 上 `v2.1.7` tag 的原始碼整包 `diff -r`，結果**完全一致**，排除「Fedora 包裝的版本其實跟上游不一樣」這個可能性。
  7. **比對使用者描述的重現情境跟程式碼邏輯，發現落差**：使用者具體描述原本的重現方式是「按下放開一個文字鍵、過 3 秒、再按下放開一個 Shift 鍵」，這樣就無法切換。追蹤 `ibus_chewing_pre_edit_process_key` 裡 `keyLast`/`keyLastTs` 的更新時機，發現時間差計算的起點是「Shift 自己被按下的那一刻」，跟前一個文字鍵按下的時間點無關——照程式碼邏輯，這個情境理論上不該觸發 200ms 門檻失敗。**這跟使用者記憶中原本 ~90% 失敗率的重現方式對不上，目前尚未解開，是還沒解決的疑點**。
  8. **低電量「打字變順但功耗沒降」的新觀察與初步驗證**：使用者回報電量 16%、省電模式下打字手感比以前同條件下順，但 batt-watt 擴充功能顯示的瓦數沒有明顯下降，因此推測「kernel 在低電量時可能沒有像以前一樣做降頻」。用 `sudo turbostat --interval 1 --num_iterations 10` 實測：`Bzy_MHz` 穩定在 800-890MHz、`PkgWatt` 約 1.3-1.7W，都符合省電模式該有的行為，**排除了「CPU 沒有降頻」這個字面上的假設**。改提出修正版假設：可能是某次 kernel 更新調整了 cpuidle `menu` governor 對「要不要進入最深的 C9/C10 閒置狀態」的判斷（硬體限制 C10 喚醒延遲超過 1ms），在不太影響整體耗電的前提下減少了深度閒置造成的按鍵延遲——**這個假設目前還沒有實測資料驗證**（需要在真正掉鍵當下比對 C-state 分佈），先記錄下來，尚未結案。
  9. **確認即將進行的系統更新不會動到目前的 debug binary**：透過 `pkcon get-updates` 檢查 GNOME Software 已下載、待重開機套用的更新清單，確認裡面**沒有** `ibus-chewing`、`gnome-shell`、`mutter`，所以重開機不會覆蓋掉目前手動置換的 debug binary。清單裡有 kernel 從 `7.1.3-201.fc44` 跳到 `7.1.4-200.fc44`（其餘為 bluez、openssh、openssl 等系統套件），對正在追的 C-state 假設是一個新變數，重開機後如果體感又有變化要留意可能是這個原因。
- **2026-11-20：結束實測階段，結論與處置**：距離 2026-07-21 部署 debug 版已過 4 個月，複查結果：
  - binary 時間戳仍是 `2026-07-21 03:15:25`，確認 4 個月來沒被任何更新覆蓋，程式碼邏輯（200ms 門檻）完全沒變。
  - `/tmp/shift-debug.log` 因 tmpfs + 系統重開機/定期清理，只保留當天（2026-11-20）的 204 筆紀錄；其中代表真實掉鍵的 `interval-check` 分支 **DROPPED 次數為 0**。
  - 使用者主觀回報：這幾個月日常使用（含低電量/省電模式）下**完全沒再感受到掉鍵**，跟 2026-07-21 之前「單按幾乎必掉」的體感截然不同。
  - 同期系統更新（`rpm -q --last`）：kernel 由 7.1.x 系列累積更新到 `7.3.3-200.fc44`、`gnome-shell` 更新到 `50.6-1.fc44`（10/23）、`mutter` 更新到 `50.6-2.fc44`（10/29）；`ibus-chewing` 套件本身完全沒更新。
  - **結論**：程式碼沒變但掉鍵消失，時間點跟 kernel/GNOME Shell/mutter 多次更新重疊，支持 7/13 提出的「kernel C-state/排程延遲」假設——很可能是上游系統更新間接改善了按鍵時間量測的延遲，而非 ibus-chewing 本身被修復。
  - **處置**：因為已經 4 個月沒重現，選擇讓系統恢復乾淨狀態，執行 `dnf reinstall ibus-chewing` 換回官方原版（200ms 門檻），不再維護客製 patch。若未來又出現掉鍵，`patches/` 底下的 500ms patch 跟 debug-log patch 都還在，照本檔案「重建步驟」重新操作即可。
- **2026-11-20 當時的狀態：此項目的實測與診斷告一段落**，暫無待執行事項。若未來重現掉鍵，流程是：先確認是否跟本次一樣（接電源/電量/電源模式相關），再視情況套用 `patches/ibus-chewing-shift-500ms.patch`（治標）或重新套用 `patches/ibus-chewing-shift-debug-log.patch` 蒐集新樣本，蒐集足夠證據後再決定是否回覆/catch up kanru（Codeberg #302，目前仍停在 2026-07-13 那則回覆，尚未更新最新發現）。
- **2026-12-02～03：Fedora 45 升級後複查，發現上游早就修好**：
  - 2026-12-01 升級 Fedora 45 時，`ibus-chewing` 從 `2.1.7-2.fc44` 升到 `2.2.0-1.fc45`（12/01 22:14 安裝）。套件的 changelog 寫 2026-07-20「Update to 2.2.0」。
  - `objdump -d` 反組譯：`self_handle_shift_left`/`self_handle_shift_right` 的比較常數從 `0x30d40`（200ms）變成 `0x7a120`（500ms）；沒有任何自訂 debug 符號。
  - 查 Codeberg：kanru 2026-07-20 用 PR #304 改成 500ms、關閉 #302（細節見上方「上游回報」）。這比 7/21 開始實測還早一天，但當時沒發現。
  - 2.2.0 的中英切換鍵預設值是 Caps Lock，這台的設定（`gsettings` 的 `chi-eng-mode-toggle`）仍是 `shift`，沒有被升級改掉。
  - 使用者實測（2026-12-03，用電池、平衡模式）：單按 Shift 都能切換中英文。
  - **這不能解釋 7～11 月為什麼沒再掉鍵**：那段期間機器上一直是 200ms 的版本（7/21～11/20 是自己編譯的 debug 版，11/20～12/01 是 Fedora 44 官方 2.1.7），上游的修復到 12/01 才裝上。11/20 那段「系統更新間接改善延遲」的推測仍未證實。不過現在門檻是 500ms，就算延遲又變大也不容易超過，這個問題已經沒有實際影響。
- **狀態：已結案。** 上游已修好，本機用官方套件。若未來又掉鍵：先用「更新後會被覆蓋的風險」那段的 `objdump` 指令確認門檻是不是 500ms。如果是 500ms 還會掉，代表延遲超過 500ms，再用 `patches/ibus-chewing-shift-debug-log.patch` 蒐集樣本（這個 patch 是對 2.1.7 寫的，套到新版可能要手動調整），並到 Codeberg 開新 issue。
