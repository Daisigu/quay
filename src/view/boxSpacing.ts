// SPDX-License-Identifier: GPL-2.0-or-later

import St from 'gi://St';

import {SignalTracker} from '../signals.js';

export function bindBoxSpacing(
    box: St.BoxLayout,
    tracker: SignalTracker,
    owner: object,
    readSpacing: () => number,
): () => void {
    const apply = (): void => {
        const layout = box.layout_manager;
        if (layout === null || typeof layout.spacing !== 'number')
            return;
        const spacing = readSpacing();
        if (layout.spacing !== spacing)
            layout.spacing = spacing;
    };

    // St.BoxLayout.style_changed copies CSS spacing onto the layout and
    // runs as the default handler. connect_after puts the settings value back.
    tracker.connectAfter(box, 'style-changed', () => {
        apply();
    }, owner);
    return apply;
}
