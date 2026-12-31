// The interface's parts and how they move: the title, the fight card,
// the bars of a bout, the announcer, the round-over card. The game sends it
// values (ui.side, ui.clock, ui.call) and hears what is pressed through
// callbacks. The layout is ui.html, the look ui.css.
import {
    burst,
    enter,
    installSprings,
    leave,
    meter,
    pop,
    setState,
    shake,
    stagger,
} from "@oncyber/game-ui/juice";
import css from "./ui.css?inline";
import markup from "./ui.html?raw";

const COINS = ["var(--coin)", "var(--coin-hi)", "var(--up)"];

/** HUD insignia colors. The original engine IDs remain stable for compatibility. */
const PAINT = {
    pepe: ["#ed5068", "#573b50", "#f4c6b9"],
    diamond: ["#67d8e9", "#1c404c", "#a7faff"],
    rug: ["#b5a2ff", "#383251", "#eee4ff"],
    moon: ["#f6d071", "#4d4430", "#fff1bd"],
    bear: ["#ff435b", "#572330", "#ffa0ac"],
    you: ["#f7eee6", "#3c4455", "#f47321"],
};
const FACES = { you: "#gf-player" };
/** What the touch buttons say, for a phone, which has no keys to name. */
const TOUCH = { hit: "Hit", kick: "Kick", down: "Down" };

/** How a key is written on a key cap: "KeyE" is E, "ShiftLeft" is Shift. */
const keyName = (code) =>
    String(code ?? "")
        .replace(/^Key|^Digit/, "")
        .replace(/^(Shift|Control|Alt|Meta)(Left|Right)$/, "$1")
        .replace(/^Arrow(\w+)$/, "$1");

/**
 * Make the interface. `name` is the game's, `combos` what to press for each
 * ({ name, keys: [[action]] }), `actions` what its buttons do, `keys` the
 * first key bound to each action. `signal` ends its listeners with the game.
 */
