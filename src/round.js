// The rules of a Rekt Fighter bout, as plain data and pure functions: no
// renderer, no page. One browser steps the bout sixty times a second; any
// other can carry on from a snapshot of it, and the tests play whole bouts.
//
// Two sides, one fighter each at a time. A fighter walks, jumps, crouches,
// blocks by holding away, and has a jab, a kick, a sweep, an uppercut, a
// projectile and, with a full hype meter, a super. Blows that land chain
// into each other, and ten chains are combos with a name and a finisher. A
// fighter knocked out with the meter full gets back up once: they didnt
// hear no bell.
import { STYLES } from "./styles.js";

/** One step of the simulation, in seconds. */
export const STEP = 1 / 60;
/** Seconds on a round's clock. */
export const ROUND_SECONDS = 60;
/** Half the stage's width, and the most two fighters can be apart. */
export const ARENA = 5.4;
export const REACH_APART = 6.6;
/** Hype that fills the meter. */
export const FULL = 100;
/** Frames: waiting for corners, the call before a round, after a knockout. */
export const WAIT = 600;
export const INTRO = 100;
export const KO = 150;
/** What a fighter who hears no bell gets up with. */
export const SECOND_WIND = 18;

/** What a visitor can hold, as one number. */
export const BITS = {
    left: 1,
    right: 2,
    up: 4,
    down: 8,
    hit: 16,
    kick: 32,
    special: 64,
    super: 128,
};
const ATTACKS = BITS.hit | BITS.kick | BITS.special | BITS.super;

/** The roster. `shot` is what their special throws. */
export const FROGS = [
    {
        id: "pepe",
        name: "Nullstrike",
        hp: 100,
        speed: 1,
        power: 1,
        jump: 1,
        shot: "green",
    },
    {
        id: "diamond",
        name: "Diamond Hands",
        hp: 116,
        speed: 0.82,
        power: 1.18,
        jump: 0.95,
        shot: "gem",
    },
    {
        id: "rug",
        name: "Rug Puller",
        hp: 86,
        speed: 1.24,
        power: 0.92,
        jump: 1.05,
        shot: "rug",
    },
    {
        id: "moon",
        name: "Moonboy",
        hp: 94,
        speed: 1.05,
        power: 0.98,
        jump: 1.16,
        shot: "rocket",
    },
    {
        id: "bear",
        name: "The Bear",
        hp: 108,
        speed: 0.9,
        power: 1.1,
        jump: 0.96,
        shot: "red",
    },
    {
        id: "you",
        name: "You",
        hp: 100,
        speed: 1,
        power: 1,
        jump: 1,
        shot: "green",
    },
];
/** The fighter that is the visitor's own avatar, and the boss of a streak. */
export const YOU = FROGS.findIndex((frog) => frog.id === "you");
const BEAR = FROGS.findIndex((frog) => frog.id === "bear");

/**
 * Every attack: frames before it can land, frames it can land, frames to
 * recover; what it does; and the band it covers, `from` to `to` metres over
 * the attacker's feet. `low` must be blocked crouching, `high` standing.
 * `cancel`: once it lands, the next press can follow at once ("super": only
 * a throw or the super can). `lunge`: how fast a chained blow steps in.
 * New moves go at the end: a snapshot sends their place in this list.
 */
export const MOVES = {
    jab: { start: 4, active: 3, end: 8, damage: 5, stun: 16, push: 2, reach: 1.15, from: 0.8, to: 1.35, cancel: true },
    kick: { start: 8, active: 4, end: 14, damage: 9, stun: 20, push: 3.4, reach: 1.3, from: 0.6, to: 1.4, cancel: true },
    sweep: { start: 9, active: 4, end: 18, damage: 8, stun: 20, push: 2.2, reach: 1.35, from: 0, to: 0.4, low: true, drop: true },
    upper: { start: 5, active: 7, end: 22, damage: 12, stun: 22, push: 2, reach: 1.1, from: 0.5, to: 2.5, drop: true, lift: 6.4 },
    flying: { start: 4, active: 16, end: 0, damage: 9, stun: 20, push: 2.6, reach: 1.1, from: -0.1, to: 1.1, high: true, air: true },
    special: { start: 13, active: 0, end: 21 },
    cross: { start: 5, active: 3, end: 10, damage: 6, stun: 19, push: 2, reach: 1.2, from: 0.8, to: 1.4, cancel: true },
    spin: { start: 8, active: 4, end: 15, damage: 8, stun: 22, push: 2.6, reach: 1.4, from: 0.6, to: 1.6, cancel: true },
    pump: { start: 5, active: 6, end: 22, damage: 10, stun: 22, push: 1.6, reach: 1.25, from: 0.5, to: 2.5, drop: true, lift: 7, cancel: "super" },
    dump: { start: 9, active: 4, end: 20, damage: 13, stun: 24, push: 4.2, reach: 1.35, from: 0.3, to: 1.8, drop: true, lift: 3 },
    top: { start: 9, active: 5, end: 22, damage: 11, stun: 24, push: 5, reach: 1.45, from: 0.6, to: 1.8, drop: true, lift: 4.4 },
    super: { start: 14, active: 16, end: 26, damage: 30, stun: 24, push: 4.6, reach: 1.15, from: 0.1, to: 2.3, drop: true, lift: 7.6, chip: 5 },
    hook: { start: 6, active: 3, end: 12, damage: 7, stun: 21, push: 2, reach: 1.2, from: 0.8, to: 1.6, cancel: true },
    dip: { start: 8, active: 7, end: 22, damage: 11, stun: 22, push: 1.4, reach: 1.2, from: 0.2, to: 2.5, drop: true, lift: 7.2, cancel: "super" },
    bounce: { start: 6, active: 7, end: 24, damage: 11, stun: 22, push: 1.2, reach: 1.2, from: 0.5, to: 2.6, drop: true, lift: 8, cancel: "super" },
    crash: { start: 9, active: 4, end: 20, damage: 12, stun: 22, push: 3.4, reach: 1.45, from: 0, to: 0.6, low: true, drop: true, lift: 2.6 },
    squeeze: { start: 8, active: 4, end: 20, damage: 11, stun: 24, push: 6.4, reach: 1.35, from: 0.5, to: 1.5, drop: true, lift: 3 },
    ram: { start: 9, active: 6, end: 22, damage: 14, stun: 24, push: 5.6, reach: 1.2, from: 0.3, to: 1.6, drop: true, lift: 3.6, lunge: 7 },
    wreck: { start: 10, active: 5, end: 24, damage: 17, stun: 24, push: 4.8, reach: 1.45, from: 0.4, to: 1.9, drop: true, lift: 5.4, lunge: 5.4 },
};
/**
 * The combos: what to press, one after another as each blow lands (j jab, k
 * kick, d crouching kick, u crouching jab), and the move each press becomes.
 * New ones go at the end: a snapshot sends a combo's place in this list.
 */
