// The fighters: four frogs and a bear, every shape made here from code.
//
//   npx oncyber look src/fighters.js createFighter --args '{ "frog": 1 }'
//
// A fighter faces +x. Its body is ten pieces on a small skeleton. A pose
// says where the hips, fists and feet are, in metres from the ground under
// the fighter, and the arms and legs bend to reach them.
import * as THREE from "three";
import { MeshStandardNodeMaterial } from "three/webgpu";
import { mix, normalView, positionViewDirection, pow } from "three/tsl";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { dress, seeThrough, surface } from "./materials.js";
import { MOVES } from "./round.js";
import { nullstrikePieces } from "./corrupted.js";

const LIP = 0xa9502f;
const LOOKS = [
    { skin: 0x5fae3a, shade: 0x47892a, top: 0x2f62d8, pants: 0x5b3a22, glove: 0xe8352e, shoe: 0x20242c },
    { skin: 0x4d9c4f, shade: 0x39793b, top: 0x141c2c, pants: 0x2c3a56, glove: 0x7ff3ff, shoe: 0xd9f8ff },
    { skin: 0x86b83c, shade: 0x67902b, top: 0x6a2fb5, pants: 0x35205e, glove: 0x2a1748, shoe: 0xffc21a },
    { skin: 0x57b56a, shade: 0x3f8f51, top: 0xeef2f8, pants: 0xd3dae6, glove: 0xff8a1c, shoe: 0xff8a1c },
    { skin: 0x8a4f2c, shade: 0x6d3b1f, top: 0xa3161f, pants: 0x2a1410, glove: 0x3a1f12, shoe: 0x3a1f12 },
];
/** The second of two of the same fighter wears another colour. */
const ALT_TOP = [0xe0572c, 0x6b1530, 0x11806a, 0x3a4152, 0x2c2c34];

/**
 * Shapes painted and placed, then made one geometry. `as("leather")` says
 * what the shapes after it are made of (src/materials.js); `only` makes the
 * whole thing of one stuff, whatever its parts ask for.
 */
export function sculpt(detail = 1, only = null) {
    const parts = [];
    let kind = only ?? "paint";
    // Fewer sides for what is only ever seen from far away.
    const n = (sides) => Math.max(5, Math.round(sides * detail));
    // And for what is small: a highlight in an eye is not round like a head.
    const round = (sides, scale) =>
        n(sides * Math.max(0.45, Math.min(1.25, Math.sqrt(Math.max(...[scale].flat()) / 0.24))));
    const put = (geometry, color, at = [0, 0, 0], scale = 1, turn = [0, 0, 0]) => {
        const g = geometry.index ? geometry.toNonIndexed() : geometry.clone();
        geometry.dispose();
        g.deleteAttribute("uv");
        g.applyMatrix4(
            new THREE.Matrix4().compose(
                new THREE.Vector3(...at),
                new THREE.Quaternion().setFromEuler(new THREE.Euler(...turn)),
                Array.isArray(scale)
                    ? new THREE.Vector3(...scale)
                    : new THREE.Vector3(scale, scale, scale)
            )
        );
        const c = new THREE.Color(color);
        const count = g.attributes.position.count;
        const colors = new Float32Array(count * 3);
        for (let i = 0; i < count; i++) c.toArray(colors, i * 3);
        g.setAttribute("color", new THREE.BufferAttribute(colors, 3));
        parts.push(dress(g, kind));
        return api;
    };
    const api = {
        mesh: (geometry, color, at, scale, turn) => put(geometry, color, at, scale, turn),
        as(next) {
            kind = only ?? next;
            return api;
        },
        ball: (color, at, scale, turn) =>
            put(new THREE.SphereGeometry(1, round(20, scale), round(14, scale)), color, at, scale, turn),
        limb: (color, length, top, bottom) =>
            put(new THREE.CapsuleGeometry(1, 1, n(6), n(16)), color, [0, -length / 2, 0], [(top + bottom) / 2, length / 2.6, (top + bottom) / 2]),
        tube: (color, at, scale, turn) =>
            put(new THREE.CylinderGeometry(1, 1, 1, n(20)), color, at, scale, turn),
        cone: (color, at, scale, turn) =>
            put(new THREE.ConeGeometry(1, 1, n(16)), color, at, scale, turn),
        box: (color, at, scale, turn) =>
            put(new THREE.BoxGeometry(1, 1, 1), color, at, scale, turn),
        gem: (color, at, scale, turn) =>
            put(new THREE.IcosahedronGeometry(1, 0), color, at, scale, turn),
        ring: (color, at, radius, thick, turn) =>
            put(new THREE.TorusGeometry(radius, thick, n(7), round(28, radius)), color, at, 1, turn),
        cap: (color, at, scale, turn, part = 0.5) =>
            put(new THREE.SphereGeometry(1, round(20, scale), round(12, scale), 0, Math.PI * 2, 0, Math.PI * part), color, at, scale, turn),
        done() {
            const merged = mergeGeometries(parts);
            parts.forEach((g) => g.dispose());
            return merged;
        },
    };
    return api;
}

