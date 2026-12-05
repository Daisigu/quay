// SPDX-License-Identifier: GPL-2.0-or-later

import Gio from 'gi://Gio';

import {SignalTracker} from './signals.js';

export const POSITIONS = ['bottom', 'top', 'left', 'right'] as const;
export type DockPosition = typeof POSITIONS[number];

export const INDICATOR_STYLES = ['dot', 'dash', 'hidden'] as const;
export type IndicatorStyle = typeof INDICATOR_STYLES[number];

export const CLICK_ACTIONS = ['focus', 'cycle', 'minimize', 'new-window', 'quit', 'nothing'] as const;
export type ClickAction = typeof CLICK_ACTIONS[number];

export const SCROLL_ACTIONS = ['nothing', 'cycle', 'workspace'] as const;
export type ScrollAction = typeof SCROLL_ACTIONS[number];

const INT_KEYS = [
    'icon-size',
    'spacing',
    'padding-top',
    'padding-right',
    'padding-bottom',
    'padding-left',
    'icon-padding',
    'edge-margin',
    'border-radius',
    'background-opacity',
    'dot-size',
    'dot-radius',
    'dash-length',
    'dash-width',
    'dash-radius',
    'indicator-gap',
    'hover-scale',
    'hover-duration',
    'magnify-spread',
] as const;

const BOOL_KEYS = [
    'show-favorites',
    'show-running',
    'isolate-workspaces',
    'show-apps',
    'hide-built-in-dock',
    'intellihide',
    'magnify',
    'hover-highlight',
] as const;

const STRING_KEYS = [
    'position',
    'indicator-style',
    'click-action',
    'shift-click-action',
    'middle-click-action',
    'scroll-action',
    'dash-color',
] as const;

type IntKey = typeof INT_KEYS[number];
type BoolKey = typeof BOOL_KEYS[number];
type StringKey = typeof STRING_KEYS[number];
type SettingKey = IntKey | BoolKey | StringKey;

export interface DockSettingsSnapshot {
    position: DockPosition;
    iconSize: number;
    spacing: number;
    paddingTop: number;
    paddingRight: number;
    paddingBottom: number;
    paddingLeft: number;
    iconPadding: number;
    edgeMargin: number;
    borderRadius: number;
    backgroundOpacity: number;
    indicatorStyle: IndicatorStyle;
    dotSize: number;
    dotRadius: number;
    dashLength: number;
    dashWidth: number;
    dashRadius: number;
    dashColor: string;
    indicatorGap: number;
    hoverScale: number;
    hoverDuration: number;
    magnifySpread: number;
    magnify: boolean;
    hoverHighlight: boolean;
    showFavorites: boolean;
    showRunning: boolean;
    isolateWorkspaces: boolean;
    showApps: boolean;
    hideBuiltInDock: boolean;
    intellihide: boolean;
    clickAction: ClickAction;
    shiftClickAction: ClickAction;
    middleClickAction: ClickAction;
    scrollAction: ScrollAction;
}

export class DockSettings {
    #settings: Gio.Settings;

    constructor(settings: Gio.Settings, tracker: SignalTracker, onChanged: () => void) {
        this.#settings = settings;
        tracker.connect(settings, 'changed', () => {
            onChanged();
        }, this);
    }

    getSnapshot(): DockSettingsSnapshot {
        const snapshot: DockSettingsSnapshot = {
            position: 'bottom',
            iconSize: 0,
            spacing: 0,
            paddingTop: 0,
            paddingRight: 0,
            paddingBottom: 0,
            paddingLeft: 0,
            iconPadding: 0,
            edgeMargin: 0,
            borderRadius: 0,
            backgroundOpacity: 0,
            indicatorStyle: 'dot',
            dotSize: 6,
            dotRadius: 6,
            dashLength: 20,
            dashWidth: 4,
            dashRadius: 4,
            dashColor: '#ffffff',
            indicatorGap: 4,
            hoverScale: 200,
            hoverDuration: 140,
            magnifySpread: 3,
            magnify: true,
            hoverHighlight: true,
            showFavorites: true,
            showRunning: true,
            isolateWorkspaces: false,
            showApps: true,
            hideBuiltInDock: true,
            intellihide: true,
            clickAction: 'minimize',
            shiftClickAction: 'minimize',
            middleClickAction: 'new-window',
            scrollAction: 'cycle',
        };

        for (const key of INT_KEYS)
            this.#readInt(snapshot, key);
        for (const key of BOOL_KEYS)
            this.#readBool(snapshot, key);
        for (const key of STRING_KEYS)
            this.#readString(snapshot, key);

        return snapshot;
    }

