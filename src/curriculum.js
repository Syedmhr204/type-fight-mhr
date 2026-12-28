// Owns: word lists, finger map, level graph, next-text selection.
import { on, emit } from './bus.js';
import { beginWord, weakness } from './typing-engine.js';

export const LEVELS = [
    { name: 'Home Row', speed: .34, foes: 3, words: 'as ad all ask sad dad lad fall flask salad glass half hall gash dash flag shall alfalfa'.split(' ') },
    { name: 'Top Row', speed: .40, foes: 3, words: 'the quiet write tower route pretty water youth people require equip poetry report outer quite'.split(' ') },
    { name: 'Full Alphabet', speed: .46, foes: 4, words: 'rhythm keyboard jumping vortex zephyr bicycle mixture explain canvas number quickly frozen combat monster'.split(' ') },
    { name: 'Short Sentences', speed: .34, foes: 3, words: ['speed comes from rhythm', 'keep your eyes on the screen', 'light keys make quick hands', 'practice with care every day', 'accuracy first and speed later'] },
    { name: 'Punctuation', speed: .28, foes: 4, words: ['The mechanical keyboard clicks.', 'Speed comes from rhythm, not force.', 'Stay calm; type each letter.', 'Why rush? Precision wins fights.', 'Rest your fingers on the home row.'] }
];

export const ROWS = ['qwertyuiop', 'asdfghjkl;', 'zxcvbnm,.?'];
export const FINGERS = {
    'left little': 'qaz', 'left ring': 'wsx', 'left middle': 'edc', 'left index': 'rfvtgb',
    'right index': 'yhnujm', 'right middle': 'ik,', 'right ring': 'ol.', 'right little': 'p;?/\''
};

export const levelSpec = (i) => LEVELS[i];

let drill = null;
let level = 0;
let lastText = '';

export const setDrill = (keys) => { drill = keys || null; };
export const getDrill = () => drill;
export const getLevel = () => level;

export function pickText() {
    if (drill) {
        return Array.from({ length: 4 }, () => {
            const k = drill[Math.random() * drill.length | 0];
            const c = 'asdfjkl'.split('')[Math.random() * 7 | 0];
            return k + c + k;
        }).join(' ');
    }
    const list = LEVELS[level].words;
    const w = list.map(t => t === lastText ? 0 : 1 + 12 * [...t].reduce((s, c) => s + weakness(c), 0) / t.length);
    let r = Math.random() * w.reduce((a, b) => a + b, 0);
    return list.find((_, i) => (r -= w[i]) < 0) || list[0];
}

on('fight:start', ({ level: lv, drill: dr }) => {
    level = lv; drill = dr || null; lastText = '';
});
on('word:request', () => {
    const text = pickText();
    lastText = text;
    beginWord(text);
});