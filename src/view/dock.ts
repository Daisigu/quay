// SPDX-License-Identifier: GPL-2.0-or-later

import Clutter from 'gi://Clutter';
import GLib from 'gi://GLib';
import Meta from 'gi://Meta';
import Shell from 'gi://Shell';
import St from 'gi://St';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import {translate} from '../i18n.js';
import type {DockItem} from '../model/dockModel.js';
import type {DockSettingsSnapshot} from '../settings.js';
import {SignalTracker} from '../signals.js';
import {dockBlocked} from './autoHide.js';
import {bindBoxSpacing} from './boxSpacing.js';
import {DockIcon} from './dockIcon.js';
import {
    approachGap,
    barOrientation,
    containsPoint,
    edgeTrigger,
    growAway,
    iconStackOrientation,
    placeOn,
    tuckedSpot,
    type ScreenRect,
} from './edge.js';
import {asEvent} from './event.js';
import {edgeTriggerReactive, shouldTuckDock} from './hidePolicy.js';
import {animatePosition} from './hover.js';
import {IconFace} from './iconFace.js';
import {magnifySamples} from './magnify.js';
import {consumeScroll} from './scroll.js';
import {dockActorStyle, iconActorStyle} from './style.js';

const EDGE_PX = 8;
const HIDE_DELAY_MS = 400;

export class Dock {
    readonly actor: St.Widget;
    readonly trigger: St.Widget;

    #box: St.BoxLayout;
    #icons = new Map<Clutter.Actor, DockIcon>();
    #tracker: SignalTracker;
    #iconOrientation: Clutter.Orientation = Clutter.Orientation.VERTICAL;
    #appliedStyle = '';
    #spacing = 0;
    #applySpacing: () => void;
    #reportedZeroSize = false;
    #scrollAccum = 0;
    #snapshot: DockSettingsSnapshot | null = null;
    #magnified = false;
    #homeX = 0;
    #homeY = 0;
    #slotWidth = 0;
    #slotHeight = 0;
    #monitorIndex = 0;
    #monitorRect: ScreenRect = {x: 0, y: 0, width: 0, height: 0};
    #pointerInside = false;
    #shown = true;
    #overview = false;
    #menusOpen = 0;
    #appliedX = Number.NaN;
    #appliedY = Number.NaN;
    #placed = false;
    #hideTimeout = 0;
    #appsButton: St.Widget;
    #appsFace: IconFace;

