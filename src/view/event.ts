// SPDX-License-Identifier: GPL-2.0-or-later

import Clutter from 'gi://Clutter';

export function asEvent(value: unknown): Clutter.Event | null {
    if (typeof value !== 'object' || value === null || !('type' in value))
        return null;
    const event = value as Clutter.Event;
    if (typeof event.type !== 'function')
        return null;
    return event;
}
