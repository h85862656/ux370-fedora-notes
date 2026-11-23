# 04. 1TB SSD 磁碟空間調整（雙系統）

**狀態**：進行中 In Progress
**認領視窗**：2026-10-15 / SSD 磁碟空間調整

**⚠️ 這項具有破壞性、資料遺失風險高，所有子項開始前必須先完成 04a 的備份要求，任何一個視窗處理這項都要再次跟使用者確認已經備份完成，才能繼續往下做。**

子項需要**依序**處理（b→c→d→e→f 有先後依賴關係），**不建議拆給多個視窗同時做**，避免互相干擾同一顆硬碟的分割表——建議整個項目 04 從頭到尾由同一個視窗認領處理完。

**起因（2026-10-15）**：Fedora 根目錄只剩 818 MB，持續跳出空間不足警告，使用者要求直接進行分割調整（明確表示不做暫時性的清理騰空間）。

## 現況調查（2026-10-15）

### 磁碟配置

硬碟：KINGSTON SA2000M81000G，931.5 GB（1953525168 磁區），GPT。

| 分割區 | 起始磁區 | 大小 | 檔案系統 | 用途 | 實際使用 |
| --- | --- | --- | --- | --- | --- |
| p1 | 34 | 128 MB | （無） | 微軟保留區 MSR | — |
| p2 | 264192 | 260 MB | vfat | EFI `/boot/efi` | 69 MB（27%） |
| p3 | 796672 | 299 GB | ntfs | Windows `OS` | **148 GB（50%）** |
| p4 | 627408896 | 1.4 GB | ntfs | Windows 修復 | — |
| p5 | 630151168 | 601 GB | ntfs | 資料槽 | **3.1 GB（0.5%）** |
| p6 | 1888860160 | 823 MB | ntfs | `RECOVERY` | — |
| p7 | 1890545664 | 2 GB | ext4 | Fedora `/boot` | 526 MB（29%） |
| p8 | 1894739968 | **29 GB** | btrfs | Fedora `/` + `/home` | **27 GB（98%）** |

全碟實際使用量合計約 **175 GB**。

Fedora 的 `/` 和 `/home` 共用同一個 btrfs 分割區（subvol `root` 與 `home`），所以系統與個人檔案互相搶空間。

### 關鍵結論 1：p8 在硬碟最尾端，後面沒有任何空間

p8 結尾在磁區 1953523712，硬碟總共 1953525168 磁區，中間只差 1456 個磁區（約 728 KB），那是 GPT 備份標頭的位置。

**所以「直接往後擴大 Fedora」這條路不存在**，空間一定要從左邊的 p5 挪過來。但 p5 與 p8 之間卡著 p6（RECOVERY）和 p7（`/boot`），這兩個必須先往左搬，而 `/boot` 與 `/` 在系統運行中是掛載狀態，**無法在運行中的系統上搬動 → 需要 Live USB**。

### 關鍵結論 2：資料槽幾乎是空的，不需要縮小 NTFS

p5 有 601 GB，實際只用 3.1 GB（0.5%）。使用者確認**內容可以全部清空**。

因此原本 04b 規劃的「縮小 NTFS」改成**刪除後重新建立**。這是本項目最大的風險降低——原地縮小一個裝著資料的 644 GB NTFS 是整個工程最危險的操作，而刪除＋新建一個空的 NTFS 幾乎沒有風險，`ntfsresize` 完全不需要執行。

⚠️ **清空前的陷阱**：p5 裡面有 `OneDrive`（1.3 GB）和 `SynologyDrive`（299 MB），這兩個是**雲端同步資料夾**。直接刪除會把刪除動作同步到雲端，連雲端副本一起刪掉。**必須先在 Windows 的用戶端解除連結／停止同步，確認用戶端不再管理該資料夾之後，才能刪本機檔案。**

### 關鍵結論 3：Windows 系統槽的 NTFS 不一致

`ntfsresize --info --no-action /dev/nvme0n1p3` 回報：

```
Cluster accounting failed at 18304877 (0x1174f6d): missing cluster in $Bitmap
...
Filesystem check failed! Totally 71 cluster accounting mismatches.
ERROR: NTFS is inconsistent. Run chkdsk /f on Windows then reboot it TWICE!
```

**2026-10-16 更新：已修復。** 使用者在 Windows 執行 `chkdsk C: /f` 並重開機後，複查確認 71 處錯誤全部消失，`ntfsresize --info` 現已可乾淨讀取 p3，實際使用 149 GB（46.5%）。

本項目的方案**不會動到 p3**，所以這不是硬性阻擋，但它顯示這顆硬碟上的 NTFS 曾經沒有乾淨卸載過（當時推測是 Windows 快速啟動／休眠造成；**後來查證排除了快速啟動**，見下方「71 筆錯誤的成因追查」）。動分割表之前應先在 Windows 執行 `chkdsk C: /f` 並**重開機兩次**（第一次只是排程檢查，第二次才真正完成）。

### 其他環境事實

- **沒有 BitLocker**：`lsblk` 把 p3、p5 認成單純的 `ntfs`（若有加密會顯示 `BitLocker`）。省掉「動分割表後需要恢復金鑰」這個常見大坑。
- **只有 p1 沒有 1 MiB 對齊**：p1 起始於磁區 34（GPT 標頭後第一個可用位置），現代工具都從磁區 2048 起算；p2～p8 全部對齊。這台曾經用 Acronis 的 `.tib` 整碟轉移到另一顆 SSD，這個混合樣貌可能是當時留下的。屬於 04d 的範圍，不急、也不影響效能（MSR 區內沒有檔案系統）。
- **RAM 15 GB**：04f 休眠需要約 16 GB 的 swap，規劃 Fedora 容量時要算進去。目前只有 zram 8 GB，**沒有實體 swap**，所以現在不能休眠。（2026-10-22 改為另切獨立的 24 GiB swap 分割區，不佔 Fedora 容量，見 04f。）
- p4 與 p5 之間有一塊 2.1 MB 的可用空間，無影響。

## 硬碟健康檢查（2026-10-16）

### SSD SMART

KINGSTON SA2000M81000G，韌體 S5Z42109。

| 項目 | 數值 | 判讀 |
| --- | --- | --- |
| 整體健康 | PASSED | ✅ |
| 壽命消耗 `Percentage Used` | **2%** | ✅ 幾乎全新（累計寫入 21.7 TB） |
| 備用區塊 `Available Spare` | 100% | ✅ |
| **`Media and Data Integrity Errors`** | **0** | ✅ **關鍵：硬體從未回傳損壞資料** |
| `Error Information Log Entries` | 0 | ✅ |
| 溫度 | 28°C | ✅ |
| 通電時數 | 5,614 小時 | — |
| 開關機次數 | 1,297 | — |
| **`Unsafe Shutdowns`** | **174** | ⚠️ 佔 13.4%，見下方「71 筆錯誤的成因追查」 |

`Media and Data Integrity Errors` 為 0 是本次最重要的判讀依據：它證明那 71 筆 NTFS 錯誤是**檔案系統層的帳目問題**，不是硬碟壞軌或控制器故障。硬體可以放心進行分割調整，要寫入的數十 GB 對剩餘 98% 的壽命毫無壓力。

### 八個分割區逐一檢查

全部為唯讀檢測：NTFS 用 `ntfsresize --info --no-action`，ext4 用 `dumpe2fs -h`，btrfs 跑唯讀 scrub（`btrfs scrub start -B -r`），EFI 用 `fsck.vfat -n`。

| 分割區 | 檔案系統 | 使用量 | 結果 |
| --- | --- | --- | --- |
| p1 微軟保留區 128 MB | 無（正常） | — | ✅ |
| p2 EFI 260 MB | vfat | 248 檔案 | ✅ 無錯誤 |
| p3 Windows 299 GB | ntfs | 152,678 MB（47.6%） | ✅ 一致 |
| p4 Windows 修復 1.4 GB | ntfs | 1,309 MB（93.3%） | ✅ 一致 |
| p5 資料槽 601 GB | ntfs | 1,603 MB（0.2%） | ✅ 一致 |
| p6 RECOVERY 823 MB | ntfs | 500 MB（57.9%） | ✅ 一致 |
| p7 `/boot` 2 GB | ext4 | — | ✅ `state: clean` |
| p8 Fedora 29 GB | btrfs | 27 GB | ✅ **scrub 無錯誤** |

