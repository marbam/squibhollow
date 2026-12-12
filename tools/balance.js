// Plays bot-only rounds without a browser and reports who won and how everyone went out.
// node tools/balance.js [rounds per arena] [level for seat 1] [level for the rest]
const path = require('path');
for (const f of ['util', 'data', 'sim', 'bot']) require(path.join(__dirname, '..', 'js', f + '.js'));
const SH = globalThis.SH;

const tiles = SH.tileOf;
function playRound(arena, levels, seed, order) {
    const sim = SH.createRound({ arena, seed, players: levels.map((l, i) => ({ char: SH.CHARS[order ? order[i] : i], bot: true, level: SH.LEVELS[l] })) });
    const deaths = [];
    let mounts = 0, plants = 0, sameTile = 0;
    const still = [0, 0, 0, 0], last = [0, 0, 0, 0];
    while (!sim.over) {
        const who = [];
        SH.step(sim, sim.players.map((p) => SH.think(sim, p)));
        for (const e of sim.events) {
            if (e.type === 'bang') who.push(e.who);
            if (e.type === 'mount') mounts++;
            if (e.type === 'plant') plants++;
            if (e.type === 'death') {
                const p = sim.players[e.who], i = tiles(p);
                if (sim.tiles[i] === SH.T.HEDGE) deaths.push('hedge');
                else {
                    const owners = sim.blasts.filter((b) => b.cells.some((c) => c.i === i && !c.crate)).map((b) => b.owner);
                    deaths.push(owners.length && owners.every((o) => o === p.id) ? 'own' : owners.includes(p.id) ? 'mixed' : 'rival');
                }
            }
        }
        sim.events.length = 0;
        sim.players.forEach((p, n) => {
            if (!p.alive) return;
            const i = tiles(p);
            if (i === last[n]) sameTile = Math.max(sameTile, ++still[n]); else { still[n] = 0; last[n] = i; }
        });
    }
    return { winner: sim.winner, t: sim.t / 60, deaths, mounts, plants, idle: sameTile / 60 };
}
module.exports = { SH, playRound };

if (require.main === module) {
    const n = +process.argv[2] || 60, first = +(process.argv[3] || 1), rest = +(process.argv[4] || first);
    for (const arena of SH.ARENAS) {
        const wins = [0, 0, 0, 0], deaths = {};
        let draws = 0, time = 0, mounts = 0, plants = 0, idle = 0;
        const t0 = Date.now();
        for (let s = 0; s < n; s++) {
            const r = playRound(arena, [first, rest, rest, rest], 1000 + s * 77);
            if (r.winner < 0) draws++; else wins[r.winner]++;
            r.deaths.forEach((d) => { deaths[d] = (deaths[d] || 0) + 1; });
            time += r.t; mounts += r.mounts; plants += r.plants; idle += r.idle;
        }
        console.log(arena.id.padEnd(12), 'wins', wins.join('/'), 'draws', draws, 'avg', (time / n).toFixed(0) + 's', JSON.stringify(deaths),
            'mounts', (mounts / n).toFixed(1), 'plants', (plants / n).toFixed(0), 'longest idle', (idle / n).toFixed(1) + 's', 'cpu', Date.now() - t0 + 'ms');
    }
}
