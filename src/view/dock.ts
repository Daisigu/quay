// SPDX-License-Identifier: GPL-2.0-or-later

import Clutter from 'gi://Clutter';
import GLib from 'gi://GLib';
import Graphene from 'gi://Graphene';
import Meta from 'gi://Meta';
import Shell from 'gi://Shell';
import St from 'gi://St';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import {translate} from '../i18n.js';
import type {DockItem} from '../model/dockModel.js';
import type {DockPosition, DockSettingsSnapshot, ScrollAction} from '../settings.js';
import {SignalTracker} from '../signals.js';
import {runClickAction, switchWorkspace} from './actions.js';
import {bindBoxSpacing} from './boxSpacing.js';
import {DockIcon} from './dockIcon.js';
import {animatePosition, animateScale, animateShift} from './hover.js';
import {magnifySamples} from './magnify.js';
import {dockActorStyle, iconActorStyle, iconPlateStyle} from './style.js';
import {dockBlocked, edgeTrigger, tuckedSpot} from './autoHide.js';

const EDGE_PX = 8;
const HIDE_DELAY_MS = 400;

type DockOrientation = Clutter.Orientation.HORIZONTAL | Clutter.Orientation.VERTICAL;

function crossAxis(orientation: DockOrientation): DockOrientation {
    switch (orientation) {
        case Clutter.Orientation.HORIZONTAL:
            return Clutter.Orientation.VERTICAL;
        case Clutter.Orientation.VERTICAL:
            return Clutter.Orientation.HORIZONTAL;
        default: {
            const unexpected: never = orientation;
            throw new Error(`[gnome-dock] unknown orientation ${String(unexpected)}`);
        }
    }
}

function orientationFor(position: DockPosition): DockOrientation {
    switch (position) {
        case 'bottom':
        case 'top':
            return Clutter.Orientation.HORIZONTAL;
        case 'left':
        case 'right':
            return Clutter.Orientation.VERTICAL;
        default: {
            const unexpected: never = position;
            throw new Error(`[gnome-dock] unknown position ${String(unexpected)}`);
        }
    }
}

export class Dock {
    readonly actor: St.Widget;
    readonly trigger: St.Widget;

