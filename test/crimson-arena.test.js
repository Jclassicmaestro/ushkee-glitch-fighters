import assert from "node:assert/strict";
import { test } from "node:test";
import { createWorld, STAGE, octagon } from "../src/world.js";
import { ARENA } from "../src/round.js";
import { ARENA_SPONSORS } from "../src/arenaSponsors.js";

test("the arena retains the original fight-camera coordinates", () => {
    assert.deepEqual(STAGE, { z: -8.2, y: 0.7, deep: 3.6 });
    const vertices = octagon(ARENA + .95, 2.45, 1.2);
    assert.equal(vertices.length, 8);
    assert.ok(Math.max(...vertices.map(p=>p[0])) > ARENA);
    assert.ok(Math.min(...vertices.map(p=>p[0])) < -ARENA);
    assert.equal(Object.keys(ARENA_SPONSORS).length, 5);
});

for (const phone of [false,true]){
    test(`Crimson Voltage constructs, updates and disposes (${phone?"phone":"desktop"})`, () => {
        // The scene's procedural sign and sky textures only need basic canvas
        // operations. This verifies construction in Node, not browser rendering.
        const grad={addColorStop(){}};
        const draw={createLinearGradient:()=>grad,createRadialGradient:()=>grad,
            fillRect(){},strokeRect(){},fillText(){},save(){},restore(){},translate(){},scale(){}};
        const old=globalThis.document;
        globalThis.document={createElement:()=>({width:0,height:0,getContext:()=>draw})};
        try{
            const world=createWorld({phone});
            let screens=0, floor=0, instanced=0;
            world.group.traverse(o=>{
                if(o.name.startsWith("Sponsor: ")) screens++;
                if(o.name==="Center platform sponsor") floor++;
                if(o.isInstancedMesh) instanced++;
                if(o.isMesh) assert.ok(o.geometry.attributes.position.count>0);
            });
            assert.equal(screens,4); assert.equal(floor,1);
            assert.ok(instanced>0);
            world.shade(0,-8,5.5);
            world.cheer(0.5); world.ring(); world.update(0.2);
            const around=world.surroundings();
            assert.equal(around.children.length,2);
            around.userData.dispose();
            world.dispose();
        }finally{
            if(old===undefined)delete globalThis.document;else globalThis.document=old;
        }
    });
}
