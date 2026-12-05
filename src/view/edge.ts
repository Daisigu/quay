// SPDX-License-Identifier: GPL-2.0-or-later

import Clutter from 'gi://Clutter';
import St from 'gi://St';

import type {DockPosition} from '../settings.js';

export interface ScreenRect {
    x: number;
    y: number;
    width: number;
    height: number;
}

export interface Size {
    width: number;
    height: number;
}

type Axis = 'x' | 'y';

interface Edge {
    axis: Axis;
    sign: -1 | 1;
    pivotX: number;
    pivotY: number;
    side: St.Side;
}

const EDGES: Record<DockPosition, Edge> = {
    bottom: {axis: 'y', sign: 1, pivotX: 0.5, pivotY: 1, side: St.Side.BOTTOM},
    top: {axis: 'y', sign: -1, pivotX: 0.5, pivotY: 0, side: St.Side.TOP},
    left: {axis: 'x', sign: -1, pivotX: 0, pivotY: 0.5, side: St.Side.LEFT},
    right: {axis: 'x', sign: 1, pivotX: 1, pivotY: 0.5, side: St.Side.RIGHT},
};

export function barOrientation(position: DockPosition): Clutter.Orientation {
    switch (EDGES[position].axis) {
        case 'y':
            return Clutter.Orientation.HORIZONTAL;
        case 'x':
            return Clutter.Orientation.VERTICAL;
        default: {
            const unexpected: never = EDGES[position].axis;
            throw new Error(`[gnome-dock] unknown axis ${String(unexpected)}`);
        }
    }
}

export function iconStackOrientation(position: DockPosition): Clutter.Orientation {
    switch (EDGES[position].axis) {
        case 'y':
            return Clutter.Orientation.VERTICAL;
        case 'x':
            return Clutter.Orientation.HORIZONTAL;
        default: {
            const unexpected: never = EDGES[position].axis;
            throw new Error(`[gnome-dock] unknown axis ${String(unexpected)}`);
        }
    }
}

export function pivotFor(position: DockPosition): {x: number; y: number} {
    const edge = EDGES[position];
    return {x: edge.pivotX, y: edge.pivotY};
}

export function menuSide(position: DockPosition): St.Side {
    return EDGES[position].side;
}

export function placeOn(position: DockPosition, area: ScreenRect, size: Size, margin: number): {x: number; y: number} {
    const {axis, sign} = EDGES[position];
    const centerX = area.x + (area.width - size.width) / 2;
    const centerY = area.y + (area.height - size.height) / 2;
    switch (axis) {
        case 'y':
            return {
                x: centerX,
                y: sign < 0 ? area.y + margin : area.y + area.height - size.height - margin,
            };
        case 'x':
            return {
                x: sign < 0 ? area.x + margin : area.x + area.width - size.width - margin,
                y: centerY,
            };
        default: {
            const unexpected: never = axis;
            throw new Error(`[gnome-dock] unknown axis ${String(unexpected)}`);
        }
    }
}

export function tuckedSpot(position: DockPosition, slot: ScreenRect, monitor: ScreenRect): ScreenRect {
    const {axis, sign} = EDGES[position];
    switch (axis) {
        case 'y':
            return {...slot, y: sign > 0 ? monitor.y + monitor.height : monitor.y - slot.height};
        case 'x':
            return {...slot, x: sign < 0 ? monitor.x - slot.width : monitor.x + monitor.width};
        default: {
            const unexpected: never = axis;
            throw new Error(`[gnome-dock] unknown axis ${String(unexpected)}`);
        }
    }
}

export function edgeTrigger(position: DockPosition, monitor: ScreenRect, thickness: number): ScreenRect {
    const {axis, sign} = EDGES[position];
    switch (axis) {
        case 'y':
            return {
                x: monitor.x,
                y: sign > 0 ? monitor.y + monitor.height - thickness : monitor.y,
                width: monitor.width,
                height: thickness,
            };
        case 'x':
            return {
                x: sign > 0 ? monitor.x + monitor.width - thickness : monitor.x,
                y: monitor.y,
                width: thickness,
                height: monitor.height,
            };
        default: {
            const unexpected: never = axis;
            throw new Error(`[gnome-dock] unknown axis ${String(unexpected)}`);
        }
    }
}

export function growAway(position: DockPosition, rect: ScreenRect, rise: number): ScreenRect {
    const {axis, sign} = EDGES[position];
    switch (axis) {
        case 'y':
            return sign > 0
                ? {x: rect.x, y: rect.y - rise, width: rect.width, height: rect.height + rise}
                : {...rect, height: rect.height + rise};
        case 'x':
            return sign < 0
                ? {...rect, width: rect.width + rise}
                : {x: rect.x - rise, y: rect.y, width: rect.width + rise, height: rect.height};
        default: {
            const unexpected: never = axis;
            throw new Error(`[gnome-dock] unknown axis ${String(unexpected)}`);
        }
    }
}

export function approachGap(
    position: DockPosition,
    home: {x: number; y: number},
    slot: Size,
    monitor: ScreenRect,
): ScreenRect {
    const {axis, sign} = EDGES[position];
    switch (axis) {
        case 'y':
            if (sign > 0) {
                const top = home.y + slot.height;
                return {x: home.x, y: top, width: slot.width, height: monitor.y + monitor.height - top};
            }
            return {x: home.x, y: monitor.y, width: slot.width, height: home.y - monitor.y};
        case 'x':
            if (sign < 0)
                return {x: monitor.x, y: home.y, width: home.x - monitor.x, height: slot.height};
            const left = home.x + slot.width;
            return {x: left, y: home.y, width: monitor.x + monitor.width - left, height: slot.height};
        default: {
            const unexpected: never = axis;
            throw new Error(`[gnome-dock] unknown axis ${String(unexpected)}`);
        }
    }
}

export function containsPoint(x: number, y: number, rect: ScreenRect): boolean {
    return rect.width > 0
        && rect.height > 0
        && x >= rect.x
        && y >= rect.y
        && x < rect.x + rect.width
        && y < rect.y + rect.height;
}
