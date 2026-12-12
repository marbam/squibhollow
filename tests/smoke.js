// Smoke test: checks the rules and bots in Node, then drives the real game in headless Chrome
// and saves screenshots to tests/shots/. Run with `npm test`. Uses fixed seeds so it repeats.
const puppeteer = require('puppeteer-core');
const path = require('path');
const fs = require('fs');
const { SH, playRound } = require('../tools/balance.js');
const { duel } = require('../tools/duel.js');

const out = (n) => path.join(__dirname, 'shots', n + '.png');
const indexUrl = require('url').pathToFileURL(path.join(__dirname, '..', 'index.html')).href + '?seed=1';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let failures = 0;
function check(ok, label, detail) {
    console.log((ok ? 'PASS ' : 'FAIL ') + label + (detail !== undefined ? ' (' + detail + ')' : ''));
    if (!ok) failures++;
}

// --- rules ---

const { T, idx } = SH;
const arena = (id) => SH.ARENAS.find((a) => a.id === id);
/** An empty round with player 0 placed at x,y and the rest parked in far corners. */
function bare(id, x, y) {
    const sim = SH.createRound({ arena: arena(id), seed: 5, players: SH.CHARS.map((char) => ({ char, bot: false })) });
    for (let i = 0; i < SH.N; i++) { if (sim.tiles[i] === T.CRATE) sim.tiles[i] = T.FLOOR; sim.hidden[i] = null; }
    const spots = [[x, y], [15, 1], [15, 11], [1, 11]];
    sim.players.forEach((p, i) => { [p.x, p.y] = spots[i]; });
    return sim;
}
const NONE = { dir: -1, plant: false, act: false };
function run(sim, ticks, input) {
    for (let k = 0; k < ticks; k++) SH.step(sim, [typeof input === 'function' ? input(k) : input || NONE, NONE, NONE, NONE]);
}
const go = (dir) => ({ dir, plant: false, act: false });