export const COMBOS = [
    { name: "Pump it", keys: "jjj", moves: ["jab", "cross", "pump"] },
    { name: "Dump it", keys: "jjk", moves: ["jab", "cross", "dump"] },
    { name: "Triple top", keys: "kkk", moves: ["kick", "spin", "top"] },
    { name: "Rug pull", keys: "jkd", moves: ["jab", "kick", "sweep"] },
    { name: "Buy the dip", keys: "kju", moves: ["kick", "hook", "dip"] },
    { name: "Dead cat bounce", keys: "jju", moves: ["jab", "cross", "bounce"] },
    { name: "Flash crash", keys: "kkd", moves: ["kick", "spin", "crash"] },
    { name: "Short squeeze", keys: "kjj", moves: ["kick", "hook", "squeeze"] },
    { name: "Bull run", keys: "jkjk", moves: ["jab", "kick", "hook", "ram"] },
    { name: "Liquidated", keys: "jkjjk", moves: ["jab", "kick", "hook", "cross", "wreck"] },
];
/** The move at the end of every string of presses that leads somewhere. */
const ROUTES = Object.fromEntries(
    COMBOS.flatMap(({ keys, moves }) =>
        moves.map((move, i) => [keys.slice(0, i + 1), move])
    )
);
/** Every string there can be in the middle of, "" for none. */
export const CHAINS = ["", ...Object.keys(ROUTES)];
/** The projectiles: how fast, how high they fly, and what they do. */
export const SHOTS = {
    green: { speed: 6.2, y: 0.95, damage: 8, stun: 20, push: 3, chip: 1 },
    red: { speed: 6.8, y: 0.95, damage: 8, stun: 20, push: 3, chip: 1 },
    gem: { speed: 4.4, y: 0.95, damage: 11, stun: 24, push: 3.6, chip: 2 },
    rug: { speed: 7.6, y: 0.12, damage: 7, stun: 20, push: 1.6, chip: 1, low: true, drop: true },
    rocket: { speed: 8.4, y: 1.32, damage: 8, stun: 18, push: 3, chip: 1 },
};
/** Everything a fighter can be doing; a snapshot sends the index. */
export const ACTS = [
    "idle", "walk", "crouch", "jump", "block", "hurt", "fall", "down", "rise", "win",
    ...Object.keys(MOVES),
];
const PHASES = ["wait", "intro", "fight", "ko", "over"];
const FORMATS = ["solo", "duel", "relay"];
const KINDS = Object.keys(SHOTS);
/** What happened, for sound and effects; a snapshot sends the index. */
const FX = ["swing", "hit", "heavy", "block", "shot", "clash", "super", "bell", "ko", "time", "round", "jump", "land", "combo"];

const GRAVITY = 21;
/** As close as two fighters get: these are big heads. */
const GAP = 0.94;
const FREE = new Set(["idle", "walk", "crouch"]);
const SAFE = new Set(["down", "rise", "win"]);

const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
const number = (value, min, max, fallback) =>
    typeof value === "number" && Number.isFinite(value)
        ? clamp(value, min, max)
        : fallback;

