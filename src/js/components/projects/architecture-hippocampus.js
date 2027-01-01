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
 * @fileoverview Reversible camera and retrieval paths for the Hermit Hippocampus presentation.
 */

const ice = '#b4f3fb';
const gold = '#ffc476';
const mint = '#7be9d3';
const coral = '#ff8a79';
const mix = (a, b, t) => a + (b - a) * t;
function ease(value, start, end) {
    const t = Math.max(0, Math.min(1, (value - start) / (end - start)));
    return t * t * (3 - 2 * t);
}

// Sagittal stations [x, superior, inferior, half-depth]. The lobes meet at
// different depths, leaving the Sylvian fissure and the stem visible in profile.
const volumes = [
    [[88,169,184,9],[95,140,206,30],[123,101,225,59],[177,66,236,84],
        [233,47,221,98],[285,37,186,96],[309,39,136,79],[327,48,88,41]],
    [[271,193,204,20],[304,134,198,61],[336,42,193,92],[395,50,199,99],
        [436,66,190,84],[472,93,170,50],[481,110,134,25]],
    [[187,246,260,15],[211,236,286,42],[240,220,296,62],[294,203,286,79],
        [345,197,262,77],[389,202,246,61],[429,198,228,39],[447,206,217,13]],
    [[436,190,211,23],[469,160,240,57],[489,111,251,66],[523,149,261,58],
        [547,202,255,37],[550,223,240,12]],
    [[363,269,292,21],[396,249,316,47],[437,244,332,61],[474,256,331,54],
        [504,268,314,38],[518,280,301,15]],
    [[287,287,300,12],[320,274,324,31],[345,265,337,26],[368,302,371,19],[390,348,366,8]],
];

function distanceSquared(a, b) {
    const x = a[0] - b[0];
    const y = a[1] - b[1];
    const z = a[2] - b[2];
    return x * x + y * y + z * z;
}

// Stations are ordered by x. Reuse a small sorted buffer for the six closest
// neighbours and bound each search to the part of the lobe within reach.
function connect(points, links, first, random) {
    const distances = new Float64Array(6);
    const indices = new Uint16Array(6);
    let left = first;
    for (let i = first; i < points.length; i++) {
        const point = points[i];
        const x = point[0];
        while (points[left][0] < x - 65) left++;
        distances.fill(4200);
        let far = i;
        let longest = 0;
        for (let k = left; k < points.length && points[k][0] < x + 65; k++) {
            if (i === k) continue;
            const distance = distanceSquared(points[k], point);
            if (distance >= 4200) continue;
            if (distance > longest) {
                longest = distance;
                far = k;
            }
            if (distance >= distances[5]) continue;
            let index = 5;
            while (index && distances[index - 1] > distance) {
                distances[index] = distances[index - 1];
                indices[index] = indices[index - 1];
                index--;
            }
            distances[index] = distance;
            indices[index] = k;
        }
        for (let k = 0; k < 6 && distances[k] < 4200; k++) {
            if (i < indices[k]) links.push([i, indices[k]]);
        }
        if (random() < .16 && far !== i) links.push([i, far]);

        // Bridge adjacent volumes sparingly so the sulci remain legible.
        if (i % 7) continue;
        let best = 55 ** 2;
        let target;
        for (let k = 0; k < first; k++) {
            const distance = distanceSquared(points[k], point);
            if (distance >= best) continue;
            best = distance;
            target = k;
        }
        if (target !== undefined) links.push([i, target]);
    }
}

