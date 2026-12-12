globalThis.SH = globalThis.SH || {};

(function (SH) {
    'use strict';

    // Board size, including the outer wall. Fixed stones sit on even/even tiles.
    SH.W = 17;
    SH.H = 13;
    SH.N = SH.W * SH.H;
    SH.TILE = 48;
    SH.HUD = 72;
    SH.TPS = 60; // the simulation runs at 60 ticks a second

    SH.DIRS = [[1, 0], [0, 1], [-1, 0], [0, -1]];
    SH.idx = (x, y) => y * SH.W + x;

    // Small seeded random generator (mulberry32).
    SH.rng = function (seed) {
        let a = seed >>> 0;
        const next = () => {
            a = (a + 0x6D2B79F5) >>> 0;
            let t = a;
            t = Math.imul(t ^ (t >>> 15), t | 1);
            t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
            return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
        };
        next.int = (n) => Math.floor(next() * n);
        next.pick = (list) => list[Math.floor(next() * list.length)];
        next.shuffle = (list) => {
            for (let i = list.length - 1; i > 0; i--) {
                const j = Math.floor(next() * (i + 1));
                [list[i], list[j]] = [list[j], list[i]];
            }
            return list;
        };
        return next;
    };

    // localStorage can throw (private windows, blocked storage), so wrap it.
    SH.store = {
        get(key, fallback) {
            try {
                const v = localStorage.getItem('sh.' + key);
                return v === null ? fallback : v;
            } catch (e) { return fallback; }
        },
        set(key, value) {
            try { localStorage.setItem('sh.' + key, value); } catch (e) { /* not saved */ }
        },
    };
})(globalThis.SH);
