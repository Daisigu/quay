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
        const settings = this.#settings;
        const dashColor = settings.get_string('dash-color');
        return {
            position: oneOf(settings.get_string('position'), POSITIONS, 'bottom'),
            iconSize: settings.get_int('icon-size'),
            spacing: settings.get_int('spacing'),
            paddingTop: settings.get_int('padding-top'),
            paddingRight: settings.get_int('padding-right'),
            paddingBottom: settings.get_int('padding-bottom'),
            paddingLeft: settings.get_int('padding-left'),
            iconPadding: settings.get_int('icon-padding'),
            edgeMargin: settings.get_int('edge-margin'),
            borderRadius: settings.get_int('border-radius'),
            backgroundOpacity: settings.get_int('background-opacity'),
            indicatorStyle: oneOf(settings.get_string('indicator-style'), INDICATOR_STYLES, 'dot'),
            dotSize: settings.get_int('dot-size'),
            dotRadius: settings.get_int('dot-radius'),
            dashLength: settings.get_int('dash-length'),
            dashWidth: settings.get_int('dash-width'),
            dashRadius: settings.get_int('dash-radius'),
            dashColor: dashColor.length > 0 ? dashColor : '#ffffff',
            indicatorGap: settings.get_int('indicator-gap'),
            hoverScale: settings.get_int('hover-scale'),
            hoverDuration: settings.get_int('hover-duration'),
            magnifySpread: settings.get_int('magnify-spread'),
            magnify: settings.get_boolean('magnify'),
            hoverHighlight: settings.get_boolean('hover-highlight'),
            showFavorites: settings.get_boolean('show-favorites'),
            showRunning: settings.get_boolean('show-running'),
            isolateWorkspaces: settings.get_boolean('isolate-workspaces'),
            showApps: settings.get_boolean('show-apps'),
            hideBuiltInDock: settings.get_boolean('hide-built-in-dock'),
            intellihide: settings.get_boolean('intellihide'),
            clickAction: oneOf(settings.get_string('click-action'), CLICK_ACTIONS, 'minimize'),
            shiftClickAction: oneOf(settings.get_string('shift-click-action'), CLICK_ACTIONS, 'minimize'),
            middleClickAction: oneOf(settings.get_string('middle-click-action'), CLICK_ACTIONS, 'new-window'),
            scrollAction: oneOf(settings.get_string('scroll-action'), SCROLL_ACTIONS, 'cycle'),
        };
    }
}

function oneOf<T extends string>(value: string, allowed: readonly T[], fallback: T): T {
    for (const item of allowed) {
        if (item === value)
            return item;
    }
    return fallback;
}
