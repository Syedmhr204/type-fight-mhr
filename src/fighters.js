// Owns: rig, animation clips, weapons, equip. No game rules, no DOM.
import { emit, on } from './bus.js';
const THREE = window.THREE;

export const WEAPONS = [
    { name: 'Pistol', xp: 0, mult: 1, len: .34, pitch: 1 },
    { name: 'SMG', xp: 300, mult: 1.1, len: .55, pitch: 1.35 },
    { name: 'Assault Rifle', xp: 1000, mult: 1.2, len: .9, pitch: .75 }
];

const JOINTS = ['body', 'armR', 'foreR', 'armL', 'foreL', 'legR', 'shinR', 'legL', 'shinL'];
const clip = (name, dur, poses) => new THREE.AnimationClip(name, dur, JOINTS.map(j => {
    const v = poses[j] || [0, 0];
    return new THREE.NumberKeyframeTrack(j + '.rotation[z]', v.map((_, i) => dur * i / (v.length - 1)), v);
}));
const AIM = { armR: [.9, .93, .9], foreR: [.67, .66, .67], armL: [.65, .68, .65], foreL: [1.05, 1.02, 1.05], legR: [.18, .18], shinR: [-.15, -.15], legL: [-.2, -.2], shinL: [-.12, -.12] };
const REACH = { armR: [.4, .5, .4], foreR: [.9, .9], armL: [.2, .1, .2], foreL: [.6, .6] };
const RUN = { legR: [.7, 0, -.6, 0, .7], shinR: [-.2, -.3, -.4, -1.3, -.2], legL: [-.6, 0, .7, 0, -.6], shinL: [-.4, -1.3, -.2, -.3, -.4] };

const CLIPS = {
    aim: clip('aim', 1.8, { ...AIM, body: [0, -.04, 0] }),
    idle: clip('idle', 1.6, { ...REACH, body: [0, -.04, 0] }),
    run: clip('run', .75, {
        ...RUN, body: [-.18, -.22, -.18],
        armR: [-.6, .2, .9, .2, -.6], foreR: [.9, .9],
        armL: [.9, .2, -.6, .2, .9], foreL: [.9, .9]
    }),
    shoot: clip('shoot', .14, { ...AIM, body: [0, .08, 0], armR: [.9, 1.18, .9], foreR: [.67, .82, .67] }),
    toss: clip('toss', .55, { ...AIM, body: [0, .25, -.3, 0], armL: [.65, -2.2, 2.3, .65], foreL: [1.05, .5, .1, 1.05] }),
    swing: clip('swing', .45, { body: [0, .25, -.4, 0], armR: [.4, 2.8, .5, .4], foreR: [.9, .7, .1, .9], legR: [0, 0, .6, 0] }),
    hit: clip('hit', .3, { body: [0, .4, 0], armR: [.8, 1.3, .8], foreR: [.7, .9, .7], armL: [.4, -.5, .4] }),
    die: clip('die', .8, {
        body: [0, .6, 1.55], armR: [.4, 2, 2.6], armL: [.2, 2.2, 2.8],
        legR: [0, .5, 1.45], shinR: [0, -1, 0], legL: [0, .2, 1.2], shinL: [0, -.6, 0]
    })
};

const mat = (c, rough = .5, metal = .35) => new THREE.MeshStandardMaterial({ color: c, roughness: rough, metalness: metal });
const Box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
const Cyl = (a, b, h) => new THREE.CylinderGeometry(a, b, h, 12);
const Cap = (r, l) => new THREE.CapsuleGeometry(r, l, 4, 12);
const mesh = (parent, geo, m, x = 0, y = 0, z = 0) => {
    const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = true; parent.add(o); return o;
};

const gunMetal = mat(0xaab4c8, .35, .6), gunDark = mat(0x111319, .6, .5);

function makeGun(i) {
    const g = new THREE.Group(), L = WEAPONS[i].len;
    mesh(g, Box(.13, L, .1), gunMetal, 0, -L / 2, 0);
    mesh(g, Cyl(.035, .035, .18), gunDark, 0, -L - .08, 0);
    mesh(g, Box(.2, .1, .08), gunDark, -.14, -.04, 0);
    if (i > 0) mesh(g, Box(.26, .1, .07), gunDark, -.18, -L * .55, 0);
    if (i > 1) {
        mesh(g, Box(.16, .34, .09), gunDark, 0, .15, 0);
        mesh(g, Cyl(.045, .045, .3), gunDark, .13, -L * .45, 0);
    }
    const muzzle = new THREE.Object3D(); muzzle.position.y = -L - .2;
    g.add(muzzle); g.userData.muzzle = muzzle;
    g.scale.setScalar(1.45); g.position.z = .08;
    return g;
}