export function createUi({ signal, name = "", combos = [], actions = {}, keys = {} }) {
    const style = document.createElement("style");
    style.dataset.ui = "";
    style.textContent = css;
    const root = document.createElement("div");
    root.id = "ui";
    root.innerHTML = markup;
    // A live draft makes the game again in the same page: what the version
    // before left goes, this one's takes its place.
    for (const old of document.querySelectorAll("#ui, style[data-ui]"))
        old.remove();
    document.head.append(style);
    document.body.append(root);
    installSprings(root);

    const $ = (selector) => root.querySelector(selector);
    const clone = (selector) =>
        $(selector).content.firstElementChild.cloneNode(true);
    const logo = $(".logo");
    logo.setAttribute("aria-label", name);
    logo.replaceChildren(
        ...name.split(/\s+/).map((word) => {
            const span = document.createElement("span");
            span.textContent = word.replace(/:$/, "");
            return span;
        })
    );
    const keyboard = !matchMedia("(pointer: coarse)").matches;
    const timers = new Set();
    const later = (ms, run) => {
        const id = setTimeout(() => {
            timers.delete(id);
            if (!signal?.aborted) run();
        }, ms);
        timers.add(id);
        return id;
    };
    const cancel = (id) => {
        clearTimeout(id);
        timers.delete(id);
    };

    for (const [selector, action] of [
        ["#title-go", "enter"],
        ["#title-lobby", "lobby"],
        ["#lobby", "lobby"],
        ["#results-lobby", "lobby"],
        ["#avatar", "avatar"],
        ["#start", "menu"],
        ["#menu-back", "back"],
        ["#menu-go", "start"],
        ["#leave-bout", "leave"],
        ["#another", "another"],
        ["#queue-go", "join"],
        ["#queue-leave", "unjoin"],
        ["#results-done", "done"],
        ["#results-next", "next"],
    ])
        $(selector).addEventListener("click", () => actions[action]?.(), {
            signal,
        });
    root.addEventListener(
        "pointerdown",
        (event) =>
            event.target.closest?.("button") && actions.sound?.("press"),
        { signal }
    );
    for (const cap of root.querySelectorAll("kbd[data-key]")) {
        const label = keyName(keys[cap.dataset.key]);
        if (label) cap.textContent = label;
        else cap.remove();
    }

    /** Draw a fighter's face, in its own colours. */
    function face(svg, id) {
        if (svg.dataset.frog === id) return;
        svg.dataset.frog = id;
        const [skin, shade, top] = PAINT[id] ?? PAINT.pepe;
        svg.style.setProperty("--skin", skin);
        svg.style.setProperty("--shade", shade);
        svg.style.setProperty("--top", top);
        svg.firstElementChild.setAttribute(
            "href",
            FACES[id] ?? "#gf-rival"
        );
    }

    // ------------------------------------------------------------- screens

    let current = "";
    let ringside = false;
    let won = "";
    let fresh = false;

    /**
     * Show a screen: title, arrival, menu, match or results; boot shows none.
     * `watching`: a match with the ways out, and none to fight.
     */
    function screen(next, { watching = false } = {}) {
        const before = ringside === watching ? current : "";
        current = next;
        ringside = watching;
        document.body.classList.toggle("watching", watching);
        $("#leave-text").textContent = watching ? "Leave ringside" : "Leave match";
        $("#another").hidden = true;
        document.body.dataset.screen = next;
        for (const id of ["title", "menu", "results"])
            $(`#${id}`).classList.toggle("show", id === next);
        $("#hud").classList.toggle(
            "show",
            next === "arrival" || next === "match"
        );
        if (next === before) return;
        quiet();
        if (next === "title") {
            stagger(logo.children, { from: "scale", each: 130 });
            enter($(".bell"), { from: "scale", spring: "bounce", delay: 420 });
            stagger([$(".title__text"), $("#title .actions")], {
                each: 80,
                delay: 520,
            });
        } else if (next === "arrival") {
            hint(
                keyboard
                    ? [
                          [["up", "left", "down", "right"], "Walk"],
                          [["run"], "Run"],
                          [["jump"], "Jump"],
                          [["hit"], "Fight"],
                      ]
                    : "Have a look round, then fight"
            );
            stagger($("#arrival-row").children, { from: "above", distance: 10, each: 60 });
        } else if (next === "menu") {
            enter($("#menu .card"), { distance: 16 });
            stagger($("#combos").children, { each: 45, delay: 60 });
        } else if (next === "match") {
            if (!watching) hint(
                keyboard
                    ? [
                          [["left", "right"], "Move, hold away to block"],
                          [["hit"], "Jab"],
                          [["kick"], "Kick"],
                          [["special"], "Throw"],
                          [["super"], "Power burst (full meter)"],
                          [["down"], "+ jab or kick: uppercut, sweep"],
                          ...combos.slice(0, 2).map(({ name: called, keys: presses }) => [presses.flat(), called]),
                      ]
                    : "Hold away to block. Chain hits to combo. Power burst requires full power.",
                9000
            );
            enter($(".side--a"), { from: "left", distance: 40 });
            enter($(".side--b"), { from: "right", distance: 40 });
            enter($(".clock"), { from: "above", distance: 20 });
        } else if (next === "results") {
            enter($("#results .card"), { distance: 16 });
            enter($("#results-title"), { from: "scale", spring: "bounce", delay: 160 });
            stagger($("#results-corners").children, { each: 90, delay: 260 });
            later(420, () => {
                if (current !== "results") return;
                if (won === "won")
                    burst($("#results-title"), { colors: COINS, count: 22, distance: 130, size: 12 });
                if (!fresh) return;
                pop($("#results-best"), { scale: 1.3, spring: "bounce" });
                actions.sound?.("best");
            });
        }
    }

    // ---------------------------------------------------------------- hints

    let hintTimer = 0;
    /** A sentence, or keys and what they do; with `ms` it leaves after that. */
    function hint(content, ms = 0) {
        const line = $("#hint");
        cancel(hintTimer);
        if (typeof content === "string") line.textContent = content;
        else
            line.replaceChildren(
                ...content.map(([names, words]) => {
                    const part = document.createElement("span");
                    for (const action of names) {
                        const cap = document.createElement("kbd");
                        cap.className = "key";
                        cap.textContent = keyName(keys[action]);
                        part.append(cap);
                    }
                    part.append(words);
                    return part;
                })
            );
        line.classList.add("show");
        if (ms)
            hintTimer = later(ms, () =>
                leave(line).then(() => line.classList.remove("show"))
            );
    }

    let noticeTimer = 0;
    /** Something happened: said at the top for a few seconds. */
    function notice(text) {
        const slip = $("#notice");
        cancel(noticeTimer);
        slip.textContent = text;
        slip.classList.add("show");
        enter(slip, { from: "above", distance: 10, spring: "bounce" });
        noticeTimer = later(4500, () => slip.classList.remove("show"));
    }

    let callTimer = 0;
    /** The announcer, across the middle: `tone` is coin, up, down or chalk. */
    function call(text, tone = "coin", ms = 1100) {
        const line = $("#call");
        cancel(callTimer);
        line.textContent = text;
        line.dataset.tone = tone;
        line.classList.add("show");
        enter(line, { from: "scale", spring: "bounce" });
        callTimer = later(ms, () => line.classList.remove("show"));
    }
    function quiet() {
        cancel(callTimer);
        $("#call").classList.remove("show");
        for (const line of root.querySelectorAll(".combo"))
            line.classList.remove("show");
    }

    // ---------------------------------------------------------------- a bout

    const sides = [".side--a", ".side--b"].map((selector, index) => {
        const box = $(selector);
        const combo = $(index ? ".combo--b" : ".combo--a");
        return {
            box,
            combo,
            name: box.querySelector(".side__name"),
            pips: box.querySelector(".pips"),
            face: box.querySelector(".face"),
            healthBox: box.querySelector(".bar"),
            left: meter(box.querySelector(".bar__left")),
            lost: meter(box.querySelector(".bar__lost")),
            hype: meter(box.querySelector(".hype i")),
            hypeBox: box.querySelector(".hype"),
            text: "",
            hp: 1,
            chain: 0,
            timer: 0,
        };
    });

    /**
     * One corner, as often as the game likes: `name`, `frog` (its id), `hp`
     * and `hype` from 0 to 1, rounds `won` of `need`.
     */
    function side(index, { name: who, frog, hp, hype, won: rounds, need }) {
        const s = sides[index];
        const text = `${who}|${rounds}|${need}`;
        if (text !== s.text) {
            s.text = text;
            s.name.textContent = who;
            s.pips.replaceChildren(
                ...Array.from({ length: need }, (_, i) => {
                    const pip = document.createElement("i");
                    pip.classList.toggle("won", i < rounds);
                    return pip;
                })
            );
        }
        face(s.face, frog);
        if (hp < s.hp - 0.001) shake(s.box, { distance: hp < s.hp - 0.08 ? 9 : 4 });
        s.hp = hp;
        s.left(hp);
        s.lost(hp);
        s.hype(hype);
        const hpPercent = String(Math.round(Math.max(0, Math.min(1, hp)) * 100));
        const powerPercent = String(Math.round(Math.max(0, Math.min(1, hype)) * 100));
        if (s.healthBox.getAttribute("aria-valuenow") !== hpPercent) s.healthBox.setAttribute("aria-valuenow", hpPercent);
        if (s.hypeBox.getAttribute("aria-valuenow") !== powerPercent) s.hypeBox.setAttribute("aria-valuenow", powerPercent);
        setState(s.box, hp < 0.26 ? "low" : hp < 0.55 ? "hurt" : "well");
        if (setState(s.hypeBox, hype >= 1 ? "full" : "some") && hype >= 1)
            pop(s.hypeBox, { scale: 1.2 });
    }

    /** `hits` in a row by the fighter on `index`. */
    function combo(index, hits) {
        const s = sides[index];
        if (hits === s.chain) return;
        s.chain = hits;
        if (hits < 2) return;
        s.combo.textContent = `${hits} HIT COMBO`;
        s.combo.classList.add("show");
        pop(s.combo, { scale: 1.35 });
        cancel(s.timer);
        s.timer = later(1100, () => s.combo.classList.remove("show"));
    }

    const clockBox = $("#clock");
    const clockText = clockBox.firstElementChild;
    let second = -1;
    function clock(seconds) {
        if (seconds === second) return;
        second = seconds;
        clockText.textContent = String(seconds);
        setState(clockBox, seconds <= 10 ? "low" : "calm");
        if (seconds <= 10) pop(clockText, { scale: 1.4 });
    }

    // ---------------------------------------------------------------- table

    let queued = "";
    /**
     * Who wants a fight, on the plaza: `mine` when the visitor is in,
     * `names` (the others), `seconds` left, and whether the go button
     * works (`ready`). With nobody waiting, a fight that is `live` and can
     * be watched. Null hides it.
     */
    function queue(look) {
        const box = $("#queue");
        const key = look ? JSON.stringify(look) : "";
        if (key === queued) return;
        const before = queued ? JSON.parse(queued) : null;
        queued = key;
        box.classList.toggle("show", !!look);
        $("#start").hidden = !!look?.mine;
        if (!look) return;
        const { mine, live, round, names, seconds, ready } = look;
        const others =
            names.length > 2
                ? `${names[0]} and ${names.length - 1} more`
                : names.join(" and ");
        $(".queue__title").textContent = live
            ? `${names[0]} against ${names[1]}, round ${round}`
            : !mine
            ? `${others || "Someone"} ${names.length > 1 ? "want" : "wants"} a fight`
            : names.length
            ? `You against ${others}`
            : "Looking for a fight";
        $(".queue__clock").textContent = live ? "Live" : String(seconds);
        $("#queue-leave").hidden = !mine;
        $("#queue-go").hidden = !ready;
        $("#queue-go-text").textContent = live ? "Watch" : mine ? "Start now" : "Join";
        if (!before) enter(box, { from: "below", distance: 14, spring: "bounce" });
        else if (!live && before.names.length < names.length) {
            pop($(".queue__title"), { scale: 1.15 });
            actions.sound?.("press");
        }
    }

    // ----------------------------------------------------------------- menu

    $("#combos").replaceChildren(
        ...combos.map(({ name: called, keys: presses }) => {
            const item = document.createElement("li");
            for (const press of presses) {
                const cap = document.createElement("kbd");
                cap.className = "key";
                cap.textContent = press
                    .map((action) => (keyboard ? keyName(keys[action]) : TOUCH[action]))
                    .join("+");
                item.append(cap);
            }
            const title = document.createElement("span");
            title.className = "combos__name";
            title.textContent = called;
            item.append(title);
            return item;
        })
    );

    /** The ways to play: `options` are `{ id, label, note }`; `note` says who fights. */
    function menu({ options, focus: at = 0, note = "" }) {
        $("#menu-note").textContent = note;
        $("#options").replaceChildren(
            ...options.map((option, index) => {
                const item = clone("#option-template");
                item.dataset.option = option.id;
                item.querySelector(".option__name").textContent = option.label;
                item.querySelector(".option__note").textContent = option.note;
                item.addEventListener("click", () => actions.choose?.(index), {
                    signal,
                });
                return item;
            })
        );
        focus(at);
    }
    /** What it says under one way to play, while the card is open. */
    function option(id, note) {
        const line = $(`.option[data-option="${id}"] .option__note`);
        if (line && line.textContent !== note) line.textContent = note;
    }
    function focus(index) {
        const items = [...$("#options").children];
        items.forEach((item, at) =>
            item.setAttribute("aria-current", String(at === index))
        );
        $("#menu-go-text").textContent =
            items[index]?.dataset.option === "watch" ? "Watch" : "Fight";
    }

    // -------------------------------------------------------------- results

    /**
     * How the bout went: `state` is won, lost or draw; `corners` are
     * `{ frog, name, score, mine }`; `best` is words, `isNew` a new best;
     * `next` is what the go button says, or "" for none.
     */
    function results({ title, state, text, corners, best, isNew, next }) {
        won = state;
        fresh = isNew;
        $("#results-title").textContent = title;
        $("#results-title").dataset.state = state;
        $("#results-text").textContent = text;
        $("#results-corners").replaceChildren(
            ...corners.map((corner) => {
                const box = clone("#corner-template");
                face(box.querySelector(".face"), corner.frog);
                box.querySelector(".corner__name").textContent = corner.name;
                box.querySelector(".corner__score").textContent = String(corner.score);
                if (corner.mine) box.setAttribute("aria-current", "true");
                return box;
            })
        );
        const line = $("#results-best");
        line.textContent = best;
        line.dataset.state = isNew ? "new" : "kept";
        $("#results-next").hidden = !next;
        $("#results-next-text").textContent = next;
    }

    return {
        screen,
        notice,
        call,
        side,
        combo,
        clock,
        menu,
        option,
        queue,
        focus,
        results,
        /** Is there another fight to turn to while watching one? */
        another(there) {
            const button = $("#another");
            if (button.hidden === there) button.hidden = !there;
        },
        /** The way back to the lobby exists only inside the page. */
        lobby(there) {
            $("#title-lobby").hidden = !there;
        },
        /** Changing avatar is the page's: no page, no button. */
        avatar(there) {
            $("#avatar").hidden = !there;
        },
        dispose() {
            for (const id of timers) clearTimeout(id);
            timers.clear();
        },
    };
}