/** A frog's head, looking along +x: wide lips, big eyes, heavy lids. */
export function frogHead(s, look, gold = false, far = false) {
    const white = gold ? 0xfff0a8 : 0xf8f8f0,
        black = gold ? 0x8a5a00 : 0x0c0f0c,
        lip = gold ? 0xb87400 : LIP;
    s.as("skin");
    s.ball(look.skin, [0, 0.02, 0], [0.29, 0.25, 0.33]);
    s.ball(look.skin, [0.05, -0.08, 0], [0.28, 0.17, 0.35]);
    for (const z of [-1, 1]) {
        s.as("skin").ball(look.skin, [0.07, 0.2, z * 0.16], [0.17, 0.15, 0.155]);
        s.as("gloss");
        s.ball(white, [0.15, 0.2, z * 0.165], [0.125, 0.105, 0.13]);
        s.ball(black, [0.248, 0.185, z * 0.15], [0.035, 0.06, 0.055]);
        if (!far) s.ball(white, [0.278, 0.205, z * 0.135], [0.012, 0.017, 0.017]);
        // The lids come half way down: nothing surprises this frog.
        s.as("skin").cap(look.shade, [0.148, 0.205, z * 0.165], [0.142, 0.12, 0.146], [0, 0, -0.34], 0.42);
    }
    s.ball(lip, [0.2, -0.08, 0], [0.165, 0.042, 0.285]);
    s.ball(lip, [0.185, -0.15, 0], [0.165, 0.046, 0.265]);
    s.box(gold ? 0x7a4a00 : 0x5e2412, [0.3, -0.115, 0], [0.06, 0.014, 0.32]);
}

function bearHead(s, look) {
    s.as("fur").ball(look.skin, [0, 0.05, 0], [0.29, 0.28, 0.31]);
    for (const z of [-1, 1]) {
        s.as("fur");
        s.ball(look.skin, [-0.02, 0.29, z * 0.22], [0.07, 0.11, 0.11]);
        s.ball(0xd08a5a, [0.03, 0.29, z * 0.22], [0.045, 0.065, 0.065]);
        s.as("gloss");
        s.ball(0xffe9d0, [0.245, 0.11, z * 0.12], [0.05, 0.05, 0.055]);
        s.ball(0xd11020, [0.285, 0.105, z * 0.115], [0.022, 0.03, 0.03]);
        s.as("fur").box(0x2a1409, [0.265, 0.185, z * 0.12], [0.07, 0.035, 0.15], [z * 0.5, 0, 0]);
        s.as("gloss").cone(0xffffff, [0.36, -0.13, z * 0.07], [0.022, 0.06, 0.022], [Math.PI, 0, 0]);
    }
    s.as("fur").ball(0xc08050, [0.25, -0.05, 0], [0.16, 0.12, 0.17]);
    s.as("gloss").ball(0x1a0d08, [0.395, -0.005, 0], [0.045, 0.04, 0.06]);
    s.box(0x3a1408, [0.36, -0.1, 0], [0.09, 0.016, 0.17]);
}

const THIGH = 0.38,
    SHIN = 0.38,
    UPPER = 0.27,
    FORE = 0.27,
    SHOULDER = 0.44,
    NECK = 0.66;

