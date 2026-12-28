// Wires everything. The only file that knows about all modules.
import { on, emit } from './bus.js';
import * as TE from './typing-engine.js';
import * as FC from './fight-core.js';
import * as W from './world.js';
import * as F from './fighters.js';
import * as GF from './game-feel.js';
import * as UI from './ui-shell.js';
import './curriculum.js';
import './feedback-coach.js';

// 1. world
W.initWorld();
const { scene, camera, cam } = W.world();

// 2. fighters
const hero = F.createFighter(scene, 0x2b4470, 0x00f0ff, 'aim');
hero.root.position.x = -3.6;
const foe = F.createFighter(scene, 0x4a2038, 0xff2e88, 'idle');
foe.root.position.x = 5; foe.root.rotation.y = Math.PI;

// 3. game-feel (needs scene + fighters)
GF.initFeel({ scene, camera, cam, hero, foe, muzzleWorldPos: () => F.muzzleWorldPos(hero) });

// 4. wire fight-core -> fighter visuals (foe position mirrors fight-core)
on('fight:spawn', ({ kind }) => {
    foe.reset(); foe.root.position.x = 5; foe.root.scale.setScalar(kind.size || 1); foe.play('run');
});
on('fight:hit', () => foe.play('hit'));

// 5. wire typing input from ui-shell to typing-engine
on('type:char', ({ char }) => {
    const g = FC.fight();
    if (g && g.state === 'play' && !g.dying) TE.typeChar(char);
});

// 6. equip starting weapon
const savedWeapon = (F.WEAPONS[TE.save.weapon] && TE.save.xp >= F.WEAPONS[TE.save.weapon].xp) ? TE.save.weapon : 0;
F.equip(hero, savedWeapon);

// 7. nade boom hook
on('nade:landed', () => FC.nadeBoom());

// 8. mount UI
UI.mountUI({
    startRound: (level, drill) => FC.startRound(level, drill),
    throwNade: () => FC.throwNade(),
    useMed: () => FC.useMed(),
    equip: (i) => { F.equip(hero, i); TE.save.weapon = i; TE.persist(); }
});

// 9. test:start hook for robot typist (dev)
on('test:start', ({ level, drill }) => FC.startRound(level, drill));

// 10. keep foe visual x synced to fight-core's foeX each frame
//     (simplest: let fight-core own foeX; mirror it into foe.root.position.x in the loop)
import { fight } from './fight-core.js';

// dev only: open with ?test to run the robot typist (results in the console)
if (location.search.includes('test')) import('./test-harness.js').then(t => t.runSuite()).then(r => console.log(JSON.stringify(r)));

// 11. main loop
let last = performance.now();
function loop(now) {
    requestAnimationFrame(loop);
    const dt = Math.min((now - last) / 1000, 0.05); last = now;
    const g = fight();
    if (g?.state !== 'pause') {
        FC.tick(dt);
        hero.mixer.update(dt); foe.mixer.update(dt);
        GF.tickFx(dt);
        W.tickWorld(dt);
    }
    if (g && g.state === 'play') {
        foe.root.position.x += (g.foeX - foe.root.position.x) * Math.min(1, dt * 8);
    }
    W.renderWorld();
}
requestAnimationFrame(loop);