    #readInt(snapshot: DockSettingsSnapshot, key: IntKey): void {
        const value = this.#settings.get_int(key);
        switch (key) {
            case 'icon-size':
                snapshot.iconSize = value;
                break;
            case 'spacing':
                snapshot.spacing = value;
                break;
            case 'padding-top':
                snapshot.paddingTop = value;
                break;
            case 'padding-right':
                snapshot.paddingRight = value;
                break;
            case 'padding-bottom':
                snapshot.paddingBottom = value;
                break;
            case 'padding-left':
                snapshot.paddingLeft = value;
                break;
            case 'icon-padding':
                snapshot.iconPadding = value;
                break;
            case 'edge-margin':
                snapshot.edgeMargin = value;
                break;
            case 'border-radius':
                snapshot.borderRadius = value;
                break;
            case 'background-opacity':
                snapshot.backgroundOpacity = value;
                break;
            case 'dot-size':
                snapshot.dotSize = value;
                break;
            case 'dot-radius':
                snapshot.dotRadius = value;
                break;
            case 'dash-length':
                snapshot.dashLength = value;
                break;
            case 'dash-width':
                snapshot.dashWidth = value;
                break;
            case 'dash-radius':
                snapshot.dashRadius = value;
                break;
            case 'indicator-gap':
                snapshot.indicatorGap = value;
                break;
            case 'hover-scale':
                snapshot.hoverScale = value;
                break;
            case 'hover-duration':
                snapshot.hoverDuration = value;
                break;
            case 'magnify-spread':
                snapshot.magnifySpread = value;
                break;
            default: {
                const unexpected: never = key;
                throw new Error(`[gnome-dock] unknown key ${String(unexpected)}`);
            }
        }
    }

    #readBool(snapshot: DockSettingsSnapshot, key: BoolKey): void {
        const value = this.#settings.get_boolean(key);
        switch (key) {
            case 'show-favorites':
                snapshot.showFavorites = value;
                break;
            case 'show-running':
                snapshot.showRunning = value;
                break;
            case 'isolate-workspaces':
                snapshot.isolateWorkspaces = value;
                break;
            case 'show-apps':
                snapshot.showApps = value;
                break;
            case 'hide-built-in-dock':
                snapshot.hideBuiltInDock = value;
                break;
            case 'intellihide':
                snapshot.intellihide = value;
                break;
            case 'magnify':
                snapshot.magnify = value;
                break;
            case 'hover-highlight':
                snapshot.hoverHighlight = value;
                break;
            default: {
                const unexpected: never = key;
                throw new Error(`[gnome-dock] unknown key ${String(unexpected)}`);
            }
        }
    }

    #readString(snapshot: DockSettingsSnapshot, key: StringKey): void {
        const value = this.#settings.get_string(key);
        switch (key) {
            case 'position':
                snapshot.position = oneOf(value, POSITIONS, 'bottom');
                break;
            case 'indicator-style':
                snapshot.indicatorStyle = oneOf(value, INDICATOR_STYLES, 'dot');
                break;
            case 'click-action':
                snapshot.clickAction = oneOf(value, CLICK_ACTIONS, 'minimize');
                break;
            case 'shift-click-action':
                snapshot.shiftClickAction = oneOf(value, CLICK_ACTIONS, 'minimize');
                break;
            case 'middle-click-action':
                snapshot.middleClickAction = oneOf(value, CLICK_ACTIONS, 'new-window');
                break;
            case 'scroll-action':
                snapshot.scrollAction = oneOf(value, SCROLL_ACTIONS, 'cycle');
                break;
            case 'dash-color':
                snapshot.dashColor = value.length > 0 ? value : '#ffffff';
                break;
            default: {
                const unexpected: never = key;
                throw new Error(`[gnome-dock] unknown key ${String(unexpected)}`);
            }
        }
    }
}

function oneOf<T extends string>(value: string, allowed: readonly T[], fallback: T): T {
    for (const item of allowed) {
        if (item === value)
            return item;
    }
    return fallback;
}

export type {SettingKey};