function pieces(frog, look, gold) {
    const kind = ["pepe", "diamond", "rug", "moon", "bear"][frog];
    const wide = kind === "bear" ? 1.18 : kind === "diamond" ? 1.1 : kind === "rug" ? 0.92 : 1;
    // The statue is only ever seen from across the plaza.
    const fine = gold ? 0.6 : 1,
        only = gold ? "gold" : null;
    const hide = kind === "bear" ? "fur" : "skin",
        shirt = kind === "moon" ? "canvas" : "cloth";
    const torso = sculpt(1.2 * fine, only);
    torso.as("denim").ball(look.pants, [0, 0.02, 0], [0.225 * wide, 0.17, 0.23 * wide]);
    torso.as(shirt).ball(look.top, [0.015, 0.26, 0], [0.24 * wide, 0.3, 0.255 * wide]);
    torso.ball(look.top, [-0.01, 0.42, 0], [0.18 * wide, 0.13, 0.285 * wide]);
    torso.as(kind === "bear" ? "leather" : "gold").ring(kind === "bear" ? 0x111111 : 0xffc21a, [0.005, 0.07, 0], 0.222 * wide, 0.028, [Math.PI / 2, 0, 0]);
    if (kind === "diamond") {
        torso.ring(0xffc21a, [0.07, 0.42, 0], 0.17, 0.022, [Math.PI / 2, 0.5, 0]);
        torso.as("gem").gem(0x9ff8ff, [0.27, 0.32, 0], [0.05, 0.08, 0.065]);
    } else if (kind === "rug") {
        // Tomorrow's rug, rolled up and ready on his back.
        torso.as("cloth");
        for (let i = 0; i < 5; i++)
            torso.tube(i % 2 ? 0xffc21a : 0xc22a4a, [-0.29, 0.34, (i - 2) * 0.14], [0.11, 0.14, 0.11], [Math.PI / 2, 0, 0]);
    } else if (kind === "moon") {
        torso.as("paint").box(0xb9c2d0, [-0.27, 0.32, 0], [0.16, 0.4, 0.34]);
        torso.tube(0xff8a1c, [-0.28, 0.08, 0.09], [0.05, 0.1, 0.05]);
        torso.tube(0xff8a1c, [-0.28, 0.08, -0.09], [0.05, 0.1, 0.05]);
        torso.box(0xff8a1c, [0.235, 0.34, 0], [0.03, 0.09, 0.16]);
    } else if (kind === "bear") {
        torso.as("cloth").box(0xf4f4f4, [0.265, 0.36, 0], [0.04, 0.2, 0.15]);
        torso.box(0xff2a3c, [0.295, 0.3, 0], [0.03, 0.28, 0.06]);
    } else {
        // A coin on the chest: up only.
        torso.tube(0xffc21a, [0.245, 0.31, 0], [0.075, 0.03, 0.075], [0, 0, Math.PI / 2]);
        torso.box(0xb87400, [0.265, 0.31, 0], [0.012, 0.08, 0.018]);
    }

    const head = sculpt(1.15 * fine, only);
    if (kind === "bear") bearHead(head, look);
    else frogHead(head, look, gold);
    head.as("cloth");
    if (kind === "pepe") {
        head.ring(gold ? 0xffe27a : 0xe8352e, [-0.02, 0.09, 0], 0.305, 0.034, [Math.PI / 2, 0.12, 0]);
        head.box(gold ? 0xffe27a : 0xe8352e, [-0.38, 0.03, 0.05], [0.2, 0.05, 0.03], [0, 0.3, 0.5]);
        head.box(gold ? 0xffe27a : 0xe8352e, [-0.37, 0.06, -0.05], [0.18, 0.05, 0.03], [0, -0.3, 0.2]);
    } else if (kind === "rug") {
        head.cap(look.top, [-0.05, 0.05, 0], [0.36, 0.4, 0.385], [0, 0, 0.62], 0.56);
        head.cone(look.top, [-0.36, 0.27, 0], [0.13, 0.26, 0.13], [0, 0, 1.1]);
    } else if (kind === "diamond") {
        head.as("gloss").box(0x111820, [0.262, 0.2, 0], [0.07, 0.1, 0.56]);
        head.as("neon").box(0x7ff3ff, [0.302, 0.215, 0.13], [0.012, 0.03, 0.15]);
        head.box(0x7ff3ff, [0.302, 0.215, -0.13], [0.012, 0.03, 0.15]);
    }

    const upper = sculpt(1, only).as(shirt).limb(look.top, UPPER, 0.085 * wide, 0.08 * wide).done();
    const fore = sculpt(1, only).as(kind === "moon" ? shirt : hide).limb(kind === "moon" ? look.top : look.skin, FORE, 0.07 * wide, 0.07 * wide);
    if (kind === "diamond") {
        fore.as("gem").gem(0x7ff3ff, [0, -FORE - 0.03, 0], 0.15);
        fore.gem(0xe2fdff, [0.05, -FORE - 0.06, 0.05], 0.085, [0.6, 0.4, 0]);
        fore.gem(0x35c8ea, [-0.04, -FORE + 0.06, 0], 0.095, [0.2, 0.8, 0]);
    } else {
        fore.as("leather").ball(look.glove, [0.01, -FORE - 0.03, 0], [0.115 * wide, 0.12 * wide, 0.11 * wide]);
        fore.ring(gold ? look.glove : 0xf4f4f4, [0, -FORE + 0.07, 0], 0.075 * wide, 0.024, [Math.PI / 2, 0, 0]);
    }
    const thigh = sculpt(1, only).as("denim").limb(look.pants, THIGH, 0.115 * wide, 0.1 * wide).done();
    const shin = sculpt(1, only)
        .as(kind === "moon" ? "denim" : hide)
        .limb(kind === "moon" ? look.pants : look.skin, SHIN, 0.08 * wide, 0.075 * wide)
        .as("leather")
        .ball(look.shoe, [0.07, -SHIN + 0.055, 0], [0.18, 0.075, 0.1])
        .done();
    return { torso: torso.done(), head: head.done(), upper, fore: fore.done(), thigh, shin };
}