    constructor(tracker: SignalTracker) {
        this.#tracker = tracker;
        this.#box = new St.BoxLayout({
            orientation: Clutter.Orientation.HORIZONTAL,
            x_expand: true,
            y_expand: true,
            x_align: Clutter.ActorAlign.CENTER,
            y_align: Clutter.ActorAlign.CENTER,
            clip_to_allocation: false,
        });
        this.#appsFace = new IconFace('view-app-grid-symbolic');
        this.#appsButton = new St.Widget({
            name: 'gnome-dock-apps',
            style_class: 'gnome-dock-icon',
            reactive: true,
            track_hover: true,
            can_focus: false,
            layout_manager: new Clutter.BinLayout(),
            x_align: Clutter.ActorAlign.CENTER,
            y_align: Clutter.ActorAlign.CENTER,
            x_expand: false,
            y_expand: false,
            accessible_name: translate('Applications'),
        });
        this.#appsButton.add_child(this.#appsFace.plate);
        this.#addAppsClick();

        this.actor = new St.Widget({
            name: 'gnome-dock',
            style_class: 'gnome-dock',
            reactive: true,
            track_hover: true,
            layout_manager: new Clutter.BinLayout(),
            x_expand: false,
            y_expand: false,
            clip_to_allocation: false,
        });
        this.actor.add_child(this.#box);
        this.trigger = new St.Widget({
            name: 'gnome-dock-edge',
            reactive: true,
            track_hover: true,
            can_focus: false,
        });
        this.#applySpacing = bindBoxSpacing(this.#box, tracker, this, () => this.#spacing);
        tracker.connect(this.actor, 'captured-event', (_actor, event) => {
            return this.#onCaptured(event);
        }, this);
        tracker.connect(this.actor, 'notify::hover', () => {
            this.#onPointer();
        }, this);
        tracker.connect(this.trigger, 'notify::hover', () => {
            this.#onPointer();
        }, this);
        tracker.connect(global.stage, 'captured-event', (_stage, event) => {
            this.#onStageMotion(event);
            return Clutter.EVENT_PROPAGATE;
        }, this);
        tracker.connect(Main.overview, 'showing', () => {
            this.#setOverview(true);
        }, this);
        tracker.connect(Main.overview, 'hiding', () => {
            this.#setOverview(false);
        }, this);
        if (Main.overview.visible)
            this.#overview = true;
        this.#watchWindows();
    }

    update(items: DockItem[], snapshot: DockSettingsSnapshot): void {
        this.#snapshot = snapshot;
        this.#appsFace.setPivot(snapshot.position);
        this.#syncOrientation(snapshot.position);

        const style = dockActorStyle(snapshot);
        if (style !== this.#appliedStyle) {
            this.actor.style = style;
            this.#appliedStyle = style;
        }

        if (snapshot.spacing !== this.#spacing) {
            this.#spacing = snapshot.spacing;
            this.#applySpacing();
        }

        const nextIds = new Set(items.map(item => item.appId));
        for (const icon of [...this.#icons.values()]) {
            if (nextIds.has(icon.appId))
                continue;
            this.#box.remove_child(icon.actor);
            this.#icons.delete(icon.actor);
            icon.destroy();
        }

        items.forEach((item, index) => {
            const existing = this.#iconForId(item.appId);
            if (existing) {
                existing.setOrientation(this.#iconOrientation);
                existing.update(item, snapshot);
                this.#box.set_child_at_index(existing.actor, index);
                return;
            }

            const icon = new DockIcon(
                item,
                snapshot,
                this.#tracker,
                this.#iconOrientation,
                open => {
                    this.#onMenu(open);
                },
            );
            this.#icons.set(icon.actor, icon);
            this.#box.insert_child_at_index(icon.actor, index);
        });

        this.#syncApps(snapshot, items.length);
        this.#syncHighlight(snapshot.hoverHighlight);
        this.#magnified = false;
        this.#paintMagnify(null, 0);
        this.#place(snapshot);
    }

    destroy(): void {
        if (this.#hideTimeout !== 0) {
            GLib.source_remove(this.#hideTimeout);
            this.#hideTimeout = 0;
        }
        for (const icon of this.#icons.values())
            icon.destroy();
        this.#icons.clear();
        this.trigger.destroy();
        this.actor.destroy();
    }

    #syncHighlight(show: boolean): void {
        if (show)
            this.actor.remove_style_class_name('gnome-dock-no-highlight');
        else
            this.actor.add_style_class_name('gnome-dock-no-highlight');
    }

    #syncOrientation(position: DockSettingsSnapshot['position']): void {
        const orientation = barOrientation(position);
        if (this.#box.orientation === orientation)
            return;
        this.#box.orientation = orientation;
        this.#iconOrientation = iconStackOrientation(position);
        for (const icon of this.#icons.values())
            icon.setOrientation(this.#iconOrientation);
    }

    #syncApps(snapshot: DockSettingsSnapshot, count: number): void {
        const parent = this.#appsButton.get_parent();
        if (!snapshot.showApps) {
            if (parent === this.#box)
                this.#box.remove_child(this.#appsButton);
            return;
        }

        if (parent !== this.#box)
            this.#box.add_child(this.#appsButton);
        this.#appsButton.style = iconActorStyle(snapshot.iconPadding);
        this.#appsFace.layout(snapshot.iconSize);
        this.#box.set_child_at_index(this.#appsButton, count);
    }

    #addAppsClick(): void {
        if (typeof Clutter.ClickGesture !== 'function')
            throw new Error('[gnome-dock] Clutter.ClickGesture is unavailable');

        const gesture = new Clutter.ClickGesture({
            required_button: Clutter.BUTTON_PRIMARY,
        });
        this.#tracker.connect(gesture, 'recognize', () => {
            Main.overview.showApps();
        }, this);
        this.#appsButton.add_action(gesture);
    }

    #trackMagnify(): void {
        const snapshot = this.#snapshot;
        const active = snapshot !== null
            && this.#shown
            && !this.#overview
            && snapshot.magnify
            && snapshot.hoverScale > 100
            && this.#pointerOnIcons(snapshot);
        if (!active) {
            if (!this.#magnified)
                return;
            this.#magnified = false;
            this.#paintMagnify(null, snapshot?.hoverDuration ?? 0);
            return;
        }
        this.#magnified = true;
        const [pointerX, pointerY] = global.get_pointer();
        const horizontal = this.#box.orientation === Clutter.Orientation.HORIZONTAL;
        this.#paintMagnify(horizontal ? pointerX : pointerY, 0);
    }

    #paintMagnify(cursor: number | null, duration: number): void {
        const snapshot = this.#snapshot;
        const horizontal = this.#box.orientation === Clutter.Orientation.HORIZONTAL;
        const children = this.#box.get_children();
        const centers = cursor === null ? null : this.#restingCenters(horizontal);
        const scales = cursor === null || centers === null || snapshot === null
            ? children.map(() => 1)
            : magnifySamples(
                cursor,
                centers,
                this.#waveRange(snapshot, horizontal),
                snapshot.hoverScale / 100,
            );
        children.forEach((child, index) => {
            const scale = scales[index] ?? 1;
            if (child === this.#appsButton) {
                this.#appsFace.applyScale(scale, duration);
                return;
            }
            this.#icons.get(child)?.applyScale(scale, duration);
        });
    }

    #waveRange(snapshot: DockSettingsSnapshot, horizontal: boolean): number {
        const children = this.#box.get_children();
        const first = children[0];
        const stride = first === undefined
            ? snapshot.iconSize
            : (horizontal ? first.width : first.height) + this.#spacing;
        return Math.max(snapshot.iconSize, stride * Math.max(1, snapshot.magnifySpread - 0.35));
    }

    #restingCenters(horizontal: boolean): number[] | null {
        const centers = this.#box.get_children().map(child => this.#restingCenter(child, horizontal));
        if (centers.length === 0)
            return null;
        const min = Math.min(...centers);
        const max = Math.max(...centers);
        if (centers.length > 1 && max - min < 1)
            return null;
        return centers;
    }

    #restingCenter(child: Clutter.Actor, horizontal: boolean): number {
        const [x, y] = child.get_transformed_position();
        if (horizontal)
            return x + child.width / 2;
        return y + child.height / 2;
    }

    #onCaptured(eventValue: unknown): boolean {
        const event = asEvent(eventValue);
        if (event) {
            const type = event.type();
            if (type === Clutter.EventType.MOTION
                || type === Clutter.EventType.ENTER
                || type === Clutter.EventType.LEAVE)
                this.#onPointer();
        }
        try {
            const snapshot = this.#snapshot;
            const consumed = consumeScroll(
                eventValue,
                snapshot?.scrollAction ?? 'cycle',
                this.#scrollAccum,
                snapshot?.isolateWorkspaces ?? false,
                scrollEvent => this.#appForEvent(scrollEvent),
            );
            this.#scrollAccum = consumed.accum;
            return consumed.stop ? Clutter.EVENT_STOP : Clutter.EVENT_PROPAGATE;
        } catch (error) {
            console.error('[gnome-dock] scroll failed', error);
            return Clutter.EVENT_PROPAGATE;
        }
    }

    #appForEvent(event: Clutter.Event): Shell.App | null {
        let actor: Clutter.Actor | null = event.get_source();
        while (actor) {
            const icon = this.#icons.get(actor);
            if (icon)
                return icon.app;
            actor = actor.get_parent();
        }
        return null;
    }

    #place(snapshot: DockSettingsSnapshot): void {
        const monitor = Main.layoutManager.primaryMonitor;
        if (!monitor)
            return;

        const workspace = global.workspace_manager.get_active_workspace();
        if (!workspace)
            return;

        const area = workspace.get_work_area_for_monitor(monitor.index);
        // set_size() sticks. Measuring after a side dock would keep that tall strip.
        this.actor.set_size(-1, -1);
        const [, contentWidth] = this.#box.get_preferred_width(-1);
        const [, contentHeight] = this.#box.get_preferred_height(-1);
        const width = Math.ceil(contentWidth + snapshot.paddingLeft + snapshot.paddingRight);
        const height = Math.ceil(contentHeight + snapshot.paddingTop + snapshot.paddingBottom);
        if (width <= 0 || height <= 0) {
            if (!this.#reportedZeroSize) {
                console.log('[gnome-dock] zero size, position not updated');
                this.#reportedZeroSize = true;
            }
            return;
        }

        const spot = placeOn(
            snapshot.position,
            {x: area.x, y: area.y, width: area.width, height: area.height},
            {width, height},
            snapshot.edgeMargin,
        );
        this.actor.set_size(width, height);
        this.#homeX = Math.round(spot.x);
        this.#homeY = Math.round(spot.y);
        this.#slotWidth = width;
        this.#slotHeight = height;
        this.#monitorIndex = monitor.index;
        this.#monitorRect = {x: monitor.x, y: monitor.y, width: monitor.width, height: monitor.height};
        const edge = edgeTrigger(snapshot.position, this.#monitorRect, EDGE_PX);
        this.trigger.set_position(edge.x, edge.y);
        this.trigger.set_size(edge.width, edge.height);
        this.#syncVisibility(this.#placed);
        this.#placed = true;
    }

    #watchWindows(): void {
        const display = global.display;
        this.#tracker.connect(display, 'in-fullscreen-changed', () => {
            this.#syncVisibility(true);
        }, this);
        this.#tracker.connect(display, 'notify::focus-window', () => {
            this.#syncVisibility(true);
        }, this);
        this.#tracker.connect(display, 'restacked', () => {
            this.#syncVisibility(true);
        }, this);
        this.#tracker.connect(display, 'window-created', (...args) => {
            for (const arg of args) {
                if (arg instanceof Meta.Window)
                    this.#watchWindow(arg);
            }
            this.#syncVisibility(true);
        }, this);
        for (const actor of display.get_compositor().get_window_actors())
            this.#watchWindow((actor as Meta.WindowActor).meta_window);
    }

    #watchWindow(window: Meta.Window | null): void {
        if (!(window instanceof Meta.Window))
            return;
        const refresh = (): void => {
            this.#syncVisibility(true);
        };
        this.#tracker.connect(window, 'position-changed', refresh, this);
        this.#tracker.connect(window, 'size-changed', refresh, this);
        this.#tracker.connect(window, 'notify::minimized', refresh, this);
    }

    #onPointer(): void {
        if (this.#overview)
            return;
        if (this.#pointerOver() || this.#menusOpen > 0) {
            const entered = !this.#pointerInside;
            this.#pointerInside = true;
            this.#cancelHide();
            if (entered)
                this.#syncVisibility(true);
            return;
        }
        if (!this.#pointerInside || this.#hideTimeout !== 0)
            return;
        this.#hideTimeout = GLib.timeout_add(GLib.PRIORITY_DEFAULT, HIDE_DELAY_MS, () => {
            this.#hideTimeout = 0;
            if (this.#pointerOver() || this.#menusOpen > 0)
                return GLib.SOURCE_REMOVE;
            this.#pointerInside = false;
            this.#syncVisibility(true);
            return GLib.SOURCE_REMOVE;
        });
    }

    #onStageMotion(eventValue: unknown): void {
        const event = asEvent(eventValue);
        if (!event)
            return;
        const type = event.type();
        if (type !== Clutter.EventType.MOTION
            && type !== Clutter.EventType.ENTER
            && type !== Clutter.EventType.LEAVE)
            return;
        this.#trackMagnify();
    }

    #pointerOnIcons(snapshot: DockSettingsSnapshot): boolean {
        const bounds = childBounds(this.#box.get_children());
        if (bounds === null)
            return false;
        const [x, y] = global.get_pointer();
        const rise = snapshot.iconSize * Math.max(0, snapshot.hoverScale / 100 - 1);
        return containsPoint(x, y, growAway(snapshot.position, bounds, rise));
    }

    #pointerOver(): boolean {
        const [x, y] = global.get_pointer();
        const [ax, ay] = this.actor.get_position();
        if (containsPoint(x, y, {x: ax, y: ay, width: this.actor.width, height: this.actor.height}))
            return true;
        const [tx, ty] = this.trigger.get_position();
        if (containsPoint(x, y, {x: tx, y: ty, width: this.trigger.width, height: this.trigger.height}))
            return true;
        const snapshot = this.#snapshot;
        if (snapshot === null || !this.#shown)
            return false;
        return containsPoint(x, y, approachGap(
            snapshot.position,
            {x: this.#homeX, y: this.#homeY},
            {width: this.#slotWidth, height: this.#slotHeight},
            this.#monitorRect,
        ));
    }

    #cancelHide(): void {
        if (this.#hideTimeout === 0)
            return;
        GLib.source_remove(this.#hideTimeout);
        this.#hideTimeout = 0;
    }

    #syncVisibility(animate: boolean): void {
        const snapshot = this.#snapshot;
        if (snapshot === null || this.#slotWidth <= 0 || this.#slotHeight <= 0)
            return;
        if (this.#overview) {
            this.actor.hide();
            this.trigger.hide();
            return;
        }
        const fullscreen = global.display.get_monitor_in_fullscreen(this.#monitorIndex);
        this.actor.show();
        this.trigger.reactive = edgeTriggerReactive(snapshot.intellihide, fullscreen);
        if (fullscreen) {
            this.trigger.hide();
            if (this.#pointerInside) {
                this.#pointerInside = false;
                this.#cancelHide();
            }
        } else {
            this.trigger.show();
        }
        const slot = {x: this.#homeX, y: this.#homeY, width: this.#slotWidth, height: this.#slotHeight};
        const tuck = shouldTuckDock({
            intellihide: snapshot.intellihide,
            menusOpen: this.#menusOpen,
            pointerInside: this.#pointerInside,
            monitorFullscreen: fullscreen,
            blocked: dockBlocked(slot, this.#monitorIndex),
        });
        const appeared = tuck !== !this.#shown;
        this.#shown = !tuck;
        if (tuck) {
            this.#magnified = false;
            this.#paintMagnify(null, 0);
        }
        this.actor.clip_to_allocation = tuck;
        this.#box.clip_to_allocation = tuck;
        const spot = tuck
            ? tuckedSpot(snapshot.position, slot, this.#monitorRect)
            : slot;
        const x = Math.round(spot.x);
        const y = Math.round(spot.y);
        this.actor.set_size(this.#slotWidth, this.#slotHeight);
        if (x === this.#appliedX && y === this.#appliedY)
            return;
        this.#appliedX = x;
        this.#appliedY = y;
        animatePosition(this.actor, x, y, animate && appeared ? 180 : 0);
    }

    #setOverview(open: boolean): void {
        this.#overview = open;
        this.#cancelHide();
        this.#pointerInside = false;
        if (open) {
            for (const icon of this.#icons.values())
                icon.closeMenu();
        }
        this.#appliedX = Number.NaN;
        this.#appliedY = Number.NaN;
        this.#syncVisibility(false);
    }

    #iconForId(appId: string): DockIcon | undefined {
        for (const icon of this.#icons.values()) {
            if (icon.appId === appId)
                return icon;
        }
        return undefined;
    }

    #onMenu(open: boolean): void {
        this.#menusOpen += open ? 1 : -1;
        if (this.#menusOpen < 0)
            this.#menusOpen = 0;
        if (this.#menusOpen > 0)
            this.#cancelHide();
        this.#syncVisibility(true);
    }
}

function childBounds(children: Clutter.Actor[]): ScreenRect | null {
    const first = children[0];
    if (first === undefined)
        return null;
    let minX = Number.POSITIVE_INFINITY;
    let minY = Number.POSITIVE_INFINITY;
    let maxX = Number.NEGATIVE_INFINITY;
    let maxY = Number.NEGATIVE_INFINITY;
    for (const child of children) {
        const [x, y] = child.get_transformed_position();
        minX = Math.min(minX, x);
        minY = Math.min(minY, y);
        maxX = Math.max(maxX, x + child.width);
        maxY = Math.max(maxY, y + child.height);
    }
    return {x: minX, y: minY, width: maxX - minX, height: maxY - minY};
}