function buildNetwork() {
    let seed = 91;
    const random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
    const points = [[270, 231, 62], [327, 201, 62], [327, 261, 62]];
    const links = [];
    for (const stations of volumes) {
        const first = points.length;
        for (let i = 1; i < stations.length; i++) {
            const a = stations[i - 1];
            const b = stations[i];
            const count = Math.ceil((b[0] - a[0]) * (1 + (a[2] - a[1] + b[2] - b[1]) / 200));
            for (let j = 0; j < count; j++) {
                const t = (j + random()) / count;
                const x = mix(a[0], b[0], t);
                const top = mix(a[1], b[1], t);
                const height = mix(a[2], b[2], t) - top;
                const angle = j * 2.4 + random() * .75;
                const radius = j % 4 ? .88 + random() * .13 : Math.sqrt(random());
                const fold = Math.sin(x / 12 + angle * 3) * Math.sin(x / 19 - angle) * 5;
                const y = top + height * (.5 + .5 * radius * Math.sin(angle)) + fold;
                const z = mix(a[3], b[3], t) * radius * Math.cos(angle) + fold;
                points.push([x, y, z]);
            }
        }
        connect(points, links, first, random);
    }
    // Build these buffers once. Only the camera and the signal clock change per frame.
    const projected = points.map((_, i) => ({x: 0, y: 0, light: 0, size: 0, warm: i % 23 === 0}));
    const layers = Array.from({length: 8}, () => ({edges: [], nodes: []}));
    return {points, links, projected, layers, routes: signalRoutes(points, links)};
}

// Trace a few recall pulses back to the hit over existing mesh connections.
// These are visual paths through the tissue, separate from the two directed edges.
function signalRoutes(points, links) {
    const adjacency = points.map(() => []);
    for (const [a, b] of links) {
        adjacency[a].push(b);
        adjacency[b].push(a);
    }
    const parent = new Int32Array(points.length).fill(-1);
    const queue = [0];
    parent[0] = 0;
    for (const i of queue) {
        for (const j of adjacency[i]) {
            if (parent[j] !== -1 || j < 3) continue;
            parent[j] = i;
            queue.push(j);
        }
    }
    return [[128, 160, 40], [326, 65, 55], [491, 197, 50], [403, 293, 40]].map(origin => {
        let closest = 0;
        for (const i of queue) {
            if (distanceSquared(points[i], origin) < distanceSquared(points[closest], origin)) closest = i;
        }
        const route = [];
        while (closest) {
            route.push(closest);
            closest = parent[closest];
        }
        route.push(0);
        return route;
    });
}

let network;

function dot(ctx, point, size, color) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(point.x, point.y, size, 0, Math.PI * 2);
    ctx.fill();
}

// Local light only. The director owns the background, time and compositing.
function bloom(ctx, x, y, radius, color, energy) {
    if (energy <= .001) return;
    const light = ctx.createRadialGradient(x, y, 0, x, y, radius);
    if (!light) return;
    light.addColorStop(0, color);
    light.addColorStop(.18, color + '88');
    light.addColorStop(.52, color + '28');
    light.addColorStop(1, color + '00');
    const alpha = ctx.globalAlpha;
    ctx.globalAlpha *= energy;
    ctx.fillStyle = light;
    ctx.fillRect(x - radius, y - radius, 2 * radius, 2 * radius);
    ctx.globalAlpha = alpha;
}

// One fixed field of defocused dust. Perspective carries the nearer motes past
// the lens faster. Sampling the field never advances the presentation clock.
function atmosphere(ctx, width, height, travel, orbit) {
    const alpha = ctx.globalAlpha;
    const lens = Math.max(width, height);
    bloom(ctx, 320, 195, lens * .52, '#12787a', .24);
    for (let i = 1; i <= 290; i++) {
        const z = (i * .61803399) % 1;
        const scale = 1 + z * (.65 * travel + .12 * Math.sin(orbit * .23));
        const x = 320 + (Math.sin(i * i * 7.31) * .52 * width + z * 39 * travel) * scale;
        const y = 200 + Math.cos(i * i * .936) * .53 * height * scale;
        const margin = Math.min(width / 2 - Math.abs(x - 320), height / 2 - Math.abs(y - 200));
        if (margin <= 0) continue;
        ctx.globalAlpha = alpha * ease(margin, 0, 56) * ease(Math.hypot(x - 320, y - 200), 80, 260);
        const color = i % 7 ? mint : gold;
        if (z > .82) bloom(ctx, x, y, (z - .8) * 92 * scale, color, .23);
        else {
            ctx.globalAlpha *= .15 + .45 * z;
            ctx.fillStyle = color;
            ctx.fillRect(x, y, .55 + z, .55 + z);
        }
    }
    ctx.globalAlpha = alpha;
}

