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

interface Edge {
    outwardX: -1 | 0 | 1;
    outwardY: -1 | 0 | 1;
    pivotX: number;
    pivotY: number;
    side: St.Side;
}

const EDGES: Record<DockPosition, Edge> = {
    bottom: {outwardX: 0, outwardY: 1, pivotX: 0.5, pivotY: 1, side: St.Side.BOTTOM},
    top: {outwardX: 0, outwardY: -1, pivotX: 0.5, pivotY: 0, side: St.Side.TOP},
    left: {outwardX: -1, outwardY: 0, pivotX: 0, pivotY: 0.5, side: St.Side.LEFT},
    right: {outwardX: 1, outwardY: 0, pivotX: 1, pivotY: 0.5, side: St.Side.RIGHT},
};

export function barOrientation(position: DockPosition): Clutter.Orientation {
    return EDGES[position].outwardY === 0
        ? Clutter.Orientation.VERTICAL
        : Clutter.Orientation.HORIZONTAL;
}

export function iconStackOrientation(position: DockPosition): Clutter.Orientation {
    return EDGES[position].outwardY === 0
        ? Clutter.Orientation.HORIZONTAL
        : Clutter.Orientation.VERTICAL;
}

export function pivotFor(position: DockPosition): {x: number; y: number} {
    const edge = EDGES[position];
    return {x: edge.pivotX, y: edge.pivotY};
}

export function menuSide(position: DockPosition): St.Side {
    return EDGES[position].side;
}

export function placeOn(position: DockPosition, area: ScreenRect, size: Size, margin: number): {x: number; y: number} {
    const {outwardX, outwardY} = EDGES[position];
    const centerX = area.x + (area.width - size.width) / 2;
    const centerY = area.y + (area.height - size.height) / 2;
    const x = outwardX === 0
        ? centerX
        : outwardX < 0
            ? area.x + margin
            : area.x + area.width - size.width - margin;
    const y = outwardY === 0
        ? centerY
        : outwardY < 0
            ? area.y + margin
            : area.y + area.height - size.height - margin;
    return {x, y};
}

export function tuckedSpot(position: DockPosition, slot: ScreenRect, monitor: ScreenRect): ScreenRect {
    const {outwardX, outwardY} = EDGES[position];
    if (outwardY > 0)
        return {...slot, y: monitor.y + monitor.height};
    if (outwardY < 0)
        return {...slot, y: monitor.y - slot.height};
    if (outwardX < 0)
        return {...slot, x: monitor.x - slot.width};
    return {...slot, x: monitor.x + monitor.width};
}

export function edgeTrigger(position: DockPosition, monitor: ScreenRect, thickness: number): ScreenRect {
    const {outwardX, outwardY} = EDGES[position];
    if (outwardY !== 0) {
        return {
            x: monitor.x,
            y: outwardY > 0 ? monitor.y + monitor.height - thickness : monitor.y,
            width: monitor.width,
            height: thickness,
        };
    }
    return {
        x: outwardX > 0 ? monitor.x + monitor.width - thickness : monitor.x,
        y: monitor.y,
        width: thickness,
        height: monitor.height,
    };
}

export function growAway(position: DockPosition, rect: ScreenRect, rise: number): ScreenRect {
    const {outwardX, outwardY} = EDGES[position];
    if (outwardY > 0)
        return {x: rect.x, y: rect.y - rise, width: rect.width, height: rect.height + rise};
    if (outwardY < 0)
        return {...rect, height: rect.height + rise};
    if (outwardX < 0)
        return {...rect, width: rect.width + rise};
    return {x: rect.x - rise, y: rect.y, width: rect.width + rise, height: rect.height};
}

export function approachGap(
    position: DockPosition,
    home: {x: number; y: number},
    slot: Size,
    monitor: ScreenRect,
): ScreenRect {
    const {outwardX, outwardY} = EDGES[position];
    if (outwardY > 0) {
        const top = home.y + slot.height;
        return {x: home.x, y: top, width: slot.width, height: monitor.y + monitor.height - top};
    }
    if (outwardY < 0)
        return {x: home.x, y: monitor.y, width: slot.width, height: home.y - monitor.y};
    if (outwardX < 0)
        return {x: monitor.x, y: home.y, width: home.x - monitor.x, height: slot.height};
    const left = home.x + slot.width;
    return {x: left, y: home.y, width: monitor.x + monitor.width - left, height: slot.height};
}

export function containsPoint(x: number, y: number, rect: ScreenRect): boolean {
    return rect.width > 0
        && rect.height > 0
        && x >= rect.x
        && y >= rect.y
        && x < rect.x + rect.width
        && y < rect.y + rect.height;
}
