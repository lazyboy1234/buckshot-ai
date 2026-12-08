import { ITEMS, ROUNDS, actorName, applyAction, bayesianBluffAI, beginRound, canUse, counts, deal,
  naiveRandomAI, newState, observation, seeded, shellName } from './ai_engine.js';
import { gameAudio, VOICES } from './audio.js';
import { SHOWCASE, SHOWCASE_SECONDS } from './showcase.js';
import { makeWorld } from './scene.js';
import { paintReel } from './reel_ui.js';

const $ = (id) => document.getElementById(id);
const options = new URLSearchParams(location.search);
const mode = options.get('mode');
const prototype = mode === 'v1_proto';
const debugging = mode === 'v2_debug';
const cinematic = mode === 'v3_match';
const cover = mode === 'cover_cam';
const presentation = prototype || debugging || cinematic;
const frameMode = presentation && options.get('capture') === '1';
const compactAnimations = matchMedia('(prefers-reduced-motion: reduce)').matches && !presentation;
const tempo = compactAnimations ? .55 : 1;
document.body.dataset.mode = mode || 'play';

const voice = gameAudio();
let muted = false;
try { muted = localStorage.getItem('lob-muted') === 'yes'; } catch {}
voice.setMute(muted);
const cueSheet = [], ledger = [];
let state = newState(), phase = 'landing', note = '', ready = false, locked = false;
let speech = null, speechEnds = -1, turnSerial = 0, now = 0, priorFrame = 0;
let agendaIndex = 0, nextBeat = .8, liveSpeechAt = -20, captionQueue = -1, lastMessage = '';
let demoBug = null, demoReported = null, debugText = '', debugFail = false;
let agenda = presentation ? SHOWCASE : [];
let world;
const tasks = [];

function later(delay, callback) {
  tasks.push({ t: now + delay, callback });
  tasks.sort((a, b) => a.t - b.t);
}

function setMuteLabel() {
  $('mute').textContent = muted ? 'Sound off' : 'Sound on';
  $('mute').setAttribute('aria-pressed', String(muted));
}
setMuteLabel();
$('mute').addEventListener('click', () => {
  muted = !muted;
  try { localStorage.setItem('lob-muted', muted ? 'yes' : 'no'); } catch {}
  voice.setMute(muted);
  if (!muted) voice.activate();
  setMuteLabel();
});

function sound(id, offset = 0, strength = 1) {
  if (presentation) cueSheet.push({ t: now + offset, id, strength });
  if (!frameMode) {
    if (offset) later(offset, () => voice.play(id, strength));
    else voice.play(id, strength);
  }
}

function log(event, extra = {}) {
  if (!presentation) return;
  const left = counts(state);
  ledger.push({ t: Math.round(now * 100) / 100, type: event.type, actor: actorName(event.actor),
    detail: event.detail || '', voice_id: extra.voice_id ?? null, hp_player: state.hp[0],
    hp_dealer: state.hp[1], live_left: left.live, blank_left: left.blank });
}

function say(index, force = false) {
  if (!force && now - liveSpeechAt < 3) return;
  if (!force && speech && now < speechEnds + .1) {
    if (captionQueue !== -1) return;
    captionQueue = index;
    later(speechEnds - now + .14, () => {
      captionQueue = -1;
      if (phase === 'match' || (phase === 'end' && index === 12)) say(index, true);
    });
    return;
  }
  const line = VOICES[index - 1];
  speech = line;
  speechEnds = now + line.length + .09;
  liveSpeechAt = now;
  if (!frameMode) voice.voice(index);
  if (presentation) {
    cueSheet.push({ t: now, voice: index });
    log({ type: 'dealer_voice', actor: 1, detail: line.text }, { voice_id: line.id });
  }
  $('speech').querySelector('span').textContent = line.text;
  $('speech').hidden = false;
}

function setPhase(value) {
  phase = value;
  document.body.dataset.phase = value;
  $('landing').hidden = value !== 'landing';
  $('wordmark').hidden = value !== 'landing';
  $('hud').hidden = value === 'landing' || prototype || debugging;
  $('end').hidden = value !== 'end' || prototype || debugging;
}
function show(text) {
  note = text;
  if (text !== lastMessage) $('note').textContent = lastMessage = text;
}

