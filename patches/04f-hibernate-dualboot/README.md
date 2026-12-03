# 04f 休眠與雙系統保護的設定檔副本（2026-12-03 更新）

[項目 04](../../issues/in-progress/04-ssd-repartition.md) 的 04f 段落裝在系統上的所有設定檔，從系統直接複製出來的副本。重灌 Fedora 或設定被弄掉時，照下表放回原位即可。

**驗證過的版本**：Fedora 44、核心 7.3.3-200.fc44、systemd 259.10、GNOME Shell 50.6、udisks2 2.11.2（2026-11-30）。升級 Fedora 後要重測，休眠按鈕擴充套件也要在 `metadata.json` 加上新的 GNOME 版本號。

**Fedora 45**（核心 7.3.6-300.fc45、systemd 262.2、GNOME Shell 51.1、udisks2 2.11.2）：2026-12-01 升級後所有檔案都還在、不用改；唯一被升級影響的是休眠按鈕（GNOME 51 停用只標示支援到 50 的擴充套件），已在 `metadata.json` 加上 `"51"` 修正。**2026-12-03 全部重測通過**（轉休眠用正式的 3 小時），結果見 [04 筆記的「Fedora 45 重測」](../../issues/in-progress/04-ssd-repartition.md)。

⚠️ 檔案裡的 UUID、使用者名稱 `h8586`、D 槽標籤 `Data`、C 槽標籤 `Win11 OS` 都是這台機器專屬的，換機器或重新分割要先改。

## 檔案與安裝位置

| 本資料夾的檔案 | 系統上的位置 | 用途 |
| --- | --- | --- |
| `resume.conf` | `/etc/dracut.conf.d/resume.conf` | 開機映像加入休眠喚醒模組 |
| `omit-ish.conf` | `/etc/dracut.conf.d/omit-ish.conf` | 開機映像排除感測器晶片驅動（修喚醒後螢幕旋轉失效） |
| `fstab-esp-line.txt` | `/etc/fstab` 裡 ESP 那一行 | ESP 用到才掛載、閒置 60 秒卸載 |
| `boot-efi.mount.d--unmount-before-sleep.conf` | `/etc/systemd/system/boot-efi.mount.d/unmount-before-sleep.conf` | 開始暫停或休眠前卸載 ESP |
| `run-media-h8586-Data.mount.d--unmount-before-sleep.conf` | `/etc/systemd/system/run-media-h8586-Data.mount.d/unmount-before-sleep.conf` | 開始暫停或休眠前退出 D 槽 |
| `run-media-h8586-Win11-OS.mount.d--unmount-before-sleep.conf` | `/etc/systemd/system/run-media-h8586-Win11\x20OS.mount.d/unmount-before-sleep.conf`（資料夾名稱裡的 `\x20` 是字面上的反斜線、x、2、0） | 開始暫停或休眠前退出 C 槽 |
| `udisks2-mount_options.conf` | `/etc/udisks2/mount_options.conf` | C 槽在 Fedora 一律唯讀 |
| `ux370-check-mounts-after-resume` | `/usr/local/libexec/ux370-check-mounts-after-resume`（權限 755） | 喚醒後檢查程式 |
| `ux370-check-mounts-after-resume.service` | `/etc/systemd/system/ux370-check-mounts-after-resume.service` | 讓上面的程式在每次從暫停或休眠醒來後執行一次 |
| `ux370-suspend-then-hibernate` | `/usr/local/libexec/ux370-suspend-then-hibernate`（權限 755） | 先暫停再轉休眠的主程式（也記錄開始暫停、轉休眠、醒來時的電量，用 `journalctl -t ux370-s2h` 查看） |
| `ux370-s2h-arm.service`、`ux370-s2h-resume.service`、`ux370-s2h-clear.service` | `/etc/systemd/system/` | 開始暫停前設鬧鐘、醒來後判斷要不要轉休眠、休眠前清鬧鐘 |
| `ux370-s2h.conf` | `/etc/ux370-s2h.conf` | 暫停多久後轉休眠（`DELAY_SEC=10800`，3 小時） |
| `sleep.conf.d--hibernate-mode.conf` | `/etc/systemd/sleep.conf.d/hibernate-mode.conf` | `HibernateMode=shutdown`：休眠寫完後像一般關機一樣斷電（修偶發的斷電卡住） |
| `hibernate-button@local/`（`extension.js`、`metadata.json`） | `~/.local/share/gnome-shell/extensions/hibernate-button@local/`（使用者自己的資料夾，不用 sudo） | GNOME 電源選單「暫停」下面的「休眠」按鈕 |

另外兩項不是檔案：

- 開機參數：`sudo grubby --update-kernel=ALL --args="resume=UUID=146d11b7-1473-492a-b8dd-89d03ccce356"`
- GNOME 設定（使用者層級，不用 sudo）：`gsettings set org.gnome.settings-daemon.plugins.housekeeping ignore-paths "['/boot/efi']"`

## 放回去之後要做的事

```bash
sudo dracut -f                      # 重建目前核心的開機映像（dracut 設定才會生效）
sudo systemctl daemon-reload        # 讓 systemd 讀到新設定
sudo systemctl enable ux370-check-mounts-after-resume.service
sudo systemctl enable ux370-s2h-arm.service ux370-s2h-resume.service ux370-s2h-clear.service
```

休眠按鈕擴充套件：放好資料夾後登出再登入，再執行 `gnome-extensions enable hibernate-button@local`（不用 sudo）。

另外，GNOME「設定 → 電源 → 自動暫停」的「插入電源線時」是關閉的（使用者 2026-11-30 的選擇），重灌後要自己再關一次。

`/etc/fstab` 改之前先備份。改完用 `findmnt --verify` 檢查格式，確認沒有 error 再重開機。

詳細的原因、實驗過程與還原方式見 [04 筆記的 04f 段落](../../issues/in-progress/04-ssd-repartition.md)。
