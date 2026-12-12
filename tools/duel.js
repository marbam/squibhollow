// Looks at how rounds end: how long the last two bots take to settle it, whether they manage to,
// and how often they hop through burrows. node tools/duel.js [rounds per arena] [level] [verbose]
const { SH } = require('./balance.js');

function duel(arena, level, seed, log) {
    const sim = SH.createRound({ arena, seed, players: SH.CHARS.map((char) => ({ char, bot: true, level: SH.LEVELS[level] })) });
    let since = 0, hops = 0, most = 0, plants = 0;
    const recent = [[], [], [], []];
    while (!sim.over) {
        const before = sim.players.map((p) => p.hole);
        SH.step(sim, sim.players.map((p) => SH.think(sim, p)));
        const alive = sim.players.filter((p) => p.alive);
        if (!since && alive.length === 2) since = sim.t;
        for (const e of sim.events) { if (e.type === 'burrow') hops++; if (since && e.type === 'plant') plants++; }
        sim.players.forEach((p, i) => {
            if (p.alive && p.hole >= 0 && before[i] !== p.hole) recent[i].push(sim.t);
            recent[i] = recent[i].filter((t) => t > sim.t - 600);
            most = Math.max(most, recent[i].length);
        });
        if (log && since && sim.t > since + 600 && sim.t < since + 1200 && sim.t % 20 === 0) {
            log(sim.t + ' ' + alive.map((p) => p.char.name + ' ' + p.x.toFixed(1) + ',' + p.y.toFixed(1) + ' goal ' + (p.ai.goal % SH.W) + ',' + ((p.ai.goal / SH.W) | 0) + (p.ai.panic ? '!' : '')).join(' | ') + ' squibs ' + sim.squibs.length);
        }
        sim.events.length = 0;
    }
    return { secs: since ? (sim.t - since) / 60 : 0, plants, hops, most, draw: sim.winner < 0, hedge: sim.t > sim.closeFrom, timeout: sim.winner < 0 && sim.players.some((p) => p.alive) };
}
module.exports = { duel };

if (require.main === module) {
    const n = +process.argv[2] || 20, level = +(process.argv[3] || 1);
    for (const arena of SH.ARENAS) {
        const r = [];
        for (let s = 0; s < n; s++) r.push(duel(arena, level, 5000 + s * 13));
        const avg = (k) => (r.reduce((a, x) => a + x[k], 0) / n).toFixed(1), num = (k) => r.filter((x) => x[k]).length;
        console.log(arena.id.padEnd(12), 'last two take', avg('secs') + 's', 'plants', avg('plants'), '| draws', num('draw'), 'of which timeouts', num('timeout'), '| reached hedge', num('hedge'), '| hops', avg('hops'), 'most in 10s', Math.max(...r.map((x) => x.most)), '| of', n);
    }
    if (process.argv[4]) duel(SH.ARENAS.find((a) => a.id === process.argv[4]), level, +process.argv[5] || 5000, console.log);
}