/** A small seeded generator (mulberry32): the same seed, the same bout. */
export function random(seed) {
    const a = (seed + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
/** A number from any text, for `random`. */
export function seedFrom(text) {
    let h = 2166136261;
    for (const c of String(text)) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
    return h >>> 0;
}
const draw = (bout) => random((bout.seed + bout.draws++ * 7919) >>> 0);

/** The held actions of game.json as one number. */
export const maskOf = (input) =>
    Object.keys(BITS).reduce(
        (mask, name) => (input[name] > 0.45 ? mask | BITS[name] : mask),
        0
    );

function fighter(side, frog) {
    return {
        frog,
        x: side ? 1.7 : -1.7,
        y: 0,
        vx: 0,
        vy: 0,
        face: side ? -1 : 1,
        hp: FROGS[frog].hp,
        hype: 0,
        act: "idle",
        t: 0,
        stun: 0,
        held: 0,
        buf: 0,
        bufT: 0,
        landed: false,
        combo: 0,
        bell: false,
        // The presses of the string this fighter is in the middle of.
        chain: "",
    };
}

/**
 * A new bout. `teams` is two line-ups of player ids ("cpu" for nobody),
 * `frogs` the fighter each id picked. A solo bout and a duel are the best
 * of three; a relay sends in the next in line when a fighter is rekt, the
 * winner stays on, and the side with nobody left loses.
 */
export function createBout({
    id,
    seed,
    format = "solo",
    teams,
    frogs = {},
    level = 0,
    seconds = ROUND_SECONDS,
    need,
    wait = false,
}) {
    const pick = (player) =>
        FROGS[frogs[player]] ? frogs[player] : 0;
    const bout = {
        id: String(id),
        format,
        seed: seed >>> 0,
        draws: 0,
        level,
        seconds,
        need:
            need ??
            (format === "relay"
                ? Math.max(teams[0].length, teams[1].length)
                : 2),
        teams: teams.map((team) => [...team]),
        frogs: Object.fromEntries(teams.flat().map((p) => [p, pick(p)])),
        // Members whose fighter the CPU is playing right now.
        off: [],
        turn: [0, 0],
        wins: [0, 0],
        winner: null,
        phase: wait ? "wait" : "intro",
        t: 0,
        frame: 0,
        clock: seconds * 60,
        stop: 0,
        last: -1,
        f: [],
        shots: [],
        n: 0,
        fx: [],
        ai: [
            { at: 0, until: 0, mask: 0 },
            { at: 0, until: 0, mask: 0 },
        ],
    };
    bout.f = [0, 1].map((side) =>
        fighter(side, bout.frogs[active(bout, side)])
    );
    if (!wait) say(bout, "round", 0, 0, 0);
    return bout;
}

/** The player whose fighter is on the stage for `side`. */
export const active = (bout, side) =>
    bout.teams[side][bout.turn[side] % bout.teams[side].length];
/** Which side a player is on, or -1 for someone watching. */
export const sideOf = (bout, player) =>
    bout.teams.findIndex((team) => team.includes(player));
/** The number of the round being fought, from 1. */
export const roundNumber = (bout) => bout.wins[0] + bout.wins[1] + 1;

function say(bout, kind, side, x, y) {
    bout.fx.push([
        ++bout.n,
        FX.indexOf(kind),
        side,
        Math.round(x * 100),
        Math.round(y * 100),
    ]);
    if (bout.fx.length > 6) bout.fx.shift();
}
/** What happened after event number `seen`: `[{ n, kind, side, x, y }]`. */
export const newsSince = (bout, seen) =>
    bout.fx
        .filter(([n]) => n > seen)
        .map(([n, kind, side, x, y]) => ({
            n,
            kind: FX[kind],
            side,
            x: x / 100,
            y: y / 100,
        }));

/** Everyone is in their corner: call the first round. */
export function callRound(bout) {
    if (bout.phase !== "wait") return;
    bout.f = [0, 1].map((side) =>
        fighter(side, bout.frogs[active(bout, side)])
    );
    bout.phase = "intro";
    bout.t = 0;
    say(bout, "round", 0, 0, 0);
}

function set(f, act) {
    f.act = act;
    f.t = 0;
    f.landed = false;
}
const tall = (f) =>
    f.act === "crouch" || f.act === "sweep" || (f.act === "block" && f.held & BITS.down)
        ? 1.12
        : 1.7;

/** Was down held with the press, or is it by now? */
const ducking = (f) => ((f.buf | f.held) & BITS.down) > 0;

/** The attack a fresh press asks for, given what is held. */
function wanted(bout, side, f) {
    if (f.buf & BITS.super && f.hype >= FULL) return "super";
    if (f.buf & BITS.special)
        return bout.shots.some((s) => s.side === side) ? "" : "special";
    if (f.buf & BITS.hit) return ducking(f) ? "upper" : "jab";
    if (f.buf & BITS.kick) return ducking(f) ? "sweep" : "kick";
    return "";
}

/** A fresh press as a key of a combo, or "" for one that is in none. */
function keyOf(f) {
    if (f.buf & (BITS.special | BITS.super)) return "";
    if (f.buf & BITS.hit) return ducking(f) ? "u" : "j";
    if (f.buf & BITS.kick) return ducking(f) ? "d" : "k";
    return "";
}

function attack(bout, side, f, move, chain = "") {
    set(f, move);
    f.buf = f.bufT = 0;
    f.chain = ROUTES[chain] ? chain : "";
    // A chained blow steps in after the fighter it is pushing back.
    f.vx = f.chain.length > 1 ? f.face * (MOVES[move].lunge ?? 4.6) : 0;
    if (move === "super") {
        f.hype = 0;
        say(bout, "super", side, f.x, 1.2);
    } else say(bout, "swing", side, f.x, 1);
}

function control(bout, side, mask) {
    const f = bout.f[side],
        o = bout.f[1 - side],
        frog = FROGS[f.frog];
    const fresh = mask & ~f.held;
    f.held = mask;
    if (fresh & ATTACKS) {
        f.buf = (fresh & ATTACKS) | (mask & BITS.down);
        f.bufT = 8;
    } else if (f.bufT > 0 && --f.bufT === 0) f.buf = 0;
    f.t++;

    const move = MOVES[f.act];
    if (move && !move.air) {
        if (f.act === "special" && f.t === move.start) {
            const kind = frog.shot;
            bout.shots.push({
                side,
                kind,
                x: f.x + f.face * 0.75,
                dir: f.face,
                t: 0,
            });
            say(bout, "shot", side, f.x + f.face * 0.75, SHOTS[kind].y);
        }
        // The super is a run at the other fighter that ends in the sky.
        if (f.act === "super" && f.t > 6 && f.t < move.start + move.active)
            f.vx = f.face * 6.4;
        // What landed can go straight into something stronger.
        if (move.cancel && f.landed && f.buf) {
            const key = keyOf(f);
            const chain = f.chain + key;
            if (key && f.chain && ROUTES[chain])
                return attack(bout, side, f, ROUTES[chain], chain);
            const next = wanted(bout, side, f);
            const last = next === "special" || next === "super";
            if (last || (move.cancel === true && (next === "upper" || next === "sweep")))
                return attack(bout, side, f, next);
        }
        if (f.t >= move.start + move.active + move.end) set(f, "idle");
    } else if (f.act === "hurt" || f.act === "block") {
        if (f.t >= f.stun) set(f, "idle");
    } else if (f.act === "down") {
        if (f.t >= 34 && f.hp > 0) set(f, "rise");
    } else if (f.act === "rise") {
        if (f.t >= 14) set(f, "idle");
    } else if (f.act === "jump") {
        if (f.buf & (BITS.hit | BITS.kick)) {
            set(f, "flying");
            f.buf = f.bufT = 0;
            say(bout, "swing", side, f.x, f.y + 0.6);
        }
    }
    if (!FREE.has(f.act)) return;

    f.combo = 0;
    f.chain = "";
    if (o.x !== f.x) f.face = o.x > f.x ? 1 : -1;
    const next = wanted(bout, side, f);
    if (next) return attack(bout, side, f, next, keyOf(f));
    const way = (mask & BITS.right ? 1 : 0) - (mask & BITS.left ? 1 : 0);
    if (mask & BITS.up) {
        set(f, "jump");
        f.vy = 7.7 * Math.sqrt(frog.jump);
        f.vx = way * 3.3 * frog.speed;
        f.y = 0.01;
        say(bout, "jump", side, f.x, 0);
    } else if (mask & BITS.down) {
        if (f.act !== "crouch") set(f, "crouch");
        f.vx = 0;
    } else if (way) {
        if (f.act !== "walk") set(f, "walk");
        f.vx = way * frog.speed * (way === f.face ? 3.1 : 2.4);
    } else {
        if (f.act !== "idle") set(f, "idle");
        f.vx = 0;
    }
}

function travel(bout, side) {
    const f = bout.f[side];
    if (f.y > 0) {
        // Moonboy hangs in the air a little longer than anyone else.
        const float = FROGS[f.frog].id === "moon" && f.act === "jump" ? 0.82 : 1;
        f.vy -= GRAVITY * float * STEP;
        f.y += f.vy * STEP;
        if (f.y <= 0) {
            f.y = f.vy = 0;
            say(bout, "land", side, f.x, 0);
            f.vx = 0;
            set(f, f.act === "fall" ? "down" : f.act === "win" ? "win" : "idle");
        }
    } else if (f.act !== "walk" && f.act !== "super") f.vx *= 0.86;
    f.x = clamp(f.x + f.vx * STEP, -ARENA, ARENA);
}

/** Two bodies never stand in one place, nor leave each other's sight. */
function separate(bout) {
    const [a, b] = bout.f;
    const gap = b.x - a.x,
        apart = Math.abs(gap),
        way = gap < 0 ? -1 : 1;
    const solid = !SAFE.has(a.act) && !SAFE.has(b.act);
    if (solid && apart < GAP && Math.abs(a.y - b.y) < 1.1) {
        const push = (GAP - apart) / 2;
        a.x = clamp(a.x - way * push, -ARENA, ARENA);
        b.x = clamp(b.x + way * push, -ARENA, ARENA);
        // Against the ropes only one of them has room to give.
        const left = GAP - Math.abs(b.x - a.x);
        if (left > 0.001)
            if (Math.abs(a.x) >= ARENA) b.x += way * left;
            else a.x -= way * left;
    } else if (apart > REACH_APART) {
        const pull = (apart - REACH_APART) / 2;
        a.x += way * pull;
        b.x -= way * pull;
    }
}

const untouchable = (f) =>
    SAFE.has(f.act) ||
    f.hp <= 0 ||
    (f.act === "fall" && f.vy < 0) ||
    (f.act === "super" && f.t < MOVES.super.start);

/** Does the attack `f` is in the middle of reach `o` this frame? */
function reaches(f, o) {
    const move = MOVES[f.act];
    if (!move?.active || f.landed || untouchable(o)) return false;
    if (f.t < move.start || f.t >= move.start + move.active) return false;
    const ahead = (o.x - f.x) * f.face;
    return (
        ahead > -0.25 &&
        ahead <= move.reach + 0.3 &&
        f.y + move.to >= o.y &&
        f.y + move.from <= o.y + tall(o)
    );
}

const moveCount = (combo) => COMBOS[combo].moves.length;

function strike(bout, side, move, way, at) {
    const f = bout.f[side],
        o = bout.f[1 - side];
    const away = way > 0 ? BITS.right : BITS.left;
    const crouched = !!(o.held & BITS.down);
    const guard =
        o.y === 0 &&
        (FREE.has(o.act) || o.act === "block") &&
        !!(o.held & away) &&
        !(move.low && !crouched) &&
        !(move.high && crouched);
    if (guard) {
        set(o, "block");
        o.stun = Math.round(move.stun * 0.7);
        o.vx = way * move.push * 1.2;
        o.hp = Math.max(1, o.hp - (move.chip ?? 0));
        o.hype = Math.min(FULL, o.hype + 4);
        f.hype = Math.min(FULL, f.hype + 2);
        bout.stop = 4;
        say(bout, "block", 1 - side, at.x, at.y);
        return;
    }
    const scale = Math.max(0.4, 1 - o.combo * 0.16);
    const damage = Math.max(
        1,
        Math.round(move.damage * FROGS[f.frog].power * scale)
    );
    o.combo++;
    o.hp = Math.max(0, o.hp - damage);
    f.hype = Math.min(FULL, f.hype + (move === MOVES.super ? 0 : damage * 1.5));
    const airborne = o.y > 0;
    let rekt = o.hp <= 0;
    if (rekt && o.hype >= FULL && !o.bell) {
        // They didnt hear no bell.
        rekt = false;
        o.bell = true;
        o.hype = 0;
        o.hp = SECOND_WIND;
        say(bout, "bell", 1 - side, o.x, 1.4);
        bout.stop = 34;
    } else {
        o.hype = Math.min(FULL, o.hype + damage * 1.1);
        bout.stop = rekt ? 26 : damage >= 9 ? 9 : 6;
        say(
            bout,
            rekt ? "ko" : damage >= 9 ? "heavy" : "hit",
            1 - side,
            at.x,
            at.y
        );
    }
    // The whole string landed: it has a name, and it is worth some hype.
    const named = COMBOS.findIndex(
        ({ keys, moves }) => keys === f.chain && MOVES[moves.at(-1)] === move
    );
    if (named >= 0 && o.combo >= moveCount(named)) {
        f.hype = Math.min(FULL, f.hype + 8);
        say(bout, "combo", side, named, 0);
    }
    if (rekt || move.drop || airborne || o.hp === SECOND_WIND) {
        set(o, "fall");
        o.y = Math.max(o.y, 0.01);
        o.vy = rekt ? 5.6 : move.lift ?? 3.6;
        o.vx = way * (rekt ? 4.2 : move.push);
    } else {
        set(o, "hurt");
        o.stun = move.stun;
        o.vx = way * move.push * 1.5;
    }
}

function flyShots(bout) {
    for (const shot of bout.shots) {
        shot.t++;
        shot.x += shot.dir * SHOTS[shot.kind].speed * STEP;
    }
    // Two shots that meet are both gone.
    const [a, b] = bout.shots;
    if (a && b && a.side !== b.side && Math.abs(a.x - b.x) < 0.45) {
        say(bout, "clash", 0, (a.x + b.x) / 2, 1);
        bout.shots = [];
    }
    bout.shots = bout.shots.filter((shot) => {
        const kind = SHOTS[shot.kind],
            o = bout.f[1 - shot.side];
        if (Math.abs(shot.x) > ARENA + 1.2) return false;
        if (
            untouchable(o) ||
            Math.abs(shot.x - o.x) > 0.5 ||
            kind.y < o.y - 0.1 ||
            kind.y > o.y + tall(o)
        )
            return true;
        strike(bout, shot.side, kind, shot.dir, { x: shot.x, y: kind.y });
        return false;
    });
}

function endRound(bout, winners) {
    for (const side of winners) bout.wins[side]++;
    bout.last = winners.length === 1 ? winners[0] : -1;
    bout.phase = "ko";
    bout.t = 0;
    bout.shots = [];
}

function nextRound(bout) {
    const done = [0, 1].filter((side) => bout.wins[side] >= bout.need);
    if (done.length) {
        bout.phase = "over";
        bout.t = 0;
        bout.winner = done.length === 1 ? done[0] : null;
        return;
    }
    const before = bout.f;
    bout.f = [0, 1].map((side) => {
        const lost = bout.last !== side;
        if (bout.format === "relay" && lost) bout.turn[side]++;
        const next = fighter(side, bout.frogs[active(bout, side)]);
        if (bout.format === "relay" && !lost) {
            // The winner stays on, a little patched up.
            next.hp = Math.min(next.hp, before[side].hp + 22);
            next.bell = before[side].bell;
        } else if (bout.format !== "relay") next.bell = before[side].bell;
        if (bout.format !== "relay" || !lost) next.hype = before[side].hype;
        next.held = before[side].held;
        return next;
    });
    bout.phase = "intro";
    bout.t = 0;
    bout.clock = bout.seconds * 60;
    say(bout, "round", 0, 0, 0);
}

/** One sixtieth of a second. `masks` is what each side holds (BITS). */
export function stepBout(bout, masks) {
    if (bout.phase === "over") return bout;
    bout.frame++;
    if (bout.stop > 0) {
        // Everything holds for a hit; a press made now still counts.
        bout.stop--;
        bout.f.forEach((f, side) => {
            const fresh = masks[side] & ~f.held & ATTACKS;
            if (!fresh || bout.phase !== "fight") return;
            f.held |= fresh;
            f.buf = fresh | (masks[side] & BITS.down);
            f.bufT = 8;
        });
        return bout;
    }
    bout.t++;
    if (bout.phase === "wait") {
        if (bout.t >= WAIT) callRound(bout);
        return bout;
    }
    const live = bout.phase === "fight";
    for (const side of [0, 1]) control(bout, side, live ? masks[side] : 0);
    for (const side of [0, 1]) travel(bout, side);
    separate(bout);

    if (bout.phase === "intro") {
        if (bout.t >= INTRO) {
            bout.phase = "fight";
            bout.t = 0;
        }
        return bout;
    }
    if (bout.phase === "ko") {
        if (bout.t === 30 && bout.last >= 0) {
            const f = bout.f[bout.last];
            if (f.y === 0) set(f, "win");
        }
        if (bout.t >= KO) nextRound(bout);
        return bout;
    }

    // Both attacks are read before either lands: a trade hurts both.
    const landing = [0, 1].filter((side) =>
        reaches(bout.f[side], bout.f[1 - side])
    );
    const blows = landing.map((side) => {
        const f = bout.f[side],
            o = bout.f[1 - side];
        return { side, act: f.act, face: f.face, at: { x: (f.x + o.x) / 2 + f.face * 0.12, y: Math.max(0.25, Math.min(1.45, f.y + (MOVES[f.act].from + Math.min(MOVES[f.act].to, 1.5)) / 2)) } };
    });
    for (const blow of blows) {
        strike(bout, blow.side, MOVES[blow.act], blow.face, blow.at);
        if (bout.f[blow.side].act === blow.act) bout.f[blow.side].landed = true;
    }
    flyShots(bout);

    const rekt = [0, 1].filter((side) => bout.f[side].hp <= 0);
    if (rekt.length)
        endRound(bout, rekt.length === 2 ? [0, 1] : [1 - rekt[0]]);
    else if (--bout.clock <= 0) {
        const share = bout.f.map((f) => f.hp / FROGS[f.frog].hp);
        say(bout, "time", 0, 0, 1.4);
        endRound(
            bout,
            Math.abs(share[0] - share[1]) < 0.005
                ? [0, 1]
                : [share[0] > share[1] ? 0 : 1]
        );
    }
    return bout;
}

// ------------------------------------------------------------------ the CPU

/**
 * What a fighter with nobody at the controls holds this frame. `level` 0 is
 * someone's first day, 9 reads you like an order book. It decides a few
 * times a second, sooner and better the higher the level; what it likes to do
 * is its fighter's style (src/styles.js).
 */
export function cpuMask(bout, side, level = 3) {
    const plan = bout.ai[side];
    if (bout.phase !== "fight") return 0;
    const f = bout.f[side],
        o = bout.f[1 - side];
    // A jump that was meant as an attack: the kick comes on the way down.
    if (f.act !== "jump") {
        if (f.y === 0 && bout.frame - plan.at > 6) plan.fly = false;
    } else if (plan.fly && f.vy < 2 && Math.abs(o.x - f.x) < 1.7) {
        plan.fly = false;
        Object.assign(plan, { at: bout.frame, until: bout.frame + 8, mask: BITS.kick });
    }
    // A blow landed: the better it is, the more often it knows what is next.
    if (!f.chain) plan.chain = "";
    else if (f.landed && MOVES[f.act]?.cancel && plan.chain !== f.chain) {
        plan.chain = f.chain;
        const next = followUp(bout, f, o, clamp(level, 0, 9));
        if (next)
            Object.assign(plan, { at: bout.frame, until: bout.frame + 10, mask: next, then: null });
    }
    if (bout.frame >= plan.until || bout.frame < plan.at) {
        plan.at = bout.frame;
        const [mask, frames, then = null] =
            plan.then ?? decide(bout, side, clamp(level, 0, 9));
        plan.then = then;
        plan.mask = mask;
        plan.until = bout.frame + frames;
    }
    // Attacks are taps, everything else is held.
    return bout.frame - plan.at < 3 ? plan.mask : plan.mask & ~ATTACKS;
}

const PRESS = {
    j: BITS.hit,
    k: BITS.kick,
    d: BITS.down | BITS.kick,
    u: BITS.down | BITS.hit,
};
const styleOf = (f) => STYLES[FROGS[f.frog].id];
/** One of `weights`' keys, the heavier the likelier; `roll` is 0 to 1. */
function weighted(weights, roll) {
    const all = Object.entries(weights);
    let left = roll * all.reduce((sum, [, weight]) => sum + weight, 0);
    return (all.find(([, weight]) => (left -= weight) < 0) ?? all.at(-1))[0];
}
/** Full hype is a super or a second life; some would rather have the life. */
const spends = (f, o) =>
    f.hype >= FULL && (!styleOf(f).holds || f.bell || o.hp <= 25);

function followUp(bout, f, o, level) {
    if (draw(bout) > 0.06 + level * 0.09) return 0;
    if (MOVES[f.act].cancel === "super") return spends(f, o) ? BITS.super : 0;
    const open = COMBOS.filter(
        ({ keys }) => keys.length > f.chain.length && keys.startsWith(f.chain)
    );
    if (!open.length) return 0;
    const { combos } = styleOf(f);
    const at = weighted(
        open.map(({ name }) => (combos.includes(name) ? 5 : 1)),
        draw(bout)
    );
    const { keys } = open[at];
    return PRESS[keys[f.chain.length]];
}

function decide(bout, side, level) {
    const f = bout.f[side],
        o = bout.f[1 - side];
    const gap = Math.abs(o.x - f.x);
    const to = o.x > f.x ? BITS.right : BITS.left;
    const back = to === BITS.right ? BITS.left : BITS.right;
    const pace = Math.round(25 - level * 1.9 + draw(bout) * 8);
    const luck = draw(bout);
    const move = MOVES[o.act];
    const shot = bout.shots.find(
        (s) => s.side !== side && (f.x - s.x) * s.dir > 0
    );
    const style = styleOf(f);
    const guard = Math.min(0.95, (0.12 + level * 0.085) * style.guard);
    const act = (name) => {
        // Nowhere left to step back to: over the top and out.
        if ((name === "out" || name === "bait") && Math.abs(f.x + (back === BITS.right ? 0.5 : -0.5)) > ARENA)
            name = "leap";
        switch (name) {
            case "in":
                return [to, gap > 2.7 ? pace : Math.min(pace, 12)];
            case "out":
                return [back, pace];
            case "brace":
                return [back | BITS.down, pace];
            case "bait":
                return [back, 10, [to | BITS.down | BITS.kick, 16]];
            case "shot":
                return [BITS.special, 24];
            case "leap":
                return [to | BITS.up, 16];
            case "fly":
                bout.ai[side].fly = true;
                return [to | BITS.up, 16];
            case "jab":
                return [BITS.hit, 9];
            case "kick":
                return gap > 1.45 ? [to | BITS.kick, 16] : [BITS.kick, 13];
            case "sweep":
                return [BITS.down | BITS.kick, 16];
            case "upper":
                return [BITS.down | BITS.hit, 16];
            default:
                return [0, pace];
        }
    };
    if (shot && Math.abs(shot.x - f.x) < 2.4 && luck < guard) {
        if (shot.kind === "rug") return [back | BITS.down, 16];
        if (shot.kind === "rocket") return [BITS.down, 16];
        return draw(bout) < 0.5 ? [to | BITS.up, 10] : [back, 18];
    }
    if (move?.active && gap < 2 && luck < guard)
        return [move.low ? back | BITS.down : back, 14];
    // They swung at nothing, and cannot take it back yet.
    if (
        move?.end &&
        o.t >= move.start + move.active &&
        gap < 1.6 &&
        luck < (0.04 + level * 0.06) * style.punish
    )
        return act(style.counter);
    if (draw(bout) < (0.34 - level * 0.035) * style.rest) return [0, pace];
    const roll = draw(bout);
    if (o.y > 0.5 && gap < 1.5 && roll < 0.25 + level * 0.06)
        return [BITS.down | BITS.hit, 14];
    if (spends(f, o) && gap < 2.6 && roll < 0.1 + level * 0.04)
        return [BITS.super, 20];
    const band = gap > 2.7 ? style.far : gap > 1.45 ? style.mid : style.near;
    return act(weighted(band, draw(bout)));
}

/**
 * Who a visitor on a streak of `streak` wins meets next. `mine` is who they
 * look like, so nobody meets themselves.
 */
export function rivalFor(streak, mine = YOU) {
    // Every fourth fight is the Bear; the frogs come round in between.
    if (streak % 4 === 3 && mine !== BEAR) return BEAR;
    const frogs = FROGS.map((_, i) => i).filter(
        (i) => i !== mine && i !== YOU && i !== BEAR
    );
    return frogs[(streak - Math.floor(streak / 4)) % frogs.length];
}

// --------------------------------------------------------------- the channel

const cents = (value) => Math.round(value * 100);

/** The whole bout as a small array of rounded numbers, for the channel. */
export function snapshot(bout) {
    const players = bout.teams.flat();
    return [
        bout.id,
        FORMATS.indexOf(bout.format),
        bout.seed,
        bout.draws,
        bout.need,
        bout.seconds,
        PHASES.indexOf(bout.phase),
        bout.t,
        bout.frame,
        bout.clock,
        bout.stop,
        bout.winner ?? -1,
        bout.last,
        bout.wins,
        bout.turn,
        bout.teams,
        players.map((p) => bout.frogs[p]),
        players.flatMap((p, i) => (bout.off.includes(p) ? [i] : [])),
        bout.f.map((f) => [
            f.frog,
            cents(f.x),
            cents(f.y),
            cents(f.vx),
            cents(f.vy),
            f.face,
            f.hp,
            Math.round(f.hype),
            ACTS.indexOf(f.act),
            f.t,
            f.stun,
            f.held,
            f.landed ? 1 : 0,
            f.combo,
            f.bell ? 1 : 0,
            f.chain,
        ]),
        bout.shots.map((s) => [
            s.side,
            KINDS.indexOf(s.kind),
            cents(s.x),
            s.dir,
            s.t,
        ]),
        bout.n,
        bout.fx,
    ];
}

/**
 * A snapshot from the network back into a bout, or null. Nothing in it is
 * trusted: numbers are clamped, names and kinds checked.
 */
export function readSnapshot(value) {
    if (!Array.isArray(value) || value.length < 22) return null;
    const [id, format, seed, draws, need, seconds, phase, t, frame, clock, stop, winner, last, wins, turn, teams, frogs, off, f, shots, n, fx] = value;
    if (typeof id !== "string" || !/^[A-Za-z0-9_-]{6,64}$/.test(id)) return null;
    if (!FORMATS[format] || !PHASES[phase]) return null;
    const player = (p) => typeof p === "string" && p && p.length <= 64;
    if (
        !Array.isArray(teams) ||
        teams.length !== 2 ||
        !teams.every((team) => Array.isArray(team) && team.length && team.length <= 8 && team.every(player)) ||
        ![wins, turn, frogs, off, f, shots, fx].every(Array.isArray) ||
        f.length !== 2 ||
        !f.every(Array.isArray)
    )
        return null;
    const whole = (v, min, max, fallback = 0) => Math.round(number(v, min, max, fallback));
    const players = teams.flat();
    const frog = (v) => whole(v, 0, FROGS.length - 1);
    const pair = (v) => [whole(v[0], 0, 99), whole(v[1], 0, 99)];
    const bout = createBout({
        id,
        seed: number(seed, 0, 4294967295, 0),
        format: FORMATS[format],
        teams,
        frogs: Object.fromEntries(players.map((p, i) => [p, frog(frogs[i])])),
        seconds: number(seconds, 5, 600, ROUND_SECONDS),
        need: whole(need, 1, 8, 2),
    });
    Object.assign(bout, {
        draws: whole(draws, 0, 1e7),
        phase: PHASES[phase],
        t: whole(t, 0, 1e6),
        frame: whole(frame, 0, 1e8),
        clock: whole(clock, 0, 36000),
        stop: whole(stop, 0, 60),
        winner: winner === 0 || winner === 1 ? winner : null,
        last: whole(last, -1, 1, -1),
        wins: pair(wins),
        turn: pair(turn),
        off: off.slice(0, 8).map((i) => players[i]).filter(Boolean),
        f: f.map((v) => ({
            frog: frog(v[0]),
            x: number(v[1], -700, 700, 0) / 100,
            y: number(v[2], 0, 600, 0) / 100,
            vx: number(v[3], -2000, 2000, 0) / 100,
            vy: number(v[4], -3000, 3000, 0) / 100,
            face: v[5] === -1 ? -1 : 1,
            hp: whole(v[6], 0, 200),
            hype: whole(v[7], 0, FULL),
            act: ACTS[v[8]] ?? "idle",
            t: whole(v[9], 0, 1e6),
            stun: whole(v[10], 0, 120),
            held: whole(v[11], 0, 255),
            buf: 0,
            bufT: 0,
            landed: v[12] === 1,
            combo: whole(v[13], 0, 99),
            bell: v[14] === 1,
            chain: typeof v[15] === "string" && Object.hasOwn(ROUTES, v[15]) ? v[15] : "",
        })),
        shots: shots
            .slice(0, 2)
            .filter((s) => Array.isArray(s) && KINDS[s[1]])
            .map((s) => ({
                side: s[0] === 1 ? 1 : 0,
                kind: KINDS[s[1]],
                x: number(s[2], -900, 900, 0) / 100,
                dir: s[3] === -1 ? -1 : 1,
                t: whole(s[4], 0, 1e5),
            })),
        n: whole(n, 0, 1e7),
        fx: fx
            .slice(-6)
            .filter((e) => Array.isArray(e) && e.length === 5 && FX[e[1]] && e.every((v) => Number.isFinite(v)))
            .map((e) => [...e]),
    });
    return bout;
}

// ---------------------------------------------------------------- the result

/**
 * The one result a finished bout reports, from this visitor's side, or null
 * for someone who only watched. Every member's page names the same sides in
 * the same order.
 */
export function boutResult(bout, { self, name }) {
    if (bout.phase !== "over" || sideOf(bout, self) < 0) return null;
    return {
        format: bout.format,
        teams: bout.teams.map((team, side) => ({
            score: bout.wins[side],
            players: team.map((id) =>
                id === "cpu"
                    ? {
                          id: `cpu-${FROGS[bout.frogs.cpu].id}`,
                          name: FROGS[bout.frogs.cpu].name,
                          kind: "cpu",
                      }
                    : { id, name: name(id), kind: id === self ? "self" : "peer" }
            ),
        })),
        winner: bout.winner,
    };
}

/**
 * A visitor's best streak, from what the host answered for the saved key
 * `best`. What comes back is input: anything but a whole number above zero
 * is no best yet. `read` is false when the store could not be reached, so a
 * shorter streak is never written over a best that only failed to load.
 */
export function savedBest(answer) {
    const streak = Number(answer?.value?.streak);
    return {
        streak: Number.isInteger(streak) && streak > 0 ? streak : 0,
        read: Boolean(answer) && answer.outcome !== "unavailable",
    };
}

// ----------------------------------------------------------------- the plaza

/** Where visitors can walk: the plaza in front of the stage. */
export const PLAZA = { x: 10.4, near: 10.4, far: -4.6 };
/** The golden statue: [x, z, radius]. */
export const STATUE = [4.4, 8.6, 1.5];

/** Keep a walker on the plaza and out of the statue. */
export function keepOnPlaza(state) {
    state.x = clamp(state.x, -PLAZA.x, PLAZA.x);
    state.z = clamp(state.z, PLAZA.far, PLAZA.near);
    const [x, z, radius] = STATUE;
    const d = Math.hypot(state.x - x, state.z - z);
    if (d >= radius) return;
    const k = d > 1e-6 ? radius / d : 0;
    state.x = d > 1e-6 ? x + (state.x - x) * k : x - radius;
    state.z = d > 1e-6 ? z + (state.z - z) * k : z;
}
