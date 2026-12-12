(function (SH) {
    'use strict';

    const { W, H, N, TILE, HUD, DIRS, T, art } = SH;
    const TAU = Math.PI * 2;
    const SCALE = 2; // drawn at twice the size so it stays crisp on big screens
    const WIDTH = W * TILE, FIELD = H * TILE;
    const HOLE_COLOURS = ['#6fe3ff', '#ffb0e0'];
    const FONT = '"Trebuchet MS", "Segoe UI", sans-serif';

    let ctx = null, ground = null;
    let bits = [], notes = [], shake = 0, clock = 0;

    const inside = (x, y) => x > 0 && y > 0 && x < W - 1 && y < H - 1;
    function at(c, i, fn) {
        c.save();
        c.translate((i % W + 0.5) * TILE, (((i / W) | 0) + 0.5) * TILE);
        fn();
        c.restore();
    }

    // Floor, stones and the surrounding hedge never change, so they're drawn once per round.
    function buildGround(sim) {
        ground = document.createElement('canvas');
        ground.width = WIDTH * SCALE;
        ground.height = FIELD * SCALE;
        const c = ground.getContext('2d'), a = sim.arena, rng = SH.rng(99);
        c.scale(SCALE, SCALE);
        c.fillStyle = a.wall;
        c.fillRect(0, 0, WIDTH, FIELD);
        for (let y = 1; y < H - 1; y++) {
            for (let x = 1; x < W - 1; x++) {
                c.fillStyle = a.ground[(x + y) % 2];
                c.fillRect(x * TILE, y * TILE, TILE, TILE);
                for (let k = 0; k < 4; k++) art.oval(c, (x + rng()) * TILE, (y + rng()) * TILE, 1 + rng() * 2.5, 1 + rng() * 1.5, rng() < 0.5 ? 'rgba(255,255,255,.07)' : 'rgba(0,0,0,.1)');
            }
        }
        c.fillStyle = 'rgba(0,0,0,.22)';
        c.fillRect(TILE, TILE, WIDTH - TILE * 2, 8);
        c.fillRect(TILE, TILE, 5, FIELD - TILE * 2);
        for (let i = 0; i < N; i++) {
            if (inside(i % W, (i / W) | 0)) continue;
            at(c, i, () => {
                for (let k = 0; k < 7; k++) art.oval(c, (rng() - 0.5) * 40, (rng() - 0.5) * 40, 9 + rng() * 6, 8 + rng() * 5, k % 3 ? 'rgba(0,0,0,.16)' : 'rgba(255,255,255,.07)', rng() * 3);
            });
        }
        for (let x = 2; x < W - 1; x += 3) { // lanterns
            for (const y of [0, H - 1]) {
                const px = (x + 0.5) * TILE, py = (y + 0.5) * TILE, col = SH.CHARS[((x / 3) | 0) % 4].color;
                const g = c.createRadialGradient(px, py, 2, px, py, 34);
                g.addColorStop(0, col + 'aa');
                g.addColorStop(1, col + '00');
                c.fillStyle = g;
                c.fillRect(px - 34, py - 34, 68, 68);
                art.box(c, px - 7, py - 8, 14, 17, 6, col);
                art.box(c, px - 5, py - 10, 10, 3, 1, '#3a2c1c');
                art.oval(c, px - 2, py, 2.5, 5, 'rgba(255,255,255,.6)');
            }
        }
        for (let i = 0; i < N; i++) {
            if (inside(i % W, (i / W) | 0) && sim.tiles[i] === T.STONE) at(c, i, () => art.stone(c, a.stone));
        }
    }

    function drawWater(c, sim) {
        for (let i = 0; i < N; i++) {
            const f = sim.flow[i];
            if (f < 0) continue;
            at(c, i, () => {
                c.fillStyle = '#2f7fa8'; c.fillRect(-24, -24, 48, 48);
                c.fillStyle = '#3d97c0'; c.fillRect(-20, -20, 40, 40);
                c.beginPath(); c.rect(-24, -24, 48, 48); c.clip();
                c.rotate(f * Math.PI / 2);
                const s = (clock * 0.64) % 24;
                for (let x = -78 + s; x < 48; x += 24) art.line(c, [x, -9, x + 8, 0, x, 9], 'rgba(220,245,255,.55)', 2.6);
            });
        }
    }

    function drawSlime(c, sim) {
        for (let i = 0; i < N; i++) {
            if (!sim.slime[i]) continue;
            at(c, i, () => {
                c.globalAlpha = Math.min(1, sim.slime[i] / 60) * 0.8;
                art.oval(c, 0, 2, 21, 17, '#b5d84a');
                art.oval(c, -5, -3, 10, 6, '#dcf58a');
                art.oval(c, 9, 8, 3, 2.4, '#f4ffc4');
            });
        }
    }

    // A fountain in the middle and a ribbon of sparks along each arm, edged in the owner's colour.
    function drawBlasts(c, sim) {
        for (const b of sim.blasts) {
            const col = sim.players[b.owner].char.color;
            const fat = Math.sin(Math.min(1, (b.left / SH.RULES.fire) * 1.15) * Math.PI * 0.5) * (0.85 + 0.15 * Math.sin(clock));
            if (fat < 0.12) continue;
            for (const cell of b.cells) {
                if (cell.crate) continue;
                at(c, cell.i, () => {
                    if (cell.glass) { art.oval(c, 0, 0, 20 * fat, 20 * fat, 'rgba(255,255,255,.75)'); return; }
                    if (!cell.dx && !cell.dy) {
                        for (let k = 0; k < 8; k++) {
                            const a = k * TAU / 8 + clock * 0.05;
                            art.oval(c, Math.cos(a) * 15 * fat, Math.sin(a) * 15 * fat, 9 * fat, 9 * fat, col);
                        }
                        art.oval(c, 0, 0, 19 * fat, 19 * fat, '#ffd65c');
                        art.oval(c, 0, 0, 12 * fat, 12 * fat, '#fffbe6');
                        return;
                    }
                    c.rotate(Math.atan2(cell.dy, cell.dx));
                    const wob = Math.sin(clock * 0.8 + cell.i) * 2, right = cell.end ? 14 : 25;
                    for (const [w, fill] of [[19, col], [12.5, '#ffd65c'], [6, '#fffbe6']]) {
                        const tip = cell.end ? w * 0.5 : w;
                        c.fillStyle = fill;
                        c.beginPath();
                        c.moveTo(-25, -w * fat);
                        c.quadraticCurveTo(0, (-w - wob) * fat, right, -tip * fat);
                        if (cell.end) c.quadraticCurveTo(26, 0, right, tip * fat); else c.lineTo(right, tip * fat);
                        c.quadraticCurveTo(0, (w - wob) * fat, -25, w * fat);
                        c.fill();
                    }
                });
            }
        }
    }

    function drawPlayer(c, sim, p) {
        if (!p.alive) return;
        c.save();
        c.translate((p.x + 0.5) * TILE, (p.y + 0.5) * TILE);
        const up = p.leap ? Math.sin((p.leap.t / p.leap.len) * Math.PI) * 30 : 0;
        art.oval(c, 0, 18, 14 - up * 0.2, 4.5, 'rgba(0,0,0,.35)');
        c.translate(0, -up);
        if (p.proof > 0) art.oval(c, 0, 0, 27, 27, 'rgba(255,209,102,' + (0.35 + Math.sin(clock * 0.4) * 0.12) + ')');
        if (p.grace > 0 && Math.floor(clock / 4) % 2) c.globalAlpha = 0.35;
        const step = p.walking ? p.step : 0;
        c.save();
        if (p.mount) {
            art.bug(c, p.mount, p.dir, step);
            c.translate(0, -13);
            c.scale(0.88, 0.88);
            art.critter(c, p.char, p.dir, 0, true);
        } else {
            c.translate(0, 1);
            c.scale(1.12, 1.12);
            art.critter(c, p.char, p.dir, step, false);
        }
        c.restore();
        c.globalAlpha = 1;
        const top = p.mount ? -44 : -33;
        if (p.curse) {
            for (let k = 0; k < 3; k++) {
                const a = clock * 0.08 + k * TAU / 3;
                art.oval(c, Math.cos(a) * 15, top + 11 + Math.sin(a) * 5, 3.2, 2.6, '#a6d45c');
            }
        }
        if (!p.bot) { // a small marker so you can always find yourself
            const y = top + Math.sin(clock * 0.12) * 2;
            art.poly(c, [-8, y - 2, 8, y - 2, 0, y + 8], '#1b1420');
            art.poly(c, [-5, y, 5, y, 0, y + 5.5], '#fff');
        }
        c.restore();
    }

    function burst(x, y, n, colours, speed, life) {
        for (let k = 0; k < n; k++) {
            const a = Math.random() * TAU, v = (0.3 + Math.random()) * speed;
            bits.push({ x: (x + 0.5) * TILE, y: (y + 0.5) * TILE, vx: Math.cos(a) * v, vy: Math.sin(a) * v - speed * 0.4, life, full: life, r: 1.5 + Math.random() * 2.5, col: colours[k % colours.length] });
        }
        if (bits.length > 500) bits.splice(0, bits.length - 500);
    }

    function text(c, s, x, y, size, colour, align) {
        c.font = '800 ' + size + 'px ' + FONT;
        c.textAlign = align || 'center';
        c.textBaseline = 'middle';
        c.lineWidth = Math.max(3, size / 5);
        c.lineJoin = 'round';
        c.strokeStyle = '#17131f';
        c.strokeText(s, x, y);
        c.fillStyle = colour;
        c.fillText(s, x, y);
    }

    function small(c, x, y, k, fn) {
        c.save();
        c.translate(x, y);
        c.scale(k, k);
        fn();
        c.restore();
    }

    function drawCard(c, p, wins, target, cw) {
        art.box(c, 0, 0, cw, HUD - 10, 9, '#2a2438');
        art.box(c, 0, 0, 5, HUD - 10, 3, p.char.color);
        small(c, 31, 35, 1.15, () => art.critter(c, p.char, 1, 0, false));
        text(c, p.char.name, 58, 13, 13, p.char.color, 'left');
        for (let k = 0; k < target; k++) { // an acorn for every round won
            const x = 64 + k * 14;
            if (k < wins) {
                art.oval(c, x, 31, 4.6, 5.4, '#e2b13c');
                art.box(c, x - 5.5, 24, 11, 5, 2.5, '#8a5b2b');
            } else art.oval(c, x, 29, 4, 4.6, '#463d59');
        }
        [['squib', p.curse === 'damp' ? 0 : p.squibs], ['spark', SH.rangeOf(p)], ['feet', p.feet]].forEach(([icon, v], k) => {
            small(c, 64 + k * 29, 50, 0.5, () => art.icon(c, icon));
            c.font = '700 12px ' + FONT;
            c.textAlign = 'left';
            c.fillStyle = '#efe6d2';
            c.fillText(v, 73 + k * 29, 51);
        });
        if (p.boots) small(c, cw - 10, 50, 0.45, () => art.icon(c, 'boots'));
        if (p.drill) small(c, cw - 10, 35, 0.45, () => art.icon(c, 'drill'));
        if (p.mount) {
            small(c, cw - 22, 10, 0.5, () => art.bug(c, p.mount, 0, 0));
            art.box(c, cw - 38, 23, 34, 3, 1.5, '#463d59');
            art.box(c, cw - 38, 23, 34 * (1 - p.cool / SH.MOUNTS[p.mount].cooldown), 3, 1.5, p.cool ? '#8e83a8' : '#a6e05c');
        }
    }

    function drawHud(c, sim, match) {
        c.fillStyle = '#17131f';
        c.fillRect(0, 0, WIDTH, HUD);
        const cw = 166;
        sim.players.forEach((p, n) => {
            c.save();
            c.translate(n < 2 ? 6 + n * (cw + 4) : WIDTH - 6 - cw - (3 - n) * (cw + 4), 5);
            c.globalAlpha = p.alive ? 1 : 0.4;
            drawCard(c, p, match.wins[n], match.target, cw);
            c.restore();
        });
        const left = Math.max(0, Math.ceil((sim.closeFrom - sim.t) / 60));
        const mid = WIDTH / 2;
        text(c, left ? Math.floor(left / 60) + ':' + String(left % 60).padStart(2, '0') : 'Run!', sim.wind ? mid - 22 : mid, 26, 25, left <= 15 ? '#ff7b6b' : '#fff3d6');
        text(c, 'Round ' + match.round, mid, 54, 13, '#b9aed0');
        if (!sim.wind) return;
        // Weathervane: white is the wind now, the outer pointer is where it turns next.
        const w = sim.wind;
        c.save();
        c.translate(mid + 38, 26);
        art.oval(c, 0, 0, 19, 19, '#2a2438');
        c.save();
        c.rotate(w.next * Math.PI / 2);
        art.poly(c, [12, -5, 19, 0, 12, 5], w.left < 180 && Math.floor(clock / 10) % 2 ? '#ff7b6b' : '#8e83a8');
        c.restore();
        c.rotate(w.dir * Math.PI / 2 + Math.sin(clock * 0.1) * 0.08);
        art.line(c, [-9, 0, 6, 0], '#fff3d6', 3);
        art.poly(c, [3, -6, 11, 0, 3, 6], '#fff3d6');
        c.restore();
    }

    function drawThings(c, sim) {
        for (let y = 1; y < H - 1; y++) { // back to front, so things overlap properly
            for (let x = 1; x < W - 1; x++) {
                const i = SH.idx(x, y), tile = sim.tiles[i];
                if (tile === T.CRATE) at(c, i, () => art.crate(c, sim.arena.crate));
                else if (tile === T.GLASS_A || tile === T.GLASS_B) at(c, i, () => art.glass(c, tile === T.GLASS_A, clock + i * 13));
                else if (tile === T.HEDGE) at(c, i, () => art.hedge(c, i));
                else if (tile === T.BURNING) at(c, i, () => {
                    const f = sim.burn[i] / SH.RULES.fire;
                    c.globalAlpha = Math.min(1, f * 1.4);
                    c.scale(0.7 + f * 0.3, 0.7 + f * 0.3);
                    art.crate(c, sim.arena.crate);
                    art.oval(c, 0, 0, 20, 18, 'rgba(255,140,40,.55)');
                    art.oval(c, 0, 2, 11, 10, 'rgba(255,240,170,.8)');
                });
            }
            for (const s of sim.squibs) {
                if (Math.round(s.y) !== y) continue;
                c.save();
                c.translate((s.x + 0.5) * TILE, (s.y + 0.5) * TILE);
                art.squib(c, sim.players[s.owner].char, 1 - s.fuse / SH.RULES.fuse, clock, s.drill);
                c.restore();
            }
            for (const p of sim.players) if (Math.round(p.y) === y) drawPlayer(c, sim, p);
        }
    }

    function drawLeaves(c, sim) {
        const [dx, dy] = DIRS[sim.wind.dir];
        const wrap = (v, m) => ((v % m) + m) % m;
        for (let k = 0; k < 16; k++) {
            const v = clock * (2.4 + k % 3), sway = clock * 0.04 + k;
            const x = wrap(k * 191 + v * dx + Math.sin(sway) * 12, WIDTH), y = wrap(k * 127 + v * dy + Math.cos(sway) * 12, FIELD);
            art.oval(c, x, y, 5, 2.4, k % 2 ? 'rgba(240,190,80,.75)' : 'rgba(225,120,60,.75)', clock * 0.05 + k);
        }
    }

    SH.view = {
        init(canvas) {
            canvas.width = WIDTH * SCALE;
            canvas.height = (FIELD + HUD) * SCALE;
            ctx = canvas.getContext('2d');
        },
        newRound(sim) { buildGround(sim); bits = []; notes = []; shake = 0; },
        /** Sparks, puffs and floating words for something that just happened. */
        react(sim, e) {
            const char = e.who !== undefined ? sim.players[e.who].char : null;
            if (e.type === 'bang') { burst(e.x, e.y, 16, [char.color, '#ffd65c', '#fffbe6'], 5, 32); shake = Math.min(7, shake + 2.5); }
            if (e.type === 'death') { burst(e.x, e.y, 34, [char.color, char.dark, '#fff'], 4.5, 55); notes.push({ x: e.x, y: e.y, s: 'Poof!', col: char.color, life: 70 }); }
            if (e.type === 'thrown') burst(e.x, e.y, 18, ['#fff', '#d8c7a1'], 3, 35);
            if (e.type === 'burnt') burst(e.x, e.y, 8, ['#555', '#888'], 2, 30);
            if (e.type === 'hedge') burst(e.x, e.y, 5, ['#3d7044', '#b8a06a'], 2.5, 24);
            if (e.type === 'burrow') burst(e.x, e.y, 10, ['#a67c55', '#7a5a41'], 2.5, 26);
            if (e.label && !sim.players[e.who].bot) notes.push({ x: e.x, y: e.y, s: e.label, col: e.type === 'curse' ? '#c6ef7a' : '#fff3d6', life: 70 });
        },
        draw(sim, match, banner) {
            clock++;
            const c = ctx;
            c.setTransform(SCALE, 0, 0, SCALE, 0, 0);
            c.save();
            c.translate(0, HUD);
            if (shake > 0.2) { c.translate((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake); shake *= 0.86; }
            c.drawImage(ground, 0, 0, WIDTH, FIELD);
            drawWater(c, sim);
            drawSlime(c, sim);
            (sim.arena.holes || []).forEach((pair, n) => pair.forEach(([x, y]) => {
                const i = SH.idx(x, y);
                if (sim.hole[i] >= 0) at(c, i, () => art.burrow(c, HOLE_COLOURS[n], clock));
            }));
            for (let k = sim.closed; k < Math.min(sim.closed + 5, sim.closeOrder.length); k++) { // next tiles the hedge takes
                const i = sim.closeOrder[k];
                if (sim.closeTick[i] - sim.t < 150) at(c, i, () => { c.fillStyle = 'rgba(255,70,60,' + (0.28 + Math.sin(clock * 0.3) * 0.14) + ')'; c.fillRect(-24, -24, 48, 48); });
            }
            for (let i = 0; i < N; i++) if (sim.items[i]) at(c, i, () => art.item(c, sim.items[i], clock + i * 9));
            drawBlasts(c, sim);
            drawThings(c, sim);
            if (sim.wind) drawLeaves(c, sim);
            for (const b of bits) {
                b.x += b.vx; b.y += b.vy;
                b.vy += 0.16; b.vx *= 0.97;
                b.life--;
                c.globalAlpha = Math.max(0, b.life / b.full);
                art.oval(c, b.x, b.y, b.r, b.r, b.col);
            }
            bits = bits.filter((b) => b.life > 0);
            for (const n of notes) {
                n.life--;
                c.globalAlpha = Math.min(1, Math.max(0, n.life / 25));
                text(c, n.s, Math.min(WIDTH - 70, Math.max(70, (n.x + 0.5) * TILE)), (n.y + 0.5) * TILE - 34 - (70 - n.life) * 0.35, 15, n.col);
            }
            notes = notes.filter((n) => n.life > 0);
            c.globalAlpha = 1;
            if (banner) {
                if (banner.big) text(c, banner.big, WIDTH / 2, FIELD / 2 - 14, 54, banner.col || '#fff3d6');
                if (banner.small) text(c, banner.small, WIDTH / 2, banner.big ? FIELD / 2 + 34 : FIELD - 24, 19, '#fff3d6');
            }
            c.restore();
            drawHud(c, sim, match);
        },
        /** Still pictures for the menus. */
        portrait(canvas, char, bug) {
            const c = canvas.getContext('2d'), k = canvas.width / (bug ? 60 : 50);
            c.translate(canvas.width / 2, canvas.height / 2 + (bug ? -6 : 2) * k);
            c.scale(k, k);
            if (bug) art.bug(c, bug, 0, 0); else art.critter(c, char, 1, 0, false);
        },
        icon(canvas, type) {
            const c = canvas.getContext('2d');
            c.translate(canvas.width / 2, canvas.height / 2);
            c.scale(canvas.width / 44, canvas.width / 44);
            art.item(c, type, 0);
        },
    };
})(globalThis.SH);