// ------------------------------------------------------------------- poses

/** hip [x, y], lean and nod (forward is positive), spin, fists and feet. */
const pose = (hip, lean, nod, fistA, fistB, footA, footB, spin = 0) => ({
    v: [...hip, lean, nod, ...fistA, ...fistB, ...footA, ...footB, spin],
});
const POSES = {
    idle: pose([0, 0.71], 0.14, 0.02, [0.44, 1.12], [0.3, 1.04], [0.23, 0], [-0.25, 0]),
    crouch: pose([-0.04, 0.4], 0.34, -0.1, [0.42, 0.8], [0.3, 0.72], [0.26, 0], [-0.26, 0]),
    air: pose([0, 0.86], 0.18, 0, [0.36, 1.35], [0.12, 1.42], [0.2, 0.42], [-0.16, 0.3]),
    tuck: pose([0, 0.84], 0.4, 0.1, [0.4, 1.05], [0.34, 0.98], [0.26, 0.5], [0.02, 0.44]),
    guard: pose([-0.08, 0.68], -0.1, 0.16, [0.3, 1.42], [0.27, 1.22], [0.2, 0], [-0.3, 0]),
    low: pose([-0.08, 0.4], 0.14, 0.12, [0.32, 1.02], [0.3, 0.84], [0.24, 0], [-0.3, 0]),
    hurt: pose([-0.1, 0.7], -0.42, -0.4, [0.12, 0.96], [-0.16, 0.9], [0.24, 0], [-0.24, 0]),
    fly: pose([0, 0.72], -0.3, -0.35, [0.3, 1.5], [0.05, 1.55], [0.42, 0.34], [0.2, 0.2], 1),
    flat: pose([0, 0.18], 0, -0.1, [0.42, 0.42], [-0.04, 1.12], [0.1, -0.52], [-0.12, -0.56], 1.5),
    cheer: pose([0, 0.76], -0.06, -0.16, [0.2, 1.78], [-0.12, 1.74], [0.16, 0], [-0.18, 0]),
    flex: pose([0, 0.72], -0.04, -0.1, [0.3, 1.5], [-0.32, 1.5], [0.22, 0], [-0.24, 0]),
    jab0: pose([0, 0.7], 0.05, 0, [0.2, 1.1], [0.32, 1.12], [0.24, 0], [-0.26, 0]),
    jab: pose([0.1, 0.69], 0.32, 0.02, [0.84, 1.18], [0.18, 1.08], [0.34, 0], [-0.3, 0]),
    kick0: pose([0.02, 0.76], -0.12, 0, [0.34, 1.16], [0.1, 1.08], [0.02, 0], [0.3, 0.55]),
    kick: pose([0.12, 0.8], -0.5, 0.2, [0.12, 1.28], [-0.26, 1.04], [0, 0], [1.02, 1.12]),
    cross0: pose([0.02, 0.7], 0.1, 0, [0.36, 1.14], [0.1, 1.08], [0.26, 0], [-0.28, 0]),
    cross: pose([0.16, 0.68], 0.4, 0.02, [0.16, 1.12], [0.88, 1.2], [0.3, 0], [-0.38, 0]),
    pump0: pose([0.04, 0.44], 0.5, 0, [0.1, 0.46], [0.3, 0.9], [0.26, 0], [-0.26, 0]),
    pump: pose([0.14, 0.95], -0.14, -0.3, [0.36, 2], [0.02, 1.15], [0.24, 0.22], [-0.12, 0.1]),
    dump0: pose([0.04, 0.8], -0.24, 0, [0.3, 1.3], [0, 1.2], [0, 0], [0.42, 1.5]),
    dump: pose([0.16, 0.7], 0.42, 0.1, [0.1, 1.1], [-0.3, 1.1], [0, 0], [0.92, 0.3]),
    spin0: pose([0.04, 0.78], -0.1, 0, [0.2, 1.2], [0.1, 1.1], [0.3, 0.5], [-0.05, 0]),
    spin: pose([0.16, 0.82], -0.55, 0.2, [-0.1, 1.3], [0.2, 1.1], [1.05, 1.3], [-0.02, 0]),
    top0: pose([0.06, 0.72], 0.2, 0, [0.3, 1.2], [0.2, 1.1], [0.05, 0], [0.25, 0.45]),
    top: pose([0.2, 1], -0.7, 0.3, [0, 1.4], [-0.3, 1.2], [0.2, 0.5], [1.2, 1.15]),
    hook0: pose([0.02, 0.68], -0.04, 0, [-0.14, 1.24], [0.32, 1.1], [0.24, 0], [-0.28, 0]),
    hook: pose([0.16, 0.7], 0.3, -0.05, [0.8, 1.44], [0.04, 1.08], [0.34, 0], [-0.34, 0]),
    dip0: pose([-0.02, 0.36], 0.72, 0.1, [0.34, 0.62], [-0.12, 0.34], [0.32, 0], [-0.3, 0]),
    dip: pose([0.2, 0.98], -0.26, -0.35, [-0.12, 1], [0.46, 2.04], [0.32, 0.42], [-0.06, 0.1]),
    bounce0: pose([0.04, 0.46], 0.55, 0.05, [0.34, 0.5], [0.24, 0.42], [0.26, 0], [-0.26, 0]),
    bounce: pose([0.16, 0.9], -0.28, -0.35, [0.42, 2], [0.24, 1.94], [-0.06, 0.04], [0.5, 0.78]),
    crash0: pose([0, 0.42], 0.3, 0, [0.3, 0.92], [0.02, 0.84], [0.24, 0.16], [-0.28, 0]),
    crash: pose([0.08, 0.34], -0.5, 0.35, [-0.34, 0.3], [-0.06, 0.96], [0.94, 0.1], [-0.06, 0]),
    squeeze0: pose([-0.1, 0.62], 0.04, 0, [-0.12, 1], [-0.16, 0.86], [0.24, 0], [-0.32, 0]),
    squeeze: pose([0.22, 0.62], 0.46, -0.12, [0.92, 1.24], [0.9, 0.98], [0.46, 0], [-0.4, 0]),
    ram0: pose([-0.12, 0.56], 0.5, 0.1, [0.16, 0.92], [0, 0.84], [0.2, 0], [-0.4, 0]),
    ram: pose([0.34, 0.62], 0.92, 0.1, [0.42, 0.72], [-0.02, 0.98], [0.5, 0], [-0.44, 0.04]),
    wreck0: pose([0.04, 0.74], -0.3, 0.1, [-0.1, 1.36], [-0.2, 1.2], [0.36, 1], [-0.08, 0]),
    wreck: pose([0.24, 0.98], -0.5, 0.25, [0.04, 1.5], [-0.34, 1.3], [1.16, 1], [0.66, 0.62]),
    sweep0: pose([0, 0.38], 0.3, 0, [0.4, 0.75], [0.1, 0.6], [0.1, 0], [-0.3, 0.02]),
    sweep: pose([0.05, 0.33], -0.24, 0.2, [0.26, 0.86], [-0.36, 0.3], [-0.08, 0], [0.86, 0.07]),
    upper0: pose([0.02, 0.4], 0.5, 0, [0.36, 0.8], [0.12, 0.42], [0.24, 0], [-0.24, 0]),
    upper: pose([0.12, 0.98], -0.16, -0.3, [0.02, 1.12], [0.34, 2.02], [0.24, 0.3], [-0.1, 0.12]),
    flying0: pose([0, 0.88], 0.16, 0, [0.3, 1.35], [0.1, 1.35], [0.12, 0.5], [0.16, 0.5]),
    flying: pose([0, 0.88], -0.18, 0.1, [0.16, 1.46], [-0.24, 1.34], [0.06, 0.56], [0.74, 0.3]),
    throw0: pose([-0.1, 0.62], 0.1, 0.06, [-0.16, 0.86], [-0.2, 0.74], [0.26, 0], [-0.32, 0]),
    throw: pose([0.14, 0.62], 0.4, -0.16, [0.72, 1.1], [0.68, 0.96], [0.42, 0], [-0.34, 0]),
    super0: pose([-0.04, 0.36], 0.6, -0.2, [0.2, 0.5], [0.06, 0.42], [0.26, 0], [-0.3, 0]),
    super: pose([0, 0.85], 0, -0.5, [0.2, 1.86], [-0.02, 1.8], [0.08, 0.12], [-0.1, 0.16], -1.05),
    rise: pose([0.02, 0.5], 0.6, 0.1, [0.4, 0.5], [0.2, 0.6], [0.24, 0], [-0.26, 0]),
};