// Project several neighbouring filaments through a common pair of endpoints.
// A narrow travelling caustic marks the direction without a second arrow.
function filament(ctx, from, to, color, progress, width, bend) {
    if (progress <= 0) return;
    const dx = to.x - from.x;
    const dy = to.y - from.y;
    const length = Math.hypot(dx, dy) || 1;
    const nx = -dy / length;
    const ny = dx / length;
    const alpha = ctx.globalAlpha;
    for (let strand = -5; strand <= 5; strand++) {
        ctx.globalAlpha = alpha * (strand ? .29 : .92);
        ctx.strokeStyle = color;
        ctx.lineWidth = strand ? .72 : 1.75;
        ctx.beginPath();
        ctx.moveTo(from.x, from.y);
        for (let step = 1; step <= 40; step++) {
            const t = progress * step / 40;
            const d = Math.sin(t * Math.PI) * (bend + strand * width *
                Math.sin(t * 7 + strand * .11 + progress * 1.5));
            ctx.lineTo(from.x + dx * t + nx * d, from.y + dy * t + ny * d);
        }
        ctx.stroke();
    }
    ctx.globalAlpha = alpha;
    const wave = Math.sin(progress * Math.PI);
    const x = from.x + dx * progress + nx * bend * wave;
    const y = from.y + dy * progress + ny * bend * wave;
    bloom(ctx, x, y, 32, color, wave);
    bloom(ctx, x, y, 6, '#fff9da', wave);
}

function core(ctx, point, radius, color) {
    bloom(ctx, point.x, point.y, radius * 4.6, color, .75);
    const light = ctx.createRadialGradient(point.x - radius * .25, point.y - radius * .32,
        0, point.x, point.y, radius);
    if (light) {
        light.addColorStop(0, '#fffde5');
        light.addColorStop(.6, color);
        light.addColorStop(.94, color + 'b0');
        light.addColorStop(1, '#fffadf');
    }
    dot(ctx, point, radius, light || color);
}

function signals(ctx, routes, projected, orbit, zoom) {
    if (zoom >= .8) return;
    const alpha = ctx.globalAlpha * (1 - ease(zoom, .15, .8));
    ctx.lineCap = 'round';
    for (const [index, route] of routes.entries()) {
        const phase = ((orbit / 3.6 + index / routes.length) % 1 + 1) % 1;
        const head = phase * (route.length - 1);
        const intensity = alpha * ease(phase, 0, .1) * (1 - ease(phase, .92, 1));
        const color = index % 2 ? mint : gold;
        for (let i = Math.max(0, Math.floor(head) - 3); i <= Math.floor(head); i++) {
            const a = projected[route[i]];
            const b = projected[route[i + 1]];
            const t = Math.min(1, head - i);
            const x = mix(a.x, b.x, t);
            const y = mix(a.y, b.y, t);
            ctx.globalAlpha = intensity * (1 - (head - i) / 4);
            ctx.strokeStyle = color;
            ctx.lineWidth = 1.8;
            ctx.beginPath();
            ctx.moveTo(a.x, a.y);
            ctx.lineTo(x, y);
            ctx.stroke();
            if (t < 1) {
                bloom(ctx, x, y, 16, color, .9);
                dot(ctx, {x, y}, 2.2, '#fffcda');
            }
        }
    }
}

