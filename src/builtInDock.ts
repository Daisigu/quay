// SPDX-License-Identifier: GPL-2.0-or-later

import Gio from 'gi://Gio';

const UBUNTU_DOCK = 'ubuntu-dock@ubuntu.com';
const SUPPRESSED_KEY = 'built-in-dock-suppressed';

export class BuiltInDock {
    #settings: Gio.Settings;
    #shell: Gio.Settings;

    constructor(settings: Gio.Settings) {
        this.#settings = settings;
        this.#shell = new Gio.Settings({schema_id: 'org.gnome.shell'});
    }

    apply(hide: boolean): void {
        if (hide)
            this.#suppress();
        else
            this.#restore();
    }

    restore(): void {
        this.#restore();
    }

    #suppress(): void {
        if (this.#disabled().includes(UBUNTU_DOCK))
            return;

        this.#settings.set_boolean(SUPPRESSED_KEY, true);
        this.#setEnabled(false);
    }

    #disabled(): string[] {
        return this.#shell.get_strv('disabled-extensions');
    }

    #restore(): void {
        if (!this.#settings.get_boolean(SUPPRESSED_KEY))
            return;

        this.#settings.set_boolean(SUPPRESSED_KEY, false);
        this.#setEnabled(true);
    }

    #enabled(): string[] {
        return this.#shell.get_strv('enabled-extensions');
    }

    #setEnabled(enabled: boolean): void {
        const enabledList = this.#enabled().filter(uuid => uuid !== UBUNTU_DOCK);
        const disabledList = this.#shell.get_strv('disabled-extensions').filter(uuid => uuid !== UBUNTU_DOCK);
        if (enabled)
            enabledList.push(UBUNTU_DOCK);
        else
            disabledList.push(UBUNTU_DOCK);
        this.#shell.set_strv('enabled-extensions', enabledList);
        this.#shell.set_strv('disabled-extensions', disabledList);
    }
}