{
    let s = bare('allotment', 1, 1), p = s.players[0];
    run(s, 40, go(0));
    check(p.x > 3 && p.y === 1, 'walks along a corridor', p.x.toFixed(2));
    run(s, 30, go(2)); p.x = 2.6; run(s, 30, go(1));
    check(p.x === 3 && p.y > 1.5, 'eases round a corner when slightly off line');

    s = bare('allotment', 3, 3); p = s.players[0];
    s.tiles[idx(5, 3)] = T.CRATE; s.hidden[idx(5, 3)] = 'spark';
    run(s, 1, { dir: -1, plant: true, act: false });
    check(s.squibs.length === 1, 'plants a squib');
    run(s, 70, (k) => go(k < 40 ? 3 : 2));
    run(s, 96);
    check(s.squibs.length === 0 && s.fire[idx(4, 3)] > 0 && s.tiles[idx(5, 3)] === T.BURNING && !s.fire[idx(6, 3)], 'sparks stop at the first crate');
    run(s, 40);
    check(s.tiles[idx(5, 3)] === T.FLOOR && s.items[idx(5, 3)] === 'spark', 'the crate gives up its item');
    check(p.alive, 'standing round the corner is safe');

    s = bare('allotment', 1, 1);
    s.squibs.push({ id: 90, owner: 1, x: 7, y: 5, fuse: 5, age: 99, range: 3, drill: false, slide: -1, to: -1 }, { id: 91, owner: 2, x: 9, y: 5, fuse: 100, age: 50, range: 2, drill: false, slide: -1, to: -1 });
    run(s, 6);
    check(s.squibs.length === 0, 'sparks set off other squibs');

    s = bare('allotment', 1, 1); s.items[idx(6, 5)] = 'feet';
    const blocked = SH.trace(s, idx(4, 5), 5, true).map((c) => c.i);
    check(blocked.includes(idx(6, 5)) && !blocked.includes(idx(7, 5)), 'a pick-up stops the sparks');

    s = bare('allotment', 5, 5); p = s.players[0];
    p.mount = 'snail'; s.fire[idx(5, 5)] = 10; run(s, 1);
    check(p.alive && !p.mount && p.grace > 0, 'a bug takes one hit for its rider');
    p.grace = 0; s.fire[idx(5, 5)] = 10; run(s, 1);
    check(!p.alive, 'without one, sparks are the end of you');

    s = bare('allotment', 3, 5); p = s.players[0]; p.boots = true;
    s.squibs.push({ id: 90, owner: 1, x: 4, y: 5, fuse: 140, age: 99, range: 1, drill: false, slide: -1, to: -1 });
    run(s, 60, (k) => go(k < 3 ? 0 : -1));
    check(s.squibs[0] && s.squibs[0].x > 9, 'boots kick a squib away', s.squibs[0] && s.squibs[0].x);

    s = bare('allotment', 3, 5); p = s.players[0]; p.mount = 'cricket'; p.dir = 0;
    s.tiles[idx(4, 5)] = T.CRATE; run(s, 25, (k) => ({ dir: -1, plant: false, act: k === 0 }));
    check(p.x === 5 && s.tiles[idx(4, 5)] === T.CRATE, 'cricket leaps a crate');
    s = bare('allotment', 3, 5); p = s.players[0]; p.mount = 'beetle'; p.dir = 0;
    s.tiles[idx(4, 5)] = T.CRATE; run(s, 1, { dir: -1, plant: false, act: true });
    check(s.tiles[idx(5, 5)] === T.CRATE && s.tiles[idx(4, 5)] === T.FLOOR, 'beetle shoves a crate');
    s = bare('allotment', 3, 5); p = s.players[0]; p.mount = 'newt';
    run(s, 1, { dir: -1, plant: false, act: true }); s.fire[idx(3, 5)] = 10; run(s, 2);
    check(p.alive && p.mount === 'newt', 'newt shrugs off sparks');

    s = bare('allotment', 9, 5);
    s.players.forEach((q, i) => { q.alive = i < 2; q.x = 9; q.y = 5; q.since = 10 - i; });
    s.duelFrom = 1; s.closeOrder = [idx(9, 5)]; s.closeTick[idx(9, 5)] = 1; run(s, 1);
    check(s.over && s.winner === 1, 'first onto the last tile wins it');

    s = bare('millrace', 1, 1);
    s.squibs.push({ id: 90, owner: 1, x: 6, y: 3, fuse: 140, age: 99, range: 1, drill: false, slide: -1, to: -1 });
    run(s, 120);
    check(s.squibs[0].x > 8, 'the stream carries squibs', s.squibs[0].x.toFixed(1));
    s = bare('warren', 4, 3); p = s.players[0]; run(s, 20, go(0));
    check(p.y === 9 && p.x >= 11, 'a burrow comes out at its partner', p.x.toFixed(1) + ',' + p.y);
    s = bare('glasshouse', 1, 1);
    const bent = SH.trace(s, idx(6, 3), 5, false).filter((c) => c.i % SH.W === 5 && !c.glass);
    check(bent.length > 0 && bent.every((c) => c.dy > 0), 'glass turns sparks round a corner', bent.length + ' tiles');
    s = bare('weathervane', 1, 1); s.wind.dir = 0;
    const gust = SH.trace(s, idx(7, 5), 3, false);
    check(gust.some((c) => c.i === idx(12, 5)) && !gust.some((c) => c.i === idx(4, 5)), 'sparks go further downwind');
}

// --- bots ---

{
    let rounds = 0, longest = 0, idle = 0;
    for (const a of SH.ARENAS) for (let s = 0; s < 3; s++) {
        const r = playRound(a, [1, 1, 1, 1], 400 + s);
        rounds++; longest = Math.max(longest, r.t); idle = Math.max(idle, r.idle);
    }
    check(longest < 210, rounds + ' bot rounds all finish', 'longest ' + longest.toFixed(0) + 's');
    check(idle < 12, 'no bot stands about for long', 'longest ' + idle.toFixed(1) + 's');
    const ends = [];
    for (let s = 0; s < 8; s++) for (const a of [arena('warren'), arena('millrace')]) ends.push(duel(a, 1, 700 + s));
    check(ends.every((r) => r.secs < 100 && !r.timeout), 'the last two always settle it', 'longest ' + Math.max(...ends.map((r) => r.secs)).toFixed(0) + 's');
    check(ends.every((r) => r.most <= 5), 'bots don\'t bounce between burrows', 'most in 10s ' + Math.max(...ends.map((r) => r.most)));
    let wins = 0, n = 0;
    for (const a of SH.ARENAS) for (let s = 0; s < 6; s++) { n++; if (playRound(a, [2, 0, 0, 0], 900 + s * 31).winner === 0) wins++; }
    check(wins / n > 0.35, 'one Thorn beats three Sprouts more than its share', Math.round(100 * wins / n) + '% of ' + n);
}

// --- the real page ---