function updateHp(actor) {
  const node = $(actor === 0 ? 'player-hp' : 'dealer-hp');
  node.setAttribute('aria-label', (actor === 0 ? 'You' : 'Dealer') + ': ' + state.hp[actor] + ' of ' + state.maxHp + ' charges');
  const charge = node.querySelector('.charge');
  charge.replaceChildren();
  for (let n = 0; n < state.maxHp; n++) {
    const el = document.createElement('i');
    if (n < state.hp[actor]) el.className = 'on';
    charge.append(el);
  }
}

function updateHUD() {
  const ammo = counts(state);
  const round = ROUNDS[state.round - 1];
  if (!round) return;
  $('round').textContent = 'Round 0' + state.round + ' / 03';
  $('round-title').textContent = round.name;
  $('live-count').textContent = ammo.live + ' live';
  $('blank-count').textContent = ammo.blank + ' blank';
  $('wire-warning').hidden = !state.wires;
  updateHp(0); updateHp(1);
  const selfTurn = state.turn === 0;
  const enabled = phase === 'match' && !locked && !presentation && selfTurn && state.result === null && !!state.deck.length;
  $('turn-label').textContent = state.result !== null ? '' : selfTurn ? 'Your turn' : 'Dealer’s turn';
  $('arm').hidden = ready || presentation || phase !== 'match';
  $('arm').disabled = !enabled;
  for (const side of ['self', 'other']) {
    $(side).hidden = !ready || presentation || phase !== 'match';
    $(side).disabled = !enabled;
  }
  const inventory = $('inventory');
  inventory.replaceChildren();
  if (phase !== 'match') return;
  state.inventory[0].forEach((type, index) => {
    const item = ITEMS[type];
    const button = document.createElement('button');
    button.className = 'item';
    button.type = 'button';
    button.dataset.item = type;
    button.title = item.text;
    button.disabled = !enabled || !canUse(state, 0, type);
    button.setAttribute('aria-label', item.name);
    const slot = document.createElement('span');
    slot.textContent = '0' + (index + 1);
    button.append(slot, item.name);
    button.addEventListener('focus', () => tip(item.text));
    button.addEventListener('blur', () => tip(''));
    button.addEventListener('pointerenter', () => tip(item.text));
    button.addEventListener('pointerleave', () => tip(''));
    button.addEventListener('click', () => usePlayer(type));
    inventory.append(button);
  });
}
function tip(text) {
  $('tip').textContent = text;
  $('tip').hidden = !text;
}

function replenished(event, fresh) {
  world.load(state.inventory, counts(state), now, fresh);
  sound('case');
  for (let n = 0; n < state.deck.length; n++) sound('load', .34 + .11 * n, .85);
  if (!prototype) world.direct('table', now + (fresh ? 3.9 : 2.7));
  show(fresh && state.round === 1 ? 'Waiver signed. Two live, two blank.' :
    event.live + ' live, ' + event.blank + ' blank. The order is hidden.');
  log({ ...event, detail: event.live + ' live, ' + event.blank + ' blank; load ' + event.serial });
  if (!presentation && state.round > 1) say(2);
}

function nextRound(number, overrides, actor = 0) {
  const events = beginRound(state, number, actor, overrides);
  setPhase('match');
  log(events[0]);
  replenished(events[1], true);
  if (!presentation) {
    locked = true;
    if (number === 1) say(1, true);
    later((number === 1 ? 3.5 : 2.6) * tempo, () => {
      locked = false;
      if (number === 1) show('A blank fired at yourself keeps your turn.');
      updateHUD();
    });
  }
  updateHUD();
}

function doAim(actor, target, lease) {
  world.aim(actor, target, now, lease);
  const text = actor === 0 ? (target === 'self' ? 'Pointing at yourself.' : 'Pointing at the Dealer.') :
    (target === 'self' ? 'The Dealer points at himself.' : 'The Dealer points at you.');
  show(text);
  sound('aim');
  log({ type: 'aim', actor, detail: target === 'self' ? 'self' : 'opponent' });
}

