// Owns: keystrokes, WPM/acc/errors, save.keys, current word session.
// No DOM, no damage, no audio.
import { emit } from './bus.js';

const SAVE_KEY = 'typefight3d';
export const save = { weapon: 0, xp: 0, unlocked: 1, keys: {}, best: {}, badges: [] };
try { Object.assign(save, JSON.parse(localStorage.getItem(SAVE_KEY)) || {}); } catch { }
export const persist = () => { try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch { } };

export const weakness = (c) => {
    const k = save.keys[c];
    return k ? k[1] / (k[0] + k[1] + 4) : 0;
};
export const weakKeys = (n = 6) =>
    Object.keys(save.keys)
        .filter(c => c !== ' ' && save.keys[c][1])
        .sort((a, b) => weakness(b) - weakness(a))
        .slice(0, n);

export const wordLen = (text) => [...text].length;

let S = null;   // current word session
let M = null;   // current round metrics

export function beginSession() { M = { hits: 0, keys: 0, secs: 0 }; }
// round time only advances while fight-core ticks, so pauses don't lower WPM
export function advance(dt) { if (M) M.secs += dt; }
export function endSession() { M = null; }

export function metrics() {
    if (!M) return { wpm: 0, acc: 1, errors: 0 };
    const secs = M.secs;
    const acc = M.keys ? M.hits / M.keys : 1;
    const wpm = secs > 1 ? Math.round(M.hits / 5 / (secs / 60)) : 0;
    return { wpm, acc, errors: M.keys - M.hits };
}

export function beginWord(text) {
    S = { text, pos: 0, keys: 0, errors: 0, badNow: false, startedAt: performance.now() };
    emit('word:begin', { text });
}

export function typeChar(ch) {
    if (!S) return;
    const want = S.text[S.pos];
    const k = want.toLowerCase();
    const rec = save.keys[k] || (save.keys[k] = [0, 0]);
    S.keys++;
    if (M) M.keys++;

    if (ch === want) {
        rec[0]++; S.pos++; S.badNow = false;
        if (M) M.hits++;
        emit('key:correct', { char: ch, want, pos: S.pos - 1, wordLen: S.text.length });
        if (S.pos === S.text.length) {
            const ms = performance.now() - S.startedAt;
            const out = { text: S.text, keys: S.keys, errors: S.errors, ms };
            S = null;
            emit('word:strike', out);
        }
        return;
    }
    const firstForThisChar = !S.badNow;
    if (firstForThisChar) rec[1]++;
    S.errors++; S.badNow = true;
    emit('key:error', { char: ch, want, pos: S.pos, firstForThisChar });
}

