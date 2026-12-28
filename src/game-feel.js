// Owns: hit VFX, screen shake, muzzle flash, tracers, generated audio, nade arc.
// No HP, no damage, no DOM.
import { on, emit } from './bus.js';
const THREE = window.THREE;

const fx = [];
let scene, camera, cam, hero, foe;
let gunMuzzlePos = () => new THREE.Vector3(-3, 2, 0);

const sparkGeo = new THREE.BoxGeometry(.07, .07, .07);
const shellGeo = new THREE.BoxGeometry(.05, .1, .05);
const tracerGeo = new THREE.BoxGeometry(.55, .035, .035);
const tracerMat = new THREE.MeshBasicMaterial({ color: 0xffd34d });
const flashGeo = new THREE.SphereGeometry(.14, 8, 6);
const flashMat = new THREE.MeshBasicMaterial({ color: 0xfff2a8 });
const brass = new THREE.MeshStandardMaterial({ color: 0xd9a441, roughness: .3, metalness: .9 });
let flashLight;

export function initFeel(ctx) {
    scene = ctx.scene; camera = ctx.camera; cam = ctx.cam;
    hero = ctx.hero; foe = ctx.foe;
    gunMuzzlePos = ctx.muzzleWorldPos || gunMuzzlePos;
    flashLight = new THREE.PointLight(0xffc04d, 0, 7);
    scene.add(flashLight);
}

function addFx(m, t, v, g = 0) {
    scene.add(m); fx.push({ m, t, v: v || new THREE.Vector3(), g });
}
function burst(x, y, color, n = 18, power = 1) {
    const m = new THREE.MeshBasicMaterial({ color });
    for (let i = 0; i < n; i++) {
        const s = new THREE.Mesh(sparkGeo, m); s.position.set(x, y, 0);
        addFx(s, .6, new THREE.Vector3((Math.random() * 6 - 3) * power, Math.random() * 5 * power, (Math.random() * 4 - 2) * power), 9);
    }
}
function flare(pos, strength) {
    flashLight.position.copy(pos);
    window.gsap.fromTo(flashLight, { intensity: strength }, { intensity: 0, duration: .15, overwrite: true });
}
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
function shake(power) { if (!calm) window.gsap.fromTo(cam, { shake: power }, { shake: 0, duration: .35, overwrite: 'auto' }); }
function punch() { if (!calm) window.gsap.fromTo(cam, { z: 10.8 }, { z: 12, duration: .5, ease: 'power2.out' }); }

function tone(f0, f1, dur, noise, vol) {
    const rate = 22050, n = Math.floor(rate * dur), buf = new ArrayBuffer(44 + n * 2), v = new DataView(buf);
    const str = (o, s) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
    str(0, 'RIFF'); v.setUint32(4, 36 + n * 2, true); str(8, 'WAVEfmt '); v.setUint32(16, 16, true);
    v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, rate, true);
    v.setUint32(28, rate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true);
    str(36, 'data'); v.setUint32(40, n * 2, true);
    let ph = 0;
    for (let i = 0; i < n; i++) {
        const t = i / n; ph += (f0 + (f1 - f0) * t) / rate;
        const s = (Math.sin(ph * 6.283) * (1 - noise) + (Math.random() * 2 - 1) * noise) * Math.pow(1 - t, 2) * vol;
        v.setInt16(44 + i * 2, s * 32767, true);
    }
    let bin = ''; new Uint8Array(buf).forEach(b => bin += String.fromCharCode(b));
    return new window.Howl({ src: ['data:audio/wav;base64,' + btoa(bin)], format: ['wav'] });
}
const sfx = {
    key: tone(900, 700, .04, .3, .25), bad: tone(160, 90, .15, .4, .5), shot: tone(700, 120, .22, .3, .5),
    hurt: tone(130, 40, .3, .6, .7), boom: tone(90, 30, .8, .8, .9), win: tone(400, 900, .5, 0, .5)
};

let nadeTween = null, nadeMesh = null;
function clearNade() { nadeTween?.kill(); if (nadeMesh) scene.remove(nadeMesh); nadeTween = nadeMesh = null; }
import { save } from './typing-engine.js';
import { WEAPONS } from './fighters.js';
on('key:error', () => sfx.bad.play());

// every correct letter fires
on('key:correct', () => {
    sfx.key.play(); hero.play('shoot');
    const from = gunMuzzlePos();
    const to = new THREE.Vector3(foe.root.position.x, 1.5 + Math.random() * .5, 0);
    const dir = to.clone().sub(from), dist = dir.length(); dir.normalize();
    const t = new THREE.Mesh(tracerGeo, tracerMat);
    t.position.copy(from); t.rotation.z = Math.atan2(dir.y, dir.x);
    addFx(t, dist / 40, dir.multiplyScalar(40));
    const f = new THREE.Mesh(flashGeo, flashMat);
    f.position.copy(from); f.scale.set(2, 1, 1); addFx(f, .05);
    const c = new THREE.Mesh(shellGeo, brass);
    c.position.copy(from); c.position.x -= .4;
    addFx(c, .7, new THREE.Vector3(-1 - Math.random(), 2.5, Math.random() * 2), 9);
    flare(from, 2.5);
    burst(to.x - .3, to.y, 0xff8ab8, 3, .5);
    sfx.shot.rate(WEAPONS[save.weapon].pitch); sfx.shot.play();
});

on('fight:hit', ({ source }) => {
    const x = foe.root.position.x;
    if (source === 'nade') {
        burst(x, .6, 0xffb800, 60, 1.6); burst(x, 1, 0xff5a1f, 30, 1.2);
        flare(new THREE.Vector3(x, 1.2, 1), 8); shake(.8); sfx.boom.play();
    } else { punch(); shake(.12); burst(x - .3, 1.8, 0x00f0ff); }
});
on('round:end', ({ won }) => { clearNade(); if (!won) hero.play('die'); });
on('state:change', ({ to }) => {
    if (to === 'pause') nadeTween?.pause();
    if (to === 'play') nadeTween?.resume();
    if (to === 'menu') { clearNade(); hero?.reset(); foe?.reset(); }
});
on('fight:start', () => { clearNade(); hero.reset(); });
on('fight:enemyStrike', ({ dmg }) => {
    hero.play('hit'); foe.play('swing');
    sfx.hurt.play(); shake(.35);
    burst(hero.root.position.x + .4, 1.8, 0xff2e63);
});
on('fight:ko', () => { foe.play('die'); sfx.win.play(); });

on('nade:thrown', () => {
    hero.play('toss');
    const m = new THREE.Mesh(new THREE.SphereGeometry(.14, 12, 8),
        new THREE.MeshStandardMaterial({ color: 0x111319, roughness: .6, metalness: .5 }));
    const a = hero.root.position.x + .4, b = foe.root.position.x;
    const p = { k: 0 }; scene.add(m); nadeMesh = m;
    nadeTween = window.gsap.to(p, {
        k: 1, duration: .8, ease: 'none',
        onUpdate() { m.position.set(a + (b - a) * p.k, 2 - p.k * 1.7 + Math.sin(p.k * Math.PI) * 2.2, 0); },
        onComplete() { clearNade(); emit('nade:landed', {}); }
    });
});

export function tickFx(dt) {
    for (let i = fx.length - 1; i >= 0; i--) {
        const s = fx[i]; s.t -= dt; s.v.y -= s.g * dt;
        s.m.position.addScaledVector(s.v, dt);
        if (s.g) s.m.rotation.x += dt * 12;
        if (s.t <= 0) { scene.remove(s.m); fx.splice(i, 1); }
    }
}