**p8 的 scrub 是份量最重的結果**：逐一驗證了 27.23 GiB 每個區塊的校驗碼，回報 `no errors found`，且 `btrfs device stats` 的 IO 錯誤、損毀、世代錯誤計數全部為 0。

兩個檢查過程中的注意事項，記下來避免之後誤判：

- **掛載中的 vfat 一定會顯示 dirty bit**。第一次檢查 p2 時出現 `Dirty bit is set. Fs was not properly unmounted` 是誤判，因為當時 `/boot/efi` 還掛著。卸載後重新檢查為完全乾淨。
- **p3 的使用量會在開過 Windows 後自然增加**。同一天內兩次檢查相差 3.4 GB（149,248 → 152,678 MB），原因是中間開進 Windows 查快速啟動，系統寫入了記錄檔、更新與分頁檔。屬正常現象。

**結論：整顆硬碟健康，沒有任何阻擋動工的因素。**

## 施工方案（2026-10-15 決定）

| | **方案 A：搬動分割區（採用）** | 方案 B：btrfs 多裝置 |
| --- | --- | --- |
| 做法 | 刪 p5 → p6、p7 往左搬 → p8 擴大到 100 GB → 剩餘空間重建資料槽 | 刪 p5 → 在空出的位置建新分割區 → `btrfs device add` 併入 Fedora |
| 搬動資料量 | 約 3 GB（p6+p7），很快 | 0 |
| 需要 Live USB | 要 | 不用，線上即可 |
| 最終版面 | 乾淨，Fedora 是一塊連續的 100 GB | Fedora 空間分散在兩塊不相鄰的分割區 |
| **休眠（04f）** | 可以 | **不行** |

**選擇方案 A。** 決定性理由是 **btrfs 在多裝置模式下不支援 swapfile**，方案 B 會直接讓 04f 休眠做不成（除非另切獨立 swap 分割區，但那又繞回要動分割表）；而且空間分散兩塊會讓未來接手的人困惑。多一支 Live USB 換乾淨版面與可用的休眠，划算。

**2026-11-11 更正：上面的「決定性理由」後來不成立。** 2026-10-22 改用獨立的 swap 分割區（見 04f），沒有用 btrfs swapfile。方案 B 本來也要刪掉 p5 重建，順便切一塊 swap 分割區一樣做得到，所以兩個方案其實都能休眠。方案 A 仍然是合理的選擇，理由改為版面乾淨：Fedora 是一塊連續的分割區，未來接手的人一看就懂，也不用處理 btrfs 多裝置的額外複雜度。

容量規劃（2026-10-15 初步，已被下方 2026-10-22 定案取代）：p5 釋出 601 GB → Fedora 取約 70 GB（29 → 100 GB）→ 資料槽重建約 500 GB。

### 2026-10-22 更正：要搬的資料不只 3 GB

上表「搬動資料量約 3 GB」是錯的。p8（Fedora）在硬碟最尾端，只能**往前**長大；分割區往前長，起點就要往前移，GParted 必須把整個 p8 的內容搬到新位置。實際要搬的是 p4 約 1.3 GB（Windows 修復環境往後移，見 04d）＋ p7 約 2 GB ＋ p8 約 28 GB（舊 p6 後來決定刪除，不必搬）。

影響：這一步要 5～15 分鐘；搬到一半斷電會讓 Fedora 損壞，全程必須插充電器。方案 A 本身不變——任何讓 Fedora 變大的做法都避不開這一步（方案 B 雖然不用搬，但有空間分散兩塊的問題；這裡原本寫「休眠做不成」，見上方 2026-11-11 更正）。

### 最終配置（2026-10-22 定案）

使用者指定：Windows 在 Windows 磁碟管理顯示 **300.1 GB**、Fedora 在 Fedora「磁碟」程式顯示 **200.1 GB**，空間全部從舊資料槽拿，舊資料槽刪除重建。再加上 04d、04f 的決定：刪除舊 RECOVERY、修復環境加大到 2 GiB、新增 24 GiB swap。

單位注意：Windows 與 GParted 用 1 GB = 1024 MB，Fedora「磁碟」程式用 1 GB = 1000 MB。同一個 Fedora 分割區，調整前 Fedora 顯示 30 GB、Windows 顯示 28.03 GB。

| 分割區 | 內容 | 調整前（GParted） | 調整後（GParted） | Windows 顯示 | Fedora「磁碟」顯示 | 做法 |
| --- | --- | --- | --- | --- | --- | --- |
| p1 | 微軟保留區 | 128 MiB | 128 MiB | | | 不動 |
| p2 | EFI | 260 MiB | 260 MiB | | | 不動 |
| p3 | Windows | 298.79 GiB | **300.10 GiB** | **300.1 GB** | 322.2 GB | 往後長大 |
| p4 | Windows 修復環境 | 1.31 GiB | **2.00 GiB** | 2.0 GB | 2.1 GB | 往後移並加大 |
| p5 | 資料槽 | 600.20 GiB | **416.67 GiB** | 416.67 GB | 447.4 GB | 刪除重建，標籤 `Data` |
| p6 | 舊 RECOVERY → **swap** | 822.80 MiB | **24.00 GiB** | 不顯示 | 25.8 GB | 刪除舊的，新建 swap |
| p7 | `/boot` | 2.00 GiB | 2.00 GiB | 不顯示 | 2.1 GB | 往前移 |
| p8 | Fedora | 28.03 GiB | **186.36 GiB** | 不顯示 | **200.1 GB** | 往前長大 |

精確的起點與大小（MiB）見操作手冊附錄。所有新起點都是整數 MiB（1 MiB 對齊，也就是 SSD 的 4K 對齊）；只有 p1 例外，見 04d。

### 動工操作手冊

逐步操作手冊，含每個對話框要填的數字、出錯時的處理、動工後的檢查：

- repo：[`patches/04-gparted-manual/`](../../patches/04-gparted-manual/)，PDF 與 HTML 原始檔（原始檔放進 repo，是因為 `/tmp` 暫存區重開機就會被清掉，2026-10-22 已發生過一次）
- 460 GB 外接硬碟根目錄：`GParted分割調整操作手冊_v4.pdf`（`_v2`、`_v3` 為舊版）

v4 共 18 頁、6 個階段：Windows 準備（`reagentc /disable`）→ 開機進 GParted Live → 確認畫面 → 8 個分割操作，每做一個就套用一次 → 回 Fedora 由 Claude 檢查 → 回 Windows（`reagentc /enable`）。出錯處理分兩段：步驟 1～4 出錯可以關機回 Fedora；步驟 5～8 已動到 Fedora 的分割區，出錯時不要關機，改用手機或另一台電腦找 Claude。

### 動工完成（2026-10-23）

使用者照手冊 v4 用 GParted Live 完成全部 8 個分割操作。**GParted 的操作流程和每一步的數字都跟手冊一致**，過程沒有出錯。

回到 Fedora 後的檢查結果（全部唯讀查詢）：

| 檢查項目 | 結果 |
| --- | --- |
| 分割區起點與大小 | ✅ 跟手冊附錄完全一致，沒有任何 1 MiB 的誤差 |
| 4K 對齊 | ✅ p2～p8 全部 1 MiB 對齊（p1 本來就沒對齊，不影響） |
| Fedora 空間 | ✅ `df`：容量 187G、已用 28G、**可用 157G**（動工前只剩約 0.6G）；btrfs 已長大填滿分割區 |
| `/`、`/boot`、`/boot/efi` 掛載 | ✅ 正常；`9d957795-…`、`ec07cacc-…`、`7BAA-6405` 三個 UUID 都找得到 |
| p4 修復環境的 GPT 屬性 | ✅ `0x8000000000000001`（`RequiredPartition` 與 `GUID:63`）保留下來 |
| 新資料槽 | ✅ ntfs、標籤 `Data`、416.7G |
| swap | ✅ 已啟用，但**跟手冊寫的不同**，見 04f |
| 這次開機的磁碟錯誤 | ✅ `journalctl -b -p err` 沒有 nvme、btrfs、ext4、ntfs、掛載相關的錯誤 |

