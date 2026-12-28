// Owns: all DOM. Subscribes to bus; never computes WPM/acc/damage itself.
import { on, emit } from './bus.js';
import { save, metrics, weakKeys, weakness } from './typing-engine.js';
import { LEVELS, ROWS, FINGERS, setDrill } from './curriculum.js';
import { fight } from './fight-core.js';
import { WEAPONS } from './fighters.js';

const $ = id => document.getElementById(id);
let game = null;

export function mountUI(ctx) {
    game = ctx; // { startRound, throwNade, useMed, equip }

    ROWS.concat(' ').forEach(r => {
        const row = document.createElement('div'); row.className = 'row';
        [...r].forEach(c => {
            const k = document.createElement('div');
            k.className = c === ' ' ? 'key space' : 'key';
            k.dataset.k = c; k.textContent = c.trim(); row.appendChild(k);
        });
        $('kb').appendChild(row);
    });

    $('panel').addEventListener('click', e => {
        const b = e.target.closest('button'); if (!b) return;
        if (b.dataset.gun !== undefined) { game.equip(+b.dataset.gun); menu(); }
        else if (b.dataset.level !== undefined) { setDrill(null); game.startRound(+b.dataset.level, null); }
        else if ('drill' in b.dataset) { const k = weakKeys(); setDrill(k); game.startRound(0, k); }
        else if ('resume' in b.dataset) { emit('state:change', { from: 'pause', to: 'play' }); $('menu').style.display = 'none'; $('type').focus(); }
        else if ('quit' in b.dataset) { emit('state:change', { from: 'pause', to: 'menu' }); }
    });

    $('type').addEventListener('input', e => {
        const text = e.target.value.replace(/[‘’]/g, "'"); e.target.value = '';
        for (const c of text) {
            if (c === '1') game.throwNade();
            else if (c === '2') game.useMed();
            else emit('type:char', { char: c });
        }
    });
    addEventListener('keydown', e => {
        if (e.key === 'Escape' && fight()?.state === 'play') emit('state:change', { from: 'play', to: 'pause' });
        if (fight()?.state === 'play') $('type').focus();
    });
    $('bNade').onclick = () => game.throwNade();
    $('bMed').onclick = () => game.useMed();
    addEventListener('pointerdown', e => {
        if (e.target.closest('#items')) return;
        if (fight()?.state === 'play') { e.preventDefault(); $('type').focus(); }
    });
    document.addEventListener('visibilitychange', () => {
        if (document.hidden && fight()?.state === 'play') emit('state:change', { from: 'play', to: 'pause' });
    });

    on('state:change', ({ to }) => {
        if (to === 'pause') pauseMenu();
        if (to === 'menu') { menu(); $('prompt').textContent = 'Choose a level'; $('finger').textContent = ''; }
        if (to === 'play') $('menu').style.display = 'none';
    });

    on('word:begin', ({ text }) => { renderPrompt(text, 0, false); });
    on('key:correct', ({ pos }) => { renderPrompt(currentText, pos + 1, false); hud(); });
    on('key:error', ({ pos }) => { renderPrompt(currentText, pos, true); hud(); });

    let currentText = '';
    on('word:begin', ({ text }) => { currentText = text; });

    function renderPrompt(text, pos, bad) {
        const p = $('prompt'); p.innerHTML = '';
        [...text].forEach((c, i) => {
            const s = document.createElement('span'); s.textContent = c;
            if (i < pos) s.className = 'ok';
            else if (i === pos) s.className = bad ? 'bad' : 'cur';
            p.appendChild(s);
        });
        const ch = text[pos] || '', low = ch.toLowerCase();
        const finger = ch === ' ' ? 'thumb' : Object.keys(FINGERS).find(k => FINGERS[k].includes(low));
        const shift = ch !== low || ch === '?';
        $('finger').textContent = finger
            ? `${ch === ' ' ? 'space' : ch}: ${finger}${shift ? ' + Shift' : ''}` : '';
        document.querySelectorAll('.key').forEach(k => {
            k.classList.toggle('next', k.dataset.k === (ch === '?' ? '?' : low));
            k.style.background = `rgba(255,46,99,${Math.min(.85, weakness(k.dataset.k) * 3)})`;
        });
    }

    on('fight:spawn', ({ kind, foeNo, foes }) => {
        $('foeName').textContent = `${kind.name} ${foeNo + 1}/${foes}`;
        $('hpFoe').style.width = '100%';
        hud(); items();
        if (foeNo === foes - 1) flash('BOSS FIGHT');
    });
    on('fight:hit', ({ foeHp, foeMax, dmg, perfect, source }) => {
        flash(source === 'nade' ? `BOOM ${dmg}` : perfect ? `PERFECT ${dmg}` : `${dmg} DMG`);
        $('hpFoe').style.width = Math.max(0, foeHp / foeMax * 100) + '%';
        hud();
    });
    on('fight:item', ({ item, earned }) => {
        items(); hud();
        if (earned) flash(item === 'nade' ? '+1 GRENADE' : '+1 MEDKIT');
    });
    on('fight:enemyStrike', hud);
    on('round:report', rep => {
        hud();
        $('prompt').textContent = rep.headline;
        $('finger').textContent = '';
        setTimeout(() => menu(`<h2>${rep.headline}</h2>
      <p>${rep.lines.join('</p><p>')}</p>
      <p>${rep.note}${rep.badges.length ? ' New badge: ' + rep.badges.join(', ') : ''}</p>`), 900);
    });
    on('save:changed', () => hud());

    function flash(text) {
        const el = $('msg'); el.textContent = text;
        window.gsap.killTweensOf(el);
        window.gsap.fromTo(el, { opacity: 1, scale: 1.3 }, { opacity: 0, scale: 1, duration: 1.1, ease: 'power1.in' });
    }
    function hud() {
        const m = metrics(); const f = fight();
        $('sWpm').textContent = m.wpm;
        $('sAcc').textContent = Math.floor(m.acc * 100) + '%';
        $('sErr').textContent = m.errors;
        $('sCombo').textContent = 'x' + (f ? f.combo : 0);
        $('sXp').textContent = save.xp;
        $('hpMe').style.width = Math.max(0, f ? f.hp : 100) + '%';
    }
    function items() {
        const f = fight();
        $('bNade').textContent = '1 · Grenade x' + (f ? f.nades : 0);
        $('bMed').textContent = '2 · Medkit x' + (f ? f.meds : 0);
    }
    function pauseMenu() {
        $('menu').style.display = 'flex';
        $('panel').innerHTML = `<h2>PAUSED</h2><button data-resume>Resume</button><button data-quit>Quit</button>`;
    }
    function menu(header) {
        $('menu').style.display = 'flex';
        const weak = weakKeys();
        $('panel').innerHTML =
            (header || `<h1>TYPE<span>FIGHT</span></h1><p>Type the words to attack. Accuracy hits harder than speed.</p>`) +
            LEVELS.map((l, i) => `<button data-level="${i}" ${i < save.unlocked ? '' : 'disabled'}>${i + 1}. ${l.name}${save.best[i] ? ' ★' + save.best[i] : ''}</button>`).join('') +
            (weak.length ? `<p>Weak keys: ${weak.join(' ').toUpperCase()}</p><button data-drill>Drill weak keys</button>` : '') +
            `<p>Weapon: ${WEAPONS.map((w, i) => `<button data-gun="${i}" ${save.xp >= w.xp ? '' : 'disabled'}>${i === save.weapon ? '✔ ' : ''}${w.name}${save.xp >= w.xp ? '' : ' · ' + w.xp + ' XP'}</button>`).join('')}</p>` +
            `<p>XP ${save.xp} · Badges: ${save.badges.join(', ') || 'none yet'}</p>
       <p>Every correct letter fires. Press 1 for a grenade, 2 for a medkit, Esc to pause.</p>`;
    }
    menu();
}