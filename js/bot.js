(function (SH) {
    'use strict';

    // Computer players. No learning and no cheating: each bot
    //   1. forecasts which tiles will burn and when, chain reactions included,
    //   2. searches tiles *and time* for routes that are never on a burning tile,
    //   3. scores everywhere it can safely get to, and only plants if it can still get away.

    const { W, H, N, DIRS, T } = SH;
    const R = SH.RULES;
    const SLOT = 6;            // forecast resolution in ticks
    const SLOTS = 44;          // how far ahead it looks (about 4.4 seconds)
    const STEP = DIRS.map(([x, y]) => x + y * W);
    const LAYERS = 30;

    /**
     * What will burn, and when. extras are imaginary squibs, { i, at, range, drill }.
     * Rivals' squibs younger than `react` ticks haven't been noticed yet.
     */
    function forecast(sim, me, react, extras) {
        const hot = new Uint8Array(N * SLOTS);
        const until = new Uint8Array(N);     // first slot from which the tile stays safe
        const blocked = new Float32Array(N); // a squib stands here until this tick
        const doomed = new Uint8Array(N);    // crates that are already going to burn
        const mark = (i, a, b) => {
            const s0 = Math.max(0, Math.floor(a / SLOT)), s1 = Math.min(SLOTS - 1, Math.floor(b / SLOT));
            for (let s = s0; s <= s1; s++) hot[i * SLOTS + s] = 1;
            if (s1 >= s0 && until[i] < s1 + 1) until[i] = s1 + 1;
        };

        const list = [];
        for (const s of sim.squibs) {
            const here = SH.tileOf(s);
            blocked[here] = Math.max(blocked[here], s.fuse);
            if (s.to >= 0) blocked[s.to] = Math.max(blocked[s.to], s.fuse);
            if (s.owner !== me.id && s.age < react) continue;
            let end = s.to >= 0 ? s.to : here;
            let at = s.fuse;
            if (s.slide >= 0) {
                // A kicked squib goes off early if it slides into fire.
                for (let eta = 0; ; eta += SH.TPS / R.slideSpeed) {
                    if (sim.fire[end] > eta) { at = Math.min(at, eta); break; }
                    const n = end + STEP[s.slide];
                    if (sim.tiles[n] !== T.FLOOR || sim.squibs.some((o) => o !== s && SH.tileOf(o) === n)) break;
                    end = n;
                }
            } else if (sim.flow[end] >= 0) {
                const moves = Math.floor((s.fuse / SH.TPS) * R.streamSquib);
                for (let k = 0; k < moves && sim.flow[end] >= 0; k++) {
                    const n = end + STEP[sim.flow[end]];
                    if (sim.tiles[n] !== T.FLOOR || (n !== here && sim.squibs.some((o) => o !== s && SH.tileOf(o) === n))) break;
                    end = n;
                }
            }
            blocked[end] = Math.max(blocked[end], s.fuse);
            list.push({ i: end, alt: end !== here ? here : -1, at, range: s.range, drill: s.drill, done: false });
        }
        for (const extra of extras || []) {
            blocked[extra.i] = Math.max(blocked[extra.i], extra.at);
            list.push({ i: extra.i, alt: -1, at: extra.at, range: extra.range, drill: extra.drill, done: false });
        }

        // Set them off in time order. A spark reaching another squib brings that one forward.
        const openAt = new Map();
        for (let n = 0; n < list.length; n++) {
            let b = null;
            for (const s of list) if (!s.done && (!b || s.at < b.at)) b = s;
            b.done = true;
            const opened = (i) => openAt.has(i) && openAt.get(i) <= b.at;
            const turning = sim.wind && b.at >= sim.wind.left - 12;
            const cells = SH.trace(sim, b.i, b.range, b.drill, opened, turning);
            if (b.alt >= 0) cells.push(...SH.trace(sim, b.alt, b.range, b.drill, opened, turning));
            for (const c of cells) {
                if (c.glass) continue;
                if (c.crate) {
                    doomed[c.i] = 1;
                    if (!openAt.has(c.i)) openAt.set(c.i, b.at + R.fire);
                    continue;
                }
                if (sim.items[c.i] && !openAt.has(c.i)) openAt.set(c.i, b.at); // burnt up, so it won't shield anyone next time
                mark(c.i, b.at, b.at + R.fire);
                if (!me.bot.level.chains) continue; // beginners don't see these coming
                for (const s of list) if (!s.done && (s.i === c.i || s.alt === c.i) && s.at > b.at) s.at = b.at;
            }
        }
        for (let i = 0; i < N; i++) {
            if (sim.fire[i] > 0) mark(i, 0, sim.fire[i]);
            const close = sim.closeTick[i] - sim.t;
            if (close < SLOT * SLOTS) mark(i, close - 10, SLOT * SLOTS);
        }
        return { hot, until, blocked, doomed };
    }

    /** Search outwards from a tile through time. Returns safe arrival layers and the way back. */
    function explore(sim, fc, start, t0, pace, margin, opts) {
        opts = opts || {};
        const layers = Math.min(LAYERS, Math.floor((SLOT * SLOTS - t0) / pace));
        const seen = new Uint8Array(N * (layers + 1));
        const from = new Int16Array(N * (layers + 1)).fill(-1);
        const door = new Int16Array(N * (layers + 1)).fill(-1);
        const arrive = new Int8Array(N).fill(-1);   // first layer at which we can get here and stay for good
        const touch = new Int8Array(N).fill(-1);    // first layer at which we can be here at all
        const safe = (i, a, b) => {
            const s0 = Math.max(0, Math.floor(a / SLOT)), s1 = Math.min(SLOTS - 1, Math.floor(b / SLOT));
            for (let s = s0; s <= s1; s++) if (fc.hot[i * SLOTS + s]) return false;
            return true;
        };
        let count = 0;
        let now = [start];
        seen[start] = 1;
        for (let k = 0; k <= layers && now.length; k++) {
            const t = t0 + k * pace;
            const next = [];
            for (const i of now) {
                if (touch[i] < 0) touch[i] = k;
                if (arrive[i] < 0 && (opts.drift || sim.flow[i] < 0) && fc.until[i] * SLOT <= t) { arrive[i] = k; count++; }
                if (k === layers) continue;
                const push = (to, via) => {
                    const key = (k + 1) * N + to;
                    if (seen[key]) return;
                    seen[key] = 1;
                    from[key] = i;
                    door[key] = via;
                    next.push(to);
                };
                for (let d = 0; d < 4; d++) {
                    const n = i + STEP[d];
                    if (sim.tiles[n] !== T.FLOOR || fc.blocked[n] > t) continue;
                    if (opts.noHoles && sim.hole[n] >= 0) continue;
                    if (sim.flow[i] >= 0 && (sim.flow[i] + 2) % 4 === d && !opts.drift) continue;
                    let to = n;
                    const out = sim.hole[n];
                    if (out >= 0 && sim.tiles[out] === T.FLOOR && fc.blocked[out] <= t) to = out;
                    if (!safe(i, t, t + pace / 2 + margin) || !safe(n, t + pace / 2 - margin, t + pace + margin)) continue;
                    if (to !== n && !safe(to, t + pace / 2, t + pace + margin)) continue;
                    push(to, n);
                }
                if ((sim.flow[i] < 0 || opts.drift) && safe(i, t, t + pace + margin)) push(i, i);
            }
            now = next;
        }
        return {
            arrive, touch, count, pace, t0,
            route(i, layer) {
                const path = [];
                for (let k = layer; k > 0; k--) {
                    const key = k * N + i;
                    path.unshift({ via: door[key], to: i, at: t0 + (k - 1) * pace });
                    i = from[key];
                }
                return path;
            },
        };
    }

    const offCentre = (p) => Math.abs(p.x - Math.round(p.x)) + Math.abs(p.y - Math.round(p.y));
    const paceOf = (sim, p) => SH.TPS / SH.speedOf(sim, p);

    /** Plain walking distances, ignoring fire. */
    function distances(sim, start) {
        const d = new Int16Array(N).fill(-1);
        const q = [start];
        d[start] = 0;
        for (let h = 0; h < q.length; h++) {
            for (const s of STEP) {
                let n = q[h] + s;
                if (sim.tiles[n] !== T.FLOOR) continue;
                if (sim.hole[n] >= 0) n = sim.hole[n];
                if (d[n] < 0) { d[n] = d[q[h]] + 1; q.push(n); }
            }
        }
        return d;
    }

    const exits = (sim, fc, i) => STEP.reduce((n, s) => n + (sim.tiles[i + s] === T.FLOOR && !fc.blocked[i + s] ? 1 : 0), 0);

    const ITEM_WORTH = { squib: 1.2, spark: 1.1, feet: 1.1, boots: 0.9, drill: 1, whistle: 1.4, sock: -1.5 };

    function decide(sim, p) {
        const { level, style } = p.bot;
        const ai = p.ai;
        const here = SH.tileOf(p);
        const pace = paceOf(sim, p);
        const t0 = offCentre(p) * pace;
        const fc = forecast(sim, p, level.react);
        // Stay out of burrows for a while after using one, or two bots chasing each other swap ends for ever.
        const noHoles = sim.t < ai.surface;
        let map = explore(sim, fc, here, t0, pace, level.margin, { noHoles });
        if (!map.count && noHoles) map = explore(sim, fc, here, t0, pace, level.margin);
        if (!map.count) map = explore(sim, fc, here, t0, pace, Math.min(1, level.margin), { drift: true });
        ai.act = false;

        const inDanger = fc.until[here] > 0;
        ai.panic = !map.count;
        if (ai.panic) return panic(sim, p, fc);

        const rivals = sim.players.filter((q) => q.alive && q !== p);
        const gaps = rivals.map((q) => ({ q, at: SH.tileOf(q), dist: distances(sim, SH.tileOf(q)) }));
        const ready = SH.squibsLeft(sim, p) > 0 && sim.squibs.filter((s) => s.owner === p.id).length < level.out;
        const range = SH.rangeOf(p);
        const late = sim.t > sim.closeFrom - 900;
        // The last two bots get steadily bolder, so they settle it instead of dodging for ever.
        const bold = rivals.length === 1 && rivals[0].bot ? Math.min(1, (sim.t - sim.duelFrom) / 900) : 0;
        const wary = bold > 0.4 ? 1 : level.wary;
        const keep = bold > 0.4 ? 1 : 2; // how close to get
        const cratesLeft = sim.tiles.some((v) => v === T.CRATE);

        const ideas = [];
        for (let i = 0; i < N; i++) {
            const k = map.arrive[i];
            if (k < 0) continue;
            let base = -k * (cratesLeft ? 0.55 : 0.25);
            if (i === here && ai.still > 150) base -= (ai.still - 150) / 40; // get bored of waiting
            // Somewhere with more than one way out, and not about to be swallowed by the hedge.
            base += Math.min(3, exits(sim, fc, i)) * style.safe;
            if (sim.closeTick[i] - sim.t < 700) base -= 14;
            if (sim.hole[i] >= 0) base -= 3; // don't loiter in a burrow
            if (wary > 2 && exits(sim, fc, i) < 2 && gaps.some((g) => g.dist[i] >= 0 && g.dist[i] <= 5)) base -= 4;
            if (late) base -= (Math.abs((i % W) - 8) + Math.abs(((i / W) | 0) - 6)) * 0.5;
            if (i === ai.goal) base += 1.5; // don't dither
            let near = 99;
            for (const g of gaps) if (g.dist[i] >= 0) near = Math.min(near, g.dist[i]);
            if (near < 99) base -= Math.abs(near - keep) * (1 + bold) * (cratesLeft ? style.hunt * level.hunt * 0.25 : 0.7 + style.hunt * level.hunt * 0.4);
            const item = sim.items[i];
            if (item) base += style.item * ITEM_WORTH[item] * (item === 'whistle' && p.mount ? 0.3 : 1);
            ideas.push({ i, k, score: base, plant: false });

            if (!ready || fc.blocked[i] || sim.hole[i] >= 0 || sim.items[i]) continue;
            let gain = 0;
            for (const c of SH.trace(sim, i, range, p.drill)) {
                if (c.crate && !fc.doomed[c.i]) gain += style.crate * 1.6;
                if (sim.items[c.i] && sim.items[c.i] !== 'sock') gain -= 4;
                if (!c.crate && k <= 4) for (const g of gaps) if (g.at === c.i) gain += style.hit * level.hunt;
            }
            const close = k <= 3 && gaps.some((g) => Math.abs((g.at % W) - (i % W)) + Math.abs(((g.at / W) | 0) - ((i / W) | 0)) <= 5);
            if (gain > 0 || close) ideas.push({ i, k, score: base + gain, plant: true, close });
        }

        // Would a squib there leave a rival with nowhere to run?
        const shot = (i, at) => ({ i, at, range, drill: p.drill });
        if (sim.rng() < Math.max(level.reckon, bold)) {
            const tries = ideas.filter((o) => o.plant && o.close).sort((a, b) => a.k - b.k).slice(0, 10);
            for (const o of tries) {
                const at = t0 + o.k * pace;
                const after = forecast(sim, p, 0, [shot(o.i, at + R.fuse)]);
                for (const g of gaps) {
                    if (g.dist[o.i] < 0 || g.dist[o.i] > 7) continue;
                    const run = explore(sim, after, g.at, offCentre(g.q) * 12, paceOf(sim, g.q), 0, { drift: true });
                    if (run.count === 0) o.score += style.trap;
                    else {
                        // Not a trap, but fewer ways out is still worth having.
                        if (g.ways === undefined) g.ways = explore(sim, fc, g.at, offCentre(g.q) * 12, paceOf(sim, g.q), 0, { drift: true }).count;
                        if (g.ways > 0) o.score += style.trap * 0.4 * Math.max(0, 1 - run.count / g.ways);
                    }
                }
            }
        }

        // If a rival planted where they stand, or a step closer, could we still get out?
        const sealed = (o) => {
            const at = t0 + o.k * pace;
            for (const g of gaps) {
                const d = g.dist[o.i];
                if (d < 0 || d > 5 || SH.squibsLeft(sim, g.q) <= 0) continue;
                const spots = [g.at];
                if (d > 1) {
                    const closer = STEP.map((s) => g.at + s).filter((n) => g.dist[n] === 1 && !fc.blocked[n]);
                    const mine = distances(sim, o.i);
                    closer.sort((a, b) => mine[a] - mine[b]);
                    if (closer.length) spots.push(closer[0]);
                }
                for (const i of spots) {
                    if (i === o.i) continue;
                    const list = [{ i, at: at + R.fuse, range: SH.rangeOf(g.q), drill: g.q.drill }];
                    if (o.plant) list.push(shot(o.i, at + R.fuse));
                    if (!explore(sim, forecast(sim, p, level.react, list), o.i, at, pace, level.margin).count) return true;
                }
            }
            return false;
        };

        ideas.sort((a, b) => b.score - a.score);
        let checks = 0, guards = 0;
        for (const o of ideas) {
            if (level.guard && bold < 0.4 && guards < 8 && o !== ideas[ideas.length - 1]) {
                guards++;
                if (sealed(o)) continue;
            }
            if (o.plant) {
                if (inDanger && o.k === 0) continue;
                if (checks++ > 8) continue;
                const at = t0 + o.k * pace;
                const careless = sim.rng() < Math.max(level.slip, bold * 0.06);
                if (!careless) {
                    const after = forecast(sim, p, level.react, [shot(o.i, at + R.fuse)]);
                    const out = explore(sim, after, o.i, at, pace, level.margin + 2);
                    // With a rival about, one bolthole isn't enough: they can seal it.
                    const crowd = gaps.some((g) => g.dist[o.i] >= 0 && g.dist[o.i] <= 6);
                    if (out.count < (crowd ? wary : 1)) continue;
                }
                if (o.k === 0 && t0 < pace * 0.45) ai.plant = true;
            }
            ai.goal = o.i;
            ai.path = map.route(o.i, o.k);
            ai.start = sim.t;
            break;
        }
        bugSense(sim, p, gaps, inDanger);
    }

    // No safe route. Use whatever tricks are left, otherwise head for the tile that burns last.
    function panic(sim, p, fc) {
        const ai = p.ai;
        const here = SH.tileOf(p);
        ai.path = [];
        ai.goal = -1;
        let soon = SLOTS;
        for (let s = 0; s < SLOTS; s++) if (fc.hot[here * SLOTS + s]) { soon = s; break; }
        if (p.mount && p.cool <= 0) {
            if (p.mount === 'newt' && soon * SLOT < 24) { ai.act = true; return; }
            if (p.mount === 'cricket') {
                for (let d = 0; d < 4; d++) {
                    const to = SH.leapTarget(sim, p, d);
                    if (to >= 0 && fc.until[to] === 0) { ai.face = d; ai.act = true; return; }
                }
            }
        }
        if (p.boots || (p.mount === 'beetle' && p.cool <= 0)) {
            for (let d = 0; d < 4; d++) {
                const n = here + STEP[d];
                if (SH.squibAt(sim, n) && sim.tiles[n + STEP[d]] === T.FLOOR && !SH.squibAt(sim, n + STEP[d])) {
                    ai.face = d;
                    ai.act = p.mount === 'beetle';
                    return;
                }
            }
        }
        let best = here, score = soon;
        for (const s of STEP) {
            const n = here + s;
            if (sim.tiles[n] !== T.FLOOR || fc.blocked[n]) continue;
            let first = SLOTS;
            for (let k = 0; k < SLOTS; k++) if (fc.hot[n * SLOTS + k]) { first = k; break; }
            if (first > score) { score = first; best = n; }
        }
        if (best !== here) { ai.path = [{ via: best, to: best, at: 0 }]; ai.start = sim.t; }
    }

    // Everyday uses for a mount's skill.
    function bugSense(sim, p, gaps, inDanger) {
        const ai = p.ai;
        if (!p.mount || p.cool > 0 || ai.plant) return;
        const here = SH.tileOf(p);
        if (p.mount === 'snail') {
            if (gaps.some((g) => g.dist[here] >= 0 && g.dist[here] <= 4)) ai.act = true;
        } else if (p.mount === 'beetle' && !inDanger && sim.rng() < p.bot.level.reckon) {
            for (let d = 0; d < 4; d++) {
                const s = SH.squibAt(sim, here + STEP[d]);
                if (!s || sim.tiles[here + STEP[d] * 2] !== T.FLOOR) continue;
                const lined = gaps.some((g) => {
                    for (let k = 2, i = here + STEP[d] * 2; k < 9 && sim.tiles[i] === T.FLOOR; k++, i += STEP[d]) if (i === g.at) return true;
                    return false;
                });
                if (lined) { ai.face = d; ai.act = true; return; }
            }
        }
    }

    const IDLE = { dir: -1, plant: false, act: false };

    SH.think = function (sim, p) {
        if (!p.alive) return IDLE;
        const ai = p.ai || (p.ai = { path: [], goal: -1, next: sim.rng.int(20), start: 0, still: 0, surface: 0, hole: -1, face: -1, plant: false, act: false });
        if (p.leap) { ai.path = []; ai.next = 0; return IDLE; }
        if (--ai.next <= 0) {
            ai.plant = false;
            ai.face = -1;
            decide(sim, p);
            ai.next = ai.panic ? 2 : p.bot.level.think;
        }
        const out = { dir: -1, plant: ai.plant, act: ai.act };
        if (ai.plant) { ai.plant = false; ai.next = 1; } // now get away from it
        if (ai.face >= 0) {
            out.dir = ai.face;
            if (ai.act) ai.face = -1;
            ai.act = false;
            return out;
        }
        ai.act = false;

        const here = SH.tileOf(p);
        ai.still = ai.was === here ? ai.still + 1 : 0;
        ai.was = here;
        const centred = offCentre(p) < 0.08;
        if (p.hole >= 0 && p.hole !== ai.hole) ai.surface = sim.t + 300;
        ai.hole = p.hole;
        while (ai.path.length && here === ai.path[0].to && (centred || (ai.path.length > 1 && ai.path[0].via !== ai.path[0].to))) {
            if (ai.path[0].via === ai.path[0].to && ai.path[1] && ai.path[1].to === here && sim.t - ai.start < ai.path[1].at) break;
            ai.path.shift();
        }
        const step = ai.path[0];
        if (step && sim.t - ai.start < step.at - 3 && step.to !== here && ai.held === here && centred) return out; // waiting for a fire to clear
        ai.held = here;
        const aim = step ? step.via : here;
        const tx = aim % W, ty = (aim / W) | 0;
        if (aim !== here && SH.squibAt(sim, aim)) {
            ai.next = 0; // something is in the way now: think again rather than kick it by accident
        } else if (aim !== here) {
            const d = STEP.indexOf(aim - here);
            if (d >= 0) out.dir = d; else ai.next = 0; // pushed off the route
        } else if (!centred) {
            const ox = tx - p.x, oy = ty - p.y;
            out.dir = Math.abs(ox) > Math.abs(oy) ? (ox > 0 ? 0 : 2) : (oy > 0 ? 1 : 3);
        }
        if (!step && ai.goal !== here) ai.next = Math.min(ai.next, 1);
        return out;
    };
    SH.IDLE = IDLE;
    SH.forecast = forecast;
})(globalThis.SH);