function project(ctx, zoom, spread, lookup, orbit, width, height, gather) {
    network ??= buildNetwork();
    const {points, links, projected, layers, routes} = network;
    // Orbit the volume's centre on two axes. Ease into a head-on view of
    // the same three vertices before showing their outgoing relationships.
    const phase = orbit * Math.PI / 8;
    const free = 1 - ease(zoom, 0, .9);
    const initialYaw = .62 * Math.sin(phase) - .08;
    const initialPitch = .23 * Math.cos(phase);
    const yaw = initialYaw * free + .42 * Math.sin(zoom * Math.PI);
    const pitch = initialPitch * free - .16 * Math.sin(zoom * Math.PI);
    const cy = Math.cos(yaw);
    const sy = Math.sin(yaw);
    const cp = Math.cos(pitch);
    const sp = Math.sin(pitch);
    const focal = 800;
    // Leave a full line below the lower neighbour for the historical check.
    const distance = focal / (Math.pow(3, zoom) + 1.3 * spread);
    const [hx, hy, hz] = points[0];
    // Off-axis framing follows a straight path from the orbiting target to
    // the close-up. Apply the lens shift to every vertex, never to the hit alone.
    const x0 = hx - 320;
    const y0 = hy - 200;
    const z0 = hz * Math.cos(initialYaw) - x0 * Math.sin(initialYaw);
    const startDepth = z0 * Math.cos(initialPitch) + y0 * Math.sin(initialPitch);
    const startScale = focal / (focal - startDepth);
    const startX = 320 + (x0 * Math.cos(initialYaw) + hz * Math.sin(initialYaw)) * startScale;
    const startY = 200 + (y0 * Math.cos(initialPitch) - z0 * Math.sin(initialPitch)) * startScale;
    const targetX = 240 + (startX - 240) * free - 70 * spread - 58 * lookup;
    const targetY = 200 + (startY - 200) * free;
    const aimX = mix(320, hx, zoom);
    const aimY = mix(200, hy, zoom);
    const aimZ = hz * zoom;
    let screenX;
    let screenY;
    const dim = 1 - zoom * .79 - spread * .06;
    const halfW = width / 2;
    const halfH = height / 2;
    const expansion = 1 + Math.min(.34, (Math.min(width / 640, height / 400) - 1)) * (1 - zoom);
    for (const layer of layers) {
        layer.edges.length = 0;
        layer.nodes.length = 0;
    }
    for (let i = 0; i < points.length; i++) {
        const vertex = points[i];
        const x = vertex[0] - aimX;
        const y = vertex[1] - aimY;
        const z = vertex[2] - aimZ;
        const rotatedZ = z * cy - x * sy;
        const depth = rotatedZ * cp + y * sp;
        const factor = focal / (distance - depth);
        const p = projected[i];
        const u = (x * cy + z * sy) * factor;
        const v = (y * cp - rotatedZ * sp) * factor;
        if (!i) {
            screenX = targetX - u;
            screenY = targetY - v;
        }
        // Incoming stars condense along rays. The three tracked anchors stay
        // in focus and share one perspective transform throughout the move.
        const scatter = i < 3 ? 0 : gather * (1 + (i % 31) / 11);
        p.x = 320 + (screenX + u - 320) * (expansion + scatter);
        p.y = 200 + (screenY + v - 200) * (expansion + scatter);
        const margin = Math.min(halfW - Math.abs(p.x - 320), halfH - Math.abs(p.y - 200));
        const near = ease(depth, -165, 145);
        p.light = ease(margin, -3, 46) * (.11 + .89 * near);
        p.blur = zoom * ease(Math.abs(depth), 20, 85);
        p.size = (.64 + near * 1.18 + (i % 23 ? 0 : .86)) * Math.sqrt(factor);
        if (i >= 3 && margin > -3) layers[Math.floor(near * 7)].nodes.push(p);
    }
    for (const [i, j] of links) {
        const a = projected[i];
        const b = projected[j];
        const strength = Math.min(a.light, b.light);
        if (strength > .04) layers[Math.floor(strength * 7)].edges.push(a, b);
    }

    ctx.save();
    const alpha = ctx.globalAlpha * dim;
    // Carry the incoming signal all the way to the selected synapse.
    // In a tall frame the same strands enter from above the volume.
    const tall = height > width;
    const drift = 32 * Math.sin(phase) * free;
    for (const side of [-1, 1]) {
        const from = tall
            ? {x: 320 + side * 235 + drift, y: 200 + side * halfH}
            : {x: 320 + side * halfW, y: 200 - side * 125 + drift};
        const color = side < 0 ? gold : ice;
        ctx.globalAlpha = alpha * (.35 + gather * .45) * free;
        filament(ctx, from, projected[0], color, 1, 6 + zoom * 13, 85 + drift * side);
        bloom(ctx, from.x, from.y, 148, color, .58);
    }
    ctx.lineWidth = .66 + zoom * .4;
    // Draw far strands first, then brighter foreground synapses over them.
    for (const [index, {edges, nodes}] of layers.entries()) {
        ctx.beginPath();
        for (let k = 0; k < edges.length; k += 2) {
            ctx.moveTo(edges[k].x, edges[k].y);
            ctx.lineTo(edges[k + 1].x, edges[k + 1].y);
        }
        ctx.strokeStyle = index < 3 ? '#4088c9' : '#81f2ee';
        ctx.globalAlpha = alpha * (.08 + index * .073) * (1 - gather);
        ctx.stroke();
        for (const p of nodes) {
            ctx.globalAlpha = alpha * p.light;
            const color = p.warm ? gold : ice;
            if (p.warm || (p.blur > .03 && p.size > 1.4)) {
                bloom(ctx, p.x, p.y, p.size * (5 + p.blur * 6), color, .64);
            }
            ctx.globalAlpha *= 1 - p.blur;
            dot(ctx, p, p.size * .9, color);
        }
    }
    ctx.globalAlpha = alpha;
    signals(ctx, routes, projected, orbit + zoom * 2.5, zoom);
    ctx.restore();
    return projected.slice(0, 3);
}

