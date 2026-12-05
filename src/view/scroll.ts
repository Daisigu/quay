// SPDX-License-Identifier: GPL-2.0-or-later

import Clutter from 'gi://Clutter';
import Shell from 'gi://Shell';

import type {ScrollAction} from '../settings.js';
import {runClickAction, switchWorkspace} from './actions.js';
import {asEvent} from './event.js';

export interface ScrollConsumption {
    stop: boolean;
    accum: number;
}

export function consumeScroll(
    eventValue: unknown,
    action: ScrollAction,
    accum: number,
    isolate: boolean,
    appAt: (event: Clutter.Event) => Shell.App | null,
): ScrollConsumption {
    const event = asEvent(eventValue);
    if (!event || event.type() !== Clutter.EventType.SCROLL || action === 'nothing')
        return {stop: false, accum};

    const stepped = scrollStep(event, accum);
    if (stepped.step === 0)
        return {stop: true, accum: stepped.accum};

    switch (action) {
        case 'workspace':
            switchWorkspace(stepped.step);
            return {stop: true, accum: stepped.accum};
        case 'cycle': {
            const app = appAt(event);
            if (app)
                runClickAction(app, 'cycle', isolate, stepped.step);
            return {stop: true, accum: stepped.accum};
        }
        default: {
            const unexpected: never = action;
            throw new Error(`[gnome-dock] unknown scroll action ${String(unexpected)}`);
        }
    }
}

function scrollStep(event: Clutter.Event, accum: number): {step: -1 | 0 | 1; accum: number} {
    const direction = event.get_scroll_direction();
    switch (direction) {
        case Clutter.ScrollDirection.UP:
        case Clutter.ScrollDirection.LEFT:
            return {step: -1, accum: 0};
        case Clutter.ScrollDirection.DOWN:
        case Clutter.ScrollDirection.RIGHT:
            return {step: 1, accum: 0};
        case Clutter.ScrollDirection.SMOOTH: {
            const [, dy] = event.get_scroll_delta();
            const next = accum + dy;
            if (Math.abs(next) < 1)
                return {step: 0, accum: next};
            return {step: next > 0 ? 1 : -1, accum: 0};
        }
        default: {
            const unexpected: never = direction;
            throw new Error(`[gnome-dock] unknown scroll direction ${String(unexpected)}`);
        }
    }
}