**動工後的分割表快照**：[`patches/04-disk-layout-after-2026-10-23/`](../../patches/04-disk-layout-after-2026-10-23/)（動工前那份記錄的是舊配置，之後要還原新配置得用這份）。

**手冊 v4 的一處錯誤**：步驟 8 寫「建好後 Fedora 不會馬上使用，之後設定休眠時才會用到」，實際上開機後就自動啟用了（原因見 04f）。手冊**刻意不改**，維持「當時實際照著做的版本」，更正記錄在這裡。

**Windows 端也驗證通過（2026-10-23）**：從 GRUB 選單正常進入 Windows，磁碟管理所有分割區都是「良好」，`reagentc /enable` 成功、修復環境回到 p4。詳見 04e。

**分割調整（04b～04e）全部完成。** 04 剩下 04f（休眠設定）與 04g（討論是否加裝其他系統）。

## 04a. 施工前備份提醒

**目標**：任何實際變動磁碟分割前，都要先明確提醒使用者做好 `.tib`（Acronis/Macrium 這類磁碟映像備份）備份，並在使用者確認「已備份」之前，不執行任何有破壞性的分割區操作指令。

**進度與發現（2026-10-15）**：

**備份工具決定：Acronis 整碟備份。** 關鍵理由是**這台機器上已經實證過完整的「備份 → 全碟還原」循環**——使用者曾用 Acronis 產生 `.tib`，並用該檔把整顆 SSD 轉移到另一顆 SSD 且成功開機。這是最強的驗證：不只是產生過映像，而是真的還原成功過。

（評估過 Clonezilla：它對 btrfs 是檔案系統感知、只複製已用區塊，映像會比 Acronis 小；但 Acronis 在這台的還原已經被實證，不值得為了映像大小換一個未驗證的工具。詳細比較見下方「附錄：備份工具比較」。）

**備份層次（三層，缺一不可）**：

| 層 | 內容 | 擋住的失效模式 |
| --- | --- | --- |
| 1 | 分割表快照（`sgdisk --backup`、`sfdisk --dump`、`efibootmgr -v`），存進本 repo | 分割表被改錯 → 幾秒還原，不必還原整碟 |
| 2 | Acronis 整碟映像 → 外接硬碟 | 資料被覆蓋、分割區搬壞 |
| 3 | Fedora `/home` 純檔案複製（4.7 GB）→ **實際改做「系統重建資料包」1.4 GB**，見下方「備份完成紀錄」 | 映像檔本身損毀或還原失敗 |

**容量評估**：460 GB 外接硬碟，全碟實際使用約 175 GB，Acronis 對 NTFS 只備已用區塊且會壓縮（btrfs 不認識，會逐磁區複製那 30 GB）。映像檔預估 **120～160 GB，460 GB 綽綽有餘**，不需要取捨。

**備份流程**：

1. 先清空資料槽（**務必先解除 OneDrive / Synology Drive 同步**）→ 映像更小更快
2. 開 Windows → Acronis → **整個磁碟備份**（不是只備 C:）→ 存到外接硬碟
3. 備份後**執行 Acronis 的「驗證備份」**，這步不可省
4. 回 Fedora 做第 1 層分割表快照與第 3 層 `/home` 複製（第 3 層後來改成系統重建資料包，見下方「備份完成紀錄」）

**施工前 Windows 端前置作業（必須由使用者操作，Fedora 端無法代勞）**：

- **只關閉「快速啟動」，保留休眠與睡眠**（控制台 → 電源選項 → 選擇電源按鈕的功能 → 變更目前無法使用的設定 → 取消勾選「開啟快速啟動」）
  - ⚠️ **不要執行 `powercfg /h off`**（本檔案 2026-10-16 以前的版本這樣寫，是錯的）。使用者有在使用 Windows 的休眠與睡眠，而該指令會把休眠一併關掉。
- 執行 `chkdsk C: /f`，**重開機兩次**（第一次只是排程檢查，第二次才真正完成）

### 為什麼只需要關快速啟動

三件常被混為一談的事要分開看：

| | 是什麼 | 風險 |
| --- | --- | --- |
| 睡眠 Sleep | 記憶體保持通電，磁碟狀態不變 | 無。而且無法從睡眠直接開 Fedora，一定要先喚醒 |
| 休眠 Hibernate | 寫入 `hiberfil.sys` 後斷電 | 有，但可控——是使用者主動選的，自己知道 |
| 快速啟動 Fast Startup | **偽裝成關機的休眠** | 危險——按下「關機」以為關了，其實處於休眠狀態 |

危險只來自第三個，因為它製造了「我以為硬碟已經乾淨卸載」這個錯覺。

**要記住的規則：Windows 休眠之後，不要直接開 Fedora 去掛載那顆 NTFS。** 要先喚醒 Windows、正常關機，再開 Fedora。睡眠不必擔心，因為本來就無法跳過喚醒直接開另一個系統。

### 髒旗標為什麼會造成檔案系統損壞（機制）

NTFS 用兩本帳記錄空間配置，兩本必須對得起來：`$Bitmap` 是一張位元表，每個位元代表一個叢集（4 KB），1 = 已占用；`$MFT` 是每個檔案的記錄，寫明自己佔了哪些叢集。正常情況下，MFT 裡所有檔案聲稱佔用的叢集，在 `$Bitmap` 裡都應該是 1。

Windows 為了效能，把 NTFS 的中介資料大量快取在記憶體裡、不即時寫回磁碟。快速啟動的「關機」是把核心狀態（**包含那些還沒寫回磁碟的快取**）存進 `hiberfil.sys`，因此**磁碟上的 `$Bitmap` 與 `$MFT` 是過期的**。接下來：

1. 開 Fedora 掛載該 NTFS → 讀到的是那份過期帳本
2. 在 Fedora 寫入檔案 → 依過期的 `$Bitmap` 找空位、配置叢集、更新磁碟上的帳本
3. 開回 Windows → 從 `hiberfil.sys` 還原記憶體裡那份舊帳本，蓋掉磁碟上的版本
4. Windows 完全不知道 Fedora 動過什麼

結果兩本帳對不起來：Fedora 配置出去的叢集在 Windows 眼中是空的，可能再配給別的檔案（兩個檔案共用同一塊空間、互相覆蓋）；或者某個檔案的 MFT 聲稱佔用某叢集，但 `$Bitmap` 說那格是空的——也就是本項目實際觀測到的 `missing cluster in $Bitmap`。

⚠️ **上述機制後來被證實不是本機 71 筆錯誤的成因**，保留這段說明是因為機制本身正確、而且「Windows 休眠後不要開 Fedora 掛載 NTFS」這條規則仍然成立。成因的最新結論見下方「71 筆錯誤的成因追查」。

### 71 筆錯誤的成因追查（2026-10-16）

**快速啟動已排除。** 在 Windows 端查證：登錄檔 `HiberbootEnabled = 0`，`powercfg /a` 回報「快速啟動：已在目前的系統原則中停用此動作」——這台機器的快速啟動本來就是關的，而且休眠功能保留可用，正好就是本項目建議的配置，使用者不需要做任何更動。

因此原先「71 筆錯誤八成源自快速啟動」的推論**不成立**。重新評估：

| 可能成因 | 評估 |
| --- | --- |
| 快速啟動 | ❌ **排除**——查證為一直關閉 |
| 硬體／SSD 故障 | ❌ **排除**——SMART 的 `Media and Data Integrity Errors` 為 0，SSD 從未回傳損壞資料 |
| 不乾淨斷電 | ⬆️ **主要嫌疑**——SMART 顯示 `Unsafe Shutdowns: 174`，佔 1297 次開關機的 13.4% |
| 從 Fedora 寫入 NTFS | ⬆️ 可能。Fedora 44 預設使用核心的 `ntfs3` 驅動，其寫入實作歷來有過帳目相關的 bug |
| Windows 主動休眠後被 Fedora 掛載 | 可能——與快速啟動同一個機制，只是由使用者主動觸發 |
| 當年的 Acronis 整碟轉移 | 可能，但時間久遠，無法查證 |

⚠️ **NVMe 對「不安全關機」的認定很寬鬆**：只要控制器沒收到正常的關機通知就計入，當機、強制斷電、甚至某些驅動在重開機或休眠時的行為都可能被記成一次。**174 不等於真的硬關機 174 次**，只能說明方向落在「關機／斷電流程沒走完」這一類，而不是硬體故障。