/** The pose a fighter is heading for, and how fast (per second). */
function poseFor(view, clock) {
    const { act, t } = view;
    const move = MOVES[act];
    if (move) {
        const name = act === "special" ? "throw" : act;
        if (t < move.start - 1) return [POSES[`${name}0`], 34];
        const held = move.start + move.active + (move.end ? Math.min(6, move.end * 0.4) : 60);
        if (t < held + (act === "special" ? 6 : 0)) return [POSES[name], 46];
        return [POSES[act === "sweep" ? "crouch" : "idle"], 14];
    }
    switch (act) {
        case "crouch":
            return [POSES.crouch, 24];
        case "jump":
            return [view.vy > 1.5 ? POSES.air : POSES.tuck, 18];
        case "block":
            return [view.low ? POSES.low : POSES.guard, 34];
        case "hurt":
            return [POSES.hurt, t < 6 ? 40 : 12];
        case "fall":
            return [POSES.fly, 16];
        case "down":
            return [POSES.flat, 22];
        case "rise":
            return [POSES.rise, 14];
        case "win":
            return [Math.sin(clock * 5) > 0 ? POSES.cheer : POSES.flex, 12];
        default:
            return [POSES.idle, 16];
    }
}

/**
 * Bend a two-boned limb from `from` to reach `to`; `bend` picks the side.
 * Gives where each bone starts and its angle: 0 hangs down, + swings ahead.
 */
