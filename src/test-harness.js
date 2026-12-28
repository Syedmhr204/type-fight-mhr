// Dev-only: drives the game via bus with a robot typist.
import { emit, on } from './bus.js';
import { metrics } from './typing-engine.js';

const sleep = ms => new Promise(r => setTimeout(r, ms));

export async function robotRun({ wpm, acc, level, drill, maxSeconds = 90 }) {
    let done = null;
    const off = on('round:end', r => { if (!done) done = r; });
    const cps = wpm * 5 / 60;
    const t0 = performance.now();
    let text = null;
    const offWord = on('word:begin', ({ text: t }) => { text = t; });
    emit('test:start', { level, drill });   // after subscribing, or the first word is missed
    while (!done && performance.now() - t0 < maxSeconds * 1000) {
        if (!text) { await sleep(20); continue; }
        const current = text;
        text = null;   // clear first: the next word arrives during the last keystroke
        for (const ch of current) {
            // a wrong key doesn't advance the cursor, so mistype, then type it correctly
            while (!done && Math.random() > acc) {
                await sleep(1000 / cps);
                emit('type:char', { char: ch === 'x' ? 'z' : 'x' });
            }
            if (done) break;
            await sleep(1000 / cps);
            emit('type:char', { char: ch });
        }
    }
    off(); offWord();
    return done || { won: false, wpm: 0, acc: 0 };
}

export async function runSuite(log = console.log) {
    const r1 = await robotRun({ wpm: 50, acc: 0.97, level: 0, drill: null });
    log('50wpm/97% →', r1.won ? 'WIN' : 'LOSS', r1.wpm, Math.round(r1.acc * 100) + '%');
    const r2 = await robotRun({ wpm: 80, acc: 0.70, level: 0, drill: null });
    log('80wpm/70% →', r2.won ? 'WIN' : 'LOSS', r2.wpm, Math.round(r2.acc * 100) + '%');
    const r3 = await robotRun({ wpm: 30, acc: 0.95, level: 0, drill: null });
    log('30wpm/95% →', r3.won ? 'WIN' : 'LOSS', r3.wpm, Math.round(r3.acc * 100) + '%');
    return {
        fastAccurateWins: r1.won === true,
        fastSloppyLoses: r2.won === false,
        slowAccurateWins: r3.won === true
    };
}