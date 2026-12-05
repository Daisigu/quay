// SPDX-License-Identifier: GPL-2.0-or-later

import Clutter from 'gi://Clutter';
import Gdk from 'gi://Gdk?version=4.0';

import type {DockSettingsSnapshot} from '../settings.js';

export interface IndicatorMetrics {
    width: number;
    height: number;
    radius: number;
    gap: number;
    color: string;
}

export function indicatorMetrics(
    snapshot: DockSettingsSnapshot,
    stackOrientation: Clutter.Orientation,
): IndicatorMetrics {
    const metrics = unoriented(snapshot);
    if (stackOrientation !== Clutter.Orientation.HORIZONTAL)
        return metrics;
    return {
        width: metrics.height,
        height: metrics.width,
        radius: metrics.radius,
        gap: metrics.gap,
        color: metrics.color,
    };
}

export function indicatorStyle(metrics: IndicatorMetrics): string {
    return `width: ${metrics.width}px; height: ${metrics.height}px; border-radius: ${metrics.radius}px; background-color: ${metrics.color};`;
}

export function iconPlateStyle(iconSize: number): string {
    const radius = Math.round(iconSize * 0.22);
    return `border-radius: ${radius}px;`;
}

export function dockActorStyle(snapshot: DockSettingsSnapshot): string {
    const alpha = (snapshot.backgroundOpacity / 100).toFixed(2);
    return `padding: ${snapshot.paddingTop}px ${snapshot.paddingRight}px ${snapshot.paddingBottom}px ${snapshot.paddingLeft}px; border-radius: ${snapshot.borderRadius}px; background-color: rgba(28, 28, 30, ${alpha});`;
}

export function iconActorStyle(iconPadding: number): string {
    return `padding: ${iconPadding}px;`;
}

function unoriented(snapshot: DockSettingsSnapshot): IndicatorMetrics {
    switch (snapshot.indicatorStyle) {
        case 'hidden':
            return {width: 0, height: 0, radius: 0, gap: 0, color: 'transparent'};
        case 'dot':
            return {
                width: snapshot.dotSize,
                height: snapshot.dotSize,
                radius: snapshot.dotRadius,
                gap: snapshot.indicatorGap,
                color: '#ffffff',
            };
        case 'dash':
            return {
                width: snapshot.dashLength,
                height: snapshot.dashWidth,
                radius: snapshot.dashRadius,
                gap: snapshot.indicatorGap,
                color: cssColor(snapshot.dashColor),
            };
        default: {
            const unexpected: never = snapshot.indicatorStyle;
            throw new Error(`[gnome-dock] unknown indicator ${String(unexpected)}`);
        }
    }
}

function cssColor(value: string): string {
    const color = new Gdk.RGBA();
    if (color.parse(value))
        return color.to_string();
    return '#ffffff';
}
