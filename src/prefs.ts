// SPDX-License-Identifier: GPL-2.0-or-later

import Adw from 'gi://Adw?version=1';
import Gdk from 'gi://Gdk?version=4.0';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import Gtk from 'gi://Gtk?version=4.0';

import {ExtensionPreferences} from 'resource:///org/gnome/Shell/Extensions/js/extensions/prefs.js';

import {BuiltInDock} from './builtInDock.js';

import {
    CLICK_ACTIONS,
    type ClickAction,
    INDICATOR_STYLES,
    type IndicatorStyle,
    POSITIONS,
    type DockPosition,
    SCROLL_ACTIONS,
    type ScrollAction,
} from './settings.js';

type Gettext = (message: string) => string;

function positionLabels(_: Gettext): Record<DockPosition, string> {
    return {
        bottom: _('Bottom'),
        top: _('Top'),
        left: _('Left'),
        right: _('Right'),
    };
}

function indicatorLabels(_: Gettext): Record<IndicatorStyle, string> {
    return {
        dot: _('Dot'),
        dash: _('Dash'),
        hidden: _('Hidden'),
    };
}

function clickLabels(_: Gettext): Record<ClickAction, string> {
    return {
        focus: _('Open or raise'),
        cycle: _('Cycle windows'),
        minimize: _('Open or minimize'),
        'new-window': _('New window'),
        quit: _('Quit'),
        nothing: _('Nothing'),
    };
}

function scrollLabels(_: Gettext): Record<ScrollAction, string> {
    return {
        nothing: _('Nothing'),
        cycle: _('Cycle windows'),
        workspace: _('Switch workspace'),
    };
}

export default class GnomeDockPreferences extends ExtensionPreferences {
    fillPreferencesWindow(window: Adw.PreferencesWindow): Promise<void> {
        this.initTranslations();
        const _ = (message: string): string => this.gettext(message);
        const settings = this.getSettings();
        const builtIn = new BuiltInDock(settings);
        builtIn.apply(settings.get_boolean('hide-built-in-dock'));
        settings.connect('changed::hide-built-in-dock', () => {
            builtIn.apply(settings.get_boolean('hide-built-in-dock'));
        });
        window.add(dockPage(settings, _));
        window.add(lookPage(settings, _));
        window.add(hoverPage(settings, _));
        window.add(clickPage(settings, _));
        return Promise.resolve();
    }
}

function dockPage(settings: Gio.Settings, _: Gettext): Adw.PreferencesPage {
    const page = new Adw.PreferencesPage({
        title: _('Quay'),
        icon_name: 'user-desktop-symbolic',
    });
    const place = new Adw.PreferencesGroup({title: _('Position')});
    addChoice(place, settings, 'position', _('Screen edge'), POSITIONS, positionLabels(_));
    addSpin(place, settings, 'edge-margin', _('Margin from the edge'));
    page.add(place);

    const hide = new Adw.PreferencesGroup({title: _('Hiding')});
    addSwitch(
        hide,
        settings,
        'intellihide',
        _('Hide under windows'),
        _('Only when the focused window covers the dock. The dock stays while the pointer is on it'),
    );
    page.add(hide);

    const contents = new Adw.PreferencesGroup({title: _('Contents')});
    addSwitch(contents, settings, 'show-favorites', _('Favorites'), _('Pinned applications'));
    addSwitch(contents, settings, 'show-running', _('Running'), _('Applications with windows that are not pinned'));
    addSwitch(
        contents,
        settings,
        'isolate-workspaces',
        _('This workspace only'),
        _('Windows on other workspaces show no indicator and stay out of the list'),
    );
    addSwitch(contents, settings, 'show-apps', _('Applications button'), _('Opens the applications overview'));
    page.add(contents);

    const other = new Adw.PreferencesGroup({title: _('Built-in dock')});
    addSwitch(other, settings, 'hide-built-in-dock', _('Hide Ubuntu Dock'), _('While this extension is enabled'));
    page.add(other);
    return page;
}

