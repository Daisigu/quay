// SPDX-License-Identifier: GPL-2.0-or-later

export interface MagnifySample {
    scale: number;
    shift: number;
}

// Cosine lobe from the Dock patent: size = h + (H − h) cos(π d / 2W).
// d is the distance to the resting center. Centers are not moved, so the
// row does not travel as the cursor crosses it.
export function magnifySamples(
    cursor: number,
    centers: number[],
    range: number,
    maxScale: number,
): MagnifySample[] {
    if (centers.length === 0 || range <= 0 || maxScale <= 1)
        return centers.map(() => ({scale: 1, shift: 0}));

    return centers.map(center => ({
        scale: scaleAt(Math.abs(cursor - center), range, maxScale),
        shift: 0,
    }));
}

function scaleAt(distance: number, range: number, maxScale: number): number {
    if (distance >= range)
        return 1;
    // Squared cosine: the icon under the cursor is largest, the next one
    // is clearly smaller, and the rest of the dock stays put.
    const lobe = Math.cos((distance / range) * Math.PI / 2);
    return 1 + (maxScale - 1) * lobe * lobe;
}
