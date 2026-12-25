// SPDX-License-Identifier: GPL-2.0-or-later

/** Whether the edge strip should receive hover and reveal the dock. */
export function edgeTriggerReactive(intellihide: boolean, monitorFullscreen: boolean): boolean {
    return intellihide && !monitorFullscreen;
}

/** Whether intellihide should keep the dock tucked off-screen. */
export function shouldTuckDock(options: {
    intellihide: boolean;
    menusOpen: number;
    pointerInside: boolean;
    monitorFullscreen: boolean;
    blocked: boolean;
}): boolean {
    if (!options.intellihide || options.menusOpen > 0)
        return false;
    // Fullscreen owns the screen edge (e.g. RTS camera pan). Do not reveal on trigger hover.
    if (options.monitorFullscreen)
        return options.blocked;
    if (options.pointerInside)
        return false;
    return options.blocked;
}