export function createFighter(scene, color, accent, base) {
    const root = new THREE.Group(), suit = mat(color, .7, .15), armor = mat(color, .35, .7), boot = mat(0x14151c, .6, .3);
    armor.color.multiplyScalar(1.5);
    const trim = mat(accent); trim.emissive.set(accent); trim.emissiveIntensity = .8;
    const joint = (p, name, x, y, z) => { const g = new THREE.Group(); g.name = name; g.position.set(x, y, z); p.add(g); return g; };

    const body = joint(root, 'body', 0, 1.05, 0);
    mesh(body, Cap(.27, .38), suit, 0, .42, 0).scale.set(.85, 1, 1.2);
    mesh(body, Box(.42, .44, .62), armor, .03, .56, 0);
    [-.18, 0, .18].forEach(z => mesh(body, Box(.1, .15, .13), boot, .28, .4, z));
    mesh(body, Box(.44, .1, .62), boot, 0, .16, 0);
    mesh(body, Box(.22, .5, .42), boot, -.3, .55, 0);
    mesh(body, Box(.02, .04, .3), trim, .25, .72, 0);
    mesh(body, Cyl(.1, .11, .14), suit, 0, .93, 0);
    mesh(body, new THREE.SphereGeometry(.22, 16, 12), suit, 0, 1.13, 0);
    mesh(body, new THREE.SphereGeometry(.26, 16, 8, 0, 6.29, 0, 1.75), armor, -.01, 1.17, 0);
    mesh(body, Box(.08, .08, .3), trim, .2, 1.13, 0);

    const hands = {};
    [['R', .44], ['L', -.44]].forEach(([n, z]) => {
        const a = joint(body, 'arm' + n, 0, .74, z);
        mesh(a, new THREE.SphereGeometry(.16, 12, 8), armor);
        mesh(a, Cap(.1, .28), suit, 0, -.23, 0);
        const f = joint(a, 'fore' + n, 0, -.46, 0);
        mesh(f, Cap(.095, .24), armor, 0, -.19, 0);
        mesh(f, new THREE.SphereGeometry(.1, 10, 8), boot, 0, -.4, 0);
        hands[n] = joint(f, 'hand' + n, 0, -.42, 0);
    });
    [['R', .19], ['L', -.19]].forEach(([n, z]) => {
        const l = joint(root, 'leg' + n, 0, 1.05, z);
        mesh(l, Cap(.13, .28), suit, 0, -.25, 0);
        const s = joint(l, 'shin' + n, 0, -.52, 0);
        mesh(s, Cap(.11, .28), suit, 0, -.23, 0);
        mesh(s, Box(.14, .18, .2), armor, .09, -.03, 0);
        mesh(s, Box(.42, .17, .24), boot, .07, -.45, 0);
    });
    scene.add(root);

    const mixer = new THREE.AnimationMixer(root), actions = {};
    for (const k in CLIPS) actions[k] = mixer.clipAction(CLIPS[k]);

    const f = {
        root, mixer, hands, base, now: null,
        play(name) {
            const a = actions[name], loop = name === 'idle' || name === 'run' || name === 'aim';
            if (loop) f.base = name;
            a.reset(); a.setLoop(loop ? THREE.LoopRepeat : THREE.LoopOnce, loop ? Infinity : 1);
            a.clampWhenFinished = !loop;
            if (f.now && f.now !== a) f.now.fadeOut(.05);
            a.fadeIn(.05).play(); f.now = a;
        },
        reset() { mixer.stopAllAction(); f.now = null; f.play(base); }
    };

    mixer.addEventListener('finished', e => {
        if (e.action !== actions.die && e.action === f.now) f.play(f.base);
    });
    f.play(base);
    return f;
}

let gun = null;
export function equip(hero, i) {
    if (gun) hero.hands.R.remove(gun);
    gun = makeGun(i); hero.hands.R.add(gun);
}
export function muzzleWorldPos(hero) {
    hero.root.updateMatrixWorld(true);
    return gun.userData.muzzle.getWorldPosition(new THREE.Vector3());
}