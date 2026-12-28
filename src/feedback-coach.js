// Owns: post-round coaching, badge awards, unlock write.
import { emit, on } from './bus.js';
import { save, persist, weakKeys } from './typing-engine.js';

export function reportFor(r) {
    const badges = [];
    const award = (ok, name) => { if (ok && !save.badges.includes(name)) { save.badges.push(name); badges.push(name); } };
    award(r.won, 'First Victory');
    award(r.acc >= .98 && r.won, 'Sharpshooter');
    award(r.bestCombo >= 10, 'Combo x10');
    award(r.wpm >= 50 && r.acc >= .95, 'Swift and Sure');

    let note = r.won ? '' : 'The enemy got through. Slow down and hit each key cleanly.';
    let unlockedNext = false;
    if (r.won && !r.drill) {
        save.best[r.level] = Math.max(save.best[r.level] || 0, r.rating);
        if (r.level + 1 < 5) {
            if (r.acc >= .85) { save.unlocked = Math.max(save.unlocked, r.level + 2); note = 'Next level unlocked.'; unlockedNext = true; }
            else note = 'Reach 85% accuracy to unlock the next level.';
        }
    }
    return {
        headline: r.won ? 'VICTORY' : 'DEFEATED',
        lines: [`${r.wpm} WPM · ${Math.floor(r.acc * 100)}% accuracy · rating ${r.rating} · best combo x${r.bestCombo} · +${r.xp} XP`],
        note, badges, unlockedNext
    };
}

export function applyRound(r) {
    const rep = reportFor(r);
    persist();
    emit('save:changed', { save });
    emit('round:report', rep);
    return rep;
}

on('round:end', applyRound);