**實務結論（重點已移位）**：危險不在關機設定，而在**從 Fedora 寫入 NTFS**。建議重建後的資料槽在 Fedora 端盡量只讀不寫；確實需要寫入時，使用 `ntfs-3g`（使用者空間驅動，行為較保守）而非核心的 `ntfs3`。

### 進度（2026-10-16 實測驗證）

| 項目 | 狀態 |
| --- | --- |
| `chkdsk C: /f` | ✅ **已完成且有效**——p3 原有的 71 處叢集帳目不符全部消失 |
| 清空 p5 | ✅ 已完成，詳見下方 |
| 關閉快速啟動 | ✅ **不需處理**——查證為本來就關閉，且休眠保留可用 |
| SSD 健康檢查 | ✅ 已完成，詳見「硬碟健康檢查」 |
| 八個分割區檔案系統檢查 | ✅ 已完成，全數通過 |
| Acronis 整碟備份 | ✅ **已完成並驗證**（2026-10-22），詳見下方「備份完成紀錄」 |

**p5 清空說明（已結案）**：p5 裡原有的 `桌面`（1.2 GB）是 **OneDrive「已知資料夾移轉」** 把 Windows 桌面重導向到 D 槽留下的。使用者已在 Windows 端清除 OneDrive 的殘留設定並刪除該資料夾——這一步是必要的，因為只要殘留設定還在，Win11 即使沒有安裝 OneDrive 程式，仍會持續連回 D 槽重建該資料夾，分割區刪掉後它還是會再長出來。

目前 p5 只剩 `$RECYCLE.BIN`（128 MB）、`System Volume Information`（45 MB）、`__Previews`（8 KB），使用量 1603 MB（0.2%），**確認完全可丟棄**。

**04b 方案定案：維持「刪除重建」**（曾評估改為「縮小 p5」以保留桌面資料夾，但該資料夾已確認可刪，刪除重建更乾淨，可一併清掉 `$RECYCLE.BIN` 等殘留，得到全新的 NTFS）。

### 備份完成紀錄（2026-10-22）

三層備份全部完成並確認。

#### 第 1 層：分割表快照

位置：本 repo [`patches/04-disk-layout-backup-2026-10-21/`](../../patches/04-disk-layout-backup-2026-10-21/)（2026-10-21 建立）。內含 GPT 二進位備份 `gpt-table.bin`、`sfdisk` 文字傾印、UEFI 開機項目、各分割區 UUID、動工前的 `/etc/fstab`，以及還原說明。建立時發現系統沒有 `sgdisk`，另外安裝了 `gdisk` 套件。

兩個順帶確認的事：`/etc/fstab` 四個掛載點全用 UUID，搬動分割區後不需修改；p4 帶有 `RequiredPartition` 屬性，調整時要保留。

#### 第 2 層：Acronis 整碟映像

位置：460 GB 外接硬碟（在 Windows 下是 `E:`）。上面有**兩份**整碟備份，都已用 Acronis True Image for Kingston 驗證成功：

| 檔案 | 建立時間 | 類型 | 檔案大小 | 驗證 |
| --- | --- | --- | --- | --- |
| `E:\backup_image\UX370_before_move_disk_full_b1_s1_v1.tib` | 2026-10-21 17:42 | **逐磁區**整碟備份（要還原的資料 931.4 GB） | 121 GB | ✅ 2026-10-22 17:37 |
| `E:\KINGSTON SA2000M81000G S5Z42109.tibx` | 2026-10-19 19:33 | 整碟完整備份（已備份 112.8 GB，要還原的資料 171.5 GB，耗時 2 小時 59 分） | 113 GB | ✅ 2026-10-22 18:03 |

**主要還原點是 10/21 那份**：它最接近動工前的狀態，而且是逐磁區備份——每個磁區照原樣複製，包含 Fedora 的 btrfs 與空白區域，還原時能連分割表配置一起恢復成一模一樣。檔案只有 121 GB 是因為空白區域壓縮後幾乎不佔空間。10/19 那份是備援；兩者之間分割表沒有變動過，差別只有 Fedora 在 10/19～10/21 間的少量變動（例如安裝 `gdisk`）。

驗證方式：Acronis →「備份」頁 → 選中備份項目 → 驗證。10/21 那份不是用這套軟體建立的，是用「新增備份 ▼ → 新增現有備份」加入清單後才驗證，所以清單裡的速度與所用時間顯示「-」，屬正常。

驗證流程的完整說明另外做成 PDF，放在同一顆外接硬碟根目錄：`Acronis備份驗證流程.pdf`。

#### 第 3 層：Fedora 設定備份

原本規劃是複製 `/home`，但使用者說明家目錄沒有怕遺失的個人檔案，在意的是 Fedora 各種設定和已安裝的 App 不想重裝重設，所以改成「系統重建資料包」。

位置：Acronis 救援開機隨身碟（標籤 `ACRONIS_MED`，115 GB，FAT32）根目錄的 `claude做的備份檔，準備放進隨身碟/` 資料夾：

| 檔案 | 大小 | 內容 |
| --- | --- | --- |
| `home-h8586-2026-10-21.tar.zst` | 1.4 GB | 家目錄打包（App 設定、Flatpak 資料、GNOME 擴充套件），排除 `.cache`、垃圾桶、Flatpak 快取、npm 快取 |
| `etc-2026-10-21.tar.zst` | 5.0 MB | `/etc` 系統設定（含 02c 的 `tablet-mode-switch.*`、01a 的 `tuned/ppd.conf`） |
| `fedora-config-lists-2026-10-21.tar.zst` | 21 KB | 手動安裝套件清單（373 個）、全部套件清單、Flatpak 清單、`dconf` 全部 GNOME 設定、啟用中的服務、擴充套件清單 |
| `RESTORE.md` | 5.0 KB | 還原教學（分 6 步，含「絕對不要整包覆蓋 `/etc`」等警告） |

三個壓縮檔搬到隨身碟後，用 `zstd -t` 驗證完整性，全部通過。

⚠️ **這些檔案含敏感資訊，不可放進本 repo**（本 repo 是公開的）：`/etc` 打包含密碼雜湊、WiFi 密碼與 SSH 主機金鑰；`dconf` 傾印含工作用的資料夾路徑與個人照片檔名；家目錄打包含各種 App 的登入狀態。產生前檢查過 GitHub repo 的可見度為 `PUBLIC`，因此全部只存在隨身碟上。

⚠️ **`ACRONIS_MED` 這支隨身碟不能拿來燒 GParted Live**：它是 Acronis 救援開機碟，萬一需要還原第 2 層備份時要用它開機。燒錄會把整支清空，連同第 3 層備份一起消失。

#### 動工工具：GParted Live

- 版本：**1.8.1-6 穩定版**（2026-08-30），檔名 `gparted-live-1.8.1-6-amd64.iso`，720 MB。核心 7.1.12，跟本機 Fedora 的 7.1.13 同期。
- 不用 `gparted-live-testing` 分支：測試版不適合用在破壞性的分割操作上。另外，SourceForge 首頁的「Download Latest Version」按鈕指向舊的 1.8.1-3，不要按那個。
- SHA256 已核對，跟官方公布的一致：`d789c38779f0d6f7026c12f44c2c52a04f66e28a1aea7d51f3045ad1bbf28411`
- ISO 目前放在 `ACRONIS_MED` 隨身碟根目錄。
- **已燒錄完成**（2026-10-22）：使用者在另一台 Win11 電腦用 Rufus 3.17 燒到另一支隨身碟（不是 `ACRONIS_MED`），寫入模式選「**DD 映像模式**」（使用者確認）。DD 模式是把 ISO 逐位元組原樣寫入，開機結構跟官方映像完全一致；在這個模式下，Rufus 畫面上的分割配置與檔案系統選項不會生效。

**狀態：三層備份已完成並驗證（2026-10-22）。** GParted Live 隨身碟也已做好。下一步是用它開機進行 04b（已於 2026-10-23 完成，見「動工完成」）。依本項目開頭的規定，任何視窗要開始 04b 的破壞性操作前，仍須再次跟使用者確認。

