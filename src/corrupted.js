// Original Corrupted character geometry for Glitch Fighters.
// Pieces use the game's existing joint pivots: +x forward, +y up, z across.
// A lightweight, rigid-part prototype of the approved Nullstrike concept.
// All decorative geometry is merged per joint for efficient rendering.
import * as THREE from "three";

// A tapered swept lock, ear, or tail. Elliptic rings follow the curve.
function swept(points, radii, flatten = 1, steps = 14, sides = 9) {
    const curve = new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(...p)));
    const frames = curve.computeFrenetFrames(steps, false);
    const vertices = [], indices = [];
    for (let i = 0; i <= steps; i++) {
        const t = i / steps, p = curve.getPointAt(t);
        const u = t * (radii.length - 1), k = Math.min(radii.length - 2, Math.floor(u));
        const r = THREE.MathUtils.lerp(radii[k], radii[k+1], u-k);
        for (let j = 0; j < sides; j++) {
            const a = j * Math.PI * 2/sides;
            const v = p.clone().addScaledVector(frames.normals[i],r*Math.cos(a))
                .addScaledVector(frames.binormals[i],r*flatten*Math.sin(a));
            vertices.push(v.x,v.y,v.z);
            if(i<steps) {
                const a0=i*sides+j, b0=i*sides+(j+1)%sides;
                indices.push(a0,b0,a0+sides,b0,b0+sides,a0+sides);
            }
        }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position",new THREE.Float32BufferAttribute(vertices,3));
    g.setIndex(indices); g.computeVertexNormals();
    return g;
}

export const NULLSTRIKE_PALETTE = Object.freeze({
    skin: 0x8c536a, shade: 0x573b50, hair: 0x2b2030, hairLight: 0x48303e,
    crimson: 0xb82f48, accent: 0xfa5267, dark: 0x28232c, pants: 0x352d39,
    sole: 0xe4d6cd, trim: 0xc5a8a8, lens: 0x633d59, eye: 0xffe5cb,
    iris: 0x9c502f, pupil: 0x281d27,
});