function lookPage(settings: Gio.Settings, _: Gettext): Adw.PreferencesPage {
    const page = new Adw.PreferencesPage({
        title: _('Appearance'),
        icon_name: 'preferences-desktop-appearance-symbolic',
    });
    const icons = new Adw.PreferencesGroup({title: _('Icons')});
    addSpin(icons, settings, 'icon-size', _('Size'));
    addSpin(icons, settings, 'spacing', _('Spacing'));
    addSpin(icons, settings, 'icon-padding', _('Inner padding'));
    page.add(icons);

    const indicator = new Adw.PreferencesGroup({title: _('Indicator')});
    addChoice(indicator, settings, 'indicator-style', _('Style'), INDICATOR_STYLES, indicatorLabels(_));
    addSpin(indicator, settings, 'indicator-gap', _('Gap from the icon'));
    page.add(indicator);

    const dot = new Adw.PreferencesGroup({title: _('Dot')});
    addSpin(dot, settings, 'dot-size', _('Size'));
    addSpin(dot, settings, 'dot-radius', _('Corner radius'));
    page.add(dot);

    const dash = new Adw.PreferencesGroup({title: _('Dash')});
    addSpin(dash, settings, 'dash-length', _('Length'));
    addSpin(dash, settings, 'dash-width', _('Thickness'));
    addSpin(dash, settings, 'dash-radius', _('Corner radius'));
    addColor(dash, settings, 'dash-color', _('Color'));
    page.add(dash);

    const panel = new Adw.PreferencesGroup({title: _('Panel')});
    addSpin(panel, settings, 'padding-top', _('Top padding'));
    addSpin(panel, settings, 'padding-right', _('Right padding'));
    addSpin(panel, settings, 'padding-bottom', _('Bottom padding'));
    addSpin(panel, settings, 'padding-left', _('Left padding'));
    addSpin(panel, settings, 'border-radius', _('Corner radius'));
    addSpin(panel, settings, 'background-opacity', _('Background opacity'), _('Percent'));
    page.add(panel);
    return page;
}

function hoverPage(settings: Gio.Settings, _: Gettext): Adw.PreferencesPage {
    const page = new Adw.PreferencesPage({
        title: _('Hover'),
        icon_name: 'find-location-symbolic',
    });
    const wave = new Adw.PreferencesGroup({title: _('Wave')});
    addSwitch(
        wave,
        settings,
        'magnify',
        _('Magnify'),
        _('The icon under the pointer grows on a cosine, and neighbors grow less. The row does not slide'),
    );
    addSpin(wave, settings, 'hover-scale', _('Maximum'), _('Percent. 100 leaves the size unchanged'));
    addSpin(wave, settings, 'magnify-spread', _('Width'), _('How far the wave reaches, in icon sizes'));
    addSpin(wave, settings, 'hover-duration', _('Return'), _('Milliseconds until the icons settle back'));
    page.add(wave);

    const plate = new Adw.PreferencesGroup({title: _('Highlight')});
    addSwitch(plate, settings, 'hover-highlight', _('Gray background'), _('Rectangle behind the icon on hover'));
    page.add(plate);
    return page;
}

function clickPage(settings: Gio.Settings, _: Gettext): Adw.PreferencesPage {
    const page = new Adw.PreferencesPage({
        title: _('Clicks'),
        icon_name: 'input-mouse-symbolic',
    });
    const buttons = new Adw.PreferencesGroup({title: _('Buttons')});
    addChoice(buttons, settings, 'click-action', _('Left click'), CLICK_ACTIONS, clickLabels(_));
    addChoice(buttons, settings, 'shift-click-action', _('Shift and left click'), CLICK_ACTIONS, clickLabels(_));
    addChoice(buttons, settings, 'middle-click-action', _('Middle click'), CLICK_ACTIONS, clickLabels(_));
    page.add(buttons);

    const wheel = new Adw.PreferencesGroup({title: _('Scroll wheel')});
    addChoice(wheel, settings, 'scroll-action', _('Scroll'), SCROLL_ACTIONS, scrollLabels(_));
    page.add(wheel);
    return page;
}