## 04b. 縮小 data 槽（原本 600+ GB，實際用不到 100GB）到 500GB

**進度與發現（2026-10-15）**：做法已改變——實測 p5 只用了 3.1 GB（0.5%）且使用者確認可清空，因此**改為「刪除後重建」，不執行 NTFS 縮小**。這移除了整個項目原本最大的風險來源。

前置：清空 p5（先解除雲端同步）、完成 04a 備份。

**2026-10-22 定案**：刪除後重建為 **416.67 GiB**（Windows 顯示 416.67 GB），標籤 `Data`。比原本規劃的 500 GB 小，是因為 Windows 加大到 300.1 GB、Fedora 加大到 200.1 GB，並新增 24 GiB swap。舊 RECOVERY（p6）也一併刪除，見 04d。

**2026-10-23 完成**：新資料槽 p5 建立，ntfs、標籤 `Data`、416.67 GiB。

## 04c. Fedora 自己的空間調整到 100GB

**進度與發現（2026-10-15）**：需要 Live USB。p8 位於硬碟最尾端、後方無空間，必須先把 p6（823 MB）與 p7（2 GB `/boot`）往左搬到 p5 釋出的空間，讓空缺與 p8 相鄰後才能擴大。搬動資料量僅約 3 GB。

風險點：p7 是 `/boot`。搬動後需確認 GRUB 與 `/etc/fstab` 仍以 UUID 指向正確位置（分割區搬移本身會保留內容與 UUID，但必須實際驗證）。

**2026-10-22 定案與更正**：

- 目標改為 Fedora「磁碟」程式顯示 **200.1 GB**（= 186.36 GiB，GParted 與 Windows 顯示 186.36）。原本的 100 GB 是初步規劃。
- 同時讓 Windows（p3）往後長大到 300.10 GiB（Windows 顯示 300.1 GB），代價是 p4 修復環境必須往後移，見 04d。
- **上面「搬動資料量僅約 3 GB」是錯的**：p8 往前長大必須搬動整個 p8（約 28 GB），見「施工方案」的更正。
- 上面的風險點已於 2026-10-23 查證：GRUB、核心參數、`/etc/fstab` 全部用 UUID，見 04e。

**2026-10-23 完成**：Fedora（p8）186.36 GiB，`df` 顯示容量 187G、已用 28G、可用 157G；btrfs 已自動長大填滿分割區，不需要另外補指令。Windows（p3）300.10 GiB。

## 04d. 其他分割區調整成符合 UEFI 標準規範

**進度與發現（2026-10-15）**：已確認唯一不符的是 **p1 起始於磁區 34，未做 1 MiB 對齊**；p2～p8 全部對齊。p1 是微軟保留區（MSR），內無檔案系統，不影響效能，屬於可順手修正的項目。

另可評估 EFI 分割區（p2）只有 260 MB，略小於現行建議的 500 MB～1 GB，但目前僅用 27%，是否調整待討論。

**2026-10-22 逐一評估與決定**：

| 分割區 | 現況 | 標準 | 決定 |
| --- | --- | --- | --- |
| p1 微軟保留區 | 128 MB，起點磁區 34，沒有對齊 | Win11 新裝只建 16 MB | **不動**：沒有檔案系統、Windows 不會讀寫，沒對齊也不影響效能；要修正得刪除重建，有風險沒好處 |
| p2 EFI | 260 MB，只用 27% | 微軟最少 100 MB；Fedora 新裝預設 600 MB | **不動**：Fedora 的核心放在 `/boot` 不放 EFI，夠用；要加大必須移動 Windows 的起點，Windows 會開不了機 |
| p4 Windows 修復環境 | 1.31 GiB，已用 93.3%，只剩約 90 MB | 修復環境更新需要約 250 MB 空間（2024 年 KB5034441 就因空間不足安裝失敗，錯誤碼 0x80070643） | **加大到 2.00 GiB**：本來就要搬動，順便加大幾乎不增加風險 |
| p6 RECOVERY | 823 MB，分割區類型是「一般資料」 | 不屬於標準配置 | **刪除**，理由見下 |
| p7 `/boot` | 2 GB，用了 29% | Fedora 預設 1～2 GB | 不動 |
| 排列順序 | 微軟保留區在 EFI 前面 | 微軟建議 EFI 在前 | **不動**：順序不影響開機，調換要動到 EFI |

**p6 查證（2026-10-22，唯讀掛載）**：裡面只有 `Recovery/WindowsRE/Winre.wim`（2019-09-05，484 MB，Windows 10 時代）與其設定檔、`AsTool.State`、`LOST.DIR` 和 `.Trash`（曾被 Android 手機與 Linux 桌面當一般磁碟寫入）、`$RECYCLE.BIN`（有兩組不同 Windows 安裝的使用者編號）、`System Volume Information`（有 BitLocker 相關資料夾，曾加密、現已解密）。結論：以前 Windows 改版時留下、早就沒在用的舊修復分割區。內容 Acronis 整碟備份都有。

**Windows 實際使用的修復環境是 p4**：C 槽的 `Windows\System32\Recovery\ReAgent.xml` 記錄 `WinreLocation offset="321233354752"`（以 GPT 磁碟 GUID `87c37755-…` 定位），換算成磁區是 627408896，正好是 p4 的起點。這也代表 Windows 是用「位置」記住 p4，p4 搬動後必須 `reagentc /disable` → 調整 → `reagentc /enable`。Windows 版本：原本依 ReAgent.xml 寫成「Win11 24H2（26100）」，**2026-10-23 更正為 10.0.26200（Win11 25H2）**，以命令提示字元顯示的版本為準；26100 是修復環境的版本，不是作業系統的版本。

**4K 對齊（2026-10-23 查證）**：硬碟的邏輯與實體扇區都是 512 bytes。p2～p8 的起點全部 1 MiB 對齊（等於也 4K 對齊），只有 p1 沒有對齊但不影響。動工後的所有新起點都是整數 MiB；手冊註明 GParted 的「Align to」必須維持 MiB。

**2026-10-23 完成**：p4 修復環境已移到新位置並加大到 2.00 GiB，GPT 屬性保留；舊 RECOVERY（p6）已刪除；動工後 p2～p8 全部 1 MiB 對齊。p1、p2 依決定沒有動。

## 04e. 確認雙系統開機是否正常，異常要修復到能開機為止

**進度與發現**：**完成（2026-10-23）**：Fedora、Windows 兩邊都正常開機，開機設定不需要任何修正。

**動工前查證：開機鏈不需要修正（2026-10-23）**：

| 環節 | 怎麼找下一棒 | 這次會不會受影響 |
| --- | --- | --- |
| 主機板 UEFI → p2 裡的 GRUB | UEFI 開機項目記錄 p2 的位置（起點 `0x40800`） | 不會，p2 不動 |
| p2 的 `EFI/fedora/grub.cfg` → `/boot` | `search --fs-uuid ec07cacc-…`（p7 的 UUID） | 不會，搬動分割區不改 UUID |
| `/boot/grub2/grub.cfg` | `search --fs-uuid` 找 `/boot` 與 EFI（`7BAA-6405`） | 不會 |
| 核心 → 根目錄 | 開機參數 `root=UUID=9d957795-…` | 不會 |
| `/etc/fstab` | 四個掛載點全部用 UUID | 不會 |
| GRUB 選單「Windows Boot Manager (on /dev/nvme0n1p2)」→ Windows 開機程式 | `search --fs-uuid 7BAA-6405` 後執行 `/EFI/Microsoft/Boot/bootmgfw.efi`；選單上的 `/dev/nvme0n1p2` 只是顯示文字 | 不會 |
| Windows 開機程式 → p3 | 記錄位置 | 不會，p3 只往後長大，起點不變 |
| Windows → p4 修復環境 | 記錄位置 | **會**，以 `reagentc` 處理 |

使用者平常進 Windows 的方式：開機出現 GRUB 選單（預設第一行是 Fedora），用方向鍵選「Windows Boot Manager (on /dev/nvme0n1p2)」。UEFI 裡的「Windows Boot Manager」項目是停用狀態，開機順序 Fedora 優先。

萬一動工後開機出現 `grub rescue>`：拍照、不要輸入任何指令，可以修復（手冊有寫）。動工後的實際驗證步驟見操作手冊第五、六階段。

