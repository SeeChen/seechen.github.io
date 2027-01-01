/**
 * seechen.github.io
 * https://github.com/SeeChen/seechen.github.io
 *
 * Copyright (C) 2024-2026 LEE SEE CHEN.
 *
 * This file is licensed under the MIT + No Capture License (MITNC-1.1).
 *
 * SPDX-License-Identifier: LicenseRef-MITNC-1.1
 * Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE
 */

/**
 * @fileoverview Hermit's continuous camera and synchronized focus across the illustrated mechanisms.
 */

import {drawTaskTree, drawCemetery} from './architecture-tree.js';
import {drawHippocampus} from './architecture-hippocampus.js';
import {drawEntrances} from './architecture-entrances.js';
import {atmosphere, crossing, drawTrouble, mix, smooth} from './architecture-film.js';

export {entryPath, channels} from './architecture-entrances.js';

const lenses = {
    tree: {draw: drawTaskTree, steps: ['tree', 'leaves', 'weights']},
    brain: {draw: drawHippocampus, steps: ['brain', 'node', 'edge', 'backup']},
    grave: {draw: drawCemetery, steps: ['drift', 'trace', 'grave']},
};

export const lensFor = scene => Object.keys(lenses).find(key => lenses[key].steps.includes(scene));

// Two independent illustrations share light while the camera passes between
// them. Within a mechanism there is just one exposure, including at halfway.
export const exposure = travel => 1 - smooth(.32, .69, Math.abs(travel));
export const lettering = travel => 1 - smooth(.32, .49, Math.abs(travel));

// Focal points in the HTML illustrations, relative to the frame. The moving
// subject of a canvas shot can replace its own defaults as it is drawn.
const targets = {
    request: [.5, .64], overview: [.37, .41], gate: [.5, .45],
    tree: [.29, .44], weights: [.78, .64], muscle: [.7, .41], trail: [.78, .37],
    brain: [.44, .46], backup: [.74, .62], dormant: [.69, .44], tools: [.5, .48],
    sleep: [.5, .42], mouth: [.5, .58], review: [.38, .42], records: [.59, .51], devices: [.53, .5],
    queue: [.68, .57], drift: [.47, .36], grave: [.51, .4], reuse: [.5, .61],
};

function focalPoint(scene, width, height) {
    const [x, y] = targets[scene] ?? [.5, .45];
    return [width * x, height * y];
}

function between(a, b, t) {
    return {x: mix(a.x, b.x, t), y: mix(a.y, b.y, t), w: mix(a.w, b.w, t), h: mix(a.h, b.h, t)};
}

// These positions show each distinct source/action in a still composition.
// Reduced motion never needs to run through a zoom to reveal a result.
function still(scene, phase) {
    if (scene === 'entrances') {
        if (phase < .2) return .1;
        if (phase < .47) return .34;
        if (phase < .64) return .55;
        if (phase < .81) return .73;
        return .95;
    }
    if (scene === 'trouble') return Math.round(phase * 4) / 4;
    return 1;
}

export function createStage(canvas, labels, demo, data, shots) {
    const ctx = canvas.getContext('2d');

    function draw(scene, box, phase, travel, offset, reduced) {
        const lens = lensFor(scene);
        if (!lens && scene !== 'entrances' && scene !== 'trouble') return;
        const alpha = exposure(travel);
        if (!alpha) return;
        const scale = Math.min(box.w / 640, box.h / 400);
        const cx = box.x + box.w * .5;
        const cy = box.y + box.h * .5;
        const zoom = reduced ? 1 : 2 ** (Math.sign(travel) * smooth(.39, .84, Math.abs(travel)) * 1.7);
        const size = scale * zoom;
        const view = {
            viewWidth: box.w / scale, viewHeight: box.h / scale, labelOpacity: lettering(travel),
            fontSize: Math.max(16, Math.min(26, 14 / scale)), reduced,
        };
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.translate(cx, cy);
        ctx.scale(size, size);
        ctx.translate(-320, -200);
        let point;
        if (lens) {
            const {steps, draw} = lenses[lens];
            const position = offset ?? steps.indexOf(scene);
            const orbit = reduced ? 0 : 3.6 * (position === 0 ? phase : 1);
            let arrival = phase;
            if (lens === 'brain' && !position) arrival = Math.min(1, phase * 2);
            if (lens === 'grave' && position < 2) arrival = 0;
            point = draw(ctx, {
                ...view, position, labels: data[lens], orbit, arrival,
                edgeState: position < 2 || (position === 2 && phase < .55) ? 'pending' : 'confirmed',
            });
        } else {
            const draw = scene === 'entrances' ? drawEntrances : drawTrouble;
            point = draw(ctx, {...view, position: phase, labels, demo, tree: data.tree});
        }
        ctx.restore();
        if (Array.isArray(point)) return [cx + (point[0] - 320) * size, cy + (point[1] - 200) * size];
    }

    return function paint({width, height}, focus, position, phase = 1, {
        reduced = false, lift = 0, distance = position,
    } = {}) {
        const ratio = Math.min(2, globalThis.devicePixelRatio || 1, Math.sqrt(4000000 / (width * height)));
        const w = Math.round(width * ratio);
        const h = Math.round(height * ratio);
        if (canvas.width !== w || canvas.height !== h) {
            canvas.width = w;
            canvas.height = h;
        }
        ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
        ctx.clearRect(0, 0, width, height);
        ctx.lineCap = ctx.lineJoin = 'round';
        const start = Math.floor(position);
        const end = Math.ceil(position);
        const source = shots[start];
        const target = shots[end];
        const lens = lensFor(source);
        const t = position - start;
        const sourceView = {...focus[start], y: focus[start].y - lift};
        const targetView = focus[end];
        const local = reduced ? still(source, phase) : phase;
        atmosphere(ctx, width, height, reduced ? 0 : distance);

        if (start === end) {
            draw(source, sourceView, local, 0, undefined, reduced);
            return;
        }
        if (lens && lens === lensFor(target)) {
            const {steps} = lenses[lens];
            const offset = mix(steps.indexOf(source), steps.indexOf(target), t);
            draw(source, between(sourceView, targetView, smooth(0, 1, t)), local, 0, offset, reduced);
            return;
        }

        const from = draw(source, sourceView, 1, t, undefined, reduced);
        const to = draw(target, targetView, 0, t - 1, undefined, reduced);
        if (!reduced) crossing(ctx, width, height, t, start,
            from ?? focalPoint(source, width, height), to ?? focalPoint(target, width, height));
    };
}
