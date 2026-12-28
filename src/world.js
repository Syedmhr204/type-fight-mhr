// Owns: renderer, scene, camera, lights, floor, skyline, props, rain.
import { emit } from './bus.js';
const THREE = window.THREE;

let renderer, scene, camera, cam, floorMat, rainGeo, drops;
const RAIN = 700;

export function initWorld() {
    renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75));
    renderer.shadowMap.enabled = true;
    document.body.prepend(renderer.domElement);

    scene = new THREE.Scene();
    scene.background = new THREE.Color(0x060810);
    scene.fog = new THREE.Fog(0x060810, 14, 38);
    camera = new THREE.PerspectiveCamera(42, 1, .1, 100);
    cam = { x: 0, y: 3.6, z: 12, shake: 0 };

    scene.add(new THREE.HemisphereLight(0x6677cc, 0x100818, .75));
    const sun = new THREE.DirectionalLight(0xffffff, .8);
    sun.position.set(-3, 8, 6); sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    Object.assign(sun.shadow.camera, { left: -10, right: 10, top: 8, bottom: -8 });
    scene.add(sun);
    [[0x00f0ff, -6], [0xff2e88, 6]].forEach(([c, x]) => {
        const l = new THREE.PointLight(c, 1.2, 14); l.position.set(x, 2.5, -2); scene.add(l);
    });

    floorMat = new THREE.ShaderMaterial({
        fog: true,
        uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { time: { value: 0 } }]),
        vertexShader: `#include <fog_pars_vertex>
      varying vec3 w;
      void main(){ w=(modelMatrix*vec4(position,1.)).xyz;
        vec4 mvPosition=viewMatrix*vec4(w,1.);
        gl_Position=projectionMatrix*mvPosition;
        #include <fog_vertex>
      }`,
        fragmentShader: `#include <fog_pars_fragment>
      uniform float time; varying vec3 w;
      void main(){ vec2 g=abs(fract(vec2(w.x*.5,w.z*.5+time*.15))-.5);
        float line=smoothstep(.47,.5,max(g.x,g.y));
        vec3 glow=mix(vec3(0.,.94,1.),vec3(1.,.18,.53),smoothstep(-6.,6.,w.x));
        gl_FragColor=vec4(vec3(.025,.035,.07)+glow*line*.45,1.);
        #include <fog_fragment>
      }`
    });
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(80, 80), floorMat);
    floor.rotation.x = -Math.PI / 2; scene.add(floor);
    const shadowPlane = new THREE.Mesh(new THREE.PlaneGeometry(40, 20),
        new THREE.ShadowMaterial({ opacity: .5 }));
    shadowPlane.rotation.x = -Math.PI / 2; shadowPlane.position.y = .01;
    shadowPlane.receiveShadow = true; scene.add(shadowPlane);

    for (let i = 0; i < 26; i++) {
        const h = 2 + Math.random() * 7;
        const b = new THREE.Mesh(new THREE.BoxGeometry(1.6, h, 1.6),
            new THREE.MeshStandardMaterial({ color: 0x0d1224, emissive: i % 2 ? 0x00f0ff : 0xff2e88, emissiveIntensity: .07 }));
        b.position.set(-26 + i * 2.1, h / 2, -12 - Math.random() * 8); scene.add(b);
    }

    // props
    const crate = new THREE.MeshStandardMaterial({ color: 0x4a3a28, roughness: .9, metalness: .05 });
    const steel = new THREE.MeshStandardMaterial({ color: 0x23303f, roughness: .4, metalness: .8 });
    const lamp = new THREE.MeshBasicMaterial({ color: 0xfff1c4 });
    [[-6, .5, -2.2], [-5.1, .4, -2.6], [-5.8, 1.35, -2.3], [5.8, .45, -2.6], [1.2, .35, -4]].forEach(([x, y, z], i) => {
        const s = y > 1 ? .7 : y * 2;
        const c = new THREE.Mesh(new THREE.BoxGeometry(s, s, .8), crate);
        c.position.set(x, y, z); c.rotation.y = i * .4; c.castShadow = true; c.receiveShadow = true; scene.add(c);
    });
    [[4.6, -3], [-2.2, -3.4], [6.6, -1.8]].forEach(([x, z]) => {
        const b = new THREE.Mesh(new THREE.CylinderGeometry(.4, .4, 1.1, 12), steel);
        b.position.set(x, .55, z); scene.add(b);
        [.2, .9].forEach(y => {
            const r = new THREE.Mesh(new THREE.CylinderGeometry(.43, .43, .07, 12), steel);
            r.position.set(x, y, z); scene.add(r);
        });
    });
    [-7, 0, 7].forEach(x => {
        const p = new THREE.Mesh(new THREE.CylinderGeometry(.07, .1, 5, 10), steel);
        p.position.set(x, 2.5, -5); scene.add(p);
        const l = new THREE.Mesh(new THREE.BoxGeometry(.8, .12, .3), lamp);
        l.position.set(x, 5, -4.8); scene.add(l);
    });

    drops = new Float32Array(RAIN * 6);
    for (let i = 0; i < RAIN; i++) {
        const x = Math.random() * 28 - 14, y = Math.random() * 10, z = Math.random() * 14 - 9;
        drops.set([x, y, z, x - .04, y + .3, z], i * 6);
    }
    rainGeo = new THREE.BufferGeometry();
    rainGeo.setAttribute('position', new THREE.BufferAttribute(drops, 3));
    const rain = new THREE.LineSegments(rainGeo,
        new THREE.LineBasicMaterial({ color: 0x8fb4ff, transparent: true, opacity: .22 }));
    scene.add(rain);

    addEventListener('resize', resize);
    resize();
}

function resize() {
    renderer.setSize(innerWidth, innerHeight);
    camera.aspect = innerWidth / innerHeight;
    camera.fov = Math.max(42, 2 * Math.atan(7 / (12 * camera.aspect)) * 180 / Math.PI);
    camera.updateProjectionMatrix();
}

export function tickWorld(dt) {
    if (floorMat) floorMat.uniforms.time.value += dt;
    if (drops) {
        for (let i = 0; i < drops.length; i += 6) {
            let d = 14 * dt; if (drops[i + 1] < 0) d -= 10;
            drops[i + 1] -= d; drops[i + 4] -= d;
        }
        rainGeo.attributes.position.needsUpdate = true;
    }
}

export function renderWorld() {
    const s = cam.shake;
    camera.position.set(cam.x + (Math.random() - .5) * s, cam.y + (Math.random() - .5) * s, cam.z);
    camera.lookAt(0, 1.1, 0);
    renderer.render(scene, camera);
}

export const world = () => ({ scene, camera, cam, renderer });