function showVerdict(won) {
  setPhase('end');
  $('end-kicker').textContent = won ? 'Dealer flatlined' : 'The Dealer wins';
  $('verdict').textContent = won ? '$70,000 collected' : 'Flatlined';
  $('end-note').textContent = won ? '' : 'You made it to round ' + state.round + ' of 3.';
  updateHUD();
  world.direct(won ? 'monitor' : 'dealer', now + 7.0);
  if (!presentation) $('replay').focus({ preventScroll: true });
}

function handle(event) {
  const actor = event.actor;
  const isPlayer = actor === 0;
  if (event.type === 'item_use') {
    const detail = event.item === 'glass' && !isPlayer ? undefined : event.shell;
    world.take(actor, event.item, now, detail);
    if (event.item !== 'beer') sound(event.item, event.item === 'glass' ? 1.04 : .60);
    else sound('case', .40);
    if (!prototype) world.direct(isPlayer ? 'table' : 'dealer', now + 2.85);
    const name = ITEMS[event.item].name;
    const noteText = name + (event.item === 'glass' && isPlayer ? ': ' + shellName(event.shell) + ' in the chamber.' :
      event.item === 'inverter' ? ': the chamber is ' + shellName(event.shell).toLowerCase() + '.' :
      event.item === 'saw' ? ': next live shot deals double.' :
      event.item === 'cuffs' ? ': ' + (isPlayer ? 'Dealer cuffed.' : 'You lose one turn.') :
      event.item === 'cigs' ? ': one charge restored.' : isPlayer ? ' used.' : ' used by the Dealer.');
    show(noteText);
    log({ ...event, detail: name + (event.shell ? ' → ' + shellName(event.shell) : '') });
    if (!presentation && !isPlayer) {
      const dealerLines = { cigs: 7, glass: 8, cuffs: 9, saw: 10 };
      if (dealerLines[event.item]) say(dealerLines[event.item]);
    }
  } else if (event.type === 'rack') {
    if (demoBug === 'shell') demoReported = { ...counts(state), live: counts(state).live + 1, predicted: event.shell };
    else if (demoBug === 'patched') demoReported = { ...counts(state), predicted: null };
    later(.83 * tempo, () => {
      sound('rack'); sound('shell', .28 * tempo);
      world.eject(event.shell, now, actor);
      show(shellName(event.shell) + ' ejected. No shot fired.');
      log({ ...event, detail: 'Beer ejected ' + shellName(event.shell) });
    });
  } else if (event.type === 'fire_blank' || event.type === 'fire_live') {
    world.fire(event, now);
    sound(event.damage ? 'live' : 'blank', 0, event.short ? 1.23 : 1);
    show(event.damage ? (event.target === 0 ? 'LIVE · You lose ' : 'LIVE · Dealer loses ') +
      (state.wires && state.hp[event.target] === 0 ? 'the last charge.' : event.damage + ' charge' + (event.damage > 1 ? 's.' : '.')) :
      event.target === actor ? 'BLANK · Same turn.' : 'BLANK · Turn passes.');
    log({ ...event, detail: shellName(event.shell) + ' → ' + actorName(event.target) +
      (event.damage ? ' (' + event.damage + '×)' : '') });
    later(.48 * tempo, () => {
      sound('rack'); sound('shell', .23 * tempo);
      world.eject(event.shell, now, event.actor);
      log({ type: 'rack', actor: event.actor, detail: 'Spent ' + shellName(event.shell) + ' ejected' });
    });
    if (!presentation && isPlayer) {
      if (event.target === 1 && event.damage) say(6);
      if (event.target === 0) say(event.damage ? 5 : 4);
    }
  } else if (event.type === 'hp_change') {
    log({ ...event, detail: actorName(event.target) + ' ' + (event.delta > 0 ? '+' : '') + event.delta + ' charge' });
  } else if (event.type === 'wires_cut') {
    world.cut(now);
    sound('wires');
    if (!presentation) say(11, true);
    show('Wires cut. The next live shot ends the round.');
    log({ ...event, detail: 'Both at two charges or lower; healing disabled, next live shot lethal.' });
  } else if (event.type === 'turn_skipped') {
    log({ ...event, detail: 'Cuffs spent; turn skipped.' });
    if (!presentation || now < 320) later(.8 * tempo, () => show(event.actor === 0 ? 'Your turn is skipped.' : 'The Dealer misses a turn.'));
  } else if (event.type === 'win' || event.type === 'round_end') {
    const won = event.type === 'win';
    world.finish(now, actor === 0);
    if (won) {
      log({ ...event, detail: 'Dealer flatlined. $70,000 collected.' });
      sound('win', .26);
    } else {
      log({ ...event, detail: actor === 0 ? 'Round cleared.' : 'You flatlined.' });
      if (actor === 0) show('Round ' + state.round + ' cleared.');
    }
    if (won || (actor !== 0 && !presentation)) {
      later((presentation ? .23 : 1.10 * tempo), () => {
        showVerdict(won);
        if (won && !presentation) say(12, true);
      });
    }
  }
}

