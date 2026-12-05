// SPDX-License-Identifier: GPL-2.0-or-later

import GLib from 'gi://GLib';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import {Extension} from 'resource:///org/gnome/shell/extensions/extension.js';

import {BuiltInDock} from './builtInDock.js';
import {DockModel} from './model/dockModel.js';
import {DockSettings} from './settings.js';
import {SignalTracker} from './signals.js';
import {Dock} from './view/dock.js';

export default class GnomeDockExtension extends Extension {
    #alive = false;
    #tracker: SignalTracker | null = null;
    #settings: DockSettings | null = null;
    #model: DockModel | null = null;
    #dock: Dock | null = null;
    #builtIn: BuiltInDock | null = null;
    #idleId = 0;
    #onChrome = false;

    enable(): void {
        this.#alive = true;
        try {
            this.initTranslations();
            const tracker = new SignalTracker();
            this.#tracker = tracker;
            const gioSettings = this.getSettings();
            this.#builtIn = new BuiltInDock(gioSettings);
            this.#settings = new DockSettings(gioSettings, tracker, () => {
                this.#queueRefresh();
            });
            this.#model = new DockModel(tracker, () => {
                this.#queueRefresh();
            });

            const dock = new Dock(tracker);
            this.#dock = dock;
            Main.layoutManager.addChrome(dock.trigger, {
                affectsStruts: false,
                trackFullscreen: false,
            });
            Main.layoutManager.addChrome(dock.actor, {
                affectsStruts: false,
                trackFullscreen: false,
            });
            this.#onChrome = true;

            tracker.connect(Main.layoutManager, 'monitors-changed', () => {
                this.#queueRefresh();
            }, this);
            const display = global.display;
            tracker.connect(display, 'workareas-changed', () => {
                this.#queueRefresh();
            }, this);

            this.#queueRefresh();
            console.log('[gnome-dock] enabled');
        } catch (error) {
            this.disable();
            throw error;
        }
    }

    disable(): void {
        const pending = this.#idleId !== 0 || this.#tracker !== null || this.#dock !== null;
        this.#alive = false;

        if (this.#idleId !== 0) {
            GLib.source_remove(this.#idleId);
            this.#idleId = 0;
        }

        this.#builtIn?.restore();
        this.#builtIn = null;

        this.#tracker?.destroy();
        this.#tracker = null;
        this.#settings = null;
        this.#model = null;

        const dock = this.#dock;
        this.#dock = null;
        if (dock) {
            if (this.#onChrome) {
                Main.layoutManager.removeChrome(dock.trigger);
                Main.layoutManager.removeChrome(dock.actor);
                this.#onChrome = false;
            }
            dock.destroy();
        }

        if (pending)
            console.log('[gnome-dock] disabled');
    }

    #queueRefresh(): void {
        if (!this.#alive || this.#idleId !== 0)
            return;

        this.#idleId = GLib.idle_add_once(GLib.PRIORITY_DEFAULT_IDLE, () => {
            this.#idleId = 0;
            try {
                this.#refresh();
            } catch (error) {
                console.error('[gnome-dock] refresh failed', error);
            }
        });
    }

    #refresh(): void {
        const dock = this.#dock;
        const model = this.#model;
        const settings = this.#settings;
        if (!this.#alive || !dock || !model || !settings)
            return;
        const snapshot = settings.getSnapshot();
        this.#builtIn?.apply(snapshot.hideBuiltInDock);
        dock.update(model.getItems(snapshot), snapshot);
    }
}
