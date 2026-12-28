// Owns: HP, damage, KO, opponent pace, win/loss, items, combo, XP.
import { emit, on } from './bus.js';
import { save, persist, metrics, wordLen, beginSession, advance } from './typing-engine.js';
import { levelSpec } from './curriculum.js';

const START_X = 5, CONTACT_X = -2.4;
const WEAPON_MULT = [1, 1.1, 1.2];
const KINDS = [
    { name: 'GRUNT', hp: 80, speed: 1 },
    { name: 'RUNNER', hp: 55, speed: 1.45 },
    { name: 'TANK', hp: 130, speed: .7 }
];

let G = null;
let errCount = 0;
export const fight = () => G;

export function startRound(level, drill) {
    G = {
        level, drill, foeNo: 0, foes: levelSpec(level).foes,
        hp: 100, foeHp: 0, foeMax: 0, foeX: START_X, kind: null, boss: false,
        combo: 0, bestCombo: 0, streak: 0, xp: 0, nades: 1, meds: 1, dying: 0, state: 'play'
    };
    errCount = 0;
    beginSession();
    emit('state:change', { from: 'menu', to: 'play' });
    emit('fight:start', { level, drill });
    spawnNext();
}

function spawnNext() {
    const boss = G.foeNo === G.foes - 1;
    const kind = boss ? { name: 'BOSS', hp: 240, speed: .75 } : KINDS[G.foeNo % KINDS.length];
    G.kind = kind; G.boss = boss; G.foeMax = G.foeHp = kind.hp; G.foeX = START_X;
    emit('fight:spawn', { kind, foeNo: G.foeNo, foes: G.foes, boss });
    emit('word:request', {});
}

on('word:strike', ({ text, keys, errors, ms }) => {
    if (!G || G.state !== 'play' || G.dying) return;
    const len = wordLen(text);
    const acc = len / Math.max(keys, 1);
    const wpm = len / 5 / (Math.max(ms, 300) / 60000);
    const perfect = errors === 0;
    G.combo = perfect ? G.combo + 1 : 0;
    G.bestCombo = Math.max(G.bestCombo, G.combo);
    G.streak = perfect ? G.streak + 1 : 0;
    const power = Math.pow(acc, 4) * Math.min(1.3, .7 + wpm / 100)
        * (1 + Math.min(G.combo, 10) * .05) * WEAPON_MULT[save.weapon];
    const dmg = Math.round((18 + len * 2.2) * power);
    G.foeX = Math.min(START_X, G.foeX + .9 * power);   // knockback
    applyHit(dmg, perfect);
    if (G.streak && G.streak % 4 === 0) { G.nades++; emit('fight:item', { item: 'nade', count: G.nades, earned: true }); }
    if (G.streak && G.streak % 7 === 0) { G.meds++; emit('fight:item', { item: 'med', count: G.meds, earned: true }); }
    if (!G.dying) emit('word:request', {});
});

function applyHit(dmg, perfect, source = 'word') {
    G.foeHp -= dmg;
    const gain = Math.round(dmg / 2);
    save.xp += gain; G.xp += gain;
    emit('fight:hit', { dmg, perfect, source, foeHp: G.foeHp, foeMax: G.foeMax });
    if (G.foeHp <= 0) { G.dying = 1.2; emit('fight:ko', { foeNo: G.foeNo }); }
}

on('key:error', ({ firstForThisChar }) => {
    if (!G || G.state !== 'play' || G.dying) return;
    G.combo = 0; G.streak = 0;
    G.foeX -= .25;
    if (firstForThisChar && (++errCount % 3 === 0)) enemyStrike(8, 'error');
});

// ui-shell announces pause / resume / quit; the fight has to obey
on('state:change', ({ to }) => {
    if (!G) return;
    if (to === 'pause' && G.state === 'play') G.state = 'pause';
    else if (to === 'play' && G.state === 'pause') G.state = 'play';
    else if (to === 'menu') G = null;
});

export function tick(dt) {
    if (!G || G.state !== 'play') return;
    if (!G.dying) advance(dt);
    if (G.dying > 0) {
        if ((G.dying -= dt) <= 0) {
            G.dying = 0;
            if (++G.foeNo >= G.foes) return endRound(true);
            spawnNext();
        }
        return;
    }
    const spec = levelSpec(G.level);
    G.foeX -= spec.speed * G.kind.speed * dt;
    if (G.foeX <= CONTACT_X) { G.foeX = CONTACT_X + 2.5; enemyStrike(20, 'contact'); }
}

function enemyStrike(dmg, source) {
    if (!G || G.state !== 'play') return;
    const real = G.boss ? dmg * 1.4 : dmg;
    G.hp -= real; G.combo = 0; G.streak = 0;
    emit('fight:enemyStrike', { dmg: real, source });
    if (G.hp <= 0) endRound(false);
}

function endRound(won) {
    G.state = 'over';
    const m = metrics();
    const rating = Math.round(m.wpm * Math.pow(m.acc, 4));
    const payload = {
        won, wpm: m.wpm, acc: m.acc, combo: G.combo, bestCombo: G.bestCombo,
        xp: G.xp, level: G.level, drill: G.drill, rating
    };
    emit('round:end', payload);
    emit('state:change', { from: 'play', to: 'over' });
    persist();
}

export function throwNade() {
    if (!G || G.state !== 'play' || G.dying || !G.nades) return false;
    G.nades--; emit('fight:item', { item: 'nade', count: G.nades });
    emit('nade:thrown', {}); return true;
}
export function useMed() {
    if (!G || G.state !== 'play' || !G.meds || G.hp >= 100) return false;
    G.meds--; G.hp = Math.min(100, G.hp + 35);
    emit('fight:item', { item: 'med', count: G.meds }); return true;
}
export function nadeBoom() {
    if (!G || G.state !== 'play' || G.dying) return;
    applyHit(70, true, 'nade');
}