**Fedora 端實際驗證（2026-10-23）**：開機正常進入 Fedora，GRUB 選單照常出現，跟上表的預期一致，不需要修正任何開機設定。

**Windows 端實際驗證（2026-10-23）**：從 GRUB 選單的「Windows Boot Manager (on /dev/nvme0n1p2)」正常進入 Windows。截圖存在 460 GB 外接硬碟的「九、第六階段：回到 Windows 確認」資料夾。

磁碟管理（所有分割區狀態都是「良好」，沒有未配置空間）：

| 分割區 | 手冊預期 | 實際 |
| --- | --- | --- |
| C 槽 | 約 300.1 GB | 300.10 GB，NTFS，可用 164.80 GB |
| 修復磁碟分割 | 約 2.0 GB | 2.00 GB |
| Data | 約 416.67 GB，有磁碟代號 | 416.67 GB，NTFS，**D:** |
| swap | Windows 不顯示名稱 | 24.00 GB |
| `/boot` | | 2.00 GB |
| Fedora | | 186.36 GB |
| 舊 RECOVERY | 應該不見 | 已經沒有了 |

修復環境（系統管理員命令提示字元）：

```
reagentc /info    → Windows RE 狀態：Disabled（第一階段關閉後的狀態）
reagentc /enable  → REAGENTC.EXE: 操作成功。
reagentc /info    → Windows RE 狀態：Enabled
                    Windows RE 位置：\\?\GLOBALROOT\device\harddisk0\partition4\Recovery\WindowsRE
                    Windows RE 版本：10.0.26100.9711
```

修復環境放回 **partition4**，也就是加大後的 2 GB 修復分割區，跟手冊預期一致。Windows 本身的版本是 10.0.26200.9711。

## 04f. 開啟 Fedora 的休眠（hibernate）功能

**進度與發現（2026-10-15）**：目前**無法休眠**——系統只有 zram 8 GB，沒有實體 swap。RAM 為 15 GB，休眠需要約 16 GB 的 swap 空間，規劃 04c 的 100 GB 時必須含進去。

採用方案 A 的另一個原因就在這裡：方案 A 讓 p8 維持單一裝置，可以直接用 btrfs swapfile；方案 B 的多裝置 btrfs 不支援 swapfile。（後來沒有用 swapfile，改成獨立 swap 分割區，見下方 2026-10-22 更新，以及「施工方案」的 2026-11-11 更正。）

**2026-10-22 更新**：

- **Secure Boot 是關閉的**（`mokutil --sb-state`：SecureBoot disabled、Platform is in Setup Mode），核心沒有啟用 lockdown（`/sys/kernel/security/lockdown` 為 `[none]`）。Fedora 在 Secure Boot 開啟時會因 lockdown 封鎖休眠，這台沒有這個問題，技術上可以休眠。
- **改用獨立 swap 分割區，不用 btrfs swapfile**：這次本來就在重新分割，順便切一塊最省事；設定比 btrfs swapfile 簡單、限制少，也不佔 Fedora 的 200.1 GB。
- **大小 24 GiB**：記憶體實體 16 GB（系統顯示 15 GB）。一般情況 16 GB 就夠（休眠前系統會先丟掉快取、寫入的內容會壓縮），但記憶體幾乎全滿又壓縮不下時可能不夠，那時休眠會失敗（不會損壞）。採用 Red Hat 對「需要休眠」時「記憶體 × 1.5」的建議值；Ubuntu 的建議（記憶體 + √記憶體）是 20 GB。
- swap 分割區在 GParted 步驟 8 建立，標籤 `swap`。建好後 Fedora 不會自動使用，要在 04f 實作時另外設定（fstab、resume 參數等）。

**2026-10-23 更正：swap 開機後就自動啟用了**（上一行「不會自動使用」是錯的）：

```
NAME           TYPE      SIZE USED PRIO
/dev/zram0     partition   8G   0B  100
/dev/nvme0n1p6 partition  24G   0B   -1
```

`/etc/fstab` 裡沒有任何 swap 設定，啟用它的是 systemd 的 `dev-disk-by\x2ddesignator-swap.swap`：systemd 看到「系統所在的硬碟上有 GPT 類型為 Linux swap 的分割區」，就自動啟用（這是 systemd 的 GPT 自動探索機制，`/dev/disk/by-designator/swap` 就是它建立的連結）。

**影響：沒有壞處，維持現狀。**

- zram（記憶體裡的壓縮 swap）優先順序 100，系統會先用它；p6 優先順序 -1，只有 zram 的 8G 用完才會用到，平常幾乎不會寫入 SSD
- 休眠本來就需要 swap 處於啟用狀態，等於提前完成一部分；04f 剩下的是休眠本身的設定（resume 參數等）

### 2026-11-09～11 實作：休眠可用，喚醒後感測器也正常

**施工前檢查（唯讀）**：記憶體 15 GiB、swap p6 24 GiB，核心支援休眠（`/sys/power/state` 有 `disk`），系統回報 `CanHibernate = yes`。但還缺兩樣：

- 開機參數沒有 `resume=`。新版 systemd 可以靠休眠時寫進 EFI 變數 `HibernateLocation` 找到 swap，這台實測也有寫入成功（喚醒後紀錄有 `efivarfs: removing variable HibernateLocation`）。明確寫進開機參數是多一層保險，萬一 EFI 變數沒寫成功，還是找得到 swap
- 開機映像（initramfs）沒有 dracut 的 `resume` 模組（用 `pkexec lsinitrd` 確認）→ 沒有它，開機時不會去 swap 讀回休眠內容，等於一般開機，沒存的東西會不見

**最後的設定（共 3 項，都可以還原）**：

| 設定 | 內容 | 用途 | 還原方式 |
|---|---|---|---|
| `/etc/dracut.conf.d/resume.conf` | `add_dracutmodules+=" resume "` | 讓開機映像包含喚醒模組 | 刪檔後重建開機映像 |
| 開機參數 | `resume=UUID=146d11b7-1473-492a-b8dd-89d03ccce356`（p6 swap） | 告訴系統去哪裡讀休眠內容 | `grubby --update-kernel=ALL --remove-args="resume=UUID=…"` |
| `/etc/dracut.conf.d/omit-ish.conf` | `omit_drivers+=" intel_ish_ipc intel_ishtp intel_ishtp_hid "` | 修喚醒後感測器失效（見下方） | 刪檔後重建開機映像 |

- 開機參數是用 `pkexec grubby --update-kernel=ALL --args=…` 加的。grubby 同時改了 `/etc/default/grub` 和 `/etc/kernel/cmdline`，所以之後安裝的新核心會自動帶上這個參數
- 兩個 dracut 設定檔也一樣，之後每個新核心的開機映像都會自動套用
- 重建開機映像：`pkexec dracut -f --kver <核心版本>`。新核心安裝時會自動建，不用手動做
- **已驗證新核心會自動套用**：2026-11-10 系統更新裝了 7.2.15，開機參數自動帶上 `resume=`，開機映像也自動包含喚醒模組：開機紀錄顯示 `systemd-hibernate-resume.service` 在切換到主系統前就執行了；2026-11-11 加入 `omit-ish.conf` 重建 7.2.15 的開機映像後，也用 `lsinitrd` 直接確認裡面有 `resume` 模組和 `systemd-hibernate-resume`

### 喚醒後感測器失效的排查（2026-11-09～11）

**症狀**：第一次休眠測試，休眠和喚醒本身都成功，但喚醒後平板翻轉、螢幕自動旋轉都失效。核心紀錄：

```
ish-hid {33AECD58-…}: wait for resume timed out
intel_ish_ipc 0000:00:13.0: Timed out waiting for HW ready
intel_ish_ipc 0000:00:13.0: ISH: hw start failed.
```

失效的是主機板上的 Intel 感測器集線器晶片（ISH，PCI `0000:00:13.0`，`8086:9d35`），加速度感測器 `accel_3d` 的數值讀取會卡住。重開機就恢復。一般睡眠（suspend）沒有這個問題，只有休眠會發生。

**嘗試過的方法**：

