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
 * @fileoverview MathML output for mathematical expressions in Markdown.
 */

import { node } from './syntax.js';

const greek = {
    alpha: 'α', beta: 'β', gamma: 'γ', delta: 'δ', epsilon: 'ϵ', varepsilon: 'ε', zeta: 'ζ',
    eta: 'η', theta: 'θ', iota: 'ι', kappa: 'κ', lambda: 'λ', mu: 'μ', nu: 'ν', xi: 'ξ',
    pi: 'π', rho: 'ρ', sigma: 'σ', tau: 'τ', upsilon: 'υ', phi: 'ϕ', varphi: 'φ', chi: 'χ',
    psi: 'ψ', omega: 'ω', Gamma: 'Γ', Delta: 'Δ', Theta: 'Θ', Lambda: 'Λ', Xi: 'Ξ', Pi: 'Π',
    Sigma: 'Σ', Phi: 'Φ', Psi: 'Ψ', Omega: 'Ω',
};
const operators = {
    cdot: '·', times: '×', div: '÷', pm: '±', mp: '∓', le: '≤', leq: '≤', ge: '≥', geq: '≥',
    ne: '≠', neq: '≠', approx: '≈', equiv: '≡', propto: '∝', infty: '∞', sum: '∑', prod: '∏',
    int: '∫', iint: '∬', oint: '∮', partial: '∂', nabla: '∇', to: '→', mapsto: '↦',
    rightarrow: '→', Rightarrow: '⇒', leftarrow: '←', Leftarrow: '⇐', leftrightarrow: '↔',
    forall: '∀', exists: '∃', in: '∈', notin: '∉', subset: '⊂', subseteq: '⊆', emptyset: '∅',
    cap: '∩', cup: '∪', land: '∧', lor: '∨', neg: '¬', dots: '…', ldots: '…', cdots: '⋯',
    lbrace: '{', rbrace: '}', langle: '⟨', rangle: '⟩', vert: '|', Vert: '‖',
};
const accents = {hat: '^', bar: '¯', overline: '¯', vec: '→', dot: '˙', ddot: '¨'};
const functions = new Set('sin cos tan cot sec csc arcsin arccos arctan log ln lg exp max min sup inf det lim gcd'.split(' '));

/** A small TeX expression grammar. Unsupported commands leave the entire original expression visible. */
function expression(source) {
    let position = 0;
    const fail = () => { throw new SyntaxError('Unsupported mathematical expression.'); };
    function peek() {
        while (position < source.length && /\s/.test(source[position])) position++;
        return source[position];
    }

    function atom(depth) {
        if (depth > 48) fail();
        const ch = peek();
        if (ch === undefined || '}^_'.includes(ch)) fail();
        position++;
        if (ch === '{') return row('}', depth + 1);
        if (ch === '\\') {
            const key = /^(?:[a-zA-Z]+|.)/.exec(source.slice(position))?.[0];
            if (!key) fail();
            position += key.length;
            const argument = () => atom(depth + 1);
            if (Object.hasOwn(greek, key)) return node('mi', [greek[key]]);
            if (Object.hasOwn(operators, key)) return node('mo', [operators[key]]);
            if (Object.hasOwn(accents, key)) return node('mover', [argument(), node('mo', [accents[key]])]);
            if (functions.has(key)) return node('mi', [key], {mathvariant: 'normal'});
            if (['frac', 'dfrac', 'tfrac'].includes(key)) return node('mfrac', [argument(), argument()]);
            if (key === 'sqrt') {
                if (peek() !== '[') return node('msqrt', [argument()]);
                position++;
                const root = row(']', depth + 1);
                return node('mroot', [argument(), root]);
            }
            if (['text', 'mathrm', 'operatorname', 'mathbf', 'mathbb'].includes(key)) {
                if (peek() !== '{') fail();
                const end = source.indexOf('}', ++position);
                if (end < 0) fail();
                const value = source.slice(position, end);
                position = end + 1;
                if (value.includes('{')) fail();
                if (key === 'text') return node('mtext', [value]);
                const variant = key === 'mathbf' ? 'bold' : key === 'mathbb' ? 'double-struck' : 'normal';
                return node('mi', [value], {mathvariant: variant});
            }
            if (key === 'left' || key === 'right') {
                const delimiter = argument();
                delimiter.props.stretchy = 'true';
                return delimiter;
            }
            if ('{}|%#$&_'.includes(key)) return node('mo', [key]);
            if ([',', ':', ';', ' ', 'quad', 'qquad'].includes(key)) {
                return node('mspace', [], {width: key === 'qquad' ? '2em' : key === 'quad' ? '1em' : '.25em'});
            }
            fail();
        }
        if (/\d/.test(ch)) {
            const number = /^\d+(?:\.\d+)?/.exec(source.slice(position - 1))[0];
            position += number.length - 1;
            return node('mn', [number]);
        }
        if (/\p{L}/u.test(ch)) return node('mi', [ch]);
        const props = '()[]|'.includes(ch) ? {stretchy: 'false'} : {};
        return node('mo', [ch === '-' ? '−' : ch], props);
    }

    function row(close, depth) {
        const parts = [];
        while (peek() !== close) {
            const base = atom(depth);
            let lower, upper;
            while (peek() === '_' || peek() === '^') {
                if (source[position++] === '_') {
                    if (lower) fail();
                    lower = atom(depth + 1);
                } else {
                    if (upper) fail();
                    upper = atom(depth + 1);
                }
            }
            if (!lower && !upper) {
                parts.push(base);
                continue;
            }
            const limits = ['∑', '∏', 'lim', 'max', 'min'].includes(base.children[0]);
            const tag = limits ? (lower && upper ? 'munderover' : lower ? 'munder' : 'mover') :
                (lower && upper ? 'msubsup' : lower ? 'msub' : 'msup');
            parts.push(node(tag, [base, lower, upper].filter(Boolean)));
        }
        if (close) position++;
        return parts.length === 1 ? parts[0] : node('mrow', parts);
    }
    return row(undefined, 0);
}

export function formula(source, display, original) {
    try {
        const math = node('math', [expression(source)], {
            display: display ? 'block' : 'inline', 'aria-label': source,
        });
        return display ? node('div', [math], {class: 'md-equation'}) :
            node('span', [math], {class: 'md-inline-equation'});
    } catch (error) {
        if (!(error instanceof SyntaxError)) throw error;
        return display ? node('pre', [node('code', [original])]) : node('code', [original]);
    }
}
