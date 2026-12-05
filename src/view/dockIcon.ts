// SPDX-License-Identifier: GPL-2.0-or-later

import Clutter from 'gi://Clutter';
import Graphene from 'gi://Graphene';
import Meta from 'gi://Meta';
import Shell from 'gi://Shell';
import St from 'gi://St';

import {AppMenu} from 'resource:///org/gnome/shell/ui/appMenu.js';
import * as BoxPointer from 'resource:///org/gnome/shell/ui/boxpointer.js';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import {PopupMenuManager} from 'resource:///org/gnome/shell/ui/popupMenu.js';

import type {DockItem} from '../model/dockModel.js';
import {relevantWindows} from '../model/windows.js';
import type {ClickAction, DockPosition, DockSettingsSnapshot} from '../settings.js';
import {SignalTracker} from '../signals.js';
import {runClickAction} from './actions.js';
import {bindBoxSpacing} from './boxSpacing.js';
import {animateScale, animateShift} from './hover.js';
import {iconActorStyle, iconPlateStyle, indicatorMetrics, indicatorStyle} from './style.js';

export class DockIcon {
    readonly actor: St.Widget;
    readonly appId: string;

    #app: Shell.App;
    #icon: St.Icon;
    #plate: St.Widget;
    #veil: St.Widget;
    #dot: St.Widget;
    #stack: St.BoxLayout;
    #tracker: SignalTracker;
    #appliedMetrics = '';
    #appliedPadding = -1;
    #stackSpacing = 0;
    #applyStackSpacing: () => void;
    #pressedWindow: Meta.Window | null = null;
    #click: ClickAction = 'minimize';
    #shiftClick: ClickAction = 'minimize';
    #middleClick: ClickAction = 'new-window';
    #isolate = false;
    #menu: AppMenu | null = null;
    #menuManager: PopupMenuManager;
    #menuSide = St.Side.BOTTOM;
    #builtSide = St.Side.BOTTOM;
    #onMenu: (open: boolean) => void;

