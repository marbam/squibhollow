(function (SH) {
    'use strict';

    // Every picture in the game is drawn here with canvas paths. All are centred on 0,0 in a 48px tile.

    const TAU = Math.PI * 2;
    const art = SH.art = {};

    const oval = (c, x, y, rx, ry, fill, rot) => {
        c.beginPath();
        c.ellipse(x, y, Math.max(0, rx), Math.max(0, ry), rot || 0, 0, TAU);
        c.fillStyle = fill;
        c.fill();
    };
    const line = (c, pts, colour, w) => {
        c.beginPath();
        c.moveTo(pts[0], pts[1]);
        for (let i = 2; i < pts.length; i += 2) c.lineTo(pts[i], pts[i + 1]);
        c.strokeStyle = colour;
        c.lineWidth = w;
        c.lineCap = c.lineJoin = 'round';
        c.stroke();
    };
    const poly = (c, pts, fill) => {
        c.beginPath();
        c.moveTo(pts[0], pts[1]);
        for (let i = 2; i < pts.length; i += 2) c.lineTo(pts[i], pts[i + 1]);
        c.closePath();
        c.fillStyle = fill;
        c.fill();
    };
    const box = (c, x, y, w, h, r, fill) => {
        c.beginPath();
        c.roundRect(x, y, w, h, r);
        c.fillStyle = fill;
        c.fill();
    };
    Object.assign(art, { oval, line, poly, box });

    const INK = '#1b1420';
    const eye = (c, x, y, r) => {
        oval(c, x, y, r, r * 1.15, INK);
        oval(c, x + r * 0.3, y - r * 0.4, r * 0.35, r * 0.35, '#fff');
    };

    // --- the four hedgerow folk. v: 'front', 'back' or 'side' (facing right) ---

    const HEADS = {
        shrew(c, v) {
            const fur = '#a9744a', pale = '#f0d3ae', pink = '#e8a08d', whisker = '#5d3d26';
            const ear = v === 'side' ? -7 : -10;
            oval(c, ear, -9, 5, 5, fur);
            oval(c, ear, -9, 3, 3, pink);
            if (v !== 'side') { oval(c, 10, -9, 5, 5, fur); oval(c, 10, -9, 3, 3, pink); }
            oval(c, 0, -2, 12, 10.5, fur);
            if (v === 'front') {
                oval(c, 0, 3, 6, 6, pale);
                oval(c, 0, 7, 3.4, 4.5, pale);
                oval(c, 0, 10.5, 2.3, 2, '#c2485a');
                eye(c, -5, -3, 2); eye(c, 5, -3, 2);
                line(c, [-4, 7, -12, 5], whisker, 0.8);
                line(c, [4, 7, 12, 5], whisker, 0.8);
            } else if (v === 'side') {
                poly(c, [6, -7, 21, 3, 6, 7], pale);
                oval(c, 20.5, 3, 2.4, 2, '#c2485a');
                eye(c, 5, -3, 2.1);
                line(c, [13, 3, 10, 9], whisker, 0.8);
            }
        },
        mole(c, v) {
            oval(c, 0, -2, 13, 11, '#4a4158');
            oval(c, -3, -7, 7, 3.5, '#62577a');
            if (v === 'back') return;
            const nx = v === 'side' ? 13 : 0, ny = v === 'side' ? 1 : 4;
            for (let i = 0; i < 7; i++) {
                const a = (i / 7) * TAU;
                oval(c, nx + Math.cos(a) * 3.8, ny + Math.sin(a) * 3.8, 2.3, 1.4, '#f29bb0', a);
            }
            oval(c, nx, ny, 2.2, 2.2, '#d9708c');
            for (const x of v === 'side' ? [5] : [-5.5, 5.5]) { // round spectacles
                c.beginPath();
                c.arc(x, -4, 3.7, 0, TAU);
                c.fillStyle = '#d8ecf5'; c.fill();
                c.strokeStyle = '#f1d27a'; c.lineWidth = 1.4; c.stroke();
                oval(c, x, -4, 1.3, 1.3, INK);
            }
        },
        toad(c, v) {
            const skin = '#86a84c', wart = '#5f7d30', pale = '#dfe3a0';
            oval(c, 0, 0, 15, 9.5, skin);
            for (const x of v === 'side' ? [5] : [-8, 8]) oval(c, x, -8, 5, 5, skin);
            oval(c, -9, 1, 1.6, 1.4, wart);
            oval(c, -4, -4, 1.4, 1.2, wart);
            if (v === 'back') { oval(c, 5, 0, 2, 1.7, wart); return; }
            for (const x of v === 'side' ? [6] : [-8, 8]) {
                oval(c, x, -8, 3.4, 3.4, '#ffd65c');
                oval(c, x, -8, 2.5, 1.2, INK);
            }
            if (v === 'front') {
                oval(c, 0, 5, 11, 4, pale);
                line(c, [-10, 2.5, 0, 4.5, 10, 2.5], '#4d6626', 1.5);
            } else {
                oval(c, 6, 5, 8, 3.6, pale);
                line(c, [2, 4, 14, 1.5], '#4d6626', 1.5);
            }
        },
        wren(c, v) {
            const pale = '#f1dfc0', bar = '#6f4323', beak = '#f0b03c';
            oval(c, 0, -2, 11.5, 10.5, '#9a6238');
            if (v === 'back') {
                line(c, [-5, -8, 5, -8], bar, 1.4);
                line(c, [-7, -3, 7, -3], bar, 1.4);
            } else if (v === 'front') {
                oval(c, 0, 4, 8, 6, pale);
                line(c, [-9, -7, -3, -5.5], pale, 2);
                line(c, [9, -7, 3, -5.5], pale, 2);
                eye(c, -5, -2, 2); eye(c, 5, -2, 2);
                poly(c, [-2.6, 1, 2.6, 1, 0, 7], beak);
            } else {
                oval(c, 4, 4, 7, 5.5, pale);
                line(c, [1, -7, 9, -6], pale, 2);
                eye(c, 5, -2, 2.1);
                poly(c, [10, -2, 20, 1, 10, 3], beak);
            }
        },
    };
    const BODY = { shrew: '#a9744a', mole: '#4a4158', toad: '#86a84c', wren: '#9a6238' };
    const FEET = { shrew: '#e8a08d', mole: '#f29bb0', toad: '#6f8f3a', wren: '#f0b03c' };
    const viewOf = (dir) => (dir === 1 ? 'front' : dir === 3 ? 'back' : 'side');

    /** dir: 0 right, 1 down, 2 left, 3 up. step drives the walk cycle. */
    art.critter = function (c, char, dir, step, riding) {
        const v = viewOf(dir), feet = FEET[char.kind];
        const swing = Math.sin(step * 7) * 3.4;
        c.save();
        if (dir === 2) c.scale(-1, 1);
        if (!riding) {
            oval(c, v === 'side' ? -2 + swing : -5, 15 - Math.max(0, swing) * 0.7, 4.4, 2.8, feet);
            oval(c, v === 'side' ? 2 - swing : 5, 15 + Math.min(0, swing) * 0.7, 4.4, 2.8, feet);
        }
        if (char.kind === 'wren') { // a wren's tail sticks straight up
            if (v === 'side') poly(c, [-7, 10, -17, -5, -12, -7, -3, 5], '#7c4b29');
            if (v === 'back') poly(c, [-4, 12, -5, -5, 5, -5, 4, 12], '#7c4b29');
        }
        if (char.kind === 'shrew' && v === 'side') line(c, [-7, 11, -14, 12, -18, 7], '#e8a08d', 2);
        // a coat in the player's colour
        oval(c, 0, 8, 9.5, 8, BODY[char.kind]);
        box(c, -9.5, 3, 19, 10.5, 5, char.color);
        box(c, -9.5, 10, 19, 3.5, 2, char.dark);
        if (v === 'front') { oval(c, 0, 7, 1.2, 1.2, '#fff6d8'); oval(c, 0, 10.5, 1.2, 1.2, '#fff6d8'); }
        const paw = char.kind === 'mole' ? 4.2 : 2.8;
        if (v === 'side') oval(c, 1 - swing * 0.8, 9, paw, paw, feet);
        else {
            oval(c, -10, 8 + swing * 0.5, paw, paw, feet);
            oval(c, 10, 8 - swing * 0.5, paw, paw, feet);
        }
        c.translate(0, -7 + Math.abs(swing) * 0.25);
        HEADS[char.kind](c, v);
        c.translate(0, 8); // scarf ends
        if (v === 'side') poly(c, [-8, 0, -18 - swing * 0.5, 2, -15, 7, -7, 4], char.dark);
        if (v === 'back') poly(c, [-2, 0, 4, 0, 6 + swing * 0.4, 10, 0, 9], char.dark);
        c.restore();
    };

    // --- rideable bugs, drawn under the rider ---

    const BUGS = {
        cricket(c, v, s) {
            const leg = '#4b7a24', thigh = '#68a032', green = '#8cc63f', dark = '#7ab534';
            for (const x of [-9, 0, 9]) line(c, [x, 13, x - 3 + s, 19], leg, 2.2);
            if (v === 'side') {
                line(c, [-4, 11, -15, -1, -19, 18], thigh, 4);
                oval(c, 0, 10, 18, 7, green);
                oval(c, -5, 7, 12, 4, '#b4e06a');
                oval(c, 16, 7, 6.5, 6, dark);
                eye(c, 18, 6, 2);
                line(c, [18, 2, 24, -8, 30, -10], leg, 1.3);
                return;
            }
            line(c, [-10, 12, -19, 2, -20, 18], thigh, 3.6);
            line(c, [10, 12, 19, 2, 20, 18], thigh, 3.6);
            oval(c, 0, 11, 12, 8, green);
            if (v === 'back') { line(c, [0, 5, 0, 18], '#5f9529', 1.5); return; }
            oval(c, 0, 14, 8, 6, dark);
            eye(c, -4, 13, 2); eye(c, 4, 13, 2);
            line(c, [-4, 10, -11, 3], leg, 1.3);
            line(c, [4, 10, 11, 3], leg, 1.3);
        },
        beetle(c, v, s) {
            const jaw = '#2a1620', shell = '#7a2f3f', shine = '#b25468', head = '#43202c';
            for (const x of [-10, 0, 10]) line(c, [x, 13, x + Math.sign(x) * 4 + s, 20], jaw, 2.6);
            if (v === 'side') {
                oval(c, -2, 10, 17, 9, shell);
                oval(c, -5, 6, 10, 4, shine);
                oval(c, 14, 11, 6.5, 6, head);
                line(c, [17, 9, 26, 4, 29, 9], jaw, 3);
                line(c, [23, 6, 25, 1], jaw, 2.2);
                eye(c, 16, 9, 1.6);
                return;
            }
            oval(c, 0, 10, 15, 10, shell);
            line(c, [0, 1, 0, 19], '#4f1d29', 1.6);
            oval(c, -6, 6, 4, 3, shine);
            if (v === 'back') return;
            oval(c, 0, 15, 8, 5, head);
            line(c, [-5, 16, -12, 22, -5, 24], jaw, 3);
            line(c, [5, 16, 12, 22, 5, 24], jaw, 3);
            eye(c, -4, 14, 1.6); eye(c, 4, 14, 1.6);
        },
        snail(c, v, s) {
            const skin = '#e6c79a', shell = '#c9688a', whorl = '#8f3d60';
            c.strokeStyle = whorl;
            if (v === 'side') {
                box(c, -19 + s * 0.4, 13, 40, 7, 3.5, skin);
                oval(c, 18, 11, 5, 7, skin);
                line(c, [18, 6, 17, -2], skin, 2);
                line(c, [21, 6, 24, -1], skin, 2);
                oval(c, 17, -3, 1.8, 1.8, INK); oval(c, 24, -2, 1.8, 1.8, INK);
                oval(c, -2, 8, 14, 11, shell);
                c.strokeStyle = whorl; c.lineWidth = 2.2; c.beginPath();
                for (let a = 0; a < 11; a += 0.3) c.lineTo(-2 + Math.cos(a) * a * 1.05, 8 + Math.sin(a) * a * 0.85);
                c.stroke();
                return;
            }
            oval(c, 0, 17, 11, 5, skin);
            oval(c, 0, 8, 14, 11, shell);
            c.lineWidth = 2;
            for (const r of [10, 6, 2.5]) { c.beginPath(); c.ellipse(0, 8, r, r * 0.8, 0, 0, TAU); c.stroke(); }
            if (v === 'back') return;
            oval(c, 0, 16, 7, 5.5, skin);
            line(c, [-3, 13, -6, 5], skin, 2);
            line(c, [3, 13, 6, 5], skin, 2);
            oval(c, -6, 4, 1.8, 1.8, INK); oval(c, 6, 4, 1.8, 1.8, INK);
        },
        newt(c, v, s) {
            const skin = '#e8663c', leg = '#b8431f', dot = '#ffd166';
            if (v === 'side') {
                line(c, [-12, 13, -21, 12 + s * 0.6, -27, 7 + s], skin, 5);
                for (const x of [-9, 9]) line(c, [x, 14, x + s, 20], leg, 3.2);
                for (let x = -12; x < 12; x += 5) poly(c, [x, 7, x + 2.5, 2, x + 5, 7], '#ffb03c');
                box(c, -15, 6, 30, 11, 5.5, skin);
                oval(c, 18, 10, 8, 6, skin);
                eye(c, 20, 7.5, 2);
                for (const x of [-9, -1, 7]) oval(c, x, 10, 2, 1.7, dot);
                return;
            }
            for (const x of [-1, 1]) {
                line(c, [x * 8, 9, x * 16, 12 + s * x], leg, 3.2);
                line(c, [x * 8, 15, x * 15, 20 - s * x], leg, 3.2);
            }
            oval(c, 0, 10, 10, 10, skin);
            oval(c, -4, 8, 1.8, 1.8, dot); oval(c, 4, 11, 1.8, 1.8, dot);
            if (v === 'back') { line(c, [0, 16, s, 23], skin, 5); return; }
            oval(c, 0, 16, 8.5, 6.5, skin);
            eye(c, -5, 14, 2); eye(c, 5, 14, 2);
            line(c, [-3, 19, 3, 19], '#8c2f12', 1.3);
        },
    };
    art.bug = function (c, type, dir, step) {
        c.save();
        if (dir === 2) c.scale(-1, 1);
        BUGS[type](c, viewOf(dir), Math.sin(step * 7) * 2.5);
        c.restore();
    };

    // --- a squib: a fat paper firework standing on end. f runs 0..1 as the fuse burns down ---

    art.squib = function (c, char, f, t, drill) {
        const urge = f > 0.7 ? Math.sin(t * 0.9) * 1.3 : 0;
        const puff = 1 + Math.sin(t * (0.12 + f * 0.25)) * 0.05;
        c.save();
        oval(c, 0, 16, 13, 4, 'rgba(0,0,0,.3)');
        c.translate(urge, 14);
        c.scale(puff, 2 - puff);
        c.save();
        c.beginPath();
        c.roundRect(-10, -25, 20, 25, 4);
        c.clip();
        c.fillStyle = '#f6ead0';
        c.fillRect(-10, -25, 20, 25);
        for (let y = -22; y < 24; y += 12) poly(c, [-12, y, 12, y - 8, 12, y - 2, -12, y + 6], char.color);
        c.fillStyle = 'rgba(0,0,0,.16)';
        c.fillRect(4, -25, 7, 25);
        c.restore();
        box(c, -11.5, -3, 23, 4.5, 2, char.dark);
        if (drill) poly(c, [-9, -25, 0, -37, 9, -25], '#c9d3df'); else oval(c, 0, -25, 10, 3.4, char.dark);
        const len = 10 * (1 - f) + 1, top = drill ? -36 : -26;
        line(c, [0, top, 2, top - len * 0.6, 5, top - len], '#d8c7a1', 2);
        const r = 3 + Math.sin(t * 1.7) * 1.2;
        oval(c, 5, top - len, r + 2.5, r + 2.5, 'rgba(255,180,60,.45)');
        oval(c, 5, top - len, r, r, '#fff3b0');
        c.restore();
    };

    // --- pick-ups ---

    const ICONS = {
        squib(c) {
            box(c, -6, -8, 12, 17, 3, '#f6ead0');
            poly(c, [-6, 0, 6, -5, 6, 0, -6, 5], '#e5484d');
            line(c, [0, -8, 4, -13], '#f6ead0', 2);
            oval(c, 4, -13, 2.4, 2.4, '#ffd65c');
        },
        spark(c) {
            for (let i = 0; i < 8; i++) {
                const a = (i / 8) * TAU, r = i % 2 ? 7 : 13;
                line(c, [Math.cos(a) * 3, Math.sin(a) * 3, Math.cos(a) * r, Math.sin(a) * r], '#ffcf4a', 2.8);
            }
            oval(c, 0, 0, 4, 4, '#fff6d0');
        },
        feet(c) {
            const skin = '#ffd9b8';
            oval(c, -4, 3, 4, 6.5, skin, 0.2);
            oval(c, 6, -2, 4, 6.5, skin, 0.2);
            for (const [x, y] of [[-5, -6], [-1, -5], [5, -11], [9, -9]]) oval(c, x, y, 1.8, 1.8, skin);
        },
        boots(c) {
            poly(c, [-7, -11, 2, -11, 2, 1, 11, 4, 11, 9, -7, 9], '#d98841');
            box(c, -8, 8, 20, 3.5, 1, '#5b3416');
            box(c, -8, -12, 11, 4, 2, '#f2c27d');
        },
        drill(c) {
            poly(c, [-8, -4, 8, -4, 0, 13], '#c9d3df');
            line(c, [-6, 0, 5, 2], '#75869a', 1.8);
            line(c, [-4, 5, 3, 7], '#75869a', 1.8);
            box(c, -10, -10, 20, 7, 2, '#75869a');
        },
        whistle(c) {
            oval(c, -3, 2, 8.5, 8.5, '#f3c64e');
            box(c, -3, -6.5, 16, 7, 2, '#f3c64e');
            oval(c, -3, 2, 3.6, 3.6, '#8a5b10');
            line(c, [-8, -10, -11, -14], '#fff', 1.8);
            line(c, [-3, -11, -3, -15], '#fff', 1.8);
        },
        sock(c) {
            poly(c, [-6, -12, 4, -12, 4, 1, 11, 5, 9, 11, -3, 10, -6, 5], '#7a8f6a');
            line(c, [-5, -6, 4, -6], '#55694a', 2.4);
            line(c, [8, -8, 10, -13], '#a6d45c', 1.6);
            line(c, [12, -4, 14, -9], '#a6d45c', 1.6);
        },
    };
    art.icon = (c, type) => ICONS[type](c);

    /** Pick-ups sit on seed-packet cards. Bad luck gets a murky one. */
    art.item = function (c, type, t) {
        oval(c, 0, 17, 14, 4, 'rgba(0,0,0,.28)');
        c.save();
        c.translate(0, Math.sin(t * 0.07) * 1.8);
        box(c, -18, -18, 36, 36, 9, type === 'sock' ? '#c8d3b4' : '#fff3d6');
        box(c, -15.5, -15.5, 31, 31, 7, type === 'sock' ? '#3c3346' : type === 'whistle' ? '#7a3f8f' : '#2f4a63');
        ICONS[type](c);
        c.restore();
    };

    // --- scenery ---

    const STONES = {
        pot(c) {
            for (const x of [-9, 0, 9]) { oval(c, x - 2, -19, 3.6, 6.5, '#6fbf57', -0.4); oval(c, x + 3, -19, 3.4, 6.5, '#4f9c43', 0.4); }
            poly(c, [-15, -8, 15, -8, 11, 20, -11, 20], '#b9623b');
            poly(c, [4, -8, 15, -8, 11, 20, 3, 20], '#94482a');
            box(c, -19, -15, 38, 10, 3, '#d27a4e');
        },
        rock(c) {
            oval(c, 0, 5, 21, 17, '#69788a');
            oval(c, -3, 0, 17, 13, '#8594a5');
            oval(c, -7, -5, 8, 5, '#a5b3c0');
            oval(c, 8, -5, 9, 4.5, '#6fa05a');
            oval(c, 12, 0, 5, 4, '#5a8a49');
        },
        root(c) {
            oval(c, 0, 6, 21, 16, '#5a3a24');
            for (const a of [-14, -5, 5, 14]) line(c, [a * 0.4, -10, a, 4, a * 1.35, 19], a < 0 ? '#8a5f3c' : '#6f4a2e', 7);
            oval(c, 0, -9, 11, 6, '#a3764c');
            oval(c, 0, -9, 6, 3, '#7b5433');
        },
        urn(c) {
            for (const x of [-9, 0, 9]) oval(c, x, -19, 6, 5, '#e87fa5');
            oval(c, 4, -22, 4, 3, '#ffc1d6');
            box(c, -13, 13, 26, 7, 2, '#a9b8b3');
            poly(c, [-18, -14, 18, -14, 9, 14, -9, 14], '#dfe9e4');
            poly(c, [5, -14, 18, -14, 9, 14, 3, 14], '#b4c6c0');
            box(c, -20, -17, 40, 6, 3, '#f2f8f4');
        },
        stump(c) {
            poly(c, [-17, -8, 17, -8, 20, 20, -20, 20], '#75512f');
            poly(c, [5, -8, 17, -8, 20, 20, 7, 20], '#5a3c21');
            oval(c, 0, -9, 18, 9, '#d3a86c');
            c.strokeStyle = '#a57b45';
            c.lineWidth = 1.6;
            for (const r of [12, 7, 3]) { c.beginPath(); c.ellipse(0, -9, r, r * 0.5, 0, 0, TAU); c.stroke(); }
        },
    };
    art.stone = (c, kind) => { oval(c, 0, 17, 21, 6, 'rgba(0,0,0,.3)'); STONES[kind](c); };

    const CRATES = {
        twigs(c) {
            box(c, -20, -17, 40, 37, 8, '#7a5530');
            for (let i = 0; i < 5; i++) line(c, [-17 + i * 8.5, -13, -15 + i * 7.5, 16], i % 2 ? '#b98a52' : '#9a6f3e', 5);
            box(c, -21, -3, 42, 6, 2, '#e6c98c');
            oval(c, 0, 0, 5, 4, '#c9a561');
        },
        barrel(c) {
            box(c, -18, -18, 36, 38, 11, '#8b5a33');
            for (const x of [-9, 0, 9]) line(c, [x, -14, x, 16], '#6d4325', 1.6);
            box(c, -20, -11, 40, 5, 2, '#9fb0bd');
            box(c, -20, 8, 40, 5, 2, '#9fb0bd');
            oval(c, -10, -1, 3, 6, '#b27a49');
        },
        mud(c) {
            oval(c, 0, 6, 21, 14, '#4c3222');
            oval(c, 0, 1, 19, 15, '#8d6343');
            oval(c, -5, -5, 10, 6, '#ab7d58');
            for (const [x, y] of [[8, 4], [-8, 7]]) oval(c, x, y, 2.6, 2, '#5f412b');
            oval(c, 3, -2, 2, 1.6, '#d8c09a');
        },
        planter(c) {
            for (const [x, y, k] of [[-12, -8, '#58a85a'], [12, -8, '#58a85a'], [0, -11, '#74c46c'], [-6, -5, '#3f8a4b'], [7, -4, '#3f8a4b']]) oval(c, x, y, 8, 7, k);
            oval(c, -10, -11, 2.6, 2.6, '#ff6b5e');
            oval(c, 8, -9, 2.6, 2.6, '#ff6b5e');
            box(c, -20, -2, 40, 22, 3, '#a46a3d');
            box(c, -20, -2, 40, 6, 2, '#c78a55');
            line(c, [-19, 11, 19, 11], '#7c4d29', 1.6);
        },
        hay(c) {
            box(c, -21, -16, 42, 36, 5, '#d9ac3f');
            for (let i = 0; i < 9; i++) {
                const x = -17 + (i * 13) % 30, y = -12 + i * 3.4;
                line(c, [x, y, x + 7, y + 2], i % 2 ? '#f4d472' : '#b5882b', 2);
            }
            for (const x of [-12, 8]) box(c, x, -16, 4, 36, 1, '#a6402f');
        },
    };
    art.crate = (c, kind) => { oval(c, 0, 18, 21, 5, 'rgba(0,0,0,.28)'); CRATES[kind](c); };

    art.hedge = function (c, seed) {
        box(c, -24, -24, 48, 48, 6, '#17301f');
        for (let i = 0; i < 9; i++) {
            const a = seed * 1.7 + i * 2.4;
            oval(c, Math.cos(a) * 14, Math.sin(a * 1.3) * 14, 9, 7, i % 3 ? '#2c5535' : '#3d7044', a);
        }
        for (let i = 0; i < 4; i++) {
            const a = seed + i * 1.9, x = Math.cos(a), y = Math.sin(a);
            poly(c, [x * 10 - 3, y * 12, x * 10 + 3, y * 12, x * 18, y * 18 - 5], '#b8a06a');
        }
        oval(c, Math.sin(seed * 3) * 10, Math.cos(seed * 5) * 10, 3, 3, '#a4448e');
    };

    art.glass = function (c, slash, t) {
        c.save();
        if (!slash) c.scale(-1, 1);
        oval(c, 0, 14, 20, 6, 'rgba(0,0,0,.25)');
        poly(c, [-20, 14, 14, -20, 20, -14, -14, 20], '#6d8b94');
        poly(c, [-18, 13, 13, -18, 17, -14, -14, 17], '#d9fbff');
        line(c, [-10, 9, 9, -10], '#ffffff', 2.4);
        oval(c, -17, 17, 4.5, 4.5, '#e2b13c');
        oval(c, 17, -17, 4.5, 4.5, '#e2b13c');
        const g = (t * 0.02) % 3;
        if (g < 1) oval(c, -12 + g * 24, 12 - g * 24, 3, 3, 'rgba(255,255,255,.9)');
        c.restore();
    };

    art.burrow = function (c, colour, t) {
        oval(c, 0, 4, 21, 16, '#4a3020');
        oval(c, 0, 2, 19, 13, '#a67c55');
        oval(c, 0, 3, 14.5, 9.5, '#160d0a');
        c.globalAlpha = 0.6 + Math.sin(t * 0.06) * 0.3;
        c.strokeStyle = colour;
        c.lineWidth = 2.4;
        c.beginPath(); c.ellipse(0, 3, 14.5, 9.5, 0, 0, TAU); c.stroke();
        c.globalAlpha = 1;
    };
})(globalThis.SH);
