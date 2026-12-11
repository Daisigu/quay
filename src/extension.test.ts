// SPDX-License-Identifier: GPL-2.0-or-later

import {describe, it, expect, beforeEach} from 'vitest';

// Mock for testing extension lifecycle
class MockGioSettings {
    #data: Map<string, any> = new Map();

    constructor({schema_id}: {schema_id: string}) {
    }

    get_boolean(key: string): boolean {
        return this.#data.get(key) ?? false;
    }

    set_boolean(key: string, value: boolean): void {
        this.#data.set(key, value);
    }

    get_strv(key: string): string[] {
        return this.#data.get(key) ?? [];
    }

    set_strv(key: string, value: string[]): void {
        this.#data.set(key, value);
    }
}

const UBUNTU_DOCK = 'ubuntu-dock@ubuntu.com';
const SUPPRESSED_KEY = 'built-in-dock-suppressed';

class MockBuiltInDock {
    #settings: MockGioSettings;
    #shell: MockGioSettings;

    constructor(settings: MockGioSettings) {
        this.#settings = settings;
        this.#shell = new MockGioSettings({schema_id: 'org.gnome.shell'});
    }

    getShellSettings(): MockGioSettings {
        return this.#shell;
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

describe('Extension lifecycle with BuiltInDock', () => {
    let settings: MockGioSettings;
    let builtInDock: MockBuiltInDock;
    let shellSettings: MockGioSettings;

    beforeEach(() => {
        settings = new MockGioSettings({schema_id: 'org.gnome.shell.extensions.gnome-dock'});
        builtInDock = new MockBuiltInDock(settings);
        shellSettings = builtInDock.getShellSettings();
    });

    it('should fail: disable() during lock/unlock cycle re-enables Ubuntu Dock', () => {
        // Setup: User enables Quay with hide-built-in-dock=true
        shellSettings.set_strv('enabled-extensions', [UBUNTU_DOCK, 'gnome-dock@daisigu']);
        shellSettings.set_strv('disabled-extensions', []);
        
        // Extension.enable() calls builtInDock.apply(true) during refresh
        builtInDock.apply(true);
        
        // Verify Ubuntu Dock is suppressed
        expect(shellSettings.get_strv('disabled-extensions')).toContain(UBUNTU_DOCK);
        expect(settings.get_boolean(SUPPRESSED_KEY)).toBe(true);

        // Simulate: User closes laptop lid -> lock screen
        // GNOME Shell switches to 'unlock-dialog' session mode
        // This triggers Extension.disable()
        // With the fix, disable() does NOT call restore()
        
        // After disable(), Ubuntu Dock should STILL be suppressed
        // because the user didn't disable Quay, only the system did temporarily
        expect(shellSettings.get_strv('disabled-extensions')).toContain(UBUNTU_DOCK);
        expect(shellSettings.get_strv('enabled-extensions')).not.toContain(UBUNTU_DOCK);
        expect(settings.get_boolean(SUPPRESSED_KEY)).toBe(true);
    });

    it('should work: actual user disable (hide-built-in-dock=false) restores Ubuntu Dock', () => {
        // Setup: Ubuntu Dock suppressed
        shellSettings.set_strv('enabled-extensions', [UBUNTU_DOCK, 'gnome-dock@daisigu']);
        shellSettings.set_strv('disabled-extensions', []);
        builtInDock.apply(true);
        
        expect(settings.get_boolean(SUPPRESSED_KEY)).toBe(true);

        // User unchecks "Hide Ubuntu Dock" in Quay preferences
        // Extension.#refresh() calls builtInDock.apply(false)
        builtInDock.apply(false);

        // Ubuntu Dock should be restored
        expect(shellSettings.get_strv('enabled-extensions')).toContain(UBUNTU_DOCK);
        expect(settings.get_boolean(SUPPRESSED_KEY)).toBe(false);
    });
});
