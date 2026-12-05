// SPDX-License-Identifier: GPL-2.0-or-later

import Clutter from 'gi://Clutter';

export function animateScale(actor: Clutter.Actor, scale: number, duration: number): void {
    if (duration <= 0) {
        actor.remove_all_transitions();
        actor.scale_x = scale;
        actor.scale_y = scale;
        return;
    }

    actor.remove_all_transitions();
    actor.ease(easeProps({
        scale_x: scale,
        scale_y: scale,
        duration,
        mode: Clutter.AnimationMode.EASE_OUT_CUBIC,
    }));
}

export function animatePosition(actor: Clutter.Actor, x: number, y: number, duration: number): void {
    if (duration <= 0) {
        actor.remove_all_transitions();
        actor.set_position(x, y);
        return;
    }

    actor.remove_all_transitions();
    actor.ease(easeProps({
        x,
        y,
        duration,
        mode: Clutter.AnimationMode.EASE_OUT_CUBIC,
    }));
}

function easeProps(props: object): Parameters<Clutter.Actor['ease']>[0] {
    return props as unknown as Parameters<Clutter.Actor['ease']>[0];
}