function use(actor, type) {
  for (const event of applyAction(state, actor, { type: 'item', item: type })) handle(event);
  updateHUD();
}
function fire(actor, target) {
  for (const event of applyAction(state, actor, { type: 'fire', target })) handle(event);
  updateHUD();
}

function driveTurn() {
  if (state.result !== null) {
    if (state.result === 0 && state.round < 3) {
      later(1.28 * tempo, () => nextRound(state.round + 1));
    }
    return;
  }
  if (!state.deck.length) {
    later(.68 * tempo, () => {
      replenished(deal(state), false);
      later(2.38 * tempo, driveTurn);
      updateHUD();
    });
    return;
  }
  if (!state.turn) {
    locked = false;
    if (state.known[0]) show(shellName(state.known[0]) + ' in the chamber.');
    updateHUD();
    return;
  }
  const before = state.turn;
  const ticket = ++turnSerial;
  if (state.deck.length === 3 && now > liveSpeechAt + 9.0) say(3);
  if (!compactAnimations) world.direct('dealer', now + 1.9);
  later(1.46 * tempo, () => {
    if (ticket !== turnSerial || state.turn !== before || state.result !== null) return;
    const action = bayesianBluffAI(observation(state, 1));
    if (action.type === 'item') {
      use(1, action.item);
      later(1.55 * tempo, driveTurn);
    } else {
      doAim(1, action.target);
      later(1.03 * tempo, () => {
        fire(1, action.target);
        later(1.38 * tempo, driveTurn);
      });
    }
  });
}

function matchStart() {
  if (presentation || phase === 'match') return;
  voice.activate();
  tasks.length = 0;
  state = newState(seeded(crypto.getRandomValues(new Uint32Array(1))[0]));
  speech = null;
  $('speech').hidden = true;
  liveSpeechAt = -20;
  captionQueue = -1;
  ready = false;
  nextRound(1);
}
function usePlayer(type) {
  if (presentation || locked || phase !== 'match' || !canUse(state, 0, type)) return;
  locked = true;
  tip('');
  use(0, type);
  later(1.45 * tempo, driveTurn);
}
function pickUp() {
  if (presentation || locked || ready || phase !== 'match' || state.turn !== 0) return;
  ready = true;
  tip('');
  sound('aim');
  show('A blank on yourself keeps your turn.');
  updateHUD();
  $('other').focus({ preventScroll: true });
}
function playerShot(target) {
  if (presentation || locked || !ready || phase !== 'match' || state.turn !== 0) return;
  locked = true;
  doAim(0, target);
  updateHUD();
  later(1.03 * tempo, () => {
    fire(0, target);
    later(1.42 * tempo, driveTurn);
  });
}

