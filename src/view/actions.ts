// SPDX-License-Identifier: GPL-2.0-or-later

import Meta from 'gi://Meta';
import Shell from 'gi://Shell';

import {relevantWindows} from '../model/windows.js';
import type {ClickAction} from '../settings.js';

export function runClickAction(
    app: Shell.App,
    action: ClickAction,
    isolateWorkspaces: boolean,
    direction: -1 | 1 = 1,
    focusedWindow: Meta.Window | null = null,
): void {
    switch (action) {
        case 'nothing':
            return;
        case 'focus':
            app.activate();
            return;
        case 'new-window':
            if (app.can_open_new_window())
                app.open_new_window(-1);
            else
                app.activate();
            return;
        case 'quit':
            if (!app.request_quit()) {
                for (const window of app.get_windows())
                    window.kill();
            }
            return;
        case 'minimize':
            openOrMinimize(app, focusedWindow);
            return;
        case 'cycle':
            cycleWindows(app, isolateWorkspaces, direction);
            return;
        default: {
            const unexpected: never = action;
            throw new Error(`[gnome-dock] unknown action ${String(unexpected)}`);
        }
    }
}

export function switchWorkspace(direction: -1 | 1): void {
    const manager = global.workspace_manager;
    const next = manager.get_active_workspace_index() + direction;
    const workspace = manager.get_workspace_by_index(next);
    workspace?.activate(global.display.get_current_time());
}

function openOrMinimize(app: Shell.App, focusedWindow: Meta.Window | null): void {
    if (focusedWindow) {
        focusedWindow.minimize();
        return;
    }
    app.activate();
}

function cycleWindows(app: Shell.App, isolateWorkspaces: boolean, direction: -1 | 1): void {
    const windows = relevantWindows(app, isolateWorkspaces);
    if (windows.length === 0) {
        app.activate();
        return;
    }

    const focusedIndex = windows.findIndex(window => window.has_focus());
    const nextIndex = focusedIndex < 0
        ? (direction > 0 ? 0 : windows.length - 1)
        : (focusedIndex + direction + windows.length) % windows.length;
    const next = windows[nextIndex];
    if (!next) {
        app.activate();
        return;
    }
    if (next.minimized)
        next.unminimize();
    app.activate_window(next, global.display.get_current_time());
}
