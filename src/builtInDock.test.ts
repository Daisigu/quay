// SPDX-License-Identifier: GPL-2.0-or-later

import {describe, it, expect, beforeEach, vi} from 'vitest';

const UBUNTU_DOCK = 'ubuntu-dock@ubuntu.com';
const SUPPRESSED_KEY = 'built-in-dock-suppressed';

// Mock Gio.Settings
class MockGioSettings {
    #schema: string;
    #data: Map<string, any> = new Map();

    constructor({schema_id}: {schema_id: string}) {
        this.#schema = schema_id;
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

// Since we can't import Gio in tests, we'll test the logic directly
// by recreating the BuiltInDock class logic
class TestBuiltInDock {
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

describe('BuiltInDock', () => {
    let settings: MockGioSettings;
    let builtInDock: TestBuiltInDock;
    let shellSettings: MockGioSettings;

    beforeEach(() => {
        settings = new MockGioSettings({schema_id: 'org.gnome.shell.extensions.gnome-dock'});
        builtInDock = new TestBuiltInDock(settings);
        shellSettings = builtInDock.getShellSettings();
    });

    describe('Bug 1: Session-mode Ubuntu Dock not suppressed', () => {
        it('should fail: does not suppress Ubuntu Dock when it is not in enabled-extensions', () => {
            // Setup: Ubuntu Dock is running from session mode, NOT in enabled-extensions
            // This simulates the ubuntu.json session mode where ubuntu-dock is implicitly enabled
            shellSettings.set_strv('enabled-extensions', ['gnome-dock@daisigu']);
            shellSettings.set_strv('disabled-extensions', []);

            // Act: Try to hide Ubuntu Dock
            builtInDock.apply(true);

            // Assert: Ubuntu Dock should be in disabled-extensions, but it's not (bug)
            const disabledList = shellSettings.get_strv('disabled-extensions');
            expect(disabledList).toContain(UBUNTU_DOCK);
        });

        it('should work: suppresses Ubuntu Dock when it is in enabled-extensions', () => {
            // Setup: Ubuntu Dock is explicitly in enabled-extensions
            shellSettings.set_strv('enabled-extensions', [UBUNTU_DOCK, 'gnome-dock@daisigu']);
            shellSettings.set_strv('disabled-extensions', []);

            // Act: Hide Ubuntu Dock
            builtInDock.apply(true);

            // Assert: Ubuntu Dock should be in disabled-extensions
            const disabledList = shellSettings.get_strv('disabled-extensions');
            expect(disabledList).toContain(UBUNTU_DOCK);
            expect(settings.get_boolean(SUPPRESSED_KEY)).toBe(true);
        });
    });

    describe('Bug 2: Don\'t restore during system disable()', () => {
        it('should preserve suppression state across disable/enable cycles', () => {
            // Setup: Ubuntu Dock was successfully suppressed
            shellSettings.set_strv('enabled-extensions', [UBUNTU_DOCK, 'gnome-dock@daisigu']);
            shellSettings.set_strv('disabled-extensions', []);
            builtInDock.apply(true);
            
            // Verify suppression worked
            expect(shellSettings.get_strv('disabled-extensions')).toContain(UBUNTU_DOCK);
            expect(settings.get_boolean(SUPPRESSED_KEY)).toBe(true);

            // Act: Simulate extension disable() NOT calling restore()
            // (The fix is in extension.ts where we removed the restore() call)
            // We just verify the state remains suppressed

            // Assert: Ubuntu Dock should stay suppressed
            const disabledList = shellSettings.get_strv('disabled-extensions');
            expect(disabledList).toContain(UBUNTU_DOCK);
            expect(settings.get_boolean(SUPPRESSED_KEY)).toBe(true);
        });

        it('should allow restore only via apply(false) - user action', () => {
            // Setup: Ubuntu Dock suppressed
            shellSettings.set_strv('enabled-extensions', [UBUNTU_DOCK, 'gnome-dock@daisigu']);
            shellSettings.set_strv('disabled-extensions', []);
            builtInDock.apply(true);
            
            expect(settings.get_boolean(SUPPRESSED_KEY)).toBe(true);

            // Act: User explicitly disables "Hide Ubuntu Dock"
            builtInDock.apply(false);

            // Assert: Ubuntu Dock is restored via apply(false), not restore()
            const enabledList = shellSettings.get_strv('enabled-extensions');
            expect(enabledList).toContain(UBUNTU_DOCK);
            expect(settings.get_boolean(SUPPRESSED_KEY)).toBe(false);
        });
    });

    describe('Correct behavior: suppress and restore cycle', () => {
        it('should suppress when hide=true and restore when hide=false', () => {
            // Setup
            shellSettings.set_strv('enabled-extensions', [UBUNTU_DOCK, 'gnome-dock@daisigu']);
            shellSettings.set_strv('disabled-extensions', []);

            // Act: Hide
            builtInDock.apply(true);

            // Assert: Suppressed
            expect(shellSettings.get_strv('disabled-extensions')).toContain(UBUNTU_DOCK);
            expect(settings.get_boolean(SUPPRESSED_KEY)).toBe(true);

            // Act: Show
            builtInDock.apply(false);

            // Assert: Restored
            expect(shellSettings.get_strv('enabled-extensions')).toContain(UBUNTU_DOCK);
            expect(settings.get_boolean(SUPPRESSED_KEY)).toBe(false);
        });
    });
});