function debugSetup() {
  const fixtures = { shells: 'BLLLBB', items: [
    ['glass', 'saw', 'inverter', 'cigs'], ['beer', 'glass', 'cuffs', 'inverter'],
  ] };
  agenda = [
    { t: 0, custom() {
      demoBug = 'aim'; nextRound(2, fixtures, 1);
      world.direct('dealer');
      world.aim(1, 'self', -1.5, 12, true);
    } },
    { t: 12, custom() {
      demoBug = 'shell'; demoReported = null;
      nextRound(2, fixtures, 1); world.direct('table'); use(1, 'beer');
    } },
    { t: 16.8, custom() {
      doAim(1, demoReported.predicted === 'B' ? 'self' : 'other');
    } },
    { t: 19.2, custom() { fire(1, 'self'); } },
    { t: 22, custom() {
      demoBug = 'patched'; demoReported = null;
      nextRound(2, fixtures, 1); world.direct('dealer');
      world.aim(1, 'self', 20.7, 23.8);
    } },
    { t: 23.7, custom() { use(1, 'beer'); } },
    { t: 25.25, custom() { use(1, 'glass'); } },
    { t: 26.95, custom() {
      const patched = bayesianBluffAI({ ...observation(state, 1), inventory: [] });
      if (patched.target !== 'other') throw Error('The patched dealer should choose the other seat.');
      doAim(1, patched.target);
    } },
    { t: 28.35, custom() { fire(1, 'other'); } },
  ];
}

function protoSetup() {
  agenda = [
    { t: 0, custom() { nextRound(1, { shells: 'LLBB' }); world.direct('room'); } },
    { t: 4.2, command: 'aim', actor: 0, target: 'other' },
    { t: 6.4, command: 'fire', actor: 0, target: 'other' },
    { t: 10.3, custom() {
      const action = naiveRandomAI(observation(state, 1), () => .19);
      doAim(1, action.target);
    } },
    { t: 15.7, command: 'fire', actor: 1, target: 'self' },
  ];
}

function run(entry) {
  const { command, actor, target } = entry;
  if (entry.custom) return entry.custom();
  if (command === 'round') nextRound(entry.number, entry.deal);
  if (command === 'load') replenished(deal(state, entry.deal), false);
  if (command === 'voice') say(entry.index, true);
  if (command === 'cam') world.direct(entry.focus, now + 4.4);
  if (command === 'note') show(entry.text);
  if (command === 'aim') doAim(actor, target);
  if (command === 'fire') fire(actor, target);
  if (command === 'item') use(actor, entry.item);
  if (command === 'load') updateHUD();
}

function diagnostics(t) {
  if (prototype) {
    debugText = 'BUILD v0.1 / HOUR 01';
    if (t >= 15.7) debugText += '\nNAIVE DEALER · LIVE · OWN GOAL';
    else if (t >= 10.3) debugText += '\nNAIVE DEALER TARGET = SELF';
  } else if (debugging) {
    const clip = world.jawClip();
    if (demoBug === 'aim') {
      debugText = 'AI VISION DEBUG  /  01\nAIM_CLIP: ' + (clip ? 'FAIL' : 'CHECK') +
        ' barrel_penetrates_jaw=' + String(clip).toUpperCase() + '\nRED: JAW COLLISION VOLUME';
      debugFail = clip;
    } else if (demoBug === 'shell') {
      const actual = counts(state);
      const ghost = demoReported ? demoReported.live + demoReported.blank - (actual.live + actual.blank) : 0;
      debugText = 'AI VISION DEBUG  /  02\nSHELL_SYNC: FAIL ghost_shell_count=+' + Math.min(1, ghost) +
        '\n' + (t < 19.2 ? 'BEER EJECTED BLANK  /  STALE READ: BLANK' : 'REAL CHAMBER: LIVE  /  DEALER HIT ITSELF');
      debugFail = true;
    } else {
      debugText = 'PATCH APPLIED | aim_clip=' + String(clip).toUpperCase() + ' | bayesian_ev=OK' +
        '\nSHELL_SYNC: PASS ghost_shell_count=0' +
        (t >= 28.7 ? '\n1,000 MATCHES  /  RANDOM 51.0%  →  BAYESIAN 99.8%' : '\nLIVE COUNT TRACKS THE CHAMBER');
      debugFail = clip;
    }
  }
  if (prototype || debugging) {
    $('debug').hidden = false;
    $('debug').classList.toggle('fail', debugFail);
    if ($('debug').textContent !== debugText) $('debug').textContent = debugText;
  }
}

