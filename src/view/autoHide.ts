// SPDX-License-Identifier: GPL-2.0-or-later

import Meta from 'gi://Meta';
import Shell from 'gi://Shell';

import type {DockPosition} from '../settings.js';

export interface ScreenRect {
    x: number;
    y: number;
    width: number;
    height: number;
}

export function dockBlocked(slot: ScreenRect, monitorIndex: number): boolean {
    if (global.display.get_monitor_in_fullscreen(monitorIndex))
        return true;

    const windows = windowsOnMonitor(monitorIndex);
    const top = windows.length > 0 ? windows[windows.length - 1] : null;
    if (top === null)
        return false;

    const tracker = Shell.WindowTracker.get_default();
    const topApp = tracker.get_window_app(top);
    const focusApp = tracker.get_focus_app() ?? topApp;
    const focusWindow = focusOnMonitor();

    for (const window of windows) {
        if (!countsForHide(window, focusApp, topApp, focusWindow, tracker))
            continue;
        if (intersects(slot, window.get_frame_rect()))
            return true;
    }
    return false;
}

export function tuckedSpot(position: DockPosition, slot: ScreenRect, monitor: ScreenRect): ScreenRect {
    switch (position) {
        case 'bottom':
            return {...slot, y: monitor.y + monitor.height};
        case 'top':
            return {...slot, y: monitor.y - slot.height};
        case 'left':
            return {...slot, x: monitor.x - slot.width};
        case 'right':
            return {...slot, x: monitor.x + monitor.width};
        default: {
            const unexpected: never = position;
            throw new Error(`[gnome-dock] unknown position ${String(unexpected)}`);
        }
    }
}

export function edgeTrigger(position: DockPosition, monitor: ScreenRect, thickness: number): ScreenRect {
    switch (position) {
        case 'bottom':
            return {
                x: monitor.x,
                y: monitor.y + monitor.height - thickness,
                width: monitor.width,
                height: thickness,
            };
        case 'top':
            return {x: monitor.x, y: monitor.y, width: monitor.width, height: thickness};
        case 'left':
            return {x: monitor.x, y: monitor.y, width: thickness, height: monitor.height};
        case 'right':
            return {
                x: monitor.x + monitor.width - thickness,
                y: monitor.y,
                width: thickness,
                height: monitor.height,
            };
        default: {
            const unexpected: never = position;
            throw new Error(`[gnome-dock] unknown position ${String(unexpected)}`);
        }
    }
}

function windowsOnMonitor(monitorIndex: number): Meta.Window[] {
    const workspace = global.workspace_manager.get_active_workspace();
    const windows: Meta.Window[] = [];
    const actors = global.display.get_compositor().get_window_actors();
    for (const actor of actors) {
        const window = (actor as Meta.WindowActor).meta_window;
        if (!(window instanceof Meta.Window) || !hidesDock(window.get_window_type()))
            continue;
        if (window.minimized || !window.showing_on_its_workspace())
            continue;
        if (window.get_monitor() !== monitorIndex)
            continue;
        if (workspace !== null && !window.located_on_workspace(workspace))
            continue;
        windows.push(window);
    }
    return windows;
}

function focusOnMonitor(): Meta.Window | null {
    const window = global.display.get_focus_window();
    return window instanceof Meta.Window ? window : null;
}

function countsForHide(
    window: Meta.Window,
    focusApp: Shell.App | null,
    topApp: Shell.App | null,
    focusWindow: Meta.Window | null,
    tracker: Shell.WindowTracker,
): boolean {
    const app = tracker.get_window_app(window);
    if (app === focusApp || app === topApp)
        return true;
    if (window.is_above())
        return true;
    if (focusWindow === null)
        return false;
    return focusWindow.maximized_vertically
        && !focusWindow.maximized_horizontally
        && window.maximized_vertically
        && !window.maximized_horizontally
        && window.get_monitor() === focusWindow.get_monitor();
}

function intersects(a: ScreenRect, b: ScreenRect): boolean {
    return a.x < b.x + b.width
        && a.x + a.width > b.x
        && a.y < b.y + b.height
        && a.y + a.height > b.y;
}

function hidesDock(type: Meta.WindowType): boolean {
    switch (type) {
        case Meta.WindowType.NORMAL:
        case Meta.WindowType.DIALOG:
        case Meta.WindowType.MODAL_DIALOG:
        case Meta.WindowType.UTILITY:
        case Meta.WindowType.TOOLBAR:
            return true;
        case Meta.WindowType.DESKTOP:
        case Meta.WindowType.DOCK:
        case Meta.WindowType.MENU:
        case Meta.WindowType.SPLASHSCREEN:
        case Meta.WindowType.DROPDOWN_MENU:
        case Meta.WindowType.POPUP_MENU:
        case Meta.WindowType.TOOLTIP:
        case Meta.WindowType.NOTIFICATION:
        case Meta.WindowType.COMBO:
        case Meta.WindowType.DND:
        case Meta.WindowType.OVERRIDE_OTHER:
            return false;
        default: {
            const unexpected: never = type;
            throw new Error(`[gnome-dock] unknown window type ${String(unexpected)}`);
        }
    }
}
