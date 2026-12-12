(function (SH) {
    'use strict';

    // Sound effects and music made with Web Audio, so there are no audio files.
    let ctx = null, master = null, tunes = null;
    let sound = SH.store.get('sound', 'on') === 'on', music = SH.store.get('music', 'on') === 'on';
    const TUNE_VOLUME = 0.34;

    function ensure() {
        if (!ctx) {
            const AC = window.AudioContext || window.webkitAudioContext;
            if (!AC) return null;
            ctx = new AC();
            master = ctx.createGain();
            master.gain.value = 0.3;
            master.connect(ctx.destination);
            tunes = ctx.createGain();
            tunes.gain.value = music ? TUNE_VOLUME : 0;
            tunes.connect(master);
        }
        if (ctx.state === 'suspended') ctx.resume();
        return ctx;
    }

    function tone(freq, dur, o) {
        const t = o.at || ctx.currentTime + (o.delay || 0);
        const osc = ctx.createOscillator(), g = ctx.createGain();
        osc.type = o.type || 'square';
        osc.frequency.setValueAtTime(freq, t);
        if (o.to) osc.frequency.exponentialRampToValueAtTime(o.to, t + dur);
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(o.vol, t + 0.008);
        g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
        osc.connect(g);
        g.connect(o.bus || master);
        osc.start(t);
        osc.stop(t + dur + 0.03);
    }

    function noise(dur, o) {
        const t = o.at || ctx.currentTime + (o.delay || 0);
        const buf = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * dur), ctx.sampleRate), data = buf.getChannelData(0);
        for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
        const src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
        src.buffer = buf;
        f.type = o.kind || 'lowpass';
        f.frequency.setValueAtTime(o.from, t);
        f.frequency.exponentialRampToValueAtTime(o.to, t + dur);
        g.gain.setValueAtTime(o.vol, t);
        g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
        src.connect(f);
        f.connect(g);
        g.connect(o.bus || master);
        src.start(t);
    }

    const run = (list, gap, dur, type, vol) => list.forEach((f, i) => tone(f, dur, { delay: i * gap, type, vol }));
    const FX = {
        plant() { tone(190, 0.1, { to: 110, type: 'triangle', vol: 0.35 }); noise(0.25, { kind: 'highpass', from: 5000, to: 8000, vol: 0.05 }); },
        bang() {
            noise(0.45, { from: 2600, to: 70, vol: 0.6 });
            tone(130, 0.3, { to: 38, type: 'sine', vol: 0.6 });
            noise(0.5, { kind: 'highpass', from: 7000, to: 3000, vol: 0.09, delay: 0.08 }); // crackle
        },
        item() { run([523, 698, 880], 0.05, 0.12, 'triangle', 0.25); },
        mount() { run([1318, 1760, 1318, 1760], 0.06, 0.09, 'sine', 0.25); },
        curse() { run([330, 294, 247, 196], 0.08, 0.16, 'sawtooth', 0.12); },
        thrown() { tone(700, 0.3, { to: 180, vol: 0.15 }); },
        death() { tone(520, 0.5, { to: 80, type: 'sawtooth', vol: 0.2 }); run([392, 311, 233], 0.12, 0.2, 'triangle', 0.2); },
        kick() { tone(150, 0.12, { to: 320, type: 'triangle', vol: 0.35 }); },
        cricket() { tone(300, 0.2, { to: 900, type: 'sine', vol: 0.25 }); },
        beetle() { noise(0.14, { from: 700, to: 150, vol: 0.4 }); },
        snail() { tone(260, 0.3, { to: 120, type: 'sine', vol: 0.3 }); },
        newt() { tone(440, 0.4, { to: 660, type: 'sine', vol: 0.2 }); tone(554, 0.4, { to: 830, type: 'sine', vol: 0.15 }); },
        burrow() { tone(420, 0.12, { to: 130, type: 'sine', vol: 0.3 }); tone(130, 0.12, { to: 420, type: 'sine', vol: 0.3, delay: 0.1 }); },
        wind() { noise(0.9, { kind: 'bandpass', from: 350, to: 1300, vol: 0.2 }); },
        closing() { run([220, 208, 220, 208], 0.16, 0.18, 'sawtooth', 0.16); },
        duel() { run([392, 523, 392, 523], 0.12, 0.16, 'triangle', 0.25); },
        hedge() { noise(0.07, { from: 1200, to: 300, vol: 0.14 }); },
        win() { run([392, 494, 587, 784, 587, 784, 988], 0.1, 0.2, 'triangle', 0.26); },
        lose() { run([392, 370, 330, 262], 0.16, 0.25, 'triangle', 0.2); },
        count() { tone(660, 0.1, { type: 'triangle', vol: 0.25 }); },
        go() { tone(990, 0.3, { type: 'triangle', vol: 0.3 }); },
    };

    // Music: an original four-bar loop, shifted in pitch and tempo for each arena.
    // Numbers are semitones above the arena's root; _ is a rest.
    const _ = null;
    const LEAD = [
        12, _, _, 7, 10, _, 7, _, 5, _, 3, 5, 7, _, _, _,
        8, _, _, 12, 15, _, 12, _, 10, _, 8, 7, 5, _, _, _,
        12, _, 14, 15, _, 12, _, 7, 10, _, 12, _, 8, 7, 5, 3,
        2, _, 5, _, 8, _, 11, _, 12, _, _, 7, 12, _, _, _,
    ];
    const ROOTS = [0, 8, 5, 7];
    const THIRDS = [3, 4, 3, 4];
    let song = null, beat = 0, due = 0;

    function pump() {
        if (!song || !ctx || ctx.state !== 'running') return;
        const gap = 60 / song.tempo / 4;
        if (due < ctx.currentTime) due = ctx.currentTime + 0.05;
        for (; due < ctx.currentTime + 0.3; due += gap, beat++) {
            const i = beat % 64, bar = (i / 16) | 0, s = i % 16;
            const hz = (n) => song.root * Math.pow(2, n / 12);
            const base = ROOTS[bar] - 12;
            const at = due, bus = tunes;
            if (s % 4 === 0) tone(hz(s % 8 ? base + 7 : base) / 2, gap * 2.2, { at, type: 'triangle', vol: 0.5, bus });
            if (s % 4 === 2) for (const n of [0, THIRDS[bar], 7]) tone(hz(base + 12 + n), gap * 0.9, { at, vol: 0.05, bus });
            if (LEAD[i] !== null && beat % 256 >= 64) tone(hz(LEAD[i]) * 2, gap * 1.7, { at, type: 'triangle', vol: 0.2, bus });
            if (s % 2 === 0) noise(0.03, { at, kind: 'highpass', from: 8000, to: 9000, vol: s % 4 === 2 ? 0.11 : 0.05, bus });
            if (s === 4 || s === 12) noise(0.09, { at, kind: 'bandpass', from: 1800, to: 900, vol: 0.2, bus });
        }
    }
    setInterval(pump, 80);

    SH.sound = {
        unlock: ensure,
        play(name) { if (sound && ctx && ctx.state === 'running' && FX[name]) FX[name](); },
        song(arena, hurry) {
            const next = arena ? { root: arena.root, tempo: arena.tempo * (hurry ? 1.28 : 1) } : null;
            if (!song || !next || song.root !== next.root) beat = 0;
            song = next;
        },
        get sound() { return sound; },
        get music() { return music; },
        toggleSound() { sound = !sound; SH.store.set('sound', sound ? 'on' : 'off'); },
        toggleMusic() {
            music = !music;
            SH.store.set('music', music ? 'on' : 'off');
            if (tunes) tunes.gain.value = music ? TUNE_VOLUME : 0;
        },
    };
})(globalThis.SH);