(async () => {
    fs.mkdirSync(path.join(__dirname, 'shots'), { recursive: true });
    const browser = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, args: ['--autoplay-policy=no-user-gesture-required'] });
    const page = await browser.newPage();
    await page.setViewport({ width: 1100, height: 900 });
    const errors = [];
    page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
    page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
    await page.goto(indexUrl);
    await page.evaluate(() => localStorage.clear());
    await page.reload();
    await sleep(300);
    const fits = (id) => page.evaluate((i) => { const e = document.querySelector(i); return e.scrollHeight <= e.clientHeight + 1; }, id);
    check(await fits('#title'), 'title fits without scrolling');
    await page.screenshot({ path: out('01-title') });
    await page.click('#how'); await sleep(100);
    check(await fits('#help'), 'help fits without scrolling');
    await page.screenshot({ path: out('02-help') });
    await page.click('#back');
    await page.click('#start'); await sleep(400);
    await page.screenshot({ path: out('03-ready') });
    await page.waitForFunction(() => SH.game.state === 'play', { timeout: 8000 });

    const me = () => page.evaluate(() => { const p = SH.game.sim.players[0]; return { x: p.x, y: p.y, alive: p.alive, squibs: SH.game.sim.squibs.filter((s) => s.owner === 0).length }; });
    const a = await me();
    const key = a.x < 8 ? 'ArrowRight' : 'ArrowLeft';
    await page.keyboard.down(key); await sleep(250); await page.keyboard.up(key);
    const b = await me();
    check(Math.abs(b.x - a.x) > 0.5, 'arrow keys move you', a.x + ' -> ' + b.x.toFixed(2));
    await page.keyboard.press('Space'); await sleep(80);
    check((await me()).squibs === 1, 'space plants a squib');
    await page.keyboard.press('KeyP'); await sleep(80);
    check(await page.evaluate(() => SH.game.state) === 'paused', 'P pauses');
    await page.screenshot({ path: out('04-paused') });
    await page.keyboard.press('KeyP');

    // Let bots play all four seats in each arena and take pictures.
    const fps = [];
    for (const id of SH.ARENAS.map((x) => x.id)) {
        await page.evaluate((i) => { const g = SH.game; document.querySelector('#quit').click(); g.demo = true; g.setup.arena = i; document.querySelector('#start').click(); g.timer = 1; }, id);
        await sleep(120);
        await page.evaluate(() => { const g = SH.game; for (let k = 0; k < 2100 && g.state === 'play' && !(k > 1200 && g.sim.blasts.length > 1 && g.sim.players.some((p) => p.mount)); k++) g.tick(-1); });
        await sleep(60);
        await page.screenshot({ path: out('arena-' + id) });
        fps.push(await page.evaluate(() => new Promise((done) => { let n = 0; const t = performance.now(); const f = () => { if (++n === 60) done(60000 / (performance.now() - t)); else requestAnimationFrame(f); }; requestAnimationFrame(f); })));
    }
    check(Math.min(...fps) > 45, 'runs smoothly', fps.map((f) => f.toFixed(0)).join('/') + ' fps');

    // The hedge, then the end of a match.
    await page.evaluate(() => { const g = SH.game; g.sim.players.forEach((p) => { p.alive = p.id < 2; p.x = 7 + p.id * 2; p.y = 5; p.ai = null; }); g.sim.squibs = []; g.sim.over = false; g.state = 'play'; g.sim.t = g.sim.closeFrom - 2; for (let k = 0; k < 900 && g.state === 'play'; k++) { g.sim.players.forEach((p) => { if (p.id < 2) p.grace = 99; }); g.tick(-1); } });
    await sleep(60);
    await page.screenshot({ path: out('05-hedge') });
    await page.evaluate(() => { const g = SH.game; g.match.wins[0] = 2; g.sim.over = true; g.sim.winner = 0; g.state = 'ending'; g.timer = 1; });
    await sleep(200);
    check(await page.evaluate(() => SH.game.state === 'result' && SH.game.match.done), 'third win takes the match');
    await page.screenshot({ path: out('06-result') });
    await page.keyboard.press('Enter'); await sleep(100);
    check(await page.evaluate(() => SH.game.state) === 'title', 'Enter goes back to the title');

    check(errors.length === 0, 'no page errors', errors.join(' | ') || undefined);
    await browser.close();
    console.log(failures ? failures + ' FAILED' : 'All passed');
    process.exit(failures ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
