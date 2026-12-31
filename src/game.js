// The game the page runs: screens, input, drawing, leaving. It joins the
// world (src/world.js), the fighters (src/fighters.js), the rules
// (src/round.js), who runs a bout (src/match.js) and the interface
// (src/ui.js). The lifecycle it implements is docs/games/contract.md.
//
// A visitor walks the plaza as their own avatar. When they pick a fight the
// view goes to the stage and they play one of the fighters; afterwards they
// are back on the plaza where they stood. Everything they read or press is
// the interface's: the game tells it what is true and never touches the page.
import * as THREE from "three";
import { MToonNodeMaterial } from "@pixiv/three-vrm/nodes";
import { createKTX2Loader } from "@oncyber/kit-models";
import {
    createAvatarKit,
    createPoseSender,
    loadVRM,
} from "@oncyber/avatar-kit";
import {
    CAMERA,
    GAMEPAD,
    applyCameraPose,
    arrival,
    cameraPose,
    createFollowCamera,
    phoneView,
    createJumpInput,
    createWalker,
    dragLook,
    exposeLocomotionProbe,
    turnLook,
    updateCamera,
} from "@oncyber/kit-locomotion";
import { describeArrival } from "@oncyber/game-runtime/arrival";
import { kept } from "@oncyber/game-runtime/live";
import { matchAuthority } from "@oncyber/game-runtime/roster";
import manifest from "../game.json";
import { createAvatarFighter } from "./avatarFighter.js";
import { createEffects } from "./effects.js";
import { createBearer, createFighter } from "./fighters.js";
import { createMatch } from "./match.js";
import { createMotion } from "./motion.js";
import { adopt, loadSurfaces, physical } from "./materials.js";
import { createPipeline, lightFrom, readNight } from "./pipeline.js";
import { createRenderer, readPicture } from "./renderer.js";
import {
    BITS,
    COMBOS,
    FROGS,
    FULL,
    ROUND_SECONDS,
    YOU,
    active,
    boutResult,
    keepOnPlaza,
    maskOf,
    newsSince,
    rivalFor,
    roundNumber,
    savedBest,
    seedFrom,
    sideOf,
} from "./round.js";
import { createReplay, readLine } from "./feed.js";
import { STYLES } from "./styles.js";
import { createSound } from "./sound.js";
import { createUi } from "./ui.js";
import { STAGE, createWorld } from "./world.js";

/**
 * What the host and the game hand each other outside the lifecycle, as Ace
 * does: the host sets `table` (src/table.js), `pose` (send the visitor's
 * pose to the room) and `config` before the game is made; the game sets
 * the rest. Kept for the frame (`kept`), so a live draft of this file
 * (`oncyber live`, docs/games/live.md) talks to the same host.
 */
export const bridge = kept("bridge", () => ({
    table: null,
    pose: null,
    config: {},
}));

/**
 * The visitor's best win streak, kept between visits: the key `best` under
 * `saved` in game.json. Held for the frame, like the bridge, so a live
 * draft neither reads it again nor forgets it. With it, the streak they are
 * on, which lasts as long as the visit.
 */
const best = kept("best", () => ({ streak: 0, read: false, asked: false }));
const visit = kept("visit", () => ({ streak: 0 }));

const HEIGHT = 1.75;
// Where a visitor stands on arrival: in the middle of the plaza, the stage
// straight ahead (down -z) with clear ground all the way to it.
const SPAWN = { x: 0, z: 5 };
/**
 * Everyone at the link shares the plaza: somebody who opens it stands a few
 * steps to one side or the other, not inside whoever came before.
 */
const standAside = () => ({
    x: SPAWN.x + (Math.random() - 0.5) * 6.4,
    z: SPAWN.z + (Math.random() - 0.5) * 2.4,
});
/** The lens on the stage, and the least of its width that is shown. */
const FIGHT_FOV = 40;
const CLOSE = 2.7;
const FACING = 0;
const FADE_SECONDS = 0.4;
const AVATAR_LAYER = 1;

const round2 = (value) => Math.round(value * 100) / 100;

