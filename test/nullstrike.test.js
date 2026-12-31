import { test } from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { createFighter, createBearer } from "../src/fighters.js";
import { FROGS, YOU, rivalFor } from "../src/round.js";

test("Nullstrike is the first solo opponent with unchanged wire identity", () => {
    assert.equal(rivalFor(0, YOU), 0);
    assert.equal(FROGS[0].name, "Nullstrike");
    assert.equal(FROGS[0].id, "pepe");
    assert.equal(FROGS[0].hp, 100);
});

test("Nullstrike's articulated model supports combat poses and disposal", () => {
    const fighter = createFighter({frog:0});
    assert.equal(fighter.root.name,"Nullstrike");
    const meshes=[];
    fighter.root.traverse(o=>{if(o.isMesh)meshes.push(o)});
    assert.equal(meshes.length,12);
    let triangles=0;
    for (const mesh of meshes) {
        const g=mesh.geometry;
        for(const a of ["position","normal","color","finish","wear"]) assert.ok(g.getAttribute(a),a);
        for(const x of g.getAttribute("position").array) assert.ok(Number.isFinite(x));
        triangles+=g.getAttribute("position").count/3;
    }
    assert.ok(triangles<80000,"mobile geometry budget");
    const start=meshes.map(m=>m.position.clone());
    for(const act of ["idle","walk","jab","kick","block","crouch","jump","special","super","hurt","fall","down","rise","win"]){
        for(let t=0;t<24;t++)fighter.update(1/60,{act,t,vx:1,vy:act==="jump"?2:0,face:t<12?1:-1,low:act==="crouch"});
        fighter.root.updateMatrixWorld(true);
        const bounds=new THREE.Box3().setFromObject(fighter.root);
        assert.ok(!bounds.isEmpty());
        assert.ok(bounds.min.toArray().concat(bounds.max.toArray()).every(Number.isFinite));
    }
    assert.ok(meshes.some((m,i)=>m.position.distanceTo(start[i])>0.01));
    fighter.flash();
    fighter.stroll(0.1,1,0);
    fighter.dispose();
});

test("players without an OO.gg avatar have a distinct neutral training model", () => {
    const neutral=createFighter({frog:0,neutral:true});
    const opponent=createFighter({frog:0});
    assert.equal(neutral.root.name,"Training avatar");
    assert.notEqual(neutral.root.name,opponent.root.name);
    const counts = root=>{let n=0;root.traverse(m=>{if(m.isMesh)n+=m.geometry.attributes.position.count});return n};
    assert.notEqual(counts(neutral.root),counts(opponent.root));
    const bearer=createBearer(1.7);
    assert.equal(bearer.root.children[0].name,"Training avatar");
    bearer.walk(.05,1,0); bearer.dispose(); neutral.dispose(); opponent.dispose();
});