function path(ctx, from, to, color, progress, dashed = false) {
    if (!progress) return;
    const angle = Math.atan2(to.y - from.y, to.x - from.x);
    const length = Math.hypot(to.x - from.x, to.y - from.y) * progress;
    ctx.save();
    ctx.translate(from.x, from.y);
    ctx.rotate(angle);
    ctx.strokeStyle = color;
    ctx.lineWidth = 3.5;
    if (dashed) ctx.setLineDash([10, 9]);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(length, 0);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.beginPath();
    ctx.moveTo(length - 13, -7);
    ctx.lineTo(length, 0);
    ctx.lineTo(length - 13, 7);
    ctx.stroke();
    ctx.restore();
}

function documentIcon(ctx, x, y, color, checked) {
    ctx.save();
    ctx.translate(x, y);
    ctx.strokeStyle = color;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-26, -34);
    ctx.lineTo(10, -34);
    ctx.lineTo(26, -18);
    ctx.lineTo(26, 34);
    ctx.lineTo(-26, 34);
    ctx.closePath();
    ctx.moveTo(10, -34);
    ctx.lineTo(10, -18);
    ctx.lineTo(26, -18);
    for (const line of [-8, 4, 16]) {
        ctx.moveTo(-14, line);
        ctx.lineTo(line === 16 ? 0 : 13, line);
    }
    ctx.stroke();
    if (checked) {
        ctx.globalAlpha *= checked;
        core(ctx, {x: 25, y: 25}, 17, mint);
        ctx.strokeStyle = '#06161e';
        ctx.beginPath();
        ctx.moveTo(16, 25);
        ctx.lineTo(23, 32);
        ctx.lineTo(35, 18);
        ctx.stroke();
    }
    ctx.restore();
}