function reach(from, to, a, b, bend) {
    let dx = to[0] - from[0],
        dy = to[1] - from[1];
    const far = Math.hypot(dx, dy) || 1e-6;
    const d = Math.max(Math.abs(a - b) + 0.02, Math.min(a + b - 0.004, far));
    dx /= far;
    dy /= far;
    const along = Math.atan2(dx, -dy);
    const inner = Math.acos(
        Math.max(-1, Math.min(1, (a * a + d * d - b * b) / (2 * a * d)))
    );
    const first = along + inner * bend;
    const elbow = [from[0] + Math.sin(first) * a, from[1] - Math.cos(first) * a];
    const second = Math.atan2(
        from[0] + dx * d - elbow[0],
        -(from[1] + dy * d - elbow[1])
    );
    return [from, first, elbow, second];
}
function place(limb, [from, first, elbow, second]) {
    limb.first.position.set(from[0], from[1], limb.z);
    limb.first.rotation.z = first;
    limb.second.position.set(elbow[0], elbow[1], limb.z);
    limb.second.rotation.z = second;
}

/**
 * What every fighter's body does, whatever it is made of: it moves from pose
 * to pose as `view` says ({ act, t, vx, vy, face, low }) and gives the
 * angles its limbs are at. The frogs and the avatars both draw from this.
 */
