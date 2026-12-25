// SPDX-License-Identifier: GPL-2.0-or-later

import {describe, expect, it} from 'vitest';

import {edgeTriggerReactive, shouldTuckDock} from './hidePolicy.js';

describe('edgeTriggerReactive', () => {
    it('stays off when intellihide is disabled', () => {
        expect(edgeTriggerReactive(false, false)).toBe(false);
        expect(edgeTriggerReactive(false, true)).toBe(false);
    });

    it('is on for intellihide when the monitor is not fullscreen', () => {
        expect(edgeTriggerReactive(true, false)).toBe(true);
    });

    it('is off during fullscreen so edge scrolling reaches the app', () => {
        expect(edgeTriggerReactive(true, true)).toBe(false);
    });
});

describe('shouldTuckDock', () => {
    it('never tucks when intellihide is off', () => {
        expect(shouldTuckDock({
            intellihide: false,
            menusOpen: 0,
            pointerInside: false,
            monitorFullscreen: true,
            blocked: true,
        })).toBe(false);
    });

    it('stays visible while a menu is open', () => {
        expect(shouldTuckDock({
            intellihide: true,
            menusOpen: 1,
            pointerInside: false,
            monitorFullscreen: false,
            blocked: true,
        })).toBe(false);
    });

    it('reveals on edge/pointer hover over a covered window', () => {
        expect(shouldTuckDock({
            intellihide: true,
            menusOpen: 0,
            pointerInside: true,
            monitorFullscreen: false,
            blocked: true,
        })).toBe(false);
    });

    it('tucks when covered and the pointer is away', () => {
        expect(shouldTuckDock({
            intellihide: true,
            menusOpen: 0,
            pointerInside: false,
            monitorFullscreen: false,
            blocked: true,
        })).toBe(true);
    });

    it('stays tucked in fullscreen even if the pointer is on the edge trigger', () => {
        expect(shouldTuckDock({
            intellihide: true,
            menusOpen: 0,
            pointerInside: true,
            monitorFullscreen: true,
            blocked: true,
        })).toBe(true);
    });

    it('tucks in fullscreen when the pointer is away', () => {
        expect(shouldTuckDock({
            intellihide: true,
            menusOpen: 0,
            pointerInside: false,
            monitorFullscreen: true,
            blocked: true,
        })).toBe(true);
    });
});
