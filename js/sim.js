(function (SH) {
    'use strict';

    // The whole game simulation. No drawing, sound or DOM in here, so it also runs in Node
    // (see tools/balance.js). Rules report what happened through sim.events.

    const { W, H, N, DIRS, idx } = SH;
    const R = SH.RULES;

    const T = SH.T = { FLOOR: 0, STONE: 1, CRATE: 2, BURNING: 3, GLASS_A: 4, GLASS_B: 5, HEDGE: 6 };

    const SPAWNS = [[1, 1], [W - 2, H - 2], [W - 2, 1], [1, H - 2]];

    function clockwiseRing(r) {
        const out = [];
        const x0 = 1 + r, y0 = 1 + r, x1 = W - 2 - r, y1 = H - 2 - r;
        for (let x = x0; x <= x1; x++) out.push(idx(x, y0));
        if (y1 === y0) return out; // the last ring is a single row
        for (let y = y0 + 1; y <= y1; y++) out.push(idx(x1, y));
        for (let x = x1 - 1; x >= x0; x--) out.push(idx(x, y1));
        for (let y = y1 - 1; y > y0; y--) out.push(idx(x0, y));
        return out;
    }

    function scheduleHedge(sim, from) {
        sim.closeFrom = from;
        sim.closeOrder.forEach((i, n) => { sim.closeTick[i] = from + n * R.closeEvery; });
    }

    SH.createRound = function (opts) {
        const arena = opts.arena;
        const rng = SH.rng(opts.seed);
        const sim = {
            arena, rng, t: 0, events: [], over: false, winner: -1,
            tiles: new Uint8Array(N),
            burn: new Int16Array(N),      // ticks left on a burning crate
            fire: new Int16Array(N),      // ticks left of deadly fire
            flow: new Int8Array(N).fill(-1),
            hole: new Int16Array(N).fill(-1),
            slime: new Int16Array(N), slimeOwner: new Int8Array(N).fill(-1),
            hidden: new Array(N).fill(null),
            items: new Array(N).fill(null),
            squibs: [], blasts: [], players: [],
            duelFrom: 0, closeOrder: [], closeTick: new Int32Array(N).fill(1e9), closed: 0,
            wind: null, nextId: 1,
        };

        for (let y = 0; y < H; y++) {
            for (let x = 0; x < W; x++) {
                const edge = x === 0 || y === 0 || x === W - 1 || y === H - 1;
                if (edge || (x % 2 === 0 && y % 2 === 0)) sim.tiles[idx(x, y)] = T.STONE;
            }
        }
        for (const [x, y, shape] of arena.prisms || []) {
            sim.tiles[idx(x, y)] = shape === '/' ? T.GLASS_A : T.GLASS_B;
        }
        for (const [a, b] of arena.holes || []) {
            sim.hole[idx(...a)] = idx(...b);
            sim.hole[idx(...b)] = idx(...a);
        }
        if (arena.stream) {
            const s = arena.stream;
            for (let x = s.x0; x < s.x1; x++) sim.flow[idx(x, s.y0)] = 0;
            for (let y = s.y0; y < s.y1; y++) sim.flow[idx(s.x1, y)] = 1;
            for (let x = s.x1; x > s.x0; x--) sim.flow[idx(x, s.y1)] = 2;
            for (let y = s.y1; y > s.y0; y--) sim.flow[idx(s.x0, y)] = 3;
        }
        if (arena.wind) {
            sim.wind = { dir: rng.int(4), next: 0, left: R.windEvery };
            sim.wind.next = (sim.wind.dir + 1 + rng.int(3)) % 4;
        }

        for (let r = 0; r < R.closeRings; r++) sim.closeOrder.push(...clockwiseRing(r));
        scheduleHedge(sim, R.closeAt);

        // Crates everywhere except the corners, streams and burrows; then hide the items in them.
        const crates = [];
        for (let i = 0; i < N; i++) {
            const x = i % W, y = (i / W) | 0;
            if (sim.tiles[i] !== T.FLOOR || sim.flow[i] >= 0 || sim.hole[i] >= 0) continue;
            if (SPAWNS.some(([sx, sy]) => Math.abs(sx - x) + Math.abs(sy - y) <= 2)) continue;
            if (rng() < R.crateFill) { sim.tiles[i] = T.CRATE; crates.push(i); }
        }
        rng.shuffle(crates);
        let n = 0;
        for (const type in SH.ITEMS) {
            for (let c = 0; c < SH.ITEMS[type].count && n < crates.length; c++) sim.hidden[crates[n++]] = type;
        }

        const corners = rng.shuffle([0, 1, 2, 3]);
        opts.players.forEach((def, i) => {
            const [x, y] = SPAWNS[corners[i]];
            sim.players.push({
                id: i, char: def.char, bot: def.bot ? { level: def.level, style: SH.STYLES[def.char.id] } : null,
                x, y, dir: y === 1 ? 1 : 3, walking: false, step: 0,
                alive: true, diedAt: 0, grace: 0,
                squibs: R.squibs, range: R.range, feet: 0, boots: false, drill: false,
                mount: null, cool: 0, proof: 0, leap: null,
                curse: null, curseLeft: 0, hole: -1, trail: [], since: 0,
            });
        });
        return sim;
    };

    const tileOf = SH.tileOf = (o) => idx(Math.round(o.x), Math.round(o.y));
    SH.squibAt = (sim, i) => sim.squibs.find((s) => tileOf(s) === i || s.to === i) || null;

    SH.speedOf = function (sim, p) {
        let v = R.speed + p.feet * R.speedStep;
        if (p.curse === 'slow') v *= 0.55;
        const i = tileOf(p);
        if (sim.slime[i] > 0 && sim.slimeOwner[i] !== p.id) v *= R.slimeSlow;
        return v;
    };

    SH.rangeOf = (p) => (p.curse === 'fizzle' ? 1 : p.range);
    SH.squibsLeft = (sim, p) => (p.curse === 'damp' ? 0 : p.squibs - sim.squibs.filter((s) => s.owner === p.id).length);

    /**
     * Follow the sparks of a squib at tile `at`. Used by the rules and by the bots, so they always agree.
     * Crates and pick-ups stop sparks. opened(i) lets the bots treat one as already gone. `both` covers the wind before and after it turns.
     * Returns [{ i, dx, dy, end, crate, glass }], starting with the centre.
     */
    SH.trace = function (sim, at, range, drill, opened, both) {
        const cells = [{ i: at, dx: 0, dy: 0, end: false, crate: false, glass: false }];
        for (let d = 0; d < 4; d++) {
            let [dx, dy] = DIRS[d];
            let len = range;
            if (sim.wind) {
                const gust = (w) => (w === d ? 2 : (w + 2) % 4 === d ? -1 : 0);
                let g = gust(sim.wind.dir);
                if (both) g = Math.max(g, gust(sim.wind.next));
                len = Math.max(1, len + g);
            }
            let x = at % W, y = (at / W) | 0;
            for (let k = 1; k <= len; k++) {
                x += dx; y += dy;
                const i = idx(x, y), tile = sim.tiles[i];
                if (tile === T.STONE || tile === T.HEDGE) break;
                const gone = opened && opened(i);
                if (tile === T.BURNING && !gone) break;
                const glass = tile === T.GLASS_A || tile === T.GLASS_B;
                const crate = tile === T.CRATE && !gone;
                const item = !!sim.items[i] && !gone; // burns, but shields whatever is behind it
                cells.push({ i, dx, dy, end: k === len || item, crate, glass });
                if (item) break;
                if (glass) {
                    const t = dx;
                    if (tile === T.GLASS_A) { dx = -dy; dy = -t; } else { dx = dy; dy = t; }
                }
                if (crate && !drill) break;
            }
        }
        return cells;
    };

    const open = (sim, i) => sim.tiles[i] === T.FLOOR;

    function canEnter(sim, p, x, y) {
        const i = idx(x, y);
        if (!open(sim, i)) return false;
        return i === tileOf(p) || !SH.squibAt(sim, i);
    }

    function slideFree(sim, s, i) {
        if (!open(sim, i)) return false;
        if (sim.squibs.some((o) => o !== s && (tileOf(o) === i || o.to === i))) return false;
        return !sim.players.some((p) => p.alive && !p.leap && tileOf(p) === i);
    }

    function kick(sim, s, d) {
        if (s.to >= 0) return false;
        const i = tileOf(s) + DIRS[d][0] + DIRS[d][1] * W;
        if (!slideFree(sim, s, i)) return false;
        s.slide = d;
        s.to = i;
        sim.events.push({ type: 'kick', x: s.x, y: s.y });
        return true;
    }

    // Walk in direction d. Players always stay on the lines joining tile centres; off-centre
    // players are eased round corners, which is what makes turning feel forgiving.
    function walk(sim, p, d, dist) {
        const [dx, dy] = DIRS[d];
        const flat = dx !== 0, sign = flat ? dx : dy;
        let a = flat ? p.x : p.y, b = flat ? p.y : p.x;
        const ca = Math.round(a), cb = Math.round(b);
        const can = (u, v) => (flat ? canEnter(sim, p, u, v) : canEnter(sim, p, v, u));
        const off = b - cb;
        if (Math.abs(off) > 1e-6) {
            let lane = cb;
            if (!can(ca + sign, cb)) {
                const other = cb + Math.sign(off);
                if (can(ca, other) && can(ca + sign, other)) lane = other;
            }
            const m = Math.min(dist, Math.abs(lane - b));
            b += Math.sign(lane - b) * m;
            dist -= m;
            if (Math.abs(lane - b) < 1e-6) b = lane;
        }
        if (dist > 1e-6 && Number.isInteger(b)) {
            const before = (ca - a) * sign;
            if (can(ca + sign, b)) a += sign * dist;
            else if (before > 0) a += sign * Math.min(before, dist);
            else if (p.boots && Math.abs(a - ca) < 0.15) {
                const i = flat ? idx(ca + sign, b) : idx(b, ca + sign);
                const s = SH.squibAt(sim, i);
                if (s && tileOf(s) === i) kick(sim, s, d);
            }
            if (Math.abs(a - Math.round(a)) < 1e-6) a = Math.round(a);
        }
        if (flat) { p.x = a; p.y = b; } else { p.y = a; p.x = b; }
    }

    function plant(sim, p) {
        const i = tileOf(p);
        if (p.leap || SH.squibsLeft(sim, p) <= 0 || SH.squibAt(sim, i) || sim.hole[i] >= 0 || !open(sim, i)) return false;
        sim.squibs.push({
            id: sim.nextId++, owner: p.id, x: i % W, y: (i / W) | 0,
            fuse: R.fuse, age: 0, range: SH.rangeOf(p), drill: p.drill, slide: -1, to: -1,
        });
        sim.events.push({ type: 'plant', x: p.x, y: p.y });
        return true;
    }

    /** Where a cricket would land, or -1. */
    SH.leapTarget = function (sim, p, d) {
        const x = Math.round(p.x) + DIRS[d][0] * 2, y = Math.round(p.y) + DIRS[d][1] * 2;
        if (x < 1 || y < 1 || x > W - 2 || y > H - 2) return -1;
        const i = idx(x, y);
        return open(sim, i) && !SH.squibAt(sim, i) ? i : -1;
    };

    function useMount(sim, p) {
        if (!p.mount || p.cool > 0 || p.leap) return;
        const at = tileOf(p), step = DIRS[p.dir][0] + DIRS[p.dir][1] * W;
        if (p.mount === 'cricket') {
            const to = SH.leapTarget(sim, p, p.dir);
            if (to < 0) return;
            p.leap = { x0: p.x, y0: p.y, x1: to % W, y1: (to / W) | 0, t: 0, len: 20 };
        } else if (p.mount === 'beetle') {
            const s = SH.squibAt(sim, at + step);
            if (s) {
                if (!kick(sim, s, p.dir)) return;
            } else {
                const a = at + step, b = a + step;
                if (sim.tiles[a] !== T.CRATE || !slideFree(sim, null, b) || sim.items[b] || sim.hole[b] >= 0 || sim.flow[b] >= 0) return;
                sim.tiles[a] = T.FLOOR;
                sim.tiles[b] = T.CRATE;
                sim.hidden[b] = sim.hidden[a];
                sim.hidden[a] = null;
            }
        } else if (p.mount === 'snail') {
            for (const i of [at, ...p.trail.slice(0, 3)]) {
                if (!open(sim, i)) continue;
                sim.slime[i] = R.slimeLife;
                sim.slimeOwner[i] = p.id;
            }
        } else if (p.mount === 'newt') {
            p.proof = SH.NEWT_TICKS;
        }
        p.cool = SH.MOUNTS[p.mount].cooldown;
        sim.events.push({ type: p.mount, x: p.x, y: p.y });
    }

    function take(sim, p, i) {
        const type = sim.items[i];
        sim.items[i] = null;
        if (type === 'squib') p.squibs = Math.min(R.squibsMax, p.squibs + 1);
        else if (type === 'spark') p.range = Math.min(R.rangeMax, p.range + 1);
        else if (type === 'feet') p.feet = Math.min(R.speedMax, p.feet + 1);
        else if (type === 'boots') p.boots = true;
        else if (type === 'drill') p.drill = true;
        else if (type === 'whistle') { p.mount = sim.rng.pick(Object.keys(SH.MOUNTS)); p.cool = 0; }
        else if (type === 'sock') { p.curse = sim.rng.pick(Object.keys(SH.CURSES)); p.curseLeft = R.curse; }
        const label = type === 'whistle' ? SH.MOUNTS[p.mount].name + '!' : type === 'sock' ? SH.CURSES[p.curse] : SH.ITEMS[type].name;
        sim.events.push({ type: type === 'sock' ? 'curse' : type === 'whistle' ? 'mount' : 'item', x: p.x, y: p.y, label, who: p.id });
    }

    function kill(sim, p) {
        p.alive = false;
        p.diedAt = sim.t;
        sim.events.push({ type: 'death', x: p.x, y: p.y, who: p.id });
        // Some of what they were carrying spills out.
        const spill = [];
        for (let k = R.squibs; k < p.squibs; k++) spill.push('squib');
        for (let k = R.range; k < p.range; k++) spill.push('spark');
        for (let k = 0; k < p.feet; k++) spill.push('feet');
        if (p.boots) spill.push('boots');
        if (p.drill) spill.push('drill');
        sim.rng.shuffle(spill);
        const free = [];
        for (let i = 0; i < N; i++) {
            if (open(sim, i) && !sim.items[i] && !sim.fire[i] && sim.hole[i] < 0 && !SH.squibAt(sim, i)) free.push(i);
        }
        sim.rng.shuffle(free);
        for (let k = 0; k < Math.min(3, spill.length, free.length); k++) sim.items[free[k]] = spill[k];
    }

    function hit(sim, p) {
        if (p.grace > 0 || p.proof > 0 || p.leap) return;
        if (p.mount) {
            p.mount = null;
            p.grace = R.hitGrace;
            sim.events.push({ type: 'thrown', x: p.x, y: p.y, who: p.id });
            return;
        }
        kill(sim, p);
    }

    function explode(sim, first) {
        const queue = [first];
        while (queue.length) {
            const s = queue.shift();
            const at = sim.squibs.indexOf(s);
            if (at < 0) continue;
            sim.squibs.splice(at, 1);
            const cells = SH.trace(sim, tileOf(s), s.range, s.drill);
            for (const c of cells) {
                if (c.glass) continue;
                if (c.crate) {
                    sim.tiles[c.i] = T.BURNING;
                    sim.burn[c.i] = R.fire;
                    continue;
                }
                sim.fire[c.i] = R.fire;
                if (sim.items[c.i]) { sim.items[c.i] = null; sim.events.push({ type: 'burnt', x: c.i % W, y: (c.i / W) | 0 }); }
                for (const o of sim.squibs) if (tileOf(o) === c.i && !queue.includes(o)) queue.push(o);
            }
            sim.blasts.push({ cells, owner: s.owner, left: R.fire });
            sim.events.push({ type: 'bang', x: s.x, y: s.y, size: s.range, who: s.owner });
        }
    }

    function moveSquibs(sim) {
        for (const s of sim.squibs) {
            let i = tileOf(s);
            if (s.to < 0 && sim.flow[i] >= 0) {
                const n = i + DIRS[sim.flow[i]][0] + DIRS[sim.flow[i]][1] * W;
                if (slideFree(sim, s, n)) s.to = n;
            }
            if (s.to < 0) continue;
            const tx = s.to % W, ty = (s.to / W) | 0;
            const v = (s.slide >= 0 ? R.slideSpeed : R.streamSquib) / SH.TPS;
            const left = Math.abs(tx - s.x) + Math.abs(ty - s.y);
            if (left > v) {
                s.x += Math.sign(tx - s.x) * v;
                s.y += Math.sign(ty - s.y) * v;
                continue;
            }
            s.x = tx; s.y = ty; i = s.to; s.to = -1;
            if (s.slide >= 0) {
                const n = i + DIRS[s.slide][0] + DIRS[s.slide][1] * W;
                if (slideFree(sim, s, n)) s.to = n; else s.slide = -1;
            }
        }
    }

    function stepPlayer(sim, p, input) {
        if (p.grace > 0) p.grace--;
        if (p.proof > 0) p.proof--;
        if (p.cool > 0) p.cool--;
        if (p.curse && --p.curseLeft <= 0) p.curse = null;

        if (p.leap) {
            const l = p.leap;
            const f = ++l.t / l.len;
            p.x = l.x0 + (l.x1 - l.x0) * f;
            p.y = l.y0 + (l.y1 - l.y0) * f;
            if (f >= 1) {
                p.leap = null;
                p.x = l.x1; p.y = l.y1;
                p.hole = tileOf(p);
                p.since = sim.t;
            }
            return;
        }

        const from = tileOf(p);
        const d = input.dir;
        p.walking = d >= 0;
        const v = SH.speedOf(sim, p) / SH.TPS;
        if (d >= 0) {
            p.dir = d;
            walk(sim, p, d, v);
            p.step += v;
        }
        const f = sim.flow[tileOf(p)];
        if (f >= 0 && (d < 0 || d % 2 === f % 2)) {
            const flat = f % 2 === 0;
            if (Number.isInteger(flat ? p.y : p.x)) {
                const boots = p.boots;
                p.boots = false; // drifting into a squib shouldn't kick it
                walk(sim, p, f, R.streamWalk / SH.TPS);
                p.boots = boots;
            }
        }

        let at = tileOf(p);
        if (at !== p.hole) {
            if (p.hole >= 0) p.hole = -1;
            const out = sim.hole[at];
            if (out >= 0 && Math.abs(p.x - Math.round(p.x)) + Math.abs(p.y - Math.round(p.y)) < 0.12
                && open(sim, out) && !SH.squibAt(sim, out)) {
                sim.events.push({ type: 'burrow', x: p.x, y: p.y });
                p.x = out % W; p.y = (out / W) | 0;
                p.hole = at = out;
            }
        }
        if (at !== from) { p.since = sim.t; p.trail.unshift(from); p.trail.length = Math.min(4, p.trail.length); }

        if (input.plant || (p.curse === 'hiccup' && p.curseLeft % 75 === 0)) plant(sim, p);
        if (input.act) useMount(sim, p);
        if (sim.items[tileOf(p)]) take(sim, p, tileOf(p));
    }

    SH.step = function (sim, inputs) {
        if (sim.over) return;
        sim.t++;
        if (sim.wind && --sim.wind.left <= 0) {
            const w = sim.wind;
            w.dir = w.next;
            w.next = (w.dir + 1 + sim.rng.int(3)) % 4;
            w.left = R.windEvery;
            sim.events.push({ type: 'wind', x: W / 2, y: H / 2 });
        }
        for (const p of sim.players) if (p.alive) stepPlayer(sim, p, inputs[p.id]);

        // A soggy sock rubs off on anyone you touch.
        for (const p of sim.players) {
            if (!p.alive || !p.curse || p.curseLeft > R.curse - 45) continue;
            const q = sim.players.find((o) => o !== p && o.alive && !o.curse && Math.abs(o.x - p.x) + Math.abs(o.y - p.y) < 0.6);
            if (!q) continue;
            q.curse = p.curse; q.curseLeft = R.curse; p.curse = null;
            sim.events.push({ type: 'curse', x: q.x, y: q.y, label: SH.CURSES[q.curse], who: q.id });
        }

        moveSquibs(sim);
        for (let i = 0; i < N; i++) {
            if (sim.fire[i] > 0) sim.fire[i]--;
            if (sim.slime[i] > 0) sim.slime[i]--;
            if (sim.burn[i] > 0 && --sim.burn[i] === 0 && sim.tiles[i] === T.BURNING) {
                sim.tiles[i] = T.FLOOR;
                sim.items[i] = sim.hidden[i];
                sim.hidden[i] = null;
            }
        }
        sim.blasts = sim.blasts.filter((b) => --b.left > 0);
        for (const s of sim.squibs) { s.fuse--; s.age++; }
        for (const s of sim.squibs.slice()) {
            if (s.fuse <= 0 || sim.fire[tileOf(s)] > 0) explode(sim, s);
        }

        while (sim.closed < sim.closeOrder.length && sim.t >= sim.closeTick[sim.closeOrder[sim.closed]]) {
            if (sim.closed === 0) sim.events.push({ type: 'closing', x: W / 2, y: H / 2 });
            const i = sim.closeOrder[sim.closed++];
            if (sim.tiles[i] === T.STONE) continue;
            sim.tiles[i] = T.HEDGE;
            sim.items[i] = sim.hidden[i] = null;
            sim.fire[i] = sim.burn[i] = sim.slime[i] = 0;
            sim.flow[i] = -1;
            if (sim.hole[i] >= 0) { sim.hole[sim.hole[i]] = -1; sim.hole[i] = -1; }
            sim.squibs = sim.squibs.filter((s) => tileOf(s) !== i && s.to !== i);
            sim.events.push({ type: 'hedge', x: i % W, y: (i / W) | 0 });
            const caught = sim.players.filter((p) => p.alive && !p.leap && tileOf(p) === i);
            // Everyone left huddled on one tile: whoever got there first holds it and wins.
            if (caught.length > 1 && caught.length === sim.players.filter((p) => p.alive).length) {
                caught.sort((a, b) => a.since - b.since).shift();
            }
            for (const p of caught) kill(sim, p);
        }

        for (const p of sim.players) if (p.alive && sim.fire[tileOf(p)] > 0) hit(sim, p);

        // Landing a leap just as the hedge closed on the landing tile.
        for (const p of sim.players) {
            if (p.alive && !p.leap && sim.tiles[tileOf(p)] === T.HEDGE && sim.players.some((q) => q !== p && q.alive)) kill(sim, p);
        }

        const alive = sim.players.filter((p) => p.alive);
        if (alive.length === 2 && !sim.duelFrom) {
            sim.duelFrom = sim.t;
            if (sim.t + R.duelClose < sim.closeFrom) {
                scheduleHedge(sim, sim.t + R.duelClose);
                sim.events.push({ type: 'duel', x: W / 2, y: H / 2 });
            }
        }
        // Only going out on the very same tick is a draw: outlast the other by a whisker and you win.
        if (alive.length === 0) sim.over = true;
        else if (alive.length === 1) { sim.over = true; sim.winner = alive[0].id; }
    };
})(globalThis.SH);