export function createPoser(clock = 0) {
    const at = [...POSES.idle.v];
    let stride = 0,
        glow = 0,
        walked = 0;
    return {
        flash() {
            glow = 1;
        },
        /** 1 just after a flash, then down to 0. */
        get glow() {
            return glow;
        },
        /** Which way the body is turned: at its rival, a little to the camera. */
        heading: (view) => (view.face > 0 ? -0.5 : Math.PI + 0.5),
        update(seconds, view, { still = false } = {}) {
            const step = still ? seconds * 0.12 : seconds;
            clock += seconds;
            glow = Math.max(0, glow - seconds * 7);
            const [target, rate] = poseFor(view, clock);
            const k = 1 - Math.exp(-rate * step);
            for (let i = 0; i < at.length; i++)
                at[i] += (target.v[i] - at[i]) * k;
            const pace = view.act === "walk" ? 1 : 0;
            walked += (pace - walked) * (1 - Math.exp(-14 * step));
            stride += step * view.vx * view.face * 4.4;
        },
        stroll(seconds, pace) {
            clock += seconds;
            walked += (Math.min(1, pace / 3) - walked) * (1 - Math.exp(-12 * seconds));
            stride += seconds * (3 + pace * 2.2);
        },
        joints(crouch = 0) {
            const [hx, hy, lean, nod, ax, ay, bx, by, fx, fy, gx, gy, turn] = at;
            const low = hy * (1 - crouch * 0.42) + Math.sin(clock * 4.4) * 0.012;
            const drop = low - hy;
            const up = (d) => [hx + Math.sin(lean) * d, low + Math.cos(lean) * d];
            const shoulder = up(SHOULDER);
            const step = Math.sin(stride) * 0.26 * walked,
                lift = Math.cos(stride) * 0.16 * walked;
            const footA = fy + Math.max(0, lift),
                footB = gy + Math.max(0, -lift);
            return {
                hx, low, lean, nod, turn, footA, footB,
                fistA: ax,
                fistB: bx,
                neck: up(NECK),
                armA: reach(shoulder, [ax, ay + drop], UPPER, FORE, -1),
                armB: reach(shoulder, [bx, by + drop], UPPER, FORE, -1),
                legA: reach([hx, low], [fx + step, footA + 0.075], THIGH, SHIN, 1),
                legB: reach([hx, low], [gx - step, footB + 0.075], THIGH, SHIN, 1),
            };
        },
    };
}

/**
 * One fighter. `frog` is its place in the roster; `alt` dresses it for a
 * bout against itself; `gold` makes it a statue. It stands on y = 0 with
 * its origin between its feet, 1.7 m tall, facing +x.
 */
