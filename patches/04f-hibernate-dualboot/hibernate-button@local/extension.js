/* 在系統選單的電源選單裡，「暫停」下面加一個「休眠」。
 *
 * GNOME Shell 的電源選單在 ui/status/system.js 的 ShutdownItem 裡，
 * 用 menu.addAction() 一項一項加入（第一項是「暫停」）。
 * 這裡用同樣的 addAction() 加一項，再移到第 2 個位置。
 *
 * GNOME 沒有內建休眠動作，所以直接呼叫 systemd-logind 的 Hibernate()，
 * 效果跟 `systemctl hibernate` 一樣；休眠前 GNOME 會照常鎖定畫面。
 * 只有系統回報可以休眠（CanHibernate = yes）時才顯示這一項。
 *
 * 停用這個擴充套件就會把「休眠」拿掉，不會留下任何設定。
 * （ux370-fedora-notes 04f）
 */
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import {Extension} from 'resource:///org/gnome/shell/extensions/extension.js';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';

const LOGIN1 = ['org.freedesktop.login1', '/org/freedesktop/login1',
    'org.freedesktop.login1.Manager'];

function callLogin1(method, params) {
    return new Promise((resolve, reject) => {
        Gio.DBus.system.call(...LOGIN1, method, params, null,
            Gio.DBusCallFlags.NONE, -1, null, (conn, res) => {
                try {
                    resolve(conn.call_finish(res));
                } catch (e) {
                    reject(e);
                }
            });
    });
}

export default class HibernateButtonExtension extends Extension {
    enable() {
        this._tries = 0;
        this._tryAdd();
    }

    // 系統選單是 GNOME 啟動時非同步建立的；萬一擴充套件比它早啟用，
    // 每 0.1 秒再試一次，最多 5 秒。
    _tryAdd() {
        const menu = Main.panel.statusArea.quickSettings?._system?._systemItem?.menu;
        if (menu) {
            this._addItem(menu);
            return;
        }
        if (++this._tries > 50) {
            console.warn('hibernate-button: 找不到系統選單，沒有加入「休眠」');
            return;
        }
        this._retryId = GLib.timeout_add(GLib.PRIORITY_DEFAULT, 100, () => {
            this._retryId = 0;
            this._tryAdd();
            return GLib.SOURCE_REMOVE;
        });
    }

    _addItem(menu) {
        this._item = menu.addAction('休眠', () => {
            Main.panel.closeQuickSettings();
            callLogin1('Hibernate', new GLib.Variant('(b)', [true]))
                .catch(e => console.error(`hibernate-button: 休眠失敗：${e.message}`));
        });
        menu.moveMenuItem(this._item, 1);

        // 每次打開電源選單時，確認現在還能不能休眠（例如 swap 被關掉就不能）
        this._menu = menu;
        this._openId = menu.connect('open-state-changed', (m, open) => {
            if (open)
                this._sync();
        });
        this._sync();
    }

    _sync() {
        callLogin1('CanHibernate', null)
            .then(res => {
                if (this._item)
                    this._item.visible = res.deep_unpack()[0] === 'yes';
            })
            .catch(() => {
                if (this._item)
                    this._item.visible = false;
            });
    }

    disable() {
        if (this._retryId) {
            GLib.source_remove(this._retryId);
            this._retryId = 0;
        }
        if (this._menu && this._openId)
            this._menu.disconnect(this._openId);
        this._item?.destroy();
        this._item = null;
        this._menu = null;
        this._openId = 0;
    }
}