function step(time, render = true) {
  while ((agenda[agendaIndex]?.t ?? Infinity) <= time || (tasks[0]?.t ?? Infinity) <= time) {
    if ((tasks[0]?.t ?? Infinity) <= (agenda[agendaIndex]?.t ?? Infinity)) {
      const task = tasks.shift();
      now = task.t;
      task.callback();
    } else {
      const entry = agenda[agendaIndex++];
      now = entry.t;
      run(entry);
    }
  }
  now = time;
  if (speech && now > speechEnds) {
    speech = null;
    $('speech').hidden = true;
  }
  if (now >= nextBeat && phase === 'match') {
    if (!prototype && !debugging) sound('heart', 0, state.wires ? 1.44 : state.round === 3 ? .86 : .49);
    nextBeat = now + (state.wires ? 1.0 : state.round === 3 ? 1.58 : 2.40);
  }
  const model = { ...state, ...counts(state) };
  world.draw(now, Math.min(.15, Math.max(1 / 240, now - priorFrame)), model, phase, ready || cinematic,
    speech ? .35 + .65 * Math.abs(Math.sin(time * 14)) : 0, render);
  if (prototype || debugging) diagnostics(now);
  priorFrame = time;
}

try {
  world = await makeWorld($('view'), { prototype, debug: debugging, cover });
  $('sit').disabled = false;
  $('sit').addEventListener('click', matchStart);
  $('replay').addEventListener('click', matchStart);
  $('arm').addEventListener('click', pickUp);
  $('self').addEventListener('click', () => playerShot('self'));
  $('other').addEventListener('click', () => playerShot('other'));
  const surface = world.renderer.domElement;
  surface.addEventListener('pointermove', (event) => {
    if (state.turn || locked || phase !== 'match') return;
    const item = world.hitItem(event.clientX, event.clientY);
    surface.classList.toggle('target', Boolean(item));
    tip(item ? ITEMS[item].text : '');
  });
  surface.addEventListener('pointerleave', () => { surface.classList.remove('target'); tip(''); });
  surface.addEventListener('click', (event) => {
    if (phase !== 'match' || state.turn || locked) return;
    const item = world.hitItem(event.clientX, event.clientY);
    if (item) usePlayer(item);
  });
  if (prototype) protoSetup();
  if (debugging) debugSetup();
  const duration = prototype ? 24 : debugging ? 32 : SHOWCASE_SECONDS;
  if (presentation) {
    $('view').setAttribute('aria-label', 'Live or Blank development replay');
    $('view').addEventListener('pointerdown', () => voice.activate(), { once: true });
    $('landing').hidden = true;
  }
  if (frameMode) {
    const plate = document.createElement('canvas');
    plate.width = innerWidth; plate.height = innerHeight;
    const context = plate.getContext('2d', { alpha: false });
    window.reel = {
      duration,
      frame(index, out = true) {
        step(index / 30, out);
        if (!out) return;
        context.drawImage(surface, 0, 0, plate.width, plate.height);
        paintReel(context, { phase, speech, note, state, debugText, debugFail, prototype, debugging });
      },
      plate,
      async audio() { return voice.mix(duration, cueSheet); },
      events() { return { duration, events: ledger }; },
      renderer() {
        const gl = world.renderer.getContext(), extension = gl.getExtension('WEBGL_debug_renderer_info');
        return extension ? gl.getParameter(extension.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);
      },
    };
  } else {
    const opened = performance.now();
    function tick(time) {
      step(Math.min(presentation ? duration - .001 : Infinity, (time - opened) / 1000));
      requestAnimationFrame(tick);
    }
    requestAnimationFrame(tick);
  }
} catch (error) {
  $('fault').textContent = 'The 3D scene did not load. Check your connection and reload in a WebGL 2 browser.';
  $('fault').hidden = false;
  throw error;
}