export default function createGame(context) {
    const { graphics, services, signal } = context;
    const config = bridge.config;
    const table = bridge.table;

    const renderer = createRenderer(graphics);
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(58, 1, 0.1, 220);
    const size = { w: 0, h: 0 };

    let world = null,
        pipeline = null,
        night = null,
        lighting = null,
        bearer = null,
        effects = null,
        kit = null,
        sound = null,
        ktx = null,
        booted = false,
        trip = null,
        follow = createFollowCamera({
            yaw: FACING,
            scale: HEIGHT / 1.8,
            phone: phoneView(),
        });
    const player = new THREE.Group();
    const walker = createWalker(
        { ...SPAWN, rotation: FACING },
        { scale: HEIGHT / 1.8, constrain: keepOnPlaza }
    );
    const jump = createJumpInput();
    const spot = standAside();
    const sendPose = createPoseSender((pose) => bridge.pose?.(pose));
    const state = {
        screen: "boot",
        came: "direct",
        walked: 0,
        lift: 0,
        focus: 0,
        options: [],
        autopilot: false,
        inputPaused: false,
        clock: 0,
        tick: 0,
        // The last thing in the bout that was shown and heard.
        seen: 0,
        phase: "",
        shake: 0,
        dived: 0,
        // Who "Run it back" is waiting for, to start as soon as they are in.
        again: [],
        // The table the visitor was last told about.
        told: false,
        // Which way the stick is held on the card.
        lean: 0,
        hidden: false,
        // Seconds the result has been up: mashing must not skip it.
        read: 0,
    };
    // The fighters on the stage, made when they are first needed.
    const stage = new THREE.Group();
    stage.position.set(0, STAGE.y, STAGE.z);
    const cast = new Map();
    const shown = [null, null];
    const lens = { x: 0, wide: CLOSE, y: 0 };
    const leaving = { active: false, t: 0, done: null, marked: false };

    // The interface: what its buttons do, and the keys game.json binds, so
    // a key cap never names a key of its own.
    // Presentation-only names. The rule engine's combo order and moves are unchanged.
    const comboTitles = ["Signal Strike", "Pulse Break", "Triple Surge", "Low Sweep",
        "Skyline Uppercut", "Rebound", "Voltage Sweep", "Circuit Strike", "Overdrive", "System Break"];
    const ui = createUi({
        signal,
        name: manifest.name,
        // What to press for each combo, in the words of game.json's actions.
        combos: COMBOS.map(({ name, keys }, index) => ({
            name: comboTitles[index] ?? name,
            keys: [...keys].map(
                (key) => ({ j: ["hit"], k: ["kick"], d: ["down", "kick"], u: ["down", "hit"] })[key]
            ),
        })),
        keys: Object.fromEntries(
            Object.entries(manifest.runtime.input).map(([action, binding]) => [
                action,
                [binding.keyboard ?? []].flat()[0] ?? "",
            ])
        ),
        actions: {
            enter: () => goArrival(null),
            menu: () =>
                state.screen === "arrival" && !table.gathering && openMenu(),
            choose(index) {
                state.focus = index;
                ui.focus(index);
            },
            start: () =>
                state.options.length && choose(state.options[state.focus].id),
            join: () => goFromPlaza(),
            unjoin: () => leaveTable(),
            back: () => setScreen("arrival"),
            leave: () =>
                state.screen === "watch"
                    ? stopWatching()
                    : state.screen === "match" && leaveBout(),
            another: () => watchAnother(),
            done: () => backToPlaza(),
            next: () => nextBout(),
            lobby: () =>
                services.call("travel", "lobby", null, signal).catch(() => {}),
            avatar: () => bridge.changeAvatar?.(),
            sound: (name, step) => sound?.[name]?.(step),
        },
    });

    // -------------------------------------------------------------- the bout

    const selfId = () => table.roster.self || "self";
    const memberOf = (id) => table.roster.members.find((m) => m.id === id);
    const nameOf = (id) =>
        id === selfId()
            ? services.identity.name || "You"
            : memberOf(id)?.name || kit?.others.get(id)?.name || "Player";
    const results = (operation, value = null) =>
        services.call("results", operation, value, signal).catch((error) => {
            console.warn("[ushkee-glitch-fighters] result", error?.message ?? error);
            return null;
        });
    // Saved data goes through the host: the frame has no storage, the page
    // keeps the value (the "saved" capability in game.json).
    /** Read once, when the game is entered. What comes back is input. */
    async function readBest() {
        if (best.asked) return;
        best.asked = true;
        const answer = await services
            .call("saved", "get", { key: "best" }, signal)
            .catch(() => null);
        Object.assign(best, savedBest(answer));
    }
    /** True when this streak beat it; the new best is saved once, here. */
    function keepBest(streak) {
        if (!best.read || streak <= best.streak) return false;
        best.streak = streak;
        void services
            .call("saved", "set", { key: "best", value: { streak } }, signal)
            .catch(() => {});
        return true;
    }
    const match = createMatch({
        link: table,
        authorityOf: matchAuthority,
        self: selfId,
        onEvent(event) {
            if (event.type === "joined") {
                if (match.bout.phase !== "wait")
                    ui.notice(`${nameOf(event.id)} is back in the fight`);
            } else if (event.type === "lost") {
                table.leave();
                setScreen("arrival");
                ui.notice("The fighters left. The show is over.");
            } else if (event.type === "over") finishBout();
        },
    });

    /** The ways to play, in game.json's order: the same for everyone. */
    const options = () => manifest.party.formats;
    const SOLO = manifest.party.solo;

    // Everyone fights as their own avatar. Pepe stands in for one that is
    // missing or not there yet, and is then nobody's rival.
    const wearing = () => kit?.self.kind === "vrm";
    const nextRival = () => rivalFor(visit.streak, YOU);

    // The fight this visitor is watching: a seat at the ropes, not at the
    // table. Its bout is a replay of what the room shows (src/feed.js), and
    // its players are known by their session in the room, as on the plaza.
    let watching = null;
    /** The bout that is on the stage: the visitor's own, or the one watched. */
    const onStage = () => {
        if (state.screen !== "match" && state.screen !== "watch" && state.screen !== "results")
            return null;
        return watching ? watching.bout : match.bout;
    };
    /** Fights that can be watched, and who is in the ring in each. */
    const fights = () =>
        table.shows().flatMap(({ table: id, value }) => {
            const bout = readLine(value, id)?.bout;
            if (!bout || bout.phase === "over") return [];
            return [{ id, value, names: [0, 1].map((side) => nameOf(active(bout, side))), round: roundNumber(bout) }];
        });
    const anotherFight = () => fights().find(({ id }) => id !== watching?.table);

    function watchFight(fight = fights()[0]) {
        if (leaving.active || !booted || table.gathering || state.screen === "match") return;
        if (!fight) {
            setScreen("arrival");
            ui.notice("That fight just ended. Start the next one.");
            return;
        }
        match.clear();
        returnAvatars();
        watching = createReplay(fight.id);
        watching.push(fight.value);
        state.autopilot = false;
        state.again = [];
        state.seen = watching.bout.n;
        state.phase = watching.bout.phase;
        toStage("watch");
        ui.call("Ringside", "chalk", 1100);
    }
    function stopWatching() {
        setScreen("arrival");
    }
    function watchAnother() {
        const fight = anotherFight();
        if (fight && watching) watchFight(fight);
    }
    /** Once a frame while watching: the fight runs, ends, or goes dark. */
    function followFight(seconds) {
        watching.update(seconds);
        ui.another(!!anotherFight());
        if (watching.bout.phase === "over") {
            showResults(watching.bout);
            state.read = 0;
            setScreen("results");
        } else if (watching.ended) {
            setScreen("arrival");
            ui.notice("The fighters left. The show is over.");
        }
    }

    /** The button on the plaza's panel: start, join, or watch. */
    function goFromPlaza() {
        if (table.gathering) table.start();
        else if (table.look()) joinTable();
        else watchFight();
    }

    function choose(id) {
        if (id === SOLO) startSolo();
        else if (id === "watch") watchFight();
        else joinTable();
    }

    /** Sit at the table: the plaza shows who is in and how long is left. */
    function joinTable() {
        if (leaving.active || !booted || table.gathering) return;
        if (state.screen === "match") return;
        match.clear();
        table.join();
        setScreen("arrival");
    }
    function leaveTable() {
        state.again = [];
        table.leave();
    }

    /** Out of the plaza and onto the stage, for the bout just made. */
    function begin(id, auto = false) {
        void results("begin", { match: id });
        state.autopilot = auto;
        state.again = [];
        state.seen = 0;
        state.phase = "";
        toStage("match");
    }
    /** The camera, the visitor and the screen, ready for a bout. */
    function toStage(screen) {
        state.dived = 0;
        shown[0] = shown[1] = null;
        Object.assign(lens, { x: 0, wide: 4.6, y: 0 });
        kit.arrival.enter();
        walker.place({});
        jump.clear();
        setScreen(screen);
    }
    // A check or a bot asks for a short bout: one round decides it.
    const length = () => ({
        seconds: config.round || ROUND_SECONDS,
        need: config.round ? 1 : undefined,
    });

    function startSolo(auto = false) {
        if (leaving.active || !booted) return;
        if (state.screen === "match") leaveBout();
        match.clear();
        table.alone();
        const id = match.startSolo({
            ...length(),
            seed: seedFrom(`${trip?.id ?? ""}${Date.now()}${Math.random()}`),
            frog: YOU,
            rival: nextRival(),
            level: Math.min(9, visit.streak),
        });
        begin(id, auto);
    }

    /** The table has started: everybody on it is in the same bout. */
    function startVersus({ id, seed, late }) {
        // Still loading: `enter` asks the table for it.
        if (state.screen === "boot") return;
        if (leaving.active) return table.leave();
        // Back at a table whose bout is already over here.
        if (state.screen === "results" && match.bout?.id === id)
            return table.leave();
        const same = state.screen === "match" && match.bout?.id === id;
        match.startVersus({ ...length(), id, seed, late });
        if (!same) begin(id, !!config.autoplay);
    }

    /** Nobody sat down in time, or no room answered: on with the CPU. */
    function nobodyCame({ why }) {
        state.again = [];
        if (leaving.active || state.screen === "match" || state.screen === "results") return;
        if (!state.hidden) startSolo();
        ui.notice(
            why === "alone"
                ? "Nobody took the bet. The CPU will."
                : why === "full"
                ? "That fight is full. Warm up on the CPU."
                : "Can't reach the other fighters. The CPU is in."
        );
    }
    const offTable = [
        table.on("start", startVersus),
        table.on("alone", nobodyCame),
        table.on("result", (result) => match.conclude(result)),
        table.on("show", ({ table: id, value }) => {
            if (watching?.table === id) watching.push(value);
        }),
        table.on("dark", ({ table: id }) => {
            if (watching?.table === id) watching.close();
        }),
        table.on("dropped", ({ member }) => {
            if (match.versus && match.bout.teams.flat().includes(member.id))
                ui.notice(`${member.name} dropped. The CPU fights on for them.`);
        }),
        table.on("left", ({ member }) => {
            if (match.versus && match.bout.teams.flat().includes(member.id))
                ui.notice(`${member.name} left. The CPU fights on for them.`);
        }),
    ];

    /**
     * One step down (1) or up (-1) the card per push. A thumb never lands
     * on the middle of the stick: only a clear push counts.
     */
    function leaned() {
        const { input, pressed } = context;
        const now = input.down > 0.5 ? 1 : input.up > 0.5 ? -1 : 0;
        const before = state.lean;
        state.lean = now;
        if (now) return now === before ? 0 : now;
        // Pressed and let go within one frame.
        const tapped = (pressed.down ? 1 : 0) - (pressed.up ? 1 : 0);
        return before || input.down || input.up ? 0 : tapped;
    }

    /** Keep the plaza, the card and a bout told about who wants a fight. */
    function watchTable() {
        table.update();
        if (state.again.length && table.complete(state.again)) {
            // Everyone from the last bout is back: no need to count down.
            state.again = [];
            table.start();
        }
        const look = table.look();
        if (state.screen === "arrival") {
            const [fight] = look ? [] : fights();
            ui.queue(look ?? (fight && { live: true, names: fight.names, round: fight.round, ready: true }));
        } else if (state.screen === "menu") ui.option("versus", tableNote(look));
        const called = !!look && !look.mine;
        if (called && !state.told && state.screen !== "arrival" && state.screen !== "menu")
            ui.notice(`${look.names[0]} is looking for a fight in the arena`);
        state.told = called;
    }
    const tableNote = (look) =>
        look
            ? `${look.names[0] ?? "Someone"} is waiting: ${look.seconds}s`
            : "Two for a duel, more for a relay";

    function finishBout() {
        const bout = match.bout;
        if (!bout || state.screen !== "match") return;
        const report = boutResult(bout, { self: selfId(), name: nameOf });
        // Exactly one result for a finished bout (docs/games/results.md).
        if (report) void results("report", report);
        if (bout.format !== SOLO)
            table.finish({ id: bout.id, winner: bout.winner, wins: bout.wins });
        showResults(bout);
        state.read = 0;
        setScreen("results");
    }

    /** Out of a bout before it ends: nothing is reported, the streak goes. */
    function leaveBout() {
        const fought = match.fighting;
        if (match.format === SOLO) visit.streak = 0;
        match.leave();
        table.leave();
        if (fought) void results("abandon");
        setScreen("arrival");
    }

    function backToPlaza() {
        if (watching) return stopWatching();
        match.clear();
        table.leave();
        setScreen("arrival");
    }
    /** Straight into the next one: alone the next rival, together a rematch. */
    function nextBout() {
        if (state.screen === "results" && watching) return watchAnother();
        if (state.screen !== "results" || !match.bout) return;
        if (match.format === SOLO) return startSolo();
        const company = match.bout.teams
            .flat()
            .filter((id) => id !== selfId() && memberOf(id)?.state === "here");
        joinTable();
        state.again = company;
    }

    // ----------------------------------------------------------- the screens

    function setScreen(next) {
        state.screen = next;
        if (next === "match" || (next !== "watch" && next !== "results")) watching = null;
        if (!["match", "watch", "results"].includes(next)) returnAvatars();
        // Watching is a bout without the buttons to fight.
        ui.screen(next === "watch" ? "match" : next, { watching: next === "watch" });
    }

    /** The walkable arrival: from the lobby's view, or the follow camera. */
    function goArrival(view) {
        // From the lobby the picture has to match, so the place is fixed.
        const stand = view ? SPAWN : spot;
        const arrived = arrival(view, {
            at: stand,
            facing: FACING,
            avatarHeight: HEIGHT,
            phone: phoneView(),
        });
        follow = arrived.camera;
        walker.scale = arrived.scale;
        walker.place({
            ...stand,
            y: 0,
            rotation: arrived.avatarRotation,
        });
        jump.clear();
        state.lift = 0;
        // Crouched as the lobby left them (when it sent its view), facing
        // its camera, hands empty; they stand up on `entered`.
        kit.arrival.stage(view);
        kit.self.motion = {};
        setScreen("arrival");
        placeCamera();
    }

    function openMenu() {
        const [fight] = fights();
        state.options = fight
            ? [...options(), { id: "watch", label: "Watch a fight" }]
            : options();
        state.focus = 0;
        // Still walking as it opens is not a choice.
        leaned();
        const rival = FROGS[nextRival()];
        ui.menu({
            options: state.options.map((format) => ({
                id: format.id,
                label: format.label,
                note:
                    format.id === "watch"
                        ? `${fight.names.join(" against ")}, round ${fight.round}`
                        : format.id === SOLO
                        ? visit.streak
                            ? `${visit.streak} in a row. Next: ${rival.name}, ${STYLES[rival.id].name}`
                            : `First up: ${rival.name}, ${STYLES[rival.id].name}`
                        : tableNote(table.look()),
            })),
            focus: state.focus,
            note: wearing()
                ? "You fight as your own avatar. Gloves on."
                : bridge.changeAvatar
                ? "No avatar selected. A training fighter will stand in. Choose Avatar to change."
                : "No avatar selected. A training fighter will stand in.",
        });
        walker.place({});
        setScreen("menu");
    }

    const ownerName = (bout, side) => {
        const id = active(bout, side);
        const frog = FROGS[bout.frogs[id]].name;
        if (id === "cpu") return frog;
        return bout.off.includes(id) ? `${nameOf(id)} (CPU)` : nameOf(id);
    };

    function showResults(bout) {
        const mine = sideOf(bout, selfId());
        const solo = bout.format === SOLO;
        const outcome =
            bout.winner === null ? "draw" : bout.winner === mine ? "won" : "lost";
        let isNew = false,
            line = "";
        if (solo) {
            visit.streak = outcome === "won" ? visit.streak + 1 : outcome === "draw" ? visit.streak : 0;
            isNew = keepBest(visit.streak);
            line = isNew
                ? `New best streak: ${visit.streak}`
                : best.streak
                ? `Best streak: ${best.streak}`
                : "";
        }
        const names = [0, 1].map((side) =>
            bout.teams[side].length > 1
                ? `${nameOf(bout.teams[side][0])} +${bout.teams[side].length - 1}`
                : bout.teams[side][0] === "cpu"
                ? FROGS[bout.frogs.cpu].name
                : nameOf(bout.teams[side][0])
        );
        const next = FROGS[nextRival()];
        const rival = `${next.name}, ${STYLES[next.id].name},`;
        ui.results({
            state: mine < 0 ? "draw" : outcome,
            title:
                mine < 0
                    ? bout.winner === null
                        ? "Draw"
                        : `${names[bout.winner]} wins`
                    : { won: "VICTORY", lost: "DEFEAT", draw: "DRAW" }[outcome],
            text:
                mine < 0
                    ? "Thanks for watching from ringside."
                    : outcome === "won"
                    ? solo
                        ? `${visit.streak} in a row. ${rival} is next.`
                        : "Your corner takes it."
                    : outcome === "lost"
                    ? solo
                        ? "Streak ended. Enter again to set a new record."
                        : "Train, adapt and challenge again."
                    : "The match ends in a draw.",
            corners: [0, 1].map((side) => ({
                frog: faceOf(bout, bout.teams[side][0]),
                name: names[side],
                score: bout.wins[side],
                mine: side === mine,
            })),
            best: line,
            isNew,
            next: mine < 0 ? (watching && anotherFight() ? "Watch another" : "") : solo && outcome === "won" ? "Next fight" : "Run it back",
        });
        if (mine >= 0) sound[outcome === "won" ? "win" : "lose"]();
    }

    /** What just happened in the bout, once each: seen, heard, called out. */
    function tellNews(bout) {
        let before = "";
        for (const news of newsSince(bout, state.seen)) {
            state.seen = news.n;
            effects.show(news);
            sound[news.kind]?.();
            const { kind, side } = news;
            if (["hit", "heavy", "ko", "bell"].includes(kind)) {
                shown[side]?.flash();
                state.shake = Math.max(state.shake, { hit: 0.05, heavy: 0.12, ko: 0.34, bell: 0.26 }[kind]);
                world.cheer({ hit: 0.12, heavy: 0.35, ko: 1, bell: 1 }[kind]);
                ui.combo(1 - side, bout.f[side].combo);
            }
            if (kind === "round") {
                world.ring();
                const last = bout.wins[0] === bout.need - 1 && bout.wins[1] === bout.need - 1;
                ui.call(last && bout.need > 1 ? "Final round" : `Round ${roundNumber(bout)}`, "chalk", 1000);
            } else if (kind === "bell") ui.call("SECOND WIND", "coin", 1900);
            else if (kind === "ko") {
                const perfect = bout.f[1 - side].hp >= FROGS[bout.f[1 - side].frog].hp;
                ui.call(perfect ? "PERFECT KO" : "KNOCKOUT", "down", 1700);
            } else if (kind === "time") ui.call("TIME UP", "chalk", 1700);
            else if (kind === "super") {
                state.dived = 0.5;
                ui.call("POWER BURST", "up", 800);
            } else if (kind === "combo") {
                world.cheer(0.7);
                // A knockout, or a second wind, is the bigger news.
                const called = comboTitles[news.x] ?? COMBOS[news.x]?.name;
                if (called && bout.phase === "fight" && before !== "bell")
                    ui.call(called, "coin", 950);
            }
            before = kind;
        }
        if (bout.phase !== state.phase) {
            if (bout.phase === "fight" && state.phase === "intro") {
                ui.call("FIGHT", "up", 700);
                sound.fight();
            } else if (bout.phase === "wait") {
                // Usually everyone is there at once: then there is no wait.
                if (bout.t < 40) return;
                ui.call("Waiting for corners", "chalk", 9500);
            }
            state.phase = bout.phase;
        }
    }

    // The interface is told every frame; it redraws only what changed.
    function drawHud(bout) {
        for (const side of [0, 1]) {
            const f = bout.f[side],
                frog = FROGS[f.frog];
            ui.side(side, {
                name: ownerName(bout, side),
                frog: faceOf(bout, active(bout, side)),
                hp: f.hp / frog.hp,
                hype: f.hype / FULL,
                won: Math.min(bout.need, bout.wins[side]),
                need: bout.need,
            });
        }
        ui.clock(Math.ceil(bout.clock / 60));
    }

    /** A player's own avatar, once it is loaded. */
    function avatarOf(id) {
        // The plaza knows the others by their session in the room.
        const avatar =
            id === selfId()
                ? kit.self
                : kit.others.get(memberOf(id)?.session ?? id)?.avatar;
        return avatar?.kind === "vrm" ? avatar : null;
    }
    /** The avatar on the stage for `side`, or null when a frog is. */
    const avatarFor = (bout, side) =>
        bout.f[side].frog === YOU ? avatarOf(active(bout, side)) : null;
    /** Whose face stands for a player: the one that is drawn. */
    const faceOf = (bout, id) => {
        const frog = bout.frogs[id];
        return FROGS[frog].id;
    };
    /** The engine slot that is drawn: a separate neutral model stands in for a missing avatar. */
    const frogFor = (bout, side) =>
        bout.f[side].frog === YOU ? 0 : bout.f[side].frog;

    /** The fighter for a corner: the same body for as long as it is up. */
    function castFor(bout, side) {
        const avatar = avatarFor(bout, side);
        if (avatar) {
            const name = `you:${active(bout, side)}`;
            let fighter = cast.get(name);
            // Someone who left and came back has a new body.
            if (fighter && fighter.avatar !== avatar) {
                fighter.dispose();
                stage.remove(fighter.root);
                fighter = null;
            }
            if (!fighter) {
                fighter = createAvatarFighter({
                    avatar,
                    glove: side ? 0x2f62d8 : 0xe8352e,
                });
                cast.set(name, fighter);
                stage.add(fighter.root);
            }
            return fighter;
        }
        const frog = frogFor(bout, side);
        const twin =
            side === 1 && bout.f[0].frog !== YOU && bout.f[1].frog !== YOU && frogFor(bout, 0) === frog;
        const neutral = bout.f[side].frog === YOU;
        const name = neutral ? `training:${side}` : `${frog}:${twin ? 1 : 0}`;
        let fighter = cast.get(name);
        if (!fighter) {
            fighter = createFighter({ frog, alt: twin, neutral });
            cast.set(name, fighter);
            stage.add(fighter.root);
        }
        return fighter;
    }

    /** Borrowed avatars go back to the plaza. */
    function returnAvatars() {
        for (const fighter of cast.values()) fighter.release?.();
    }

    function drawBout(seconds, bout) {
        const now = [castFor(bout, 0), castFor(bout, 1)];
        for (const fighter of cast.values())
            fighter.root.visible = now.includes(fighter);
        now.forEach((fighter, side) => {
            const f = bout.f[side];
            const { position } = fighter.root;
            // A new face steps in where it stands; after that it glides, so
            // a follower's corrections do not show as jumps.
            const k = shown[side] === fighter ? 1 - Math.exp(-38 * seconds) : 1;
            shown[side] = fighter;
            position.x += (f.x - position.x) * k;
            position.y += (f.y - position.y) * Math.min(1, k * 1.2);
            position.z = side ? -0.06 : 0.06;
            fighter.update(
                seconds,
                {
                    act: f.act,
                    t: f.t,
                    vx: f.vx,
                    vy: f.vy,
                    face: f.face,
                    low: (f.held & BITS.down) > 0,
                },
                { still: bout.stop > 0 }
            );
        });
        // The blow that stops time holds its sparks in the air as well.
        effects.update(bout.stop > 0 ? seconds * 0.35 : seconds, bout);
    }

    /** The camera for a bout: side on, both fighters in, close when it can be. */
    function filmBout(seconds, bout) {
        const [a, b] = bout.f;
        const k = 1 - Math.exp(-6 * seconds);
        const wide = Math.max(CLOSE, Math.abs(a.x - b.x) / 2 + 1.35);
        lens.x += ((a.x + b.x) / 2 - lens.x) * k;
        lens.wide += (wide - lens.wide) * k;
        lens.y += (Math.max(a.y, b.y) * 0.32 - lens.y) * k;
        state.shake = Math.max(0, state.shake - seconds * 0.75);
        state.dived = Math.max(0, state.dived - seconds);
        const phone = camera.aspect < 0.8;
        const fov = phone ? 56 : FIGHT_FOV;
        const half = Math.tan((fov * Math.PI) / 360);
        const zoom = lens.wide * (1 - state.dived * 0.3);
        const back = Math.max(4.6, zoom / (half * camera.aspect));
        const jolt = state.shake * state.shake * 3;
        const quake = (n) => Math.sin(state.clock * 71 * n + n) * jolt;
        // The bars have the top of the view and a phone's thumbs the bottom.
        const y = STAGE.y + (phone ? 0.5 : 0.98) + lens.y;
        camera.position.set(lens.x + quake(1), y + 0.42 + quake(1.3), STAGE.z + back);
        camera.lookAt(lens.x + quake(1.1), y + quake(0.9), STAGE.z);
        world.shade(lens.x, STAGE.z, 5.5);
        pipeline.aim(back, 1);
        if (camera.fov !== fov) {
            camera.fov = fov;
            camera.updateProjectionMatrix();
        }
    }

    // -------------------------------------------------------------- the frame

    function resize() {
        const w = Math.max(1, Math.round(graphics.width));
        const h = Math.max(1, Math.round(graphics.height));
        if (w === size.w && h === size.h) return false;
        size.w = w;
        size.h = h;
        pipeline.resize(w, h, graphics.pixelRatio);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        return true;
    }

    function placeCamera() {
        // The pose being drawn, as the avatar is: aimed at `walker.state`
        // (whole steps) the avatar shakes against the view at 120 Hz.
        const feet = walker.shown;
        // The camera follows the ground under the visitor, not a jump.
        applyCameraPose(
            camera,
            cameraPose(follow, { x: feet.x, y: 0, z: feet.z }, size.w || 1280)
        );
        world.shade(feet.x, feet.z, 8);
        pipeline.aim(9, 0);
    }

    function placePlayer(pose) {
        player.position.set(pose.x, pose.y, pose.z);
        // The walker's heading has 0 facing -z; the bodies face +z.
        player.rotation.y = pose.rotation + Math.PI;
    }

    /** The scene; while leaving, the world under a black veil and the avatar alone on top. */
    function render(seconds = 0) {
        if (!leaving.active) return pipeline.render(seconds);
        const t = Math.max(0, Math.min(1, leaving.t / FADE_SECONDS));
        const fade = t * t * (3 - 2 * t);
        if (!leaving.marked) {
            leaving.marked = true;
            player.traverse((o) => o.layers.enable(AVATAR_LAYER));
            // Lights only reach objects on a layer they share.
            scene.traverse((o) => o.isLight && o.layers.enable(AVATAR_LAYER));
        }
        pipeline.leave(fade);
        if (fade >= 1 && leaving.done) {
            const done = leaving.done;
            leaving.done = null;
            done(departureShot());
        }
    }

    /** Feet to the top of what is drawn of the visitor, in metres. */
    function visibleHeight() {
        if (kit.self.kind !== "vrm") return HEIGHT;
        const box = new THREE.Box3().setFromObject(kit.self.root);
        const height = box.max.y - player.position.y;
        return height >= 0.5 && height <= 4 ? height : HEIGHT;
    }

    /** What is on screen in the arrival state, for the page (docs/games/departure.md). */
    function departureShot() {
        const target = new THREE.Vector3();
        camera.getWorldDirection(target).multiplyScalar(5).add(camera.position);
        const p = (v) => ({ x: v.x, y: v.y, z: v.z });
        return {
            camera: {
                position: p(camera.position),
                target: p(target),
                fov: camera.fov,
            },
            avatar: {
                feet: { x: player.position.x, y: 0, z: player.position.z },
                yaw: walker.state.rotation,
                height: visibleHeight(),
            },
        };
    }

    /**
     * Leaving: back to the arrival state wherever the visitor was (a bout
     * left this way reports nothing), standing still in third person with
     * the lobby's follow camera, the interface hidden, the world fading to
     * black around the avatar.
     */
    function stageDeparture() {
        if (leaving.active)
            return new Promise((resolve) => resolve(departureShot()));
        if (state.screen === "match") {
            const fought = match.fighting;
            match.leave();
            if (fought) void results("abandon");
        } else match.clear();
        table.leave();
        setScreen("arrival");
        ui.queue(null);
        stage.visible = false;
        player.visible = kit.group.visible = true;
        walker.place({ y: 0 });
        jump.clear();
        state.lift = 0;
        if (kit.arrival.phase !== "standing") kit.arrival.stage(null);
        kit.self.motion = {};
        follow = createFollowCamera({
            yaw: follow.yaw,
            scale: walker.scale,
            phone: phoneView(),
        });
        resize();
        placePlayer(walker.state);
        placeCamera();
        // One step of the body so it stands at rest, then it holds still.
        kit.update(0.3, camera);
        bearer.walk(0, 0, 0);
        leaving.active = true;
        leaving.t = 0;
        return new Promise((resolve) => {
            leaving.done = resolve;
            render();
        });
    }

    function update(seconds) {
        state.clock += seconds;
        resize();
        if (leaving.active) {
            leaving.t += seconds;
            return render();
        }
        watchTable();
        const { input, pressed, deltas } = context;
        const screen = state.screen;
        // Stay put until standing (the kit stands the avatar up on `entered`).
        const still = kit.arrival.crouch > 0 || state.inputPaused;
        const walking = screen === "arrival" && !still;

        if (screen === "title") {
            if (pressed.hit) goArrival(null);
        } else if (screen === "arrival") {
            const look = still ? null : table.look();
            if (pressed.kick && (look ? look.ready : !still)) goFromPlaza();
            else if (table.gathering) {
                if (pressed.back) leaveTable();
            } else if (pressed.hit && !still) openMenu();
        } else if (screen === "menu") {
            const count = state.options.length;
            const turn = leaned();
            if (turn && count > 1) {
                state.focus = (state.focus + turn + count) % count;
                ui.focus(state.focus);
                sound.move();
            }
            if (pressed.back) setScreen("arrival");
            else if (pressed.hit && count) choose(state.options[state.focus].id);
        } else if (screen === "results") {
            state.read += seconds;
            if (state.read < 0.9) {
                /* still landing */
            } else if (pressed.hit || pressed.back) backToPlaza();
            else if (pressed.kick && (match.fighting || watching)) nextBout();
        } else if (screen === "watch") {
            if (pressed.back) stopWatching();
            else if (pressed.kick) watchAnother();
        }

        // Walk, run, jump and look, as in the lobby (docs/games/locomotion.md).
        let strafe = 0,
            forward = 0,
            running = false;
        if (walking) {
            const keys = (input.turnLeft ?? 0) - (input.turnRight ?? 0);
            turnLook(
                follow,
                keys * CAMERA.keyTurnRate * seconds +
                    (bridge.touchTurn?.(seconds) ?? 0)
            );
            if (deltas.lookX || deltas.lookY)
                dragLook(follow, deltas.lookX * 100, deltas.lookY * 100);
            if (input.lookX || input.lookY)
                turnLook(
                    follow,
                    -input.lookX * GAMEPAD.lookYawRate * seconds,
                    input.lookY * GAMEPAD.lookPitchRate * seconds
                );
            if (pressed.jump) jump.queue();
            strafe = input.right - input.left;
            forward = input.down - input.up;
            running = input.run > 0;
        }
        const moving = Math.abs(strafe) + Math.abs(forward) > 0.05;
        updateCamera(follow, seconds, moving);
        const from = { x: walker.state.x, z: walker.state.z };
        const pose = walker.advance(seconds, {
            strafe,
            forward,
            yaw: follow.yaw,
            running,
            jump: walking && jump.read(seconds),
        });
        if (screen === "arrival")
            state.walked += Math.hypot(
                walker.state.x - from.x,
                walker.state.z - from.z
            );
        state.lift = pose.y;
        placePlayer(pose);
        const pace = walker.speed();
        kit.self.motion = pose.floor
            ? { speed: pace }
            : {
                  air: true,
                  speed: pace,
                  // The second jump flips and a long drop falls, as in the lobby.
                  jumps: walker.state.jumpCount,
                  vy: walker.state.vy,
              };

        // The bout: what is held goes in, what happened comes out.
        if (state.screen === "match") {
            const mask = state.inputPaused
                ? 0
                : maskOf({
                      ...input,
                      left: Math.max(input.left, input.turnLeft ?? 0),
                      right: Math.max(input.right, input.turnRight ?? 0),
                      up: Math.max(input.up > 0.7 ? 1 : 0, input.jump),
                      down: input.down > 0.6 ? 1 : 0,
                  });
            match.hold(mask);
            match.update(seconds, state.autopilot);
        }
        if (state.screen === "watch") followFight(seconds);
        const bout = onStage();
        stage.visible = !!bout;
        // The stage is all there is to see in a bout; the plaza waits.
        player.visible = kit.group.visible = !bout;
        if (bout) {
            tellNews(bout);
            drawBout(seconds, bout);
            if (state.screen !== "results") {
                drawHud(bout);
                const low = Math.min(...bout.f.map((f) => f.hp / FROGS[f.frog].hp));
                sound.beat(Math.max(0, 1 - low * 1.6));
            }
            filmBout(seconds, bout);
        } else placeCamera();
        kit.update(seconds, camera);
        bearer.root.visible = kit.self.kind !== "vrm";
        bearer.walk(seconds, pose.floor ? pace : 0, kit.arrival.crouch);
        world.update(seconds);

        // Name tags come and go with the party.
        if (state.tick++ % 30 === 0) adopt(kit.group);
        sendPose(kit.pose(pose, pose.rotation));
        render(seconds);
    }

    // `pnpm games:check` walks here and compares the pace with the lobby's.
    exposeLocomotionProbe(
        () =>
            state.screen === "arrival" && !leaving.active && booted
                ? walker
                : null,
        () => {
            if (!booted || leaving.active || state.screen === "arrival") return;
            if (state.screen === "match") leaveBout();
            else match.clear();
            goArrival(null);
        }
    );

    // -------------------------------------------------------------- lifecycle

    async function prepare() {
        // The backend must be ready before model decoders ask about texture formats.
        await renderer.init();
        // The page shows it, in the game's words.
        const progress = (value, label) =>
            context.loading.progress(value, label);
        progress(0.1, "Opening Crimson Voltage…");
        const [photo, maps] = await Promise.all(
            ["look/night-city.hdr", "look/surfaces.webp"].map((path) => services.asset(path, signal))
        );
        night = readNight(photo);
        loadSurfaces(await readPicture(maps));
        const phone = phoneView();
        world = createWorld({ photo: night, phone });
        scene.add(world.group);
        scene.fogNode = world.haze;
        const around = world.surroundings();
        lighting = lightFrom(renderer, around);
        around.userData.dispose();
        scene.environment = lighting.texture;
        scene.environmentIntensity = 0.62;
        pipeline = createPipeline({
            renderer,
            scene,
            camera,
            layer: AVATAR_LAYER,
            sun: world.key,
            phone,
            calm: !!config.calm,
        });
        bearer = createBearer(HEIGHT);
        kit = createAvatarKit({
            services,
            // The batched name tags use a WebGL-only shader.
            nameTagMode: "sprite",
            // Preview the fitted body without moving the camera.
            onWear() {
                if (!booted || leaving.active) return;
                bearer.root.visible = false;
                render();
            },
            // Avatars move with the lobby's own clips, which the page
            // hands over (`services.motion`, wired in host.js). These made
            // in code (motion.js) only stand in where a page hands none.
            motion: async () => createMotion(),
            // Oncyber avatars may carry compressed textures.
            load: (bytes) => {
                // The same loader reads your own models' KTX2 textures:
                // createModelLoader(renderer) in @oncyber/kit-models.
                ktx ??= createKTX2Loader(renderer);
                return loadVRM(bytes, {
                    ktx2: ktx,
                    mtoonMaterialType: MToonNodeMaterial,
                }).then(physical);
            },
            height: HEIGHT,
            // This game's forward is -z; the kit's avatars face +z.
            heading: Math.PI,
            // A visitor with no avatar is Pepe himself, not the kit's stand-in.
            standIn: false,
            signal,
        });
        player.add(kit.self.root, bearer.root);
        effects = createEffects({ few: phoneView(), calm: !!config.calm });
        stage.add(effects.group);
        stage.visible = false;
        scene.add(player, kit.group, stage);
        sound = createSound(context.audio);
        progress(0.4, "Preparing fighters…");
        setScreen("boot");
        resize();
        placePlayer(walker.state);
        placeCamera();
        // The first two on the card are ready before anyone picks a fight.
        for (const frog of [0, 1]) {
            const fighter = createFighter({ frog });
            cast.set(`${frog}:0`, fighter);
            stage.add(fighter.root);
        }
        stage.visible = true;
        // A bout, as it will be: so that no shader is made in the middle of
        // one, and the picture is one this machine can draw in time.
        [...cast.values()].forEach(({ root }, side) => root.position.setX(side ? 1 : -1));
        camera.fov = FIGHT_FOV;
        camera.updateProjectionMatrix();
        camera.position.set(0, STAGE.y + 1.4, STAGE.z + 4.8);
        camera.lookAt(0, STAGE.y + 0.98, STAGE.z);
        world.update(0);
        world.shade(0, STAGE.z, 5.5);
        pipeline.aim(4.8, 1);
        await pipeline.settle();
        stage.visible = false;
        progress(0.7, "Finding your avatar…");
        // The visitor's own avatar; the bearer is the fallback.
        await Promise.race([
            kit.loadSelf(),
            new Promise((r) => setTimeout(() => r(false), 15000)),
        ]);
        progress(1, "Ready");
        booted = true;
        // The first frame: the plaza is on the canvas before the host
        // says `first-frame` and `ready`.
        bearer.root.visible = kit.self.kind !== "vrm";
        world.update(0);
        placeCamera();
        await pipeline.warm();
    }

    function enter(continuity) {
        trip = continuity.trip ?? null;
        state.came = continuity.arrival?.from === "lobby" ? "lobby" : "direct";
        ui.lobby(config.embedded);
        // Changing avatar: the page's picker (the host's `connectAvatar`).
        // No page, no picker, no button.
        ui.avatar(!!bridge.changeAvatar);
        // Nothing waits for it: the best is shown when a bout ends.
        void readBest();

        if (state.came === "lobby") goArrival(continuity.arrival.view);
        else if (config.autoplay) {
            // A check's own match (game.json "results"): straight in.
            goArrival(null);
            startSolo(true);
        } else {
            // A direct visit: the title card over the plaza.
            goArrival(null);
            setScreen("title");
        }
        // Back from a reload in the middle of a bout: straight into it.
        const bout = table.resume();
        if (bout) startVersus(bout);
        resize();
        render();
    }

    /** The party the visitor travels with; the table is where fights start. */
    function party(next) {
        trip = next;
    }

    bridge.peers = (players) => kit?.setPeers(players);
    // The visitor chose another avatar in the page's picker: wear it in
    // place (Pepe steps aside once an avatar is on).
    bridge.wear = (ref) => kit?.wear(ref);
    bridge.entered = () => kit?.arrival.enter();
    // Whether the graphics card needs a pause between frames (pacing.js).
    bridge.rests = () => !!pipeline?.facts().rest;
    bridge.stageDeparture = stageDeparture;
    bridge.redraw = () => {
        if (!booted) return;
        resize();
        if (!stage.visible) placeCamera();
        render();
    };
    // Neither a bout between people nor the wait for one stops for a tab.
    bridge.versus = () => match.versus || table.gathering || state.screen === "watch";
    bridge.soloMatch = () => state.screen === "match" && !match.versus;
    bridge.away = (hidden) => {
        state.hidden = hidden;
        match.away(hidden);
    };

    // What a pause keeps, and what a live draft (docs/games/live.md) is
    // handed from the version before it: where the visitor stands and
    // looks. A draft starts the bout over; the visitor keeps their place.
    function suspend() {
        const { x, z, rotation } = walker.state;
        return {
            screen: state.screen,
            at: { x, z, rotation },
            yaw: follow.yaw,
        };
    }
    function restore(saved, how) {
        // A pause: the bout, the walker and the camera are all still in
        // memory, as they were.
        const at = saved?.at;
        if (!how?.handed || !at) return;
        // A new version of the game, made from a draft: past the title the
        // visitor had already left, standing where they stood, looking
        // where they looked. They may not have taken a step yet, so this
        // goes by who saved the state, never by whether anything moved.
        if (state.screen === "title" && saved.screen !== "title")
            goArrival(null);
        if (state.screen !== "arrival") return;
        walker.place({ x: at.x, z: at.z, rotation: at.rotation });
        follow = createFollowCamera({
            yaw: Number.isFinite(saved.yaw) ? saved.yaw : follow.yaw,
            scale: walker.scale,
            phone: phoneView(),
        });
        placePlayer(walker.state);
        placeCamera();
    }

    function inputPaused(paused) {
        state.inputPaused = paused;
        // A walker keeps gliding after its keys are let go: stop it dead.
        if (paused) walker.place({});
    }

    function inspect() {
        const facts = kit ? kit.inspect() : {};
        const bout = watching ? watching.bout : match.bout;
        const mine = bout ? sideOf(bout, selfId()) : -1;
        const own = Math.max(0, mine);
        const feet = walker.state;
        const middle = new THREE.Vector3(feet.x, HEIGHT * 0.5, feet.z).project(
            camera
        );
        return {
            booted,
            backend: renderer.backend.isWebGPUBackend ? "webgpu" : "webgl2",
            screen: state.screen,
            position: [round2(feet.x), round2(feet.z)],
            // While arriving: the handoff as it is drawn this frame.
            arrival:
                state.screen === "arrival" && kit
                    ? describeArrival({
                          camera: camera.position,
                          fov: camera.fov,
                          avatar: { x: feet.x, y: 0, z: feet.z },
                          avatarForward: {
                              x: -Math.sin(feet.rotation),
                              z: -Math.cos(feet.rotation),
                          },
                          avatarHeight: HEIGHT,
                          crouched: kit.arrival.crouch > 0,
                          handsEmpty: kit.arrival.handsEmpty,
                      })
                    : null,
            came: state.came,
            standing: kit ? kit.arrival.crouch === 0 : false,
            walked: state.walked > 0.5,
            partySize: trip ? trip.size : 1,
            options: options()
                .map((format) => format.id)
                .join(","),
            choice: state.screen === "menu" ? state.options[state.focus].id : "",
            format: bout?.format ?? "",
            role: watching ? "spectator" : match.role,
            fights: fights().length,
            table: table.gathering ? "gathering" : table.look() ? "waiting" : "",
            phase: bout ? bout.phase : "idle",
            fighting: bout ? bout.phase === "fight" : false,
            frog: FROGS[bout && mine >= 0 ? bout.f[mine].frog : YOU].id,
            rival: bout ? FROGS[bout.f[1 - own].frog].id : "",
            act: bout ? bout.f[own].act : "",
            hp: bout ? bout.f[own].hp : 0,
            rivalHp: bout ? bout.f[1 - own].hp : 0,
            hype: bout ? Math.round(bout.f[own].hype) : 0,
            wins: bout ? bout.wins[own] : 0,
            losses: bout ? bout.wins[1 - own] : 0,
            left: bout ? Math.ceil(bout.clock / 60) : 0,
            players: bout ? bout.teams.flat().filter((id) => id !== "cpu").length : 0,
            streak: visit.streak,
            best: best.streak,
            leaving: leaving.active,
            quality: pipeline ? pipeline.facts().quality : "",
            drawScale: pipeline ? Math.round(pipeline.facts().scale * 100) / 100 : 1,
            ...facts,
            // Pepe stands in until (or unless) the avatar loads.
            avatarSelf:
                facts.avatarSelf === "none" ? "stand-in" : facts.avatarSelf,
            avatarSelfInFrame:
                facts.avatarSelf === "none"
                    ? Math.abs(middle.x) <= 1 &&
                      Math.abs(middle.y) <= 1 &&
                      middle.z < 1
                    : facts.avatarSelfInFrame,
        };
    }

    function dispose() {
        match.dispose();
        offTable.forEach((stop) => stop());
        table.leave();
        ui.dispose();
        sound?.dispose();
        returnAvatars();
        kit?.dispose();
        bearer?.dispose();
        effects?.dispose();
        for (const fighter of cast.values()) fighter.dispose();
        world?.dispose();
        ktx?.dispose();
        pipeline?.dispose();
        lighting?.dispose();
        night?.dispose();
        renderer.dispose();
        for (const key of [
            "peers",
            "entered",
            "stageDeparture",
            "redraw",
            "versus",
            "soloMatch",
            "away",
        ])
            delete bridge[key];
    }

    return {
        prepare,
        enter,
        update,
        suspend,
        restore,
        dispose,
        inspect,
        party,
        inputPaused,
    };
}