export function nullstrikePieces(sculpt, {alt = false, gold = false, neutral = false} = {}) {
    // A neutral practice avatar is a separate visual identity: no monster
    // anatomy, no Nullstrike lens/hair/tail, white and cyan team colors.
    const c = neutral ? {
        ...NULLSTRIKE_PALETTE, skin:0xb99685, shade:0x78574d, hair:0x272d39,
        hairLight:0x3d4a55, crimson:0x258f9d, accent:0x8cf0f7,
        dark:0x283747, pants:0x344453, trim:0xc9e4df,
    } : alt ? {...NULLSTRIKE_PALETTE, crimson:0x7d497f, accent:0xe296db} : NULLSTRIKE_PALETTE;
    const only = gold ? "gold" : null;
    const make = (detail=1) => sculpt(detail,only);
    const strand = (s,color,points,radii,flatten=1,steps=14,sides=9) =>
        s.mesh(swept(points,radii,flatten,steps,sides),color);
    const stripe = (s, y, z, len, width=0.018) => s.box(c.trim,[0.01,y,z],[width,len,0.014]);
    const torso = make(1.1).as("denim");
    torso.ball(c.pants, [0,0.02,0],[0.15,0.135,0.19]);
    torso.as("cloth").ball(c.dark,[0.005,0.25,0],[0.174,0.29,0.219]);
    torso.ball(c.crimson,[0.056,0.21,0],[0.157,0.142,0.214]);
    torso.ball(c.dark,[-0.015,0.405,0],[0.162,0.105,0.234]);
    torso.tube(c.dark,[0.016,0.515,0],[0.11,0.115,0.121]);
    torso.as("skin").tube(c.skin,[0.027,0.596,0],[0.074,0.114,0.079]);
    torso.as("cloth").box(c.dark,[0.055,0.075,0],[0.27,0.055,0.36]);
    torso.as("steel").box(c.trim,[0.215,0.245,0],[0.014,0.345,0.014]);
    torso.box(c.trim,[0.166,0.448,0],[0.029,0.031,0.028]);
    for(const z of [-1,1]) {
        torso.as("cloth").box(c.dark,[0.172,0.17,z*0.135],[0.021,0.105,0.026],[z*0.29,0,z*0.18]);
        torso.as("paint").box(c.accent,[0.188,0.363,z*0.105],[0.014,0.044,0.046]);
        torso.box(c.accent,[0.181,0.363,z*0.159],[0.012,0.044,0.027]);
    }
    if(!neutral) {
        // Cable-like tail emerging behind the waistband with a pixel tip.
        strand(torso.as("skin"),c.shade,[[-0.13,0,0],[-0.31,-0.10,0.035],[-0.43,-0.30,0.10],[-0.48,-0.42,0.31],[-0.34,-0.29,0.42]],[0.042,0.034,0.025],1,22);
        torso.as("paint").box(c.dark,[-0.34,-0.28,0.43],[0.078,0.11,0.11],[0.15,0.1,0.25]);
        for(const [y,z] of [[-0.28,0.43],[-0.245,0.465],[-0.315,0.395]])
            torso.as("neon").box(c.accent,[-0.293,y,z],[0.008,0.03,0.03]);
    }

    const head = make(1.35);
    // Pear-like face and rounded cheek / jaw, slightly oversized compared to
    // the rig's torso. The face is modeled in +x, eyes spread along z.
    head.as("skin").ball(c.skin,[-0.016,0.045,0],[0.248,0.252,0.255]);
    head.ball(c.skin,[0.075,-0.071,0],[0.201,0.156,0.237]);
    head.ball(c.skin,[0.243,-0.016,0],[0.046,0.040,0.061]);
    if(!neutral) for(const d of [-1,1]) {
        const ear=[[-0.064,0.055,d*0.207],[-0.063,0.002,d*0.29],[-0.062,-0.077,d*0.40],[-0.07,-0.12,d*0.47]];
        strand(head.as("skin"),c.skin,ear,[0.081,0.065,0.038,0.002],0.56);
        strand(head,c.crimson,[[0.002,0.026,d*0.238],[0.002,-0.036,d*0.333],[-0.008,-0.096,d*0.429]],[0.048,0.038,0.002],0.38);
        for(let i=0;i<3;i++) head.as("paint").box(i===1 ? c.accent:c.crimson, [0.018,-0.045-i*0.023,d*(0.30+i*0.035)],[0.012,0.029,0.031],[d*0.40,0,0]);
    }
    if(neutral) for(const d of [-1,1]) head.as("skin").ball(c.skin,[-0.01,0.015,d*0.247],[0.075,0.10,0.047]);
    for(const d of [-1,1]){
        const z=d*0.115, eyeY=0.052+(d>0?0.012:-0.005);
        head.as("gloss").ball(c.shade,[0.205,eyeY,z],[0.055,0.078,0.112],[d*0.11,0,0]);
        head.ball(c.eye,[0.239,eyeY-0.005,z],[0.039,0.059,0.089],[d*0.11,0,0]);
        head.ball(c.iris,[0.273,eyeY-0.015,z+d*0.013],[0.019,0.041,0.036]);
        head.ball(c.pupil,[0.287,eyeY-0.014,z+d*0.013],[0.014,0.026,0.018]);
        head.ball(0xffffff,[0.299,eyeY-0.002,z+d*0.005],[0.005,0.012,0.010]);
        // Heavy half-lids and angled brows: sly, not angry.
        head.as("skin").ball(c.skin,[0.251,eyeY+0.041,z],[0.039,0.041,0.101],[d*0.12,0,0]);
        strand(head.as("cloth"),c.hair,[[0.215,eyeY+0.105,z-d*0.084],[0.230,eyeY+0.110,z],[0.209,eyeY+0.084,z+d*0.087]],[0.013,0.019,0.007],0.7);
    }
    if(!neutral){
        // The signature oversized one-eye rectangular glasses frame.
        const x=0.276, z=0.122, y=0.069, w=0.112, h=0.105;
        const path=[[x,y+h,z-w],[x+0.014,y+h+0.006,z+w],[x+0.011,y-h,z+w],[x,y-h-0.004,z-w],[x,y+h,z-w]];
        for(let i=0;i<4;i++) strand(head.as("leather"),c.lens,[path[i],path[i+1]],[0.020,0.020],1,3,8);
        strand(head,c.hair,[[0.252,0.14,0.235],[0.11,0.13,0.256],[-0.018,0.10,0.282]],[0.013,0.013],1,6);
        // Thin cheek pixels and visible grin, rather than a monstrous bite.
        for(let i=0;i<2;i++) head.as("paint").box(c.accent,[0.22,-0.047-i*0.022,-0.178+i*0.024],[0.010,0.016,0.027],[0.05,0,0]);
    }
    strand(head.as("skin"),c.shade,[[0.214,-0.090,-0.158],[0.252,-0.128,-0.07],[0.265,-0.133,0.04],[0.228,-0.084,0.164]],[0.009,0.026,0.024,0.008],0.75,18);
    strand(head.as("gloss"),c.eye,[[0.247,-0.111,-0.086],[0.275,-0.117,0.030],[0.239,-0.094,0.124]],[0.005,0.012,0.005],0.80,12);
    // Multiple curved tapered locks make the recognizable swept silhouette.
    head.as("cloth").ball(c.hair,[-0.083,0.176,0],[0.222,0.16,0.242]);
    const locks=[
        [[-0.13,0.23,-0.06],[-0.04,0.34,-0.112],[0.13,0.31,-0.18],[0.21,0.24,-0.265]],
        [[-0.17,0.21,0.004],[-0.15,0.377,0.008],[-0.235,0.40,0.055],[-0.31,0.36,0.10]],
        [[-0.14,0.24,0.08],[-0.02,0.34,0.163],[0.11,0.29,0.22],[0.185,0.20,0.28]],
        [[-0.12,0.22,-0.17],[-0.07,0.25,-0.28],[-0.13,0.20,-0.34]],
        [[-0.18,0.18,0.15],[-0.22,0.17,0.27],[-0.28,0.11,0.30]],
        [[0.11,0.255,0.08],[0.17,0.235,0.018],[0.225,0.176,-0.055],[0.238,0.13,-0.13]],
    ];
    if(neutral){
        head.ball(c.hair,[-0.027,0.218,0],[0.22,0.105,0.232]);
    }else{
        locks.forEach((p,i)=>strand(head,i%3===2 ? c.hairLight:c.hair,p,[0.085,0.073,0.043,0.002],0.82));
        strand(head,c.crimson,[[0.015,0.275,0.122],[0.122,0.29,0.015],[0.206,0.22,-0.092],[0.205,0.15,-0.216]],[0.058,0.063,0.042,0.002],0.62);
    }

    const upper=make().as("cloth").limb(c.dark,0.27,0.086,0.076);
    const fore=make().as("cloth").limb(c.dark,0.24,0.081,0.075);
    for(const z of [-0.067,0.067]){
        stripe(upper,-0.135,z,0.225);
        stripe(fore,-0.105,z,0.18);
    }
    fore.as("cloth").tube(c.crimson,[0,-0.221,0],[0.077,0.065,0.079]);
    // Rounded closed fist, thumb and knuckles are visible during the attacks.
    fore.as("skin").ball(c.skin,[0.012,-0.29,0],[0.083,0.093,0.079]);
    fore.ball(c.skin,[0.073,-0.278,0.038],[0.037,0.054,0.044]);
    for(const z of [-0.042,0,0.042]) fore.ball(c.skin,[0.044,-0.323,z],[0.047,0.036,0.026]);
    if(!neutral)for(const z of [-1,1]) fore.as("neon").box(c.accent,[0.066,-0.22,z*0.029],[0.012,0.029,0.026]);

    const thigh=make().as("denim").limb(c.pants,0.38,0.112,0.089);
    for(const z of [-1,1]){
        thigh.as("cloth").box(c.dark,[0,-0.205,z*0.094],[0.166,0.166,0.060]);
        thigh.box(c.pants,[0.003,-0.143,z*0.13],[0.178,0.052,0.046]);
        thigh.box(c.crimson,[0.093,-0.12,z*0.048],[0.024,0.20,0.044]);
    }
    const shin=make().as("denim").limb(c.pants,0.27,0.097,0.074);
    shin.tube(c.dark,[0,-0.256,0],[0.068,0.055,0.074]);
    shin.as("skin").tube(c.skin,[0,-0.322,0],[0.039,0.116,0.045]);
    const foot=make().as("leather");
    foot.ball(c.dark,[0.062,0.006,0],[0.16,0.061,0.096]);
    foot.ball(c.crimson,[0.018,0.032,0],[0.09,0.04,0.098]);
    foot.as("rubber").ball(c.sole,[0.072,-0.048,0],[0.173,0.022,0.103]);
    foot.ball(c.dark,[0.171,-0.036,0],[0.08,0.030,0.096]);
    for(let i=0;i<3;i++) foot.as("cloth").box(c.trim,[0.064+i*0.027,0.060-i*0.009,0],[0.012,0.009,0.118]);
    return { torso:torso.done(),head:head.done(),upper:upper.done(),fore:fore.done(),thigh:thigh.done(),shin:shin.done(),foot:foot.done() };
}