export function drawHippocampus(ctx, {
    position, labels = {}, fontSize = 19, orbit = 0, edgeState = 'pending',
    viewWidth = 640, viewHeight = 400, arrival = 1, labelOpacity = 1,
}) {
    ctx.save();
    const zoom = ease(position, 0, 1);
    const spread = ease(position, 1, 1.75);
    const lookup = ease(position, 2, 2.38);
    const gather = (1 - ease(arrival, 0, .95)) * (1 - ease(position, 0, .4));
    atmosphere(ctx, viewWidth, viewHeight, position, orbit * (1 - zoom));
    const [hit, upper, lower] = project(ctx, zoom, spread, lookup, orbit, viewWidth, viewHeight, gather);
    const opacity = ctx.globalAlpha;
    ctx.font = '550 ' + fontSize + 'px system-ui, sans-serif';
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'center';
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    function label(key, x, y, color, width) {
        if (!labels[key]) return;
        const alpha = ctx.globalAlpha;
        ctx.globalAlpha = alpha * labelOpacity;
        ctx.fillStyle = color;
        ctx.fillText(labels[key], x, y, width);
        ctx.globalAlpha = alpha;
    }

    // Light carries across cuts. The halo expands faster than the nucleus
    // on approach, before splitting into the two source paths.
    const local = ease(position, .77, .98);
    const radius = 7 + zoom * 19 - spread * 3;
    bloom(ctx, hit.x, hit.y, 108 + zoom * 52, gold, .29);
    ctx.globalAlpha = opacity * (1 - lookup);
    for (const pin of [upper, lower]) bloom(ctx, pin.x, pin.y, 12 + 45 * zoom, mint, .35);
    const isolate = ease(position, 1, 1.23);
    const review = ease(position, 1.55, 1.92) * (1 - ease(position, 2, 2.2));
    const removed = edgeState === 'removed';
    const confirmed = edgeState === 'confirmed' && position >= 1.78;
    const ink = removed ? coral : confirmed ? mint : gold;
    const dark = '#06161e';

    // The overview shows neighbours, not approved links. Retire both thin
    // guides before reviewing a single directed edge, leaving B in place.
    // C remains a separate, unconnected source during the A-to-B review.
    // Only the neutral guides disappear when the active edge takes over.
    ctx.globalAlpha = opacity * (1 - isolate);
    if (ctx.globalAlpha) {
        ctx.beginPath();
        ctx.moveTo(upper.x, upper.y);
        ctx.lineTo(hit.x, hit.y);
        ctx.lineTo(lower.x, lower.y);
        ctx.lineWidth = 1.5;
        ctx.strokeStyle = '#6992a3';
        ctx.stroke();
    }
    ctx.globalAlpha = opacity * (1 - lookup);
    if (!removed) {
        const end = {x: upper.x - 22, y: upper.y + 12};
        const reach = ease(position, 1.16, 1.72);
        // The director holds position 2 while the candidate is checked.
        // Continue the travelling seal during that hold, in either direction.
        const seal = confirmed ? ease(position, 1.78, 1.94) * ease(arrival, .55, .94) : 0;
        const strength = ctx.globalAlpha;
        path(ctx, hit, end, seal >= 1 ? mint : gold, reach, seal < 1);
        ctx.globalAlpha = strength * seal;
        filament(ctx, hit, end, mint, seal, 1.35, 0);
        ctx.globalAlpha = strength;
    }
    const neighbourRadius = 3 + 8 * zoom + 7 * local;
    core(ctx, upper, neighbourRadius, mint);
    ctx.globalAlpha *= local;
    label('ruleId', upper.x, upper.y, dark, 24);
    label('pointerRule', upper.x + 103, upper.y, ice, 153);
    ctx.globalAlpha = opacity * (1 - lookup) * (1 - isolate * .33);
    core(ctx, lower, neighbourRadius, ice);
    ctx.globalAlpha *= local;
    label('faultId', lower.x, lower.y, dark, 24);
    label('faultRule', lower.x + 103, lower.y, ice, 153);

    // Keep the section reference with A as the same camera moves on to
    // pointer verification. Existing catalogs can still use generic labels.
    ctx.globalAlpha = opacity * local;
    const left = mix(179, 118, spread);
    const top = mix(97, 99, spread) - 22 * lookup;
    label(labels.paper ? 'paper' : 'node', left, top, gold, 212);
    label('chapter', left, top + 35, gold, 212);
    ctx.globalAlpha *= 1 - isolate;
    label('context', 179, 272, ice, 289);

    ctx.globalAlpha = opacity * review;
    const outcome = removed ? 'removedEdge' : confirmed ? 'confirmedEdge' : 'pendingEdge';
    const reason = removed ? 'removedWhy' : confirmed ? 'confirmedWhy' : 'pendingWhy';
    if (labels[outcome]) {
        label(outcome, 396, 200, ink, 366);
        label(reason, 320, 269, '#e0fff2', 590);
        label('reverseNote', 198, 329, ice, 364);
    } else if (review && labels.edge) {
        // Earlier translations have only a line-style key. Keep it off the graph.
        label('edge', 396, 200, ice, 366);
        for (const [key, color, x] of [['candidate', gold, 170], ['confirmed', mint, 470]]) {
            ctx.strokeStyle = color;
            ctx.lineWidth = 3;
            ctx.setLineDash(key === 'candidate' ? [10, 9] : []);
            ctx.beginPath();
            ctx.moveTo(x - 50, 290);
            ctx.lineTo(x + 50, 290);
            ctx.stroke();
            label(key, x, 330, color, 240);
        }
    }

    ctx.strokeStyle = gold;
    for (let i = 0; i < 3; i++) {
        ctx.globalAlpha = opacity * (.62 - .2 * i);
        ctx.lineWidth = 1.35 - .32 * i;
        const pulse = (1 - zoom) * Math.sin(orbit * Math.PI / .9 + i);
        ctx.beginPath();
        ctx.arc(hit.x, hit.y, radius + 5 + i * (4 + 5 * zoom) + pulse * 2, 0, Math.PI * 2);
        ctx.stroke();
    }
    ctx.globalAlpha = opacity;
    core(ctx, hit, radius, gold);
    ctx.globalAlpha = opacity * local;
    label('hitId', hit.x, hit.y, dark, 24);

    const primary = ease(position, 2.14, 2.46);
    const failure = ease(position, 2.42, 2.58);
    const backup = ease(position, 2.6, 2.89);
    const verified = ease(position, 2.86, 3);
    const start = {x: hit.x + radius, y: hit.y};
    const breakPoint = {x: 427, y: 90};
    const source = {x: 475, y: 286};
    ctx.globalAlpha = opacity * primary;
    filament(ctx, start, breakPoint, gold, primary, 1.65, -26);
    ctx.globalAlpha *= failure;
    filament(ctx, start, breakPoint, coral, failure, 1.65, -26);
    bloom(ctx, 427, 90, 74, coral, .7);
    ctx.strokeStyle = coral;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(414, 77);
    ctx.lineTo(440, 103);
    ctx.moveTo(440, 77);
    ctx.lineTo(414, 103);
    ctx.stroke();
    ctx.globalAlpha = opacity * primary;
    label('primary', 307, 56, failure ? coral : gold, 212);

    ctx.globalAlpha = opacity * backup;
    filament(ctx, start, source, mint, backup, 2, 20);
    label('backup', 225, 306, mint, 210);
    bloom(ctx, 510, 286, 87, mint, .25 + .42 * verified);
    documentIcon(ctx, 510, 286, ice, verified);
    label('source', 510, 220, ice, 212);
    ctx.globalAlpha *= verified;
    label(labels.copyCheck ? 'copyCheck' : 'verified', 472, 358, mint, 300);
    label('onlyPrimary', 157, 358, coral, 284);
    ctx.restore();
    return [hit.x, hit.y];
}