function addColor(
    group: Adw.PreferencesGroup,
    settings: Gio.Settings,
    key: string,
    title: string,
): void {
    const row = new Adw.ActionRow({title});
    const button = new Gtk.ColorDialogButton({
        dialog: new Gtk.ColorDialog(),
        rgba: rgbaFrom(settings.get_string(key)),
        valign: Gtk.Align.CENTER,
    });
    let updating = false;
    button.connect('notify::rgba', () => {
        if (updating)
            return;
        const next = button.rgba.to_string();
        if (settings.get_string(key) !== next)
            settings.set_string(key, next);
    });
    settings.connect(`changed::${key}`, () => {
        updating = true;
        button.rgba = rgbaFrom(settings.get_string(key));
        updating = false;
    });
    row.add_suffix(button);
    group.add(row);
}

function rgbaFrom(spec: string): Gdk.RGBA {
    const color = new Gdk.RGBA();
    if (!color.parse(spec))
        color.parse('#ffffff');
    return color;
}

function addSpin(
    group: Adw.PreferencesGroup,
    settings: Gio.Settings,
    key: string,
    title: string,
    subtitle: string | null = null,
): void {
    const {min, max} = intRange(settings, key);
    const row = new Adw.SpinRow({
        title,
        subtitle,
        adjustment: new Gtk.Adjustment({
            lower: min,
            upper: max,
            step_increment: 1,
            page_increment: 1,
            value: settings.get_int(key),
        }),
        digits: 0,
        snap_to_ticks: true,
    });
    settings.bind(key, row, 'value', Gio.SettingsBindFlags.DEFAULT);
    group.add(row);
}

function addSwitch(
    group: Adw.PreferencesGroup,
    settings: Gio.Settings,
    key: string,
    title: string,
    subtitle: string,
): void {
    const row = new Adw.SwitchRow({
        title,
        subtitle,
        active: settings.get_boolean(key),
    });
    settings.bind(key, row, 'active', Gio.SettingsBindFlags.DEFAULT);
    group.add(row);
}

function addChoice<T extends string>(
    group: Adw.PreferencesGroup,
    settings: Gio.Settings,
    key: string,
    title: string,
    nicks: readonly T[],
    labels: Record<T, string>,
): void {
    const row = new Adw.ComboRow({
        title,
        model: Gtk.StringList.new(nicks.map(nick => labels[nick])),
        selected: selectedIndex(settings, key, nicks),
    });
    let updating = false;
    row.connect('notify::selected', () => {
        if (updating)
            return;
        const nick = nicks[row.selected];
        if (nick === undefined || settings.get_string(key) === nick)
            return;
        settings.set_string(key, nick);
    });
    settings.connect(`changed::${key}`, () => {
        const index = selectedIndex(settings, key, nicks);
        if (row.selected === index)
            return;
        updating = true;
        row.selected = index;
        updating = false;
    });
    group.add(row);
}

function selectedIndex<T extends string>(settings: Gio.Settings, key: string, nicks: readonly T[]): number {
    const index = nicks.indexOf(settings.get_string(key) as T);
    return index < 0 ? 0 : index;
}

function intRange(settings: Gio.Settings, key: string): {min: number; max: number} {
    const schemaKey = settings.settings_schema.get_key(key);
    if (schemaKey === null)
        throw new Error(`[gnome-dock] missing key ${key}`);

    const unpacked: unknown = schemaKey.get_range().deepUnpack();
    if (!Array.isArray(unpacked) || unpacked[0] !== 'range')
        throw new Error(`[gnome-dock] key ${key} has no range`);

    const inner: unknown = unpacked[1];
    const bounds: unknown = inner instanceof GLib.Variant ? inner.deepUnpack() : inner;
    if (!Array.isArray(bounds))
        throw new Error(`[gnome-dock] key ${key} has no range`);

    const [min, max] = bounds as unknown[];
    if (typeof min !== 'number' || typeof max !== 'number')
        throw new Error(`[gnome-dock] key ${key} range is not numeric`);
    return {min, max};
}