    #box: St.BoxLayout;
    #icons = new Map<string, DockIcon>();
    #apps = new Map<Clutter.Actor, Shell.App>();
    #tracker: SignalTracker;
    #iconOrientation: DockOrientation = Clutter.Orientation.VERTICAL;
    #appliedStyle = '';
    #spacing = 0;
    #applySpacing: () => void;
    #reportedZeroSize = false;
    #scrollAction: ScrollAction = 'cycle';
    #isolate = false;
    #scrollAccum = 0;
    #hoverScale = 100;
    #hoverDuration = 0;
    #magnify = true;
    #magnifySpread = 3;
    #iconSize = 48;
    #magnified = false;
    #homeX = 0;
    #homeY = 0;
    #slotWidth = 0;
    #slotHeight = 0;
    #monitorIndex = 0;
    #monitorRect = {x: 0, y: 0, width: 0, height: 0};
    #dockPosition: DockPosition = 'bottom';
    #intellihide = true;
    #pointerInside = false;
    #shown = true;
    #overview = false;
    #menusOpen = 0;
    #appliedX = Number.NaN;
    #appliedY = Number.NaN;
    #placed = false;
    #hideTimeout = 0;
    #appsButton: St.Widget;
    #appsPlate: St.Widget;
    #appsVeil: St.Widget;
    #appsIcon: St.Icon;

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
        this.#appsIcon = new St.Icon({
            icon_name: 'view-app-grid-symbolic',
            x_align: Clutter.ActorAlign.CENTER,
            y_align: Clutter.ActorAlign.CENTER,
        });
        this.#appsPlate = new St.Widget({
            reactive: false,
            layout_manager: new Clutter.BinLayout(),
            x_align: Clutter.ActorAlign.CENTER,
            y_align: Clutter.ActorAlign.CENTER,
            x_expand: false,
            y_expand: false,
            pivot_point: new Graphene.Point({x: 0.5, y: 0.5}),
        });
        this.#appsVeil = new St.Widget({
            style_class: 'gnome-dock-hover',
            reactive: false,
            x_expand: true,
            y_expand: true,
        });
        this.#appsPlate.add_child(this.#appsIcon);
        this.#appsPlate.add_child(this.#appsVeil);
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
        this.#appsButton.add_child(this.#appsPlate);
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
        this.#scrollAction = snapshot.scrollAction;
        this.#isolate = snapshot.isolateWorkspaces;
        this.#hoverScale = snapshot.hoverScale;
        this.#hoverDuration = snapshot.hoverDuration;
        this.#magnify = snapshot.magnify;
        this.#magnifySpread = snapshot.magnifySpread;
        this.#iconSize = snapshot.iconSize;
        this.#intellihide = snapshot.intellihide;
        this.#syncHighlight(snapshot.hoverHighlight);
        this.#appsPlate.pivot_point = pivotFor(snapshot.position);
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
        for (const [appId, icon] of this.#icons) {
            if (nextIds.has(appId))
                continue;
            this.#box.remove_child(icon.actor);
            icon.destroy();
            this.#icons.delete(appId);
        }

        items.forEach((item, index) => {
            const existing = this.#icons.get(item.appId);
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
            this.#icons.set(item.appId, icon);
            this.#box.insert_child_at_index(icon.actor, index);
        });

        this.#apps.clear();
        for (const icon of this.#icons.values())
            this.#apps.set(icon.actor, icon.app);

        this.#syncApps(snapshot, items.length);
        this.#magnified = false;
        this.#box.translation_x = 0;
        this.#box.translation_y = 0;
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
        this.#apps.clear();
        this.trigger.destroy();
        this.actor.destroy();
    }

    #syncHighlight(show: boolean): void {
        if (show)
            this.actor.remove_style_class_name('gnome-dock-no-highlight');
        else
            this.actor.add_style_class_name('gnome-dock-no-highlight');
    }

    #syncOrientation(position: DockPosition): void {
        const orientation = orientationFor(position);
        if (this.#box.orientation === orientation)
            return;
        this.#box.orientation = orientation;
        this.#iconOrientation = crossAxis(orientation);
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
        this.#appsIcon.icon_size = snapshot.iconSize;
        this.#appsPlate.set_size(snapshot.iconSize, snapshot.iconSize);
        this.#appsVeil.set_size(snapshot.iconSize, snapshot.iconSize);
        const plate = iconPlateStyle(snapshot.iconSize);
        this.#appsPlate.style = plate;
        this.#appsVeil.style = plate;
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
        const active = this.#shown
            && !this.#overview
            && this.#magnify
            && this.#hoverScale > 100
            && this.#pointerOnIcons();
        if (!active) {
            if (!this.#magnified)
                return;
            this.#magnified = false;
            this.#paintMagnify(null, this.#hoverDuration);
            return;
        }
        this.#magnified = true;
        const [pointerX, pointerY] = global.get_pointer();
        const horizontal = this.#box.orientation === Clutter.Orientation.HORIZONTAL;
        this.#paintMagnify(horizontal ? pointerX : pointerY, 0);
    }

    #paintMagnify(cursor: number | null, duration: number): void {
        const horizontal = this.#box.orientation === Clutter.Orientation.HORIZONTAL;
        const children = this.#box.get_children();
        const centers = cursor === null ? [] : this.#restingCenters(horizontal);
        const samples = cursor === null || centers === null
            ? children.map(() => ({scale: 1, shift: 0}))
            : magnifySamples(
                cursor,
                centers,
                this.#waveRange(horizontal),
                this.#hoverScale / 100,
            );
        children.forEach((child, index) => {
            const sample = samples[index] ?? {scale: 1, shift: 0};
            const icon = this.#iconFor(child);
            if (icon) {
                icon.applyMagnify(sample.scale, sample.shift, horizontal, duration);
                return;
            }
            if (child === this.#appsButton) {
                animateScale(this.#appsPlate, sample.scale, duration);
                animateShift(this.#appsButton, sample.shift, horizontal, duration);
            }
        });
    }

    #waveRange(horizontal: boolean): number {
        const children = this.#box.get_children();
        const first = children[0];
        const stride = first === undefined
            ? this.#iconSize
            : (horizontal ? first.width : first.height) + this.#spacing;
        return Math.max(this.#iconSize, stride * Math.max(1, this.#magnifySpread - 0.35));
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
            return x - child.translation_x + child.width / 2;
        return y - child.translation_y + child.height / 2;
    }

    #iconFor(actor: Clutter.Actor): DockIcon | null {
        for (const icon of this.#icons.values()) {
            if (icon.actor === actor)
                return icon;
        }
        return null;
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
            return this.#scrollCaptured(eventValue);
        } catch (error) {
            console.error('[gnome-dock] scroll failed', error);
            return Clutter.EVENT_PROPAGATE;
        }
    }

    #scrollCaptured(eventValue: unknown): boolean {
        const event = asEvent(eventValue);
        if (!event || event.type() !== Clutter.EventType.SCROLL)
            return Clutter.EVENT_PROPAGATE;

        switch (this.#scrollAction) {
            case 'nothing':
                return Clutter.EVENT_PROPAGATE;
            case 'workspace':
                return this.#scrollBy(event, null);
            case 'cycle':
                return this.#scrollBy(event, this.#appForEvent(event));
            default: {
                const unexpected: never = this.#scrollAction;
                throw new Error(`[gnome-dock] unknown scroll action ${String(unexpected)}`);
            }
        }
    }

    #scrollBy(event: Clutter.Event, app: Shell.App | null): boolean {
        const step = this.#scrollStep(event);
        if (step === 0)
            return Clutter.EVENT_STOP;

        if (this.#scrollAction === 'workspace')
            switchWorkspace(step);
        else if (app)
            runClickAction(app, 'cycle', this.#isolate, step);
        return Clutter.EVENT_STOP;
    }

    #scrollStep(event: Clutter.Event): -1 | 0 | 1 {
        const direction = event.get_scroll_direction();
        switch (direction) {
            case Clutter.ScrollDirection.UP:
            case Clutter.ScrollDirection.LEFT:
                this.#scrollAccum = 0;
                return -1;
            case Clutter.ScrollDirection.DOWN:
            case Clutter.ScrollDirection.RIGHT:
                this.#scrollAccum = 0;
                return 1;
            case Clutter.ScrollDirection.SMOOTH: {
                const [, dy] = event.get_scroll_delta();
                this.#scrollAccum += dy;
                if (Math.abs(this.#scrollAccum) < 1)
                    return 0;
                const step: -1 | 1 = this.#scrollAccum > 0 ? 1 : -1;
                this.#scrollAccum = 0;
                return step;
            }
            default: {
                const unexpected: never = direction;
                throw new Error(`[gnome-dock] unknown scroll direction ${String(unexpected)}`);
            }
        }
    }

    #appForEvent(event: Clutter.Event): Shell.App | null {
        let actor: Clutter.Actor | null = event.get_source();
        while (actor) {
            const app = this.#apps.get(actor);
            if (app)
                return app;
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

        const centerX = area.x + (area.width - width) / 2;
        const centerY = area.y + (area.height - height) / 2;
        let x = centerX;
        let y = centerY;
        switch (snapshot.position) {
            case 'bottom':
                x = centerX;
                y = area.y + area.height - height - snapshot.edgeMargin;
                break;
            case 'top':
                x = centerX;
                y = area.y + snapshot.edgeMargin;
                break;
            case 'left':
                x = area.x + snapshot.edgeMargin;
                y = centerY;
                break;
            case 'right':
                x = area.x + area.width - width - snapshot.edgeMargin;
                y = centerY;
                break;
            default: {
                const unexpected: never = snapshot.position;
                throw new Error(`[gnome-dock] unknown position ${String(unexpected)}`);
            }
        }

        this.actor.set_size(width, height);
        this.#homeX = Math.round(x);
        this.#homeY = Math.round(y);
        this.#slotWidth = width;
        this.#slotHeight = height;
        this.#monitorIndex = monitor.index;
        this.#monitorRect = {x: monitor.x, y: monitor.y, width: monitor.width, height: monitor.height};
        this.#dockPosition = snapshot.position;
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

    #pointerOnIcons(): boolean {
        const children = this.#box.get_children();
        const first = children[0];
        if (first === undefined)
            return false;

        const [x, y] = global.get_pointer();
        const rise = this.#iconSize * Math.max(0, this.#hoverScale / 100 - 1);
        let minX = Number.POSITIVE_INFINITY;
        let minY = Number.POSITIVE_INFINITY;
        let maxX = Number.NEGATIVE_INFINITY;
        let maxY = Number.NEGATIVE_INFINITY;
        for (const child of children) {
            const [cx, cy] = child.get_transformed_position();
            minX = Math.min(minX, cx);
            minY = Math.min(minY, cy);
            maxX = Math.max(maxX, cx + child.width);
            maxY = Math.max(maxY, cy + child.height);
        }

        switch (this.#dockPosition) {
            case 'bottom':
                return this.#hit(x, y, minX, minY - rise, maxX - minX, maxY - minY + rise);
            case 'top':
                return this.#hit(x, y, minX, minY, maxX - minX, maxY - minY + rise);
            case 'left':
                return this.#hit(x, y, minX, minY, maxX - minX + rise, maxY - minY);
            case 'right':
                return this.#hit(x, y, minX - rise, minY, maxX - minX + rise, maxY - minY);
            default: {
                const unexpected: never = this.#dockPosition;
                throw new Error(`[gnome-dock] unknown position ${String(unexpected)}`);
            }
        }
    }

    #pointerOver(): boolean {
        const [x, y] = global.get_pointer();
        const [ax, ay] = this.actor.get_position();
        if (this.#hit(x, y, ax, ay, this.actor.width, this.actor.height))
            return true;
        const [tx, ty] = this.trigger.get_position();
        if (this.#hit(x, y, tx, ty, this.trigger.width, this.trigger.height))
            return true;
        return this.#overApproach(x, y);
    }

    #overApproach(x: number, y: number): boolean {
        if (!this.#shown)
            return false;
        const monitor = this.#monitorRect;
        switch (this.#dockPosition) {
            case 'bottom': {
                const top = this.#homeY + this.#slotHeight;
                return this.#hit(x, y, this.#homeX, top, this.#slotWidth, monitor.y + monitor.height - top);
            }
            case 'top':
                return this.#hit(x, y, this.#homeX, monitor.y, this.#slotWidth, this.#homeY - monitor.y);
            case 'left':
                return this.#hit(x, y, monitor.x, this.#homeY, this.#homeX - monitor.x, this.#slotHeight);
            case 'right': {
                const left = this.#homeX + this.#slotWidth;
                return this.#hit(x, y, left, this.#homeY, monitor.x + monitor.width - left, this.#slotHeight);
            }
            default: {
                const unexpected: never = this.#dockPosition;
                throw new Error(`[gnome-dock] unknown position ${String(unexpected)}`);
            }
        }
    }

    #hit(x: number, y: number, left: number, top: number, width: number, height: number): boolean {
        return width > 0 && height > 0 && x >= left && y >= top && x < left + width && y < top + height;
    }

    #cancelHide(): void {
        if (this.#hideTimeout === 0)
            return;
        GLib.source_remove(this.#hideTimeout);
        this.#hideTimeout = 0;
    }

    #syncVisibility(animate: boolean): void {
        if (this.#slotWidth <= 0 || this.#slotHeight <= 0)
            return;
        if (this.#overview) {
            this.actor.hide();
            this.trigger.hide();
            return;
        }
        this.actor.show();
        this.trigger.show();
        this.trigger.reactive = this.#intellihide;
        const slot = {x: this.#homeX, y: this.#homeY, width: this.#slotWidth, height: this.#slotHeight};
        const covered = this.#intellihide && this.#menusOpen === 0 && !this.#pointerInside;
        const tuck = covered && dockBlocked(slot, this.#monitorIndex);
        const appeared = tuck !== !this.#shown;
        this.#shown = !tuck;
        if (tuck) {
            this.#magnified = false;
            this.#paintMagnify(null, 0);
        }
        this.actor.clip_to_allocation = tuck;
        this.#box.clip_to_allocation = tuck;
        const spot = tuck
            ? tuckedSpot(this.#dockPosition, slot, this.#monitorRect)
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

    #onMenu(open: boolean): void {
        this.#menusOpen += open ? 1 : -1;
        if (this.#menusOpen < 0)
            this.#menusOpen = 0;
        if (this.#menusOpen > 0)
            this.#cancelHide();
        this.#syncVisibility(true);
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

function asEvent(value: unknown): Clutter.Event | null {
    if (typeof value !== 'object' || value === null || !('type' in value))
        return null;
    const event = value as Clutter.Event;
    if (typeof event.type !== 'function')
        return null;
    return event;
}
