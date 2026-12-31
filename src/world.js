// Ushkee: Glitch Fighters — Crimson Voltage.
// An original, procedural Miami sunset roof deck based on the creator's concept.
// The combat lane and visitor bounds intentionally remain unchanged.
import * as THREE from "three";
import { fog, float, vec3, positionView } from "three/tsl";
import { ARENA, STATUE } from "./round.js";
import { ARENA_SPONSORS } from "./arenaSponsors.js";

// Keeping these coordinates preserves the existing camera, fight and avatar logic.
export const STAGE = { z: -8.2, y: 0.7, deep: 3.6 };
const RED = 0xff183d;
const ROOF_X = 12.3;

export function octagon(halfWidth, halfDepth, cut) {
    const c = Math.min(cut, halfWidth, halfDepth);
    return [
        [-halfWidth + c, -halfDepth], [halfWidth - c, -halfDepth],
        [halfWidth, -halfDepth + c], [halfWidth, halfDepth - c],
        [halfWidth - c, halfDepth], [-halfWidth + c, halfDepth],
        [-halfWidth, halfDepth - c], [-halfWidth, -halfDepth + c],
    ];
}

export function createWorld({ phone = false } = {}) {
    const group = new THREE.Group();
    group.name = "Crimson Voltage — Miami rooftop";
    const owned = new Set();
    const keep = (resource) => (owned.add(resource), resource);
    let closed = false;
    let energy = 0;
    const standard = (color, metalness = 0.15, roughness = 0.46) =>
        keep(new THREE.MeshStandardMaterial({ color, metalness, roughness }));
    const glow = (color, power = 2.2) =>
        keep(new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: power, roughness: 0.35 }));
    const dark = standard(0x303541, 0.28, 0.42);
    const graphite = standard(0x535762, 0.22, 0.55);
    const tile = standard(0x62636b, 0.12, 0.48);
    const fightSurface = standard(0x52545e, 0.08, 0.69);
    const steel = standard(0x737a83, 0.7, 0.27);
    const black = standard(0x101219, 0.4, 0.6);
    const warm = glow(0xffb273, 1.5);
    const red = glow(RED, 2.0);
    const cyan = glow(0x39d5e7, 1.2);
    const glass = keep(new THREE.MeshStandardMaterial({
        color: 0x80d9e5, metalness: 0.15, roughness: 0.2,
        transparent: true, opacity: 0.24, depthWrite: false,
    }));
    const trunk = standard(0x685344, 0.01, 0.92);
    const foliage = standard(0x395e43, 0, 0.75);
    const foliage2 = standard(0x89a557, 0, 0.76);
    const violet = standard(0x253449, 0.3, 0.32);
    const navy = standard(0x182536, 0.3, 0.38);
    const warmWindow = glow(0xffc78c, 0.42);
    const coolWindow = glow(0x7cbed8, 0.38);

    // Batched geometry: repeated seats, handrails, tiles, foliage and windows
    // cost a small fixed number of draw calls, including on phones.
    const boxGeo = keep(new THREE.BoxGeometry(1, 1, 1));
    const cylinderGeo = keep(new THREE.CylinderGeometry(0.5, 0.5, 1, phone ? 8 : 12));
    const leafGeo = keep(new THREE.BufferGeometry());
    const leafVertices = [];
    const leafIndices = [];
    for (let i = 0; i <= 8; i++) {
        const t = i / 8;
        const w = Math.sin(Math.PI * t) * (1 - t * 0.32) * 0.26;
        const y = 0.30 * Math.sin(t * Math.PI) - 0.38 * t * t;
        leafVertices.push(t, y - 0.04, -w, t, y + 0.04, 0, t, y - 0.04, w);
        if (i < 8) {
            const p = i * 3;
            leafIndices.push(p, p+3, p+1, p+1, p+3, p+4, p+1, p+4, p+2, p+2, p+4, p+5);
        }
    }
    leafGeo.setAttribute("position", new THREE.Float32BufferAttribute(leafVertices, 3));
    leafGeo.setIndex(leafIndices);
    leafGeo.computeVertexNormals();
    foliage.side = foliage2.side = THREE.DoubleSide;

    const batches = new Map();
    const matrix = new THREE.Matrix4();
    const up = new THREE.Vector3(0, 1, 0);
    const unit = new THREE.Quaternion();
    const quat = new THREE.Quaternion();
    const vec = (p) => new THREE.Vector3(...p);
    function instance(geometry, material, position, scale, rotation = unit, shadow = true) {
        const id = geometry.uuid + material.uuid + shadow;
        if (!batches.has(id)) batches.set(id, { geometry, material, shadow, matrices: [] });
        matrix.compose(vec(position), rotation, vec(scale));
        batches.get(id).matrices.push(matrix.clone());
    }
    function box(mat, p, s, angle = 0, shadow = true) {
        quat.setFromAxisAngle(up, angle);
        instance(boxGeo, mat, p, s, quat, shadow);
    }
    function beam(mat, a, b, width, depth = width, geometry = boxGeo, shadow = true) {
        const from = vec(a), to = vec(b);
        const direction = to.clone().sub(from);
        const length = direction.length();
        if (length < 0.001) return;
        quat.setFromUnitVectors(up, direction.normalize());
        instance(geometry, mat, from.add(to).multiplyScalar(0.5).toArray(), [width, length, depth], quat, shadow);
    }
    function mesh(geometry, material, p, rx = 0, ry = 0, shadow = true) {
        const obj = new THREE.Mesh(keep(geometry), material);
        obj.position.set(...p);
        obj.rotation.set(rx, ry, 0);
        obj.castShadow = shadow;
        obj.receiveShadow = shadow;
        group.add(obj);
        return obj;
    }

    // Warm directional sunset and cool reflected fill.
    const key = new THREE.DirectionalLight(0xffd5aa, 3.25);
    key.castShadow = true;
    key.shadow.mapSize.setScalar(phone ? 1024 : 2048);
    key.shadow.bias = -0.0007;
    key.shadow.normalBias = 0.025;
    key.shadow.camera.near = 1;
    key.shadow.camera.far = 80;
    const keyDirection = new THREE.Vector3(0.75, 1.3, 0.65).normalize();
    const rim = new THREE.DirectionalLight(0xff867f, 1.3);
    rim.position.set(30, 8, -42);
    const ambient = new THREE.HemisphereLight(0xdbe1ff, 0xb48880, 1.8);
    const fill = new THREE.AmbientLight(0xffdfd2, 0.85);
    group.add(key, key.target, rim, ambient, fill);

    function canvasTexture(w, h, draw) {
        const canvas = document.createElement("canvas");
        canvas.width = w; canvas.height = h;
        const c = canvas.getContext("2d");
        draw(c, w, h);
        const tex = keep(new THREE.CanvasTexture(canvas));
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.anisotropy = phone ? 2 : 4;
        return { canvas, c, tex };
    }
    // Panoramic gradient, a bright dusk horizon and wispy cloud bands.
    const skyArt = canvasTexture(phone ? 1024 : 2048, 512, (c, w, h) => {
        const gr = c.createLinearGradient(0, 0, 0, h);
        [[0,"#21264b"],[.25,"#524575"],[.40,"#ad5973"],[.49,"#ff9a68"],
         [.52,"#fbc18b"],[.60,"#826275"],[1,"#1c273d"]].forEach(([v,k])=>gr.addColorStop(v,k));
        c.fillStyle = gr; c.fillRect(0, 0, w, h);
        let seed = 31;
        const rand = () => ((seed = seed * 16807 % 2147483647) / 2147483647);
        for (let i=0;i<44;i++){
            const x=rand()*w, y=h*(.30+rand()*.175), width=w*(.025+rand()*.16);
            const g=c.createRadialGradient(x,y,0,x,y,width*.55);
            g.addColorStop(0, i%3===0 ? "rgba(255,137,105,.25)" : "rgba(82,49,101,.25)");
            g.addColorStop(1,"rgba(90,60,110,0)");
            c.save(); c.translate(x,y); c.scale(1,.11); c.translate(-x,-y);
            c.fillStyle=g; c.fillRect(x-width,y-width,width*2,width*2); c.restore();
        }
    });
    const skyMat = keep(new THREE.MeshBasicMaterial({map:skyArt.tex,side:THREE.BackSide,fog:false,toneMapped:false,depthWrite:false}));
    const sky = mesh(new THREE.SphereGeometry(155, phone ? 24 : 48, 24), skyMat, [0,0,0],0,0,false);
    sky.renderOrder = -10;
    const sunMat = keep(new THREE.MeshBasicMaterial({color:0xffdb9e,fog:false,toneMapped:false}));
    const sun = mesh(new THREE.SphereGeometry(4.2,24,16),sunMat,[39,8,-112],0,0,false);
    // Waterfront well below the roof (no access from the walkable deck).
    const water = standard(0x4d6177,0.60,0.32);
    box(water,[0,-9.8,-18],[185,.24,160],0,false);

    // Procedural Miami-inspired skyline, stepped crowns and vertical windows.
    let randomSeed=723;
    const rnd=()=>((randomSeed=randomSeed*48271%2147483647)/2147483647);
    function tower(x,z,w,d,h,index) {
        const base=-9.6;
        const mat=index%3===0?violet:navy;
        box(mat,[x,base+h/2,z],[w,h,d],0,false);
        box(graphite,[x,base+h+.18,z],[w*.92,.36,d*.9],0,false);
        if(index%3===0) {
            box(mat,[x,base+h+.85,z],[w*.65,1.7,d*.64],0,false);
            box(cyan,[x,base+h+1.73,z],[w*.63,.07,d*.62],0,false);
        }
        const rows=Math.floor(h/1.55), cols=Math.max(2, Math.floor(w/.62));
        for(let r=1;r<rows;r++){
            const y=base+r*1.55;
            for(let j=0;j<cols;j++){
                if (rnd()<.42) continue;
                const xx=x-w/2+(j+.5)*w/cols;
                box(rnd()<.22?warmWindow:coolWindow,[xx,y,z+d/2+.012],[w/cols*.58,.49,.035],0,false);
            }
        }
        // Light bands articulate the towers without costly modeled interiors.
        for(let f=4;f<h;f+=5.8)
            box(graphite,[x,base+f,z+d/2+.03],[w,.08,.09],0,false);
    }
    for(let i=0;i<24;i++){
        const x=-57+i*4.85+(rnd()-.5)*1.45;
        const z=-38-rnd()*20, h=13+rnd()*26;
        if(x>12 && x<23) continue; // sunset opening above the waterfront
        tower(x,z,2.5+rnd()*2,3+rnd()*3,h,i);
    }
    for(let i=0;i<10;i++){
        const s=i%2===0?-1:1;
        tower(s*(31+rnd()*18),-23+Math.floor(i/2)*11,4+rnd()*2,4,15+rnd()*15,i+24);
    }

    // Walkable deck: the original gate rectangle fits inside these boundaries.
    box(dark,[0,-.42,-2.2],[ROOF_X*2,.84,28.6]);
    box(tile,[0,-.035,-2.2],[ROOF_X*2-.1,.07,28.5]);
    // Fine seams give scale without placing collision obstacles in the plaza.
    for(let x=-12;x<=12;x+=2)
        box(black,[x,.002,-2.2],[.023,.011,28.1],0,false);
    for(let z=-16;z<12;z+=2)
        box(black,[0,.002,z],[24.2,.011,.023],0,false);

    function ring(pts,y,material,width,depth=width) {
        for(let i=0;i<pts.length;i++){
            const [x,z]=pts[i], [xx,zz]=pts[(i+1)%pts.length];
            beam(material,[x,y,z+STAGE.z],[xx,y,zz+STAGE.z],width,depth,boxGeo,false);
        }
    }
    // Extruded octagon with bevel-like stacked fascia and luminous perimeter.
    function platform(pts,bottom,top,material){
        const shape=new THREE.Shape();
        pts.forEach(([x,z],i)=>i?shape.lineTo(x,-z):shape.moveTo(x,-z));
        shape.closePath();
        const geo=new THREE.ExtrudeGeometry(shape,{depth:top-bottom,bevelEnabled:false,steps:1});
        return mesh(geo,material,[0,bottom,STAGE.z],-Math.PI/2);
    }
    const width=ARENA+.95, depth=2.45;
    platform(octagon(width+.3,depth+.24,1.32),.04,.24,black);
    platform(octagon(width+.04,depth+.04,1.21),.24,.64,graphite);
    platform(octagon(width,depth,1.2),.64,STAGE.y,fightSurface);
    ring(octagon(width+.02,depth+.02,1.22),.28,red,.055,.055);
    ring(octagon(width-.12,depth-.12,1.15),STAGE.y+.012,red,.065,.065);
    // Symmetrical low corner markers; clear centre combat lane.
    for(const x of [-5.82,5.82]){
        const z=STAGE.z-1.75;
        box(black,[x,.95,z],[.5,.69,.4]);
        box(red,[x,.95,z+.215],[.12,.55,.045],0,false);
    }
    // Stairs are visual; the combat engine teleports participants to the stage.
    for(const x of [-7.1,7.1])
        for(let i=0;i<3;i++)
            box(graphite,[x+(x<0?1:-1)*i*.31,.105*(i+1),STAGE.z],[.75,.21*(i+1),1.7]);

    // Billboard material with reusable local image or legible fallback text.
    function sponsorTexture(slot,w,h){
        const render=(c,cw,ch,img=null)=>{
            const gr=c.createLinearGradient(0,0,cw,ch);
            gr.addColorStop(0,"#101620"); gr.addColorStop(1,"#27212d");
            c.fillStyle=gr; c.fillRect(0,0,cw,ch);
            c.strokeStyle=slot.accent; c.lineWidth=Math.max(3,ch*.025);
            c.strokeRect(ch*.035,ch*.035,cw-ch*.07,ch*.07);
            if(img){
                const ratio=Math.min((cw-ch*.15)/img.width,(ch*.80)/img.height);
                const iw=img.width*ratio,ih=img.height*ratio;
                c.drawImage(img,(cw-iw)/2,(ch-ih)/2,iw,ih);
                return;
            }
            c.textAlign="center"; c.textBaseline="middle";
            c.fillStyle="#fff9f0"; c.font=`900 ${ch*.26}px Arial, sans-serif`;
            c.fillText(slot.headline,cw/2,ch*.41,cw-ch*.17);
            c.fillStyle=slot.accent; c.font=`700 ${ch*.115}px Arial, sans-serif`;
            c.fillText(slot.subline,cw/2,ch*.69,cw-ch*.19);
        };
        const art=canvasTexture(w,h,render);
        // Opt-in local sponsor artwork. An unavailable image leaves the branded fallback.
        if(typeof slot.image==="string" && /^sponsors\/[\w.-]+\.(png|jpe?g|webp)$/i.test(slot.image)){
            const img=new Image();
            img.onload=()=>{if(!closed){render(art.c,w,h,img);art.tex.needsUpdate=true;}};
            img.src=new URL("./"+slot.image,document.baseURI).href;
        }
        return art.tex;
    }
    function screen(slot,p,w,h,angle=0) {
        box(black,[p[0],p[1],p[2]-.12],[w+.18,h+.18,.22],angle);
        const tex=sponsorTexture(slot,phone?512:1024,phone?256:512);
        const mat=keep(new THREE.MeshBasicMaterial({map:tex,toneMapped:false}));
        const obj=mesh(new THREE.PlaneGeometry(w,h),mat,p,0,angle,false);
        obj.name="Sponsor: "+slot.headline;
        // Red frame and a slender light bar; no obtrusive floating labels.
        const v=(x,y)=>[p[0]+x*Math.cos(angle),p[1]+y,p[2]-x*Math.sin(angle)+.02];
        const points=[v(-w/2,-h/2),v(w/2,-h/2),v(w/2,h/2),v(-w/2,h/2)];
        points.forEach((a,i)=>beam(red,a,points[(i+1)%4],.04,.04,boxGeo,false));
    }
    // Floor sponsor: display artwork flat on the stage, no change to collisions.
    const floorTex=sponsorTexture(ARENA_SPONSORS.floor,phone?512:1024,phone?256:512);
    const floorLogoMat=keep(new THREE.MeshStandardMaterial({map:floorTex,roughness:.66,metalness:.06}));
    const floorLogo=mesh(new THREE.PlaneGeometry(4.5,1.75),floorLogoMat,[0,STAGE.y+.004,STAGE.z],-Math.PI/2,0,false);
    floorLogo.name="Center platform sponsor";

    // Hero display gantry, a bold off-centre angular structure.
    const a=[-10.8,.15,-11.5], b=[-10.2,2.5,-11.5], c=[-11.4,5.5,-11.5], d=[-8.9,7.3,-11.5], e=[1.2,7.3,-11.5];
    [[a,b],[b,c],[c,d],[d,e],[b,d]].forEach(([p,q])=>beam(dark,p,q,.60,.78));
    [[a,b],[b,c],[c,d],[d,e]].forEach(([p,q])=>beam(red,[p[0],p[1],p[2]+.45],[q[0],q[1],q[2]+.45],.055,.065,boxGeo,false));
    for(let i=0;i<4;i++){
        const x=-8.6+i*2.35;
        beam(graphite,[x,7.3,-11.5],[x+1.0,6.8,-13.1],.18);
    }
    screen(ARENA_SPONSORS.main,[-3.5,5.85,-11.05],8.2,2.62);
    screen(ARENA_SPONSORS.auxiliary,[-9.2,4.03,-10.95],2.7,1.3);
    screen(ARENA_SPONSORS.left,[-10.65,3.72,-9.8],3.1,1.55,.35);
    screen(ARENA_SPONSORS.right,[10.5,4.65,-11.25],4.2,1.95,-.13);
    for(let i=0;i<2;i++){
        box(dark,[-11.25+i*.9,1.25,-10.05],[.15,2.55,.2]);
        box(dark,[9.2+i*2.5,1.95,-11.55],[.15,3.9,.2]);
    }

    // Layered rear terraces, center staircase and railings.
    for(let i=0;i<3;i++){
        const y=.34*(i+1), z=-11.35-i*1.12;
        for(const s of [-1,1]){
            box(graphite,[s*5.95,y/2,z],[10.2,y,1.1]);
            box(dark,[s*5.95,y+.14,z-.15],[10.2,.28,.56]);
            box(warm,[s*5.95,y+.012,z+.54],[9.9,.028,.028],0,false);
        }
        for(let j=0;j<3;j++){
            const step=i*3+j+1;
            box(graphite,[0,step*.113/2,-10.87-step*.365],[1.65,step*.113,.37]);
        }
    }
    // Low parapet and glass railings beyond movement bounds.
    function railing(a,b){
        const from=vec(a),to=vec(b), length=from.distanceTo(to),n=Math.max(1,Math.ceil(length/2.3));
        for(let i=0;i<n;i++){
            const p=from.clone().lerp(to,i/n),q=from.clone().lerp(to,(i+1)/n);
            beam(steel,[p.x,.06,p.z],[p.x,1.12,p.z],.055);
            beam(steel,[p.x,1.12,p.z],[q.x,1.12,q.z],.07);
            beam(graphite,[p.x,.10,p.z],[q.x,.10,q.z],.10);
            if(!phone){
                const delta=q.clone().sub(p), mid=p.clone().add(q).multiplyScalar(.5);
                box(glass,[mid.x,.6,mid.z],[delta.length()-.07,.9,.025],-Math.atan2(delta.z,delta.x),false);
            }
        }
    }
    railing([-12.15,0,-16.2],[12.15,0,-16.2]);
    railing([-12.15,0,-16.2],[-12.15,0,11.85]);
    railing([12.15,0,-16.2],[12.15,0,11.85]);
    railing([-12.15,0,11.85],[12.15,0,11.85]);

    // Glass elevator arrival landmark; visual only, outside the avatar bounds.
    const ex=10.45, ez=-9.35;
    box(graphite,[ex,.09,ez],[2.6,.18,2.4]);
    box(dark,[ex,3.85,ez],[2.75,.27,2.6]);
    box(warm,[ex,3.68,ez+.8],[2.2,.045,.045],0,false);
    for(const dx of [-1.16,1.16]) for(const dz of [-1.08,1.08])
        beam(steel,[ex+dx,.15,ez+dz],[ex+dx,3.72,ez+dz],.10);
    box(glass,[ex,1.93,ez-1.08],[2.24,3.55,.035],0,false);
    box(glass,[ex-1.16,1.93,ez],[.035,3.55,2.15],0,false);
    box(glass,[ex+1.16,1.93,ez],[.035,3.55,2.15],0,false);
    box(steel,[ex,1.43,ez+1.095],[1.48,2.55,.12]);
    box(black,[ex,1.43,ez+1.165],[.025,2.55,.025],0,false);
    box(cyan,[ex+.86,1.4,ez+1.165],[.075,.2,.03],0,false);

    // Tropical planting. The former statue collider now matches a planter.
    function palm(x,z,height){
        beam(trunk,[x,.42,z],[x+.14,height*.55,z+.16],.18,.18,cylinderGeo);
        beam(trunk,[x+.14,height*.55,z+.16],[x+.35,height,z+.25],.14,.14,cylinderGeo);
        const n=phone?7:10;
        for(let i=0;i<n;i++){
            const angle=i*Math.PI*2/n+rnd()*.25;
            quat.setFromAxisAngle(up,angle);
            const w=1.4+rnd()*.75;
            instance(leafGeo,i%3?foliage:foliage2,[x+.35,height,z+.25],[w,w*.86,w],quat,false);
        }
    }
    const [px,pz,radius]=STATUE;
    function planter(x,z,w,d,height,palmHeight=0){
        box(graphite,[x,height/2,z],[w,height,d]);
        box(black,[x,height+.02,z],[w-.12,.055,d-.12],0,false);
        box(warm,[x,height*.60,z+d/2+.015],[w*.7,.055,.04],0,false);
        if(palmHeight) palm(x,z,palmHeight);
        for(let i=0;i<(phone?8:16);i++){
            const pos=[x+(rnd()-.5)*(w-.3),height+.06,z+(rnd()-.5)*(d-.25)];
            quat.setFromAxisAngle(up,rnd()*Math.PI*2);
            const scale=.45+rnd()*.32;
            instance(leafGeo,i%3===0?foliage2:foliage,pos,[scale,scale*1.35,scale],quat,false);
        }
    }
    planter(px,pz,radius*1.35,radius*1.35,.48,4.3);
    for(const s of [-1,1]){
        planter(s*11.35,8.7,1.6,2.9,.55,4.1);
        planter(s*11.35,.8,1.58,2.8,.55,4.7);
        planter(s*8.4,-14.8,3.6,1.2,1.25,5.0);
    }
    for(let i=0;i<4;i++)planter(-8.3+i*5.55,-14.7,2.1,.85,1.14);

    // Flush all repeated motifs into instanced meshes.
    for(const {geometry,material,shadow,matrices} of batches.values()){
        const inst=new THREE.InstancedMesh(geometry,material,matrices.length);
        matrices.forEach((m,i)=>inst.setMatrixAt(i,m));
        inst.castShadow=shadow; inst.receiveShadow=shadow;
        inst.instanceMatrix.needsUpdate=true;
        inst.computeBoundingSphere();
        group.add(inst);
        keep(inst);
    }
    const view=key.shadow.camera;
    const haze=fog(vec3(.36,.23,.30),float(1).sub(positionView.z.negate().max(0).mul(-.0032).exp()));
    return {
        group, key, haze,
        surroundings(){
            const all=new THREE.Scene();
            all.add(sky.clone(),sun.clone());
            all.userData.dispose=()=>{};
            return all;
        },
        shade(x,z,span){
            if(view.right!==span){view.left=view.bottom=-span;view.right=view.top=span;view.updateProjectionMatrix();}
            key.target.position.set(Math.round(x*2)/2,.8,Math.round(z*2)/2);
            key.position.copy(key.target.position).addScaledVector(keyDirection,24);
        },
        cheer(amount){energy=Math.max(energy,amount);},
        ring(){energy=Math.max(energy,.8);},
        update(seconds){
            energy=Math.max(0,energy-seconds*.7);
            red.emissiveIntensity=2.0+energy*.8;
        },
        dispose(){closed=true;owned.forEach(resource=>resource.dispose());},
    };
}