| # | 方法 | 結果 |
|---|---|---|
| 1 | 喚醒後讓驅動放開晶片再接回（unbind/bind） | ✗ 接回時同樣 hw start failed |
| 2（甲） | 從 PCI 移除晶片再重新掃描（remove/rescan） | ✗ 晶片找回來了，但記憶體位址沒分配到（`BAR 0 … not claimed`），這是中途移除裝置的副作用 |
| 3（乙） | 休眠**前**先放開晶片，喚醒後再接回 | ✗ 一樣 hw start failed → 跟休眠時驅動有沒有接著無關 |
| 4（丙） | 休眠方式從 `platform` 改成 `shutdown`（`HibernateMode=shutdown`），讓主機板當成冷開機完整初始化 | ✗ 一樣失敗 → 跟主機板的休眠模式無關（設定檔已刪除，恢復預設） |
| 5（丁） | **把感測器晶片驅動從開機映像排除** | ✓ 成功 |

**原因（推測，丁方案有效支持這個推測）**：開機紀錄顯示，感測器晶片驅動 `intel_ish_ipc` 原本在切換到主系統**之前**就載入，代表它被包進了開機映像。休眠喚醒的流程是：開機 → 載入開機映像 → **開機映像先初始化感測器晶片** → 讀回休眠內容 → 交給休眠前的系統接手。休眠前的系統想重新初始化晶片時，晶片已經跟開機映像握手過，不再回應 HW ready。

