(function (SH) {
    'use strict';

    // Every balance number lives here. Times are in ticks (60 a second), speeds in tiles a second.
    SH.RULES = {
        fuse: 165,
        fire: 30,
        speed: 3.2, speedStep: 0.3, speedMax: 5,
        range: 2, rangeMax: 8,
        squibs: 1, squibsMax: 6,
        slideSpeed: 8,
        streamSquib: 1.6, streamWalk: 0.8,
        hitGrace: 90,
        curse: 600,
        slimeLife: 480, slimeSlow: 0.5,
        closeAt: 120 * 60,   // when the hedge starts closing in
        closeEvery: 24,
        closeRings: 6,       // all the way in, so a round always ends
        duelClose: 25 * 60,  // once two are left, the hedge starts within this long
        windEvery: 12 * 60,
        crateFill: 0.72,
    };

    SH.CHARS = [
        { id: 'pip', name: 'Pip', kind: 'shrew', color: '#ff9a3d', dark: '#b9551a', blurb: 'Never knowingly still.' },
        { id: 'morrow', name: 'Morrow', kind: 'mole', color: '#b78cff', dark: '#6a45b5', blurb: 'Digs first. Digs second, too.' },
        { id: 'fennel', name: 'Fennel', kind: 'toad', color: '#7ddc5a', dark: '#3c8a2c', blurb: 'Comes looking for trouble.' },
        { id: 'wick', name: 'Wick', kind: 'wren', color: '#55c8f5', dark: '#1f7fae', blurb: 'Waits for you to slip.' },
    ];

    // How each character plays as a bot.
    SH.STYLES = {
        pip: { crate: 2.4, item: 8, hunt: 0.9, hit: 7, trap: 26, safe: 0.8 },
        morrow: { crate: 3.2, item: 9, hunt: 0.35, hit: 5, trap: 22, safe: 1.0 },
        fennel: { crate: 1.9, item: 6, hunt: 1.5, hit: 11, trap: 30, safe: 0.5 },
        wick: { crate: 2.4, item: 8, hunt: 0.6, hit: 5, trap: 34, safe: 1.5 },
    };

    // think: ticks between decisions. react: ticks before a rival's squib is noticed.
    // margin: spare ticks wanted around every fire. slip: chance of planting without checking the way out.
    // reckon: chance per decision of working out whether a rival could be trapped.
    // wary: how many safe tiles it wants in reach before planting near a rival.
    // chains: foresees chain reactions. guard: avoids spots a rival could seal. out: most squibs out at once.
    SH.LEVELS = [
        { id: 'sprout', name: 'Sprout', think: 34, react: 60, margin: 0, slip: 0.12, reckon: 0.04, wary: 1, hunt: 0.3, chains: false, guard: false, out: 2 },
        { id: 'bramble', name: 'Bramble', think: 19, react: 30, margin: 3, slip: 0.02, reckon: 0.2, wary: 2, hunt: 0.6, chains: true, guard: false, out: 3 },
        { id: 'thorn', name: 'Thorn', think: 6, react: 6, margin: 6, slip: 0, reckon: 1, wary: 4, hunt: 1.2, chains: true, guard: true, out: 9 },
    ];

    SH.ITEMS = {
        squib: { name: 'Spare squib', count: 9, text: 'Plant one more at a time' },
        spark: { name: 'Long spark', count: 8, text: 'Sparks reach one tile further' },
        feet: { name: 'Quick feet', count: 6, text: 'Run faster' },
        boots: { name: 'Boots', count: 3, text: 'Walk into a squib to kick it' },
        drill: { name: 'Drill powder', count: 2, text: 'Sparks go straight through crates' },
        whistle: { name: 'Whistle', count: 6, text: 'Calls a bug to ride' },
        sock: { name: 'Soggy sock', count: 3, text: 'Ten seconds of bad luck. Touch a rival to pass it on' },
    };

    SH.CURSES = {
        slow: 'Leaden legs',
        damp: 'Damp powder',
        fizzle: 'Feeble sparks',
        hiccup: 'Hiccups',
    };

    SH.MOUNTS = {
        cricket: { name: 'Cricket', skill: 'Leap', cooldown: 80, text: 'Leap over whatever is in front of you' },
        beetle: { name: 'Stag beetle', skill: 'Shove', cooldown: 40, text: 'Shove a crate along, or send a squib flying' },
        snail: { name: 'Snail', skill: 'Slime', cooldown: 330, text: 'Leave a slick that slows rivals down' },
        newt: { name: 'Newt', skill: 'Fireproof', cooldown: 540, text: 'Just over a second of not burning' },
    };
    SH.NEWT_TICKS = 75;

    // Arenas. stream: a clockwise loop of water. holes: pairs of joined burrows.
    // prisms: glass that turns sparks round a corner. wind: sparks blow further downwind.
    SH.ARENAS = [
        {
            id: 'allotment', name: 'The Allotment', gimmick: 'No tricks. Just crates, stones and nerve.',
            ground: ['#3f6b45', '#396240'], stone: 'pot', crate: 'twigs', wall: '#26402f', root: 196, tempo: 112,
        },
        {
            id: 'millrace', name: 'The Millrace', gimmick: 'The stream carries squibs along with it. You too, a little.',
            ground: ['#4f6672', '#485d69'], stone: 'rock', crate: 'barrel', wall: '#2a3a47', root: 174.6, tempo: 104,
            stream: { x0: 5, y0: 3, x1: 11, y1: 9 },
        },
        {
            id: 'warren', name: 'The Warren', gimmick: 'Burrows are joined in pairs. Down one, up the other.',
            ground: ['#7a5a41', '#70523b'], stone: 'root', crate: 'mud', wall: '#402b20', root: 164.8, tempo: 118,
            holes: [[[5, 3], [11, 9]], [[11, 3], [5, 9]]],
        },
        {
            id: 'glasshouse', name: 'The Glasshouse', gimmick: 'Glass turns sparks round corners. Check both ways.',
            ground: ['#5b7f7d', '#537573'], stone: 'urn', crate: 'planter', wall: '#2b4a4c', root: 220, tempo: 108,
            prisms: [[5, 3, '/'], [11, 3, '\\'], [5, 9, '\\'], [11, 9, '/'], [8, 3, '/'], [8, 9, '/'], [3, 6, '\\'], [13, 6, '\\']],
        },
        {
            id: 'weathervane', name: 'Weathervane Hill', gimmick: 'Sparks reach two further downwind and one less upwind. The vane shows what is next.',
            ground: ['#6f7a4a', '#667144'], stone: 'stump', crate: 'hay', wall: '#3c4327', root: 185, tempo: 124,
            wind: true,
        },
    ];
})(globalThis.SH);
