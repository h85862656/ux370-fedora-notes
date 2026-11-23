# 04f 休眠與雙系統保護的設定檔副本（2026-11-23）

[項目 04](../../issues/in-progress/04-ssd-repartition.md) 的 04f 段落裝在系統上的所有設定檔，從系統直接複製出來的副本。重灌 Fedora 或設定被弄掉時，照下表放回原位即可。

⚠️ 檔案裡的 UUID、使用者名稱 `h8586`、D 槽標籤 `Data`、C 槽標籤 `Win11 OS` 都是這台機器專屬的，換機器或重新分割要先改。

## 檔案與安裝位置

| 本資料夾的檔案 | 系統上的位置 | 用途 |
| --- | --- | --- |
| `resume.conf` | `/etc/dracut.conf.d/resume.conf` | 開機映像加入休眠喚醒模組 |
| `omit-ish.conf` | `/etc/dracut.conf.d/omit-ish.conf` | 開機映像排除感測器晶片驅動（修喚醒後螢幕旋轉失效） |
| `fstab-esp-line.txt` | `/etc/fstab` 裡 ESP 那一行 | ESP 用到才掛載、閒置 60 秒卸載 |
| `boot-efi.mount.d--unmount-before-sleep.conf` | `/etc/systemd/system/boot-efi.mount.d/unmount-before-sleep.conf` | 睡眠／休眠前卸載 ESP |
| `run-media-h8586-Data.mount.d--unmount-before-sleep.conf` | `/etc/systemd/system/run-media-h8586-Data.mount.d/unmount-before-sleep.conf` | 睡眠／休眠前退出 D 槽 |
| `run-media-h8586-Win11-OS.mount.d--unmount-before-sleep.conf` | `/etc/systemd/system/run-media-h8586-Win11\x20OS.mount.d/unmount-before-sleep.conf`（資料夾名稱裡的 `\x20` 是字面上的反斜線、x、2、0） | 睡眠／休眠前退出 C 槽 |
| `udisks2-mount_options.conf` | `/etc/udisks2/mount_options.conf` | C 槽在 Fedora 一律唯讀 |
| `ux370-check-mounts-after-resume` | `/usr/local/libexec/ux370-check-mounts-after-resume`（權限 755） | 喚醒後檢查程式 |
| `ux370-check-mounts-after-resume.service` | `/etc/systemd/system/ux370-check-mounts-after-resume.service` | 讓上面的程式在每次休眠喚醒後執行一次 |

另外兩項不是檔案：

- 開機參數：`sudo grubby --update-kernel=ALL --args="resume=UUID=146d11b7-1473-492a-b8dd-89d03ccce356"`
- GNOME 設定（使用者層級，不用 sudo）：`gsettings set org.gnome.settings-daemon.plugins.housekeeping ignore-paths "['/boot/efi']"`

## 放回去之後要做的事

```bash
sudo dracut -f                      # 重建目前核心的開機映像（dracut 設定才會生效）
sudo systemctl daemon-reload        # 讓 systemd 讀到新設定
sudo systemctl enable ux370-check-mounts-after-resume.service
```

`/etc/fstab` 改之前先備份。改完用 `findmnt --verify` 檢查格式，確認沒有 error 再重開機。

詳細的原因、實驗過程與還原方式見 [04 筆記的 04f 段落](../../issues/in-progress/04-ssd-repartition.md)。