    constructor(
        item: DockItem,
        snapshot: DockSettingsSnapshot,
        tracker: SignalTracker,
        orientation: Clutter.Orientation,
        onMenu: (open: boolean) => void,
    ) {
        this.appId = item.appId;
        this.#app = item.app;
        this.#tracker = tracker;
        this.#onMenu = onMenu;

        this.#icon = new St.Icon({
            gicon: item.app.get_icon(),
            x_align: Clutter.ActorAlign.CENTER,
            y_align: Clutter.ActorAlign.CENTER,
        });
        this.#plate = new St.Widget({
            style_class: 'gnome-dock-icon-plate',
            reactive: false,
            layout_manager: new Clutter.BinLayout(),
            x_align: Clutter.ActorAlign.CENTER,
            y_align: Clutter.ActorAlign.CENTER,
            x_expand: false,
            y_expand: false,
            pivot_point: new Graphene.Point({x: 0.5, y: 0.5}),
        });
        this.#veil = new St.Widget({
            style_class: 'gnome-dock-hover',
            reactive: false,
            x_expand: true,
            y_expand: true,
        });
        this.#plate.add_child(this.#icon);
        this.#plate.add_child(this.#veil);
        this.#dot = new St.Widget({
            style_class: 'gnome-dock-dot',
            reactive: false,
            x_align: Clutter.ActorAlign.CENTER,
            y_align: Clutter.ActorAlign.CENTER,
            x_expand: false,
            y_expand: false,
        });
        this.#stack = new St.BoxLayout({
            orientation,
            x_align: Clutter.ActorAlign.CENTER,
            y_align: Clutter.ActorAlign.CENTER,
            x_expand: false,
            y_expand: false,
        });
        this.#stack.add_child(this.#plate);
        this.#stack.add_child(this.#dot);
        this.#applyStackSpacing = bindBoxSpacing(
            this.#stack,
            tracker,
            this,
            () => this.#stackSpacing,
        );

        this.actor = new St.Widget({
            name: `gnome-dock-icon-${item.appId}`,
            style_class: 'gnome-dock-icon',
            reactive: true,
            track_hover: true,
            can_focus: false,
            layout_manager: new Clutter.BinLayout(),
            x_align: Clutter.ActorAlign.CENTER,
            y_align: Clutter.ActorAlign.CENTER,
            x_expand: false,
            y_expand: false,
            accessible_name: item.app.get_name(),
        });
        this.actor.add_child(this.#stack);
        this.#menuManager = new PopupMenuManager(this.actor);
        this.#tracker.connect(this.actor, 'captured-event', (_actor, eventValue) => {
            return this.#rememberFocus(eventValue);
        }, this);
        this.#addClick(Clutter.BUTTON_PRIMARY, () => {
            this.#press(false);
        });
        this.#addClick(Clutter.BUTTON_MIDDLE, () => {
            this.#press(true);
        });
        this.#addClick(Clutter.BUTTON_SECONDARY, () => {
            this.#popupMenu();
        }, true);
        this.update(item, snapshot);
    }

    get app(): Shell.App {
        return this.#app;
    }

    setOrientation(orientation: Clutter.Orientation): void {
        if (this.#stack.orientation !== orientation)
            this.#stack.orientation = orientation;
    }

    update(item: DockItem, snapshot: DockSettingsSnapshot): void {
        this.#app = item.app;
        this.actor.accessible_name = item.app.get_name();
        this.#click = snapshot.clickAction;
        this.#shiftClick = snapshot.shiftClickAction;
        this.#middleClick = snapshot.middleClickAction;
        this.#isolate = snapshot.isolateWorkspaces;
        this.#menuSide = menuSide(snapshot.position);
        this.setPivot(snapshot.position);

        const metricsKey = [
            snapshot.iconSize,
            snapshot.indicatorStyle,
            this.#stack.orientation,
            snapshot.dotSize,
            snapshot.dotRadius,
            snapshot.dashLength,
            snapshot.dashWidth,
            snapshot.dashRadius,
            snapshot.dashColor,
            snapshot.indicatorGap,
        ].join(':');
        if (metricsKey !== this.#appliedMetrics) {
            this.#icon.icon_size = snapshot.iconSize;
            this.#plate.set_size(snapshot.iconSize, snapshot.iconSize);
            this.#veil.set_size(snapshot.iconSize, snapshot.iconSize);
            const plate = iconPlateStyle(snapshot.iconSize);
            this.#plate.style = plate;
            this.#veil.style = plate;
            const metrics = indicatorMetrics(snapshot, this.#stack.orientation);
            this.#dot.set_size(metrics.width, metrics.height);
            this.#dot.style = indicatorStyle(metrics);
            this.#stackSpacing = metrics.gap;
            this.#applyStackSpacing();
            this.#appliedMetrics = metricsKey;
        }

        if (this.#appliedPadding !== snapshot.iconPadding) {
            this.actor.style = iconActorStyle(snapshot.iconPadding);
            this.#appliedPadding = snapshot.iconPadding;
        }

        const gicon = item.app.get_icon();
        if (this.#icon.gicon !== gicon)
            this.#icon.gicon = gicon;

        const showIndicator = snapshot.indicatorStyle !== 'hidden' && item.running;
        this.#dot.opacity = showIndicator ? 255 : 0;
    }

    setPivot(position: DockPosition): void {
        this.#plate.pivot_point = pivotFor(position);
    }

    applyMagnify(scale: number, shift: number, horizontal: boolean, duration: number): void {
        animateScale(this.#plate, scale, duration);
        animateShift(this.actor, shift, horizontal, duration);
    }

    destroy(): void {
        this.#destroyMenu();
        this.#tracker.disconnectOwner(this);
        this.actor.destroy();
    }

    closeMenu(): void {
        this.#menu?.close(BoxPointer.PopupAnimation.NONE);
    }

    #popupMenu(): void {
        if (this.#menu === null || this.#builtSide !== this.#menuSide) {
            this.#destroyMenu();
            const params = {
                favoritesSection: true,
                showSingleWindows: true,
            } as unknown as {favoritesSection: boolean; showSingleWindow: boolean};
            this.#menu = new AppMenu(this.actor, this.#menuSide, params);
            this.#builtSide = this.#menuSide;
            this.#menu.connect('open-state-changed', (_menu, isOpen) => {
                this.#onMenu(Boolean(isOpen));
            });
            Main.uiGroup.add_child(this.#menu.actor);
            this.#menuManager.addMenu(this.#menu);
        }
        this.#menu.setApp(this.#app);
        this.#menu.open(BoxPointer.PopupAnimation.FULL);
    }

    #destroyMenu(): void {
        const menu = this.#menu;
        this.#menu = null;
        if (menu === null)
            return;
        if (menu.isOpen)
            menu.close(BoxPointer.PopupAnimation.NONE);
        this.#menuManager.removeMenu(menu);
        menu.destroy();
    }

    #rememberFocus(eventValue: unknown): boolean {
        const event = asEvent(eventValue);
        if (!event || event.type() !== Clutter.EventType.BUTTON_PRESS)
            return Clutter.EVENT_PROPAGATE;
        const windows = relevantWindows(this.#app, this.#isolate);
        this.#pressedWindow = windows.find(window => window.has_focus()) ?? null;
        return Clutter.EVENT_PROPAGATE;
    }

    #addClick(button: number, onRecognize: () => void, onPress = false): void {
        if (typeof Clutter.ClickGesture !== 'function')
            throw new Error('[gnome-dock] Clutter.ClickGesture is unavailable');

        const gesture = new Clutter.ClickGesture({
            required_button: button,
            recognize_on_press: onPress,
        });
        this.#tracker.connect(gesture, 'recognize', () => {
            onRecognize();
        }, this);
        this.actor.add_action(gesture);
    }

    #press(middle: boolean): void {
        const event = Clutter.get_current_event();
        const shift = event ? (event.get_state() & Clutter.ModifierType.SHIFT_MASK) !== 0 : false;
        const action = middle ? this.#middleClick : (shift ? this.#shiftClick : this.#click);
        try {
            runClickAction(this.#app, action, this.#isolate, 1, this.#pressedWindow);
        } catch (error) {
            console.error(`[gnome-dock] failed to activate ${this.appId}`, error);
        }
    }
}

function pivotFor(position: DockPosition): Graphene.Point {
    switch (position) {
        case 'bottom':
            return new Graphene.Point({x: 0.5, y: 1});
        case 'top':
            return new Graphene.Point({x: 0.5, y: 0});
        case 'left':
            return new Graphene.Point({x: 0, y: 0.5});
        case 'right':
            return new Graphene.Point({x: 1, y: 0.5});
        default: {
            const unexpected: never = position;
            throw new Error(`[gnome-dock] unknown position ${String(unexpected)}`);
        }
    }
}

function menuSide(position: DockPosition): St.Side {
    switch (position) {
        case 'bottom':
            return St.Side.BOTTOM;
        case 'top':
            return St.Side.TOP;
        case 'left':
            return St.Side.LEFT;
        case 'right':
            return St.Side.RIGHT;
        default: {
            const unexpected: never = position;
            throw new Error(`[gnome-dock] unknown position ${String(unexpected)}`);
        }
    }
}

function asEvent(value: unknown): Clutter.Event | null {
    if (typeof value !== 'object' || value === null || !('type' in value))
        return null;
    const event = value as Clutter.Event;
    if (typeof event.type !== 'function')
        return null;
    return event;
}
