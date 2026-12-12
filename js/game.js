(function (SH) {
    'use strict';

    const $ = (s) => document.querySelector(s);
    const query = new URLSearchParams(location.search);
    const seeds = query.has('seed') ? SH.rng(+query.get('seed')) : Math.random;
    const newSeed = () => Math.floor(seeds() * 1e9);

    const saved = (key, list, fallback) => (list.includes(SH.store.get(key)) ? SH.store.get(key) : fallback);
    const setup = {
        char: saved('char', SH.CHARS.map((c) => c.id), 'pip'),
        level: saved('level', SH.LEVELS.map((l) => l.id), 'bramble'),
        arena: saved('arena', ['tour', ...SH.ARENAS.map((a) => a.id)], 'tour'),
        target: saved('target', ['1', '3', '5'], '3'),
    };

    // state: title, ready, play, ending, result or paused. demo lets a bot play seat 0 (used by the test).
    const game = SH.game = { state: 'title', sim: null, match: null, timer: 0, setup, fast: false, demo: false };

    // --- input ---

    const KEYS = { ArrowRight: 0, KeyD: 0, ArrowDown: 1, KeyS: 1, ArrowLeft: 2, KeyA: 2, ArrowUp: 3, KeyW: 3 };
    const SKILL_KEYS = ['ShiftLeft', 'ShiftRight', 'KeyX', 'KeyE'];
    const held = []; // direction keys, most recent last
    let wantPlant = false, wantAct = false, padWas = {};

    function readPad() {
        const p = navigator.getGamepads ? [...navigator.getGamepads()].find(Boolean) : null;
        if (!p) return -1;
        const b = (n) => !!(p.buttons[n] && p.buttons[n].pressed);
        const now = { plant: b(0), act: b(1) || b(2), start: b(9) };
        if (now.plant && !padWas.plant) { if (game.state === 'play' && game.sim.players[0].alive) wantPlant = true; else enter(); }
        if (now.act && !padWas.act) wantAct = true;
        if (now.start && !padWas.start) { if (game.state === 'play' || game.state === 'paused') pause(); else enter(); }
        padWas = now;
        for (const [button, dir] of [[15, 0], [13, 1], [14, 2], [12, 3]]) if (b(button)) return dir;
        const x = p.axes[0] || 0, y = p.axes[1] || 0;
        if (Math.max(Math.abs(x), Math.abs(y)) < 0.4) return -1;
        return Math.abs(x) > Math.abs(y) ? (x > 0 ? 0 : 2) : (y > 0 ? 1 : 3);
    }

    let stuck = 0, lastPos = '';
    function humanInput(p, padDir) {
        let dir = held.length ? KEYS[held[held.length - 1]] : padDir;
        // Holding two directions: if the newest is blocked, carry on the other way and turn when it opens.
        const pos = p.x.toFixed(3) + ',' + p.y.toFixed(3);
        if (held.length > 1) {
            if (pos === lastPos) stuck = 8;
            if (stuck > 0 && --stuck % 4) dir = KEYS[held[held.length - 2]];
        } else stuck = 0;
        lastPos = pos;
        const out = { dir, plant: wantPlant, act: wantAct };
        wantPlant = wantAct = false;
        return out;
    }

    addEventListener('keydown', (e) => {
        SH.sound.unlock();
        if (e.ctrlKey || e.altKey || e.metaKey) return;
        const live = ['ready', 'play', 'ending'].includes(game.state);
        if (e.code in KEYS) {
            if (live) { e.preventDefault(); if (!held.includes(e.code)) held.push(e.code); }
        } else if (e.code === 'Space') {
            if (live) { e.preventDefault(); if (!e.repeat) wantPlant = true; }
        } else if (e.repeat) return;
        else if (SKILL_KEYS.includes(e.code)) wantAct = true;
        else if (e.code === 'Enter') { if (live || !e.target.closest('button')) enter(); } else if (e.code === 'KeyP' || e.code === 'Escape') pause();
        else if (e.code === 'KeyM') { SH.sound.toggleSound(); labels(); } else if (e.code === 'KeyN') { SH.sound.toggleMusic(); labels(); }
    });
    addEventListener('keyup', (e) => { const i = held.indexOf(e.code); if (i >= 0) held.splice(i, 1); });
    addEventListener('blur', () => { held.length = 0; if (game.state === 'play') pause(); });
    addEventListener('pointerdown', () => SH.sound.unlock());

    /** Whatever the main button would do right now. */
    function enter() {
        if (game.state === 'title') startMatch();
        else if (game.state === 'paused') pause();
        else if (game.state === 'result') { if (game.match.done) toTitle(); else startRound(); } else if (game.state === 'play' && !game.sim.players[0].alive) game.fast = true;
    }

    function pause() {
        if (game.state === 'play') { game.state = 'paused'; show('#paused'); $('#resume').focus(); } else if (game.state === 'paused') { game.state = 'play'; show(null); }
    }

    // --- match flow ---

    const arenaFor = (round) => SH.ARENAS.find((a) => a.id === setup.arena) || SH.ARENAS[(round - 1) % SH.ARENAS.length];

    function startMatch() {
        for (const k in setup) SH.store.set(k, setup[k]);
        const me = SH.CHARS.find((c) => c.id === setup.char);
        const level = SH.LEVELS.find((l) => l.id === setup.level);
        const cast = [me, ...SH.CHARS.filter((c) => c !== me)];
        game.match = {
            players: cast.map((char, i) => ({ char, bot: i > 0 || game.demo, level })),
            wins: [0, 0, 0, 0], round: 0, target: +setup.target, done: false,
        };
        startRound();
    }

    function startRound() {
        const m = game.match;
        m.round++;
        const arena = arenaFor(m.round);
        game.sim = SH.createRound({ arena, seed: newSeed(), players: m.players });
        SH.view.newRound(game.sim);
        SH.sound.song(arena, false);
        game.state = 'ready';
        game.timer = 170;
        game.fast = false;
        show(null);
        if (document.activeElement) document.activeElement.blur(); // so Space doesn't press a hidden button
    }

    function endRound() {
        const { sim, match } = game;
        const w = sim.winner, who = w >= 0 ? sim.players[w].char : null;
        if (who && ++match.wins[w] >= match.target) match.done = true;
        SH.sound.play(w === 0 ? 'win' : 'lose');
        SH.sound.song(null);
        const title = $('#result h2');
        if (!who) title.textContent = 'Nobody left standing';
        else if (w === 0) title.textContent = match.done ? who.name + ', you win the match!' : 'You win the round!';
        else title.textContent = who.name + (match.done ? ' wins the match' : ' wins the round');
        title.style.color = who ? who.color : '';
        const next = arenaFor(match.round + 1);
        $('#result .detail').textContent = !match.done ? 'Next: ' + next.name + '. ' + next.gimmick
            : w === 0 ? 'The Hollow is yours until next year.' : 'There are always next year\'s fireworks.';
        $('#result .scores').replaceChildren(...match.players.map((p, i) => {
            const row = document.createElement('div');
            const name = document.createElement('b');
            name.textContent = p.char.name;
            name.style.color = p.char.color;
            const tally = document.createElement('span');
            tally.textContent = match.wins[i] + ' of ' + match.target;
            row.append(picture((c) => SH.view.portrait(c, p.char)), name, tally);
            if (i === w) row.className = 'won';
            return row;
        }));
        $('#next').textContent = match.done ? 'Back to the title' : 'Next round';
        game.state = 'result';
        show('#result');
        $('#next').focus();
    }

    function toTitle() {
        game.state = 'title';
        SH.sound.song(null);
        show('#title');
        $('#start').focus();
    }

    // --- the clock ---

    function tick(padDir) {
        const { sim } = game;
        if (game.state === 'ready') {
            if (--game.timer === 50) SH.sound.play('count');
            wantPlant = wantAct = false;
            if (game.timer <= 0) { game.state = 'play'; game.timer = 45; SH.sound.play('go'); }
            return;
        }
        if (game.state === 'ending' && --game.timer <= 0) { endRound(); return; }
        if (game.state !== 'play') return;
        if (game.timer > 0) game.timer--;
        SH.step(sim, sim.players.map((p) => (p.bot ? SH.think(sim, p) : humanInput(p, padDir))));
        const heard = new Set();
        for (const e of sim.events) {
            SH.view.react(sim, e);
            if (!heard.has(e.type)) SH.sound.play(e.type);
            heard.add(e.type);
            if (e.type === 'closing') SH.sound.song(sim.arena, true);
        }
        sim.events.length = 0;
        if (sim.over) { game.state = 'ending'; game.timer = 100; }
    }
    game.tick = tick;

    function banner() {
        const { sim, match, state, timer } = game;
        if (state === 'ready') return timer > 50 ? { big: sim.arena.name, small: sim.arena.gimmick } : { big: 'Ready…' };
        if (state === 'ending') {
            const who = sim.winner >= 0 ? sim.players[sim.winner].char : null;
            return who ? { big: who.name + '!', col: who.color, small: 'takes round ' + match.round } : { big: 'A draw!' };
        }
        if (state !== 'play') return null;
        if (timer > 0) return { big: 'Light the fuse!' };
        const late = sim.t - sim.closeFrom;
        if (late > 0 && late < 110) return { big: 'The hedge closes in!', col: '#ff9a8a' };
        if (sim.duelFrom && sim.closeFrom === sim.duelFrom + SH.RULES.duelClose && sim.t < sim.duelFrom + 110) return { big: 'Last two!', small: 'The hedge is coming early' };
        if (!sim.players[0].alive && !game.demo) return { small: game.fast ? 'Speeding up…' : 'You\'re out. Press Enter to speed things up.' };
        return null;
    }

    let last = 0, owed = 0;
    function frame(now) {
        requestAnimationFrame(frame);
        const padDir = readPad(), gap = 1000 / SH.TPS, start = performance.now();
        owed = Math.min(owed + (now - last), 100);
        last = now;
        // The small allowance stops a 60Hz screen alternating between 0 and 2 steps a frame.
        for (; owed >= gap - 1; owed -= gap) {
            tick(padDir);
            for (let k = 0; game.fast && k < 7 && game.state === 'play' && performance.now() - start < 12; k++) tick(padDir);
        }
        if (game.sim && game.state !== 'title') SH.view.draw(game.sim, game.match, banner());
    }

    // --- menus ---

    function show(id) {
        document.querySelectorAll('.panel').forEach((p) => { p.hidden = '#' + p.id !== id; });
    }

    function labels() {
        $('#sound').textContent = 'Sound: ' + (SH.sound.sound ? 'on' : 'off');
        $('#music').textContent = 'Music: ' + (SH.sound.music ? 'on' : 'off');
    }

    function picture(draw) {
        const c = document.createElement('canvas');
        c.width = c.height = 112;
        draw(c);
        return c;
    }

    function options(sel, key, list) {
        const box = $(sel);
        box.replaceChildren(...list.map((o) => {
            const b = document.createElement('button');
            b.type = 'button';
            if (o.kind) {
                b.append(picture((c) => SH.view.portrait(c, o)));
                b.style.setProperty('--c', o.color);
            }
            const label = document.createElement('span');
            label.textContent = o.name;
            b.append(label);
            b.setAttribute('aria-pressed', String(setup[key] === o.id));
            b.onclick = () => {
                setup[key] = o.id;
                for (const x of box.children) x.setAttribute('aria-pressed', String(x === b));
                describe();
            };
            return b;
        }));
    }

    function describe() {
        const c = SH.CHARS.find((x) => x.id === setup.char), a = SH.ARENAS.find((x) => x.id === setup.arena);
        $('#char-note').textContent = c.name + ' the ' + c.kind + '. ' + c.blurb;
        $('#arena-note').textContent = a ? a.gimmick : 'A different arena every round, starting with the plain one.';
    }

    function guideRow(draw, name, words) {
        const row = document.createElement('div'), p = document.createElement('p'), b = document.createElement('b');
        b.textContent = name;
        p.append(b, ' ' + words + '.');
        row.append(picture(draw), p);
        return row;
    }

    SH.view.init($('#game'));
    options('#chars', 'char', SH.CHARS);
    options('#levels', 'level', SH.LEVELS);
    options('#arenas', 'arena', [{ id: 'tour', name: 'Grand tour' }, ...SH.ARENAS.map(({ id, name }) => ({ id, name }))]);
    options('#targets', 'target', [{ id: '1', name: '1 win' }, { id: '3', name: '3 wins' }, { id: '5', name: '5 wins' }]);
    $('#items').replaceChildren(...Object.entries(SH.ITEMS).map(([id, i]) => guideRow((c) => SH.view.icon(c, id), i.name + '.', i.text)));
    $('#bugs').replaceChildren(...Object.entries(SH.MOUNTS).map(([id, m]) => guideRow((c) => SH.view.portrait(c, null, id), m.name + ' (' + m.skill + ').', m.text)));
    describe();
    labels();
    $('#start').onclick = startMatch;
    $('#next').onclick = enter;
    $('#resume').onclick = pause;
    $('#quit').onclick = $('#back').onclick = toTitle;
    $('#how').onclick = () => { show('#help'); $('#back').focus(); };
    $('#sound').onclick = () => { SH.sound.toggleSound(); labels(); };
    $('#music').onclick = () => { SH.sound.toggleMusic(); labels(); };
    show('#title');
    $('#start').focus();
    requestAnimationFrame(frame);
})(globalThis.SH);