這跟核心錯誤回報 [Bugzilla 198543](https://bugzilla.kernel.org/show_bug.cgi?id=198543) 是同一種模式：用 kexec 直接換核心接手後，ISH 也叫不醒。Framework 筆電也有人在休眠喚醒時遇到類似的錯誤（`Timed out waiting for FW-initiated reset` 接著 `hw start failed`）。他們的做法是把感測器晶片驅動整個停用，跟這裡只從開機映像排除不同（[Framework 論壇](https://community.frame.work/t/fedora-36-on-the-framework-laptop/18296?page=2)）。

**丁方案的驗證（2026-11-11，核心 7.2.15）**：

- 冷開機時驅動改在切換到主系統後約 2 秒才載入（00:05:35 切換，00:05:37 載入），開機映像不會再碰晶片
- 休眠 → 喚醒後，晶片馬上回報 `enum_devices_done OK, num_hid_devices=2`，沒有 hw start failed
- 加速度數值讀得到，而且跟休眠前不同（即時反映角度）；使用者確認平板翻轉時螢幕會轉
- 不需要額外的喚醒腳本
- 開機映像裡還剩 `intel-ishtp-loader.ko`，它要等 `intel_ishtp` 載入後才能運作，而 `intel_ishtp` 已經排除，所以它不會碰晶片

**其他喚醒後的警告（不影響使用，先不處理）**：`usb 1-8: WARN: invalid context state…`、`Bluetooth: hci0: Reading supported features failed (-16)`。使用者不用藍牙。

**核心 7.3.3 也驗證過（2026-11-11）**：系統更新從 7.2 系列跳到 7.3.3，休眠設定（`resume=`、兩個 dracut 設定檔）都自動套用；休眠喚醒後感測器晶片正常（`enum_devices_done OK`）。7.3.3 開機時出現過兩次 `snd_hda_intel 0000:00:1f.3: stream 7 dma error: 0x28`（7.2.15 的紀錄裡沒有），跟休眠無關，使用者確認聲音正常，先觀察。

### 雙系統保護：Fedora 休眠時也能安全進 Windows（2026-11-11～23）

使用者希望 Windows、Fedora 兩邊休眠時都能隨意切換到另一個系統開機。

**問題**：Fedora 掛載一個分割區時，會把它的部分結構（哪些空間用掉、檔案放在哪）快取在記憶體。休眠時這份快取跟著凍結；如果休眠期間 Windows 改了那個分割區，Fedora 醒來後還以為分割區是睡前的樣子，照舊快取寫入，就可能蓋掉 Windows 寫的東西、弄亂檔案系統。當機不會有這個問題（快取直接消失，重開機重新讀），休眠才會（快取被完整保留下來再拿來用）。

有風險的分割區：

- **ESP（p2，`/boot/efi`）**：Fedora 預設開機後一直掛著；**Windows 每次開機都會寫入 ESP**（見下方 E4-2 實測）。萬一弄壞，可能兩邊都開不了機（個人資料不受影響，但要用 Live USB 修）
- **C、D 槽（NTFS）**：只有在「檔案」App 點開過才會掛載。Windows 開機一定會寫 C 槽

**最後的設定**（設定檔副本放在 [`patches/04f-hibernate-dualboot/`](../../patches/04f-hibernate-dualboot/)，含安裝位置）：

| # | 設定 | 作用 | 還原方式 |
| --- | --- | --- | --- |
| E2 | `/etc/fstab` 的 ESP 那一行加上 `noauto,x-systemd.automount,x-systemd.idle-timeout=60` | ESP 平常不掛載，有程式存取才自動掛上，閒置 60 秒自動卸載 | 用 `/etc/fstab.bak-2026-11-11` 蓋回 |
| E3b | `/etc/systemd/system/boot-efi.mount.d/unmount-before-sleep.conf`：`Conflicts=sleep.target`、`Before=sleep.target` | 睡眠／休眠前一定先卸載 ESP | 刪檔、`systemctl daemon-reload` |
| E3c | GNOME 設定 `org.gnome.settings-daemon.plugins.housekeeping ignore-paths` = `['/boot/efi']` | GNOME 磁碟空間檢查不再碰 ESP（它是閒置卸載失效的元兇，見下） | 設回 `[]` |
| E3d | `run-media-h8586-Data.mount.d/` 與 `run-media-h8586-Win11\x20OS.mount.d/` 底下同樣的 `unmount-before-sleep.conf` | 睡眠／休眠前自動退出 D 槽、C 槽 | 刪資料夾、`daemon-reload` |
| E3e | `/etc/udisks2/mount_options.conf`：C 槽 UUID `0AA4E98FA4E97E17` 設 `defaults=ro` | C 槽在 Fedora 一律唯讀（可以看、可以複製出來，不能改） | 刪檔 |
| E3f | `/usr/local/libexec/ux370-check-mounts-after-resume` ＋ `ux370-check-mounts-after-resume.service`（掛在 hibernate／hybrid-sleep／suspend-then-hibernate） | 喚醒後檢查：休眠前退出失敗的 ESP、D 槽，醒來再試一次；還是退不掉就跳「休眠檢查」重要通知 | `systemctl disable` 後刪兩個檔 |

E3b、E3d 用的是 systemd 正式的單元互斥機制，沒有用 `/usr/lib/systemd/system-sleep/` 的腳本——systemd 官方文件說放在那裡的腳本「應視為 hack」。

**實驗過程**：

| 測試 | 結果 |
| --- | --- |
| E3：改完 E2 重開機 | 開機 2 秒 `systemd-logind` 讀一次 ESP 把它掛上，之後**一直不卸載**。`fuser`、`lsof`、inotify 都查不到有程式佔用 |
| 手動卸載後觀察 3 分鐘 | 沒有程式再把它掛回來 → 推測有程式定期「探頭」，讓 60 秒閒置計時一直重來，但探頭不會觸發掛載 |
| 查 9 天的系統紀錄（2026-11-20） | 觸發掛載的只有 `systemd-logind`（開機一次）和 **`gsd-housekeeping`（GNOME 磁碟空間檢查，大約每分鐘檢查一次各掛載點的剩餘空間）**；ESP 剛閒置卸載，同一秒就被它掛回來 |
| E3c 之後兩天（2026-11-21～22） | 只有每天的 `updatedb`（`locate` 的檔案索引）掛過 ESP，60～81 秒後就自動卸載，`gsd-housekeeping` 不再出現 |
| E4-0：故意用 root 程式站在 ESP 裡再休眠 | 休眠前卸載失敗（`Failed unmounting boot-efi.mount`），**系統照樣休眠**，不會取消 |
| E4-1：讓 ESP 掛上後馬上休眠 | 休眠前 0.03 秒內卸載完成，才進入 `sleep.target` |
| 使用者自己測：「檔案」App 停在 C 槽時休眠 | C 槽退出失敗、D 槽成功；「檔案」離開 C 槽後再休眠，C 槽就退出成功 |
| E3f：用小程式佔住 D 槽再休眠 | 休眠前退出失敗 → 醒來後檢查程式再試一次，還是失敗 → 跳出通知（使用者截圖確認） |
| **E4-2：Fedora 休眠 → 進 Windows → 關機 → 回 Fedora**（2026-11-23） | Fedora 正常接續。Windows 在 Fedora 休眠期間改了 ESP 的 `EFI/Microsoft/Boot/BCD` 和 `CIPolicies`（新增 2 個項目）。`fsck.vfat -n` 前後：250 → 252 個檔案、0 個錯誤 |

E4-2 證明了兩件事：Windows 每次開機都會寫 ESP，所以這個風險是真的；以及休眠前卸載 ESP 確實有效。

（`find` 顯示 Windows 寫入的檔案時間是 21:18，比實際的 13:18 晚 8 小時：Windows 用當地時間寫 FAT 時間戳記，Fedora 當成 UTC 讀，只是顯示差異。）

**設計取捨（為什麼不用其他做法）**：

- **不做「關不了燈就取消休眠」**：電量剩 2% 時系統會自動休眠（UPower `CriticalPowerAction=Auto`、`PercentageAction=2.0`）。這時被取消，沒人在電腦前，電池會直接耗盡斷電。將來若設定「蓋上螢幕一段時間轉休眠」，被取消會讓筆電在包包裡一直開著
- **不做「休眠前跳通知」**：從卸載失敗到開始休眠只有 0.01 秒，螢幕也已經準備關閉，看不到
- **不做強制卸載（lazy unmount）**：C、D 槽的 `ntfs-3g` 是獨立程式，硬拔後它還會帶著舊快取在背景運作，醒來仍可能照舊快取寫入
- **E3f 的資源**：試跑時曾量到記憶體最高 799～887 MB。原因是剛從休眠醒來，系統紀錄檔要從硬碟讀進快取，這部分系統隨時可以回收；醒著時同樣的查詢只要 0.04 秒、42 MB。改成「只查單一掛載單元的最後幾筆紀錄」量起來沒有比較省，所以維持原版

### 使用注意事項

- **怎麼休眠**：GNOME 預設沒有「休眠」按鈕，目前用指令 `systemctl hibernate`。電源燈熄滅後再開機，要接續 Fedora 時 GRUB 選 Fedora（中間也可以先進 Windows，見下方「雙系統」）
- **核心更新後先重開機再休眠**：喚醒用的核心必須和休眠時同一版。用「軟體」App 更新會在重開機時安裝，本來就會重開，不用特別注意；只有用終端機 `dnf` 更新時要記得
- **雙系統**：
  - **Fedora 休眠時，可以直接進 Windows**：ESP、C 槽、D 槽在休眠前都會自動退出
  - 唯一例外：休眠那一刻有程式正在使用 C、D 槽的檔案（例如「檔案」App 停在 D 槽、正在播 D 槽的影片），那一個就退不掉。醒來後會跳「休眠檢查」通知；看到通知時，如果休眠期間進過 Windows 並改過那個槽，先不要在 Fedora 存檔進去，關掉用到它的程式後重新開機。C 槽在 Fedora 是唯讀的，就算沒退出也不會被寫壞
  - **Windows 休眠時，不要在 Fedora 打開 D 槽**（可寫入）。C 槽在 Fedora 一律唯讀，打開只會看到舊內容，不會寫壞。原因見 04a「為什麼只需要關快速啟動」
  - Fedora 只讀 C 槽、不能寫入。需要從 Fedora 改 C 槽時，要先刪掉 E3e 的設定檔
- **開機出問題時**：D 槽根目錄有 `Fedora緊急救援交接_2026-11-22.txt`（列出所有變更、A/B/C 三種狀況的處理方式），可以整段貼給 Claude

**04f 剩下的事**：

- [x] ESP 改成用到才自動掛載，Fedora 休眠時可以放心進 Windows（2026-11-23 完成，含 C、D 槽）
- [ ] 討論要不要在 GNOME 加「休眠」按鈕，以及蓋上螢幕時要睡眠還是休眠
- [ ] 決定 C、D 槽要不要改成只在休眠時退出（目前一般睡眠也會退出，醒來要在「檔案」重新點開）
- [ ] 04f 完工後：在 README「共同背景知識」新增「開機失敗時的各種還原方式」頁面（先不寫 Acronis 映像還原）；處理 D 槽兩份交接檔

## 04g. 04a~04f 都完成後，再討論要不要挪一塊空間裝 Chrome OS Flex 或 Android-x86

依賴 04a~04f 全部完成才開始討論。

**進度與發現**：（尚無記錄）

## 資源佔用（CPU / RAM / 續航）

本項目調整的是磁碟空間配置，**不新增任何常駐程式、服務或計時器**，因此對 CPU 與 RAM 沒有影響。

- **CPU**：0。分割調整是一次性操作，完成後沒有任何東西持續執行。
- **RAM**：0。同上。
- **續航**：**預期略為改善。** 兩個原因：(1) 動工前磁碟 98% 滿，btrfs 在接近全滿時配置區塊的成本上升、也無法有效做 discard/trim，空間充裕後寫入行為更有效率（2026-11-11 為 16%）；(2) 04f 的休眠完成後，長時間不用可改用休眠取代睡眠。睡眠時仍會持續耗電（這台的睡眠模式是 `s2idle`，耗電量沒有實測過），休眠則是完全斷電，幾乎為零。
- 休眠用的 swap 分割區佔用 24 GiB 磁碟空間（2026-10-22 定案，原估 16 GB）——這是磁碟成本，不是 CPU/RAM/耗電成本。
- 2026-10-23 起 swap 分割區已自動啟用（見 04f）。它的優先順序最低，只有 zram 用完才會寫入，平常不增加 CPU、RAM 或耗電。
- 04f 的休眠設定（2026-11-11）只改了開機參數和開機映像的內容，**沒有新增常駐程式、服務或計時器**。感測器晶片驅動改在主系統階段才載入，開機時間沒有可察覺的差別。
- 04f 的雙系統保護（2026-11-23）**也沒有常駐程式**：
  - ESP 自動掛載的監聽器由核心的 autofs 提供，不另外佔資源；ESP 掛上時會做一次快速檢查（不到 1 秒），目前大約每天一次（`updatedb`）
  - 休眠前退出 ESP、C、D 槽只是 systemd 的單元規則，平常不執行任何東西
  - GNOME 磁碟空間檢查忽略 ESP，反而每分鐘少檢查一個位置
  - 喚醒後檢查只在每次休眠醒來時執行一次，實測 1.8～2 秒、CPU 0.7～1 秒；記憶體最高值主要是把系統紀錄讀進快取（可隨時回收）。醒著時完全不執行，沒有計時器、不輪詢

## 附錄：備份工具比較（2026-10-15 評估）

| | Acronis（採用） | Clonezilla |
| --- | --- | --- |
| 在這台的實證 | **有**：曾用 `.tib` 整碟還原到另一顆 SSD 並成功開機 | 無 |
| btrfs（Fedora 那槽） | 不認識 → 逐磁區複製，映像較大 | 認得（partclone）→ 只複製已用區塊 |
| NTFS | 只備已用區塊、支援壓縮與 VSS | 認得（partclone） |
| GPT + EFI + 全分割區一次備份 | 可以 | 可以 |
| 映像驗證 | 有 | 有（check image） |
| 費用 | 需授權（使用者已有） | 免費 |
| 介面 | Windows 圖形介面 | 文字選單式 Live USB |

**原本的初步建議是 Clonezilla**，理由是它對 btrfs 是檔案系統感知、映像較小，而且第二階段本來就要開 Live USB、工具鏈一致。

**改採 Acronis 的理由**：得知這台曾用 Acronis 完成整碟轉移後，判斷「已在本機實證過還原成功」的價值高於「映像檔較小」。對 btrfs 的疑慮本質上是效率問題（映像較大），不是正確性問題（還原不回來），而後者已被實際經驗排除。460 GB 外接硬碟對 120～160 GB 的映像綽綽有餘，映像大小在這裡不構成限制。

**若將來 Acronis 授權失效或不可用**，Clonezilla 是等效的替代方案，但屆時屬於「未在本機驗證過的路徑」，建議先做一次還原測試（例如還原到另一顆硬碟）再信任它。
