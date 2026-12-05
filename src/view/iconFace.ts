// SPDX-License-Identifier: GPL-2.0-or-later

import Clutter from 'gi://Clutter';
import Graphene from 'gi://Graphene';
import St from 'gi://St';

import type {DockPosition} from '../settings.js';
import {pivotFor} from './edge.js';
import {animateScale} from './hover.js';
import {iconPlateStyle} from './style.js';

export class IconFace {
    readonly plate: St.Widget;
    readonly icon: St.Icon;

    #veil: St.Widget;

    constructor(iconName: string | null) {
        this.icon = new St.Icon({
            x_align: Clutter.ActorAlign.CENTER,
            y_align: Clutter.ActorAlign.CENTER,
        });
        if (iconName !== null)
            this.icon.icon_name = iconName;
        this.plate = new St.Widget({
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
        this.plate.add_child(this.icon);
        this.plate.add_child(this.#veil);
    }

    layout(iconSize: number): void {
        this.icon.icon_size = iconSize;
        this.plate.set_size(iconSize, iconSize);
        this.#veil.set_size(iconSize, iconSize);
        const style = iconPlateStyle(iconSize);
        this.plate.style = style;
        this.#veil.style = style;
    }

    setPivot(position: DockPosition): void {
        const pivot = pivotFor(position);
        this.plate.pivot_point = new Graphene.Point({x: pivot.x, y: pivot.y});
    }

    applyScale(scale: number, duration: number): void {
        animateScale(this.plate, scale, duration);
    }
}