export function createFighter({ frog = 0, alt = false, gold = false, neutral = false } = {}) {
    const look = gold
        ? { skin: 0xffc21a, shade: 0xd99a0c, top: 0xf2ae12, pants: 0xc98a08, glove: 0xffd75a, shoe: 0xb87a06 }
        : { ...LOOKS[frog], ...(alt ? { top: ALT_TOP[frog] } : {}) };
    const shapes = frog === 0 || neutral ? nullstrikePieces(sculpt, { alt, gold, neutral }) : pieces(frog, look, gold);
    const paint = surface();
    const root = new THREE.Group();
    root.name = neutral ? "Training avatar" : frog === 0 ? "Nullstrike" : "fighter";
    // Everything turns about the hips when the fighter is thrown.
    const spin = new THREE.Group();
    const rig = new THREE.Group();
    root.add(spin);
    spin.add(rig);
    const piece = (geometry) => {
        const mesh = new THREE.Mesh(geometry, paint);
        mesh.castShadow = mesh.receiveShadow = true;
        rig.add(mesh);
        return mesh;
    };
    const torso = piece(shapes.torso),
        head = piece(shapes.head);
    const limb = (first, second, z) => ({ first: piece(first), second: piece(second), z });
    const wide = frog === 4 ? 1.16 : frog === 0 || neutral ? 0.82 : 1;
    const armA = limb(shapes.upper, shapes.fore, 0.29 * wide),
        armB = limb(shapes.upper, shapes.fore, -0.29 * wide),
        legA = limb(shapes.thigh, shapes.shin, 0.13 * wide),
        legB = limb(shapes.thigh, shapes.shin, -0.13 * wide);
    const footA = shapes.foot ? piece(shapes.foot) : null;
    const footB = shapes.foot ? piece(shapes.foot) : null;
    function placeFoot(mesh, limb, joints, height) {
        if (!mesh) return;
        const [, , knee, angle] = joints;
        mesh.position.set(knee[0] + Math.sin(angle) * SHIN, knee[1] - Math.cos(angle) * SHIN, limb.z);
        mesh.rotation.z = angle * THREE.MathUtils.clamp(height * 2, 0, 1);
    }
    let glass = null;
    if (frog === 3 && !gold) {
        const bowl = new MeshStandardNodeMaterial({
            color: 0x9fe8ff,
            roughness: 0.03,
            transparent: true,
            depthWrite: false,
        });
        // Clear from the front, a mirror at its edge, as glass is.
        const edge = normalView.dot(positionViewDirection).abs().oneMinus();
        bowl.opacityNode = mix(0.07, 0.75, pow(edge, 3));
        glass = new THREE.Mesh(new THREE.SphereGeometry(0.44, 32, 20), seeThrough(bowl));
        glass.position.y = 0.06;
        head.add(glass);
    }

    const poser = createPoser(frog * 1.7);
    function draw(crouch) {
        const j = poser.joints(crouch);
        torso.position.set(j.hx, j.low, 0);
        torso.rotation.z = -j.lean;
        head.position.set(j.neck[0] + 0.03, j.neck[1] + 0.06, 0);
        head.rotation.z = -(j.lean * 0.35 + j.nod);
        place(armA, j.armA);
        place(armB, j.armB);
        place(legA, j.legA);
        place(legB, j.legB);
        placeFoot(footA, legA, j.legA, j.footA);
        placeFoot(footB, legB, j.legB, j.footB);
        spin.position.set(j.hx, j.low, 0);
        rig.position.set(-j.hx, -j.low, 0);
        spin.rotation.z = j.turn;
        paint.flash.value = poser.glow * 0.9;
    }
    draw();

    return {
        root,
        /** Light the whole body for a blink: it was hit. */
        flash: () => poser.flash(),
        /** Move toward what `view` says: { act, t, vx, vy, face, low }. */
        update(seconds, view, options) {
            poser.update(seconds, view, options);
            root.rotation.y = poser.heading(view);
            draw();
        },
        /** Stand, walk at `pace` metres a second, or fold by `crouch`. */
        stroll(seconds, pace, crouch) {
            poser.stroll(seconds, pace);
            draw(crouch);
        },
        dispose() {
            new Set(Object.values(shapes)).forEach((g) => g.dispose());
            paint.dispose();
            glass?.geometry.dispose();
            glass?.material.dispose();
        },
    };
}

/**
 * The body a visitor without an avatar walks the plaza in: Pepe himself.
 * It faces +z, as the avatar kit's avatars do.
 */
export function createBearer(height) {
    const frog = createFighter({ frog: 0, neutral: true });
    const root = new THREE.Group();
    root.name = "bearer";
    frog.root.rotation.y = -Math.PI / 2;
    frog.root.scale.setScalar(height / 1.7);
    root.add(frog.root);
    return {
        root,
        height,
        walk: (seconds, pace, crouch) => frog.stroll(seconds, pace, crouch),
        dispose: () => frog.dispose(),
    };
}
