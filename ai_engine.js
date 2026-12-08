export const ITEMS = Object.freeze({
  glass: { name: 'Magnifying Glass', text: 'Inspect the next shell.' },
  beer: { name: 'Beer', text: 'Eject the next shell without firing.' },
  cigs: { name: 'Cigarettes', text: 'Restore one charge before the wires are cut.' },
  cuffs: { name: 'Handcuffs', text: 'Make the other side miss one turn.' },
  saw: { name: 'Handsaw', text: 'Double damage on your next live shot.' },
  inverter: { name: 'Inverter', text: 'Flip the next shell between live and blank.' },
});

export const ROUNDS = Object.freeze([
  { hp: 2, shells: 4, gear: 0, name: 'THE WAIVER' },
  { hp: 4, shells: 6, gear: 4, name: 'SUPPLIES UNLOCKED' },
  { hp: 5, shells: 8, gear: 4, name: 'DOUBLE OR NOTHING' },
]);

const KEYS = Object.keys(ITEMS);
const other = (actor) => 1 - actor;
const flip = (shell) => shell === 'L' ? 'B' : 'L';
export const actorName = (actor) => actor === 0 ? 'player' : 'dealer';
export const shellName = (shell) => shell === 'L' ? 'LIVE' : 'BLANK';

export function seeded(seed) {
  let value = seed >>> 0;
  return () => {
    value = (value + 0x6d2b79f5) >>> 0;
    let word = Math.imul(value ^ (value >>> 15), 1 | value);
    word ^= word + Math.imul(word ^ (word >>> 7), 61 | word);
    return ((word ^ (word >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffle(values, random) {
  for (let i = values.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [values[i], values[j]] = [values[j], values[i]];
  }
  return values;
}

export function newState(random = Math.random) {
  return { random, serial: 0, round: 0, maxHp: 0, hp: [0, 0], inventory: [[], []],
    deck: [], turn: 0, known: [null, null], cuffed: [false, false], boosted: [false, false],
    wires: false, result: null };
}

export function counts(state) {
  let live = 0;
  for (const shell of state.deck) live += Number(shell === 'L');
  return { live, blank: state.deck.length - live };
}

export function deal(state, { shells, items } = {}) {
  const spec = ROUNDS[state.round - 1];
  if (state.result !== null || state.deck.length) throw Error('Cannot load over a chamber.');
  const half = spec.shells / 2;
  const load = shells ? Array.from(shells) :
    shuffle([...Array(half).fill('L'), ...Array(half).fill('B')], state.random);
  if (load.length !== spec.shells || load.filter((shell) => shell === 'L').length !== half ||
      load.filter((shell) => shell === 'B').length !== half) throw Error('Invalid load.');
  state.deck = load;
  state.known = [null, null];
  state.inventory = items ? items.map((slots) => [...slots]) : [0, 1].map(() =>
    Array.from({ length: spec.gear }, () => KEYS[Math.floor(state.random() * KEYS.length)]));
  if (state.inventory.length !== 2 || state.inventory.some((slots) =>
    slots.length !== spec.gear || slots.some((item) => !ITEMS[item]))) throw Error('Invalid supply draw.');
  state.serial++;
  return { type: 'shell_load', actor: state.turn, ...counts(state), serial: state.serial };
}

export function beginRound(state, round, actor = 0, overrides) {
  const spec = ROUNDS[round - 1];
  if (!spec || ![0, 1].includes(actor)) throw Error('Invalid round.');
  Object.assign(state, { round, turn: actor, maxHp: spec.hp, hp: [spec.hp, spec.hp], deck: [],
    cuffed: [false, false], boosted: [false, false], result: null, wires: false });
  return [
    { type: 'round_start', actor, round, detail: spec.name },
    deal(state, overrides),
  ];
}

export function canUse(state, actor, item) {
  if (state.result !== null || state.turn !== actor || !state.deck.length || !state.inventory[actor].includes(item)) return false;
  if (item === 'cigs') return !state.wires && state.hp[actor] < state.maxHp;
  if (item === 'cuffs') return !state.cuffed[other(actor)];
  if (item === 'saw') return !state.boosted[actor];
  return true;
}

function draw(state) {
  state.known = [null, null];
  return state.deck.shift();
}

export function applyAction(state, actor, action) {
  if (state.result !== null || state.turn !== actor || !state.deck.length) throw Error('Not this actor’s turn.');
  const opponent = other(actor);
  if (action.type === 'item') {
    const { item } = action;
    if (!canUse(state, actor, item)) throw Error('Item unavailable: ' + item);
    state.inventory[actor].splice(state.inventory[actor].indexOf(item), 1);
    const event = { type: 'item_use', actor, item, detail: ITEMS[item].name };
    const events = [event];
    if (item === 'glass') event.shell = state.known[actor] = state.deck[0];
    if (item === 'beer') events.push({ type: 'rack', actor, shell: draw(state), item });
    if (item === 'cigs') {
      state.hp[actor]++;
      events.push({ type: 'hp_change', actor, target: actor, delta: 1 });
    }
    if (item === 'cuffs') state.cuffed[opponent] = true;
    if (item === 'saw') state.boosted[actor] = true;
    if (item === 'inverter') {
      event.shell = state.deck[0] = flip(state.deck[0]);
      state.known = [event.shell, event.shell];
    }
    return events;
  }
  if (action.type !== 'fire' || !['self', 'other'].includes(action.target)) throw Error('Invalid shot.');
  const target = action.target === 'self' ? actor : opponent;
  const shell = draw(state);
  const damage = shell === 'L' ? (state.boosted[actor] ? 2 : 1) : 0;
  const events = [{ type: damage ? 'fire_live' : 'fire_blank', actor, target, shell, damage, short: state.boosted[actor] }];
  if (damage) {
    state.boosted[actor] = false;
    const loss = state.wires ? state.hp[target] : Math.min(state.hp[target], damage);
    state.hp[target] -= loss;
    events.push({ type: 'hp_change', actor, target, delta: -loss });
    if (state.hp[target] === 0) {
      state.result = other(target);
      events.push({ type: state.round === 3 && state.result === 0 ? 'win' : 'round_end', actor: state.result, round: state.round });
      return events;
    }
    if (state.round === 3 && !state.wires && Math.max(...state.hp) <= 2) {
      state.wires = true;
      events.push({ type: 'wires_cut', actor });
    }
  }
  if (target !== actor || damage) {
    if (state.cuffed[opponent]) {
      state.cuffed[opponent] = false;
      events.push({ type: 'turn_skipped', actor: opponent });
    } else state.turn = opponent;
  }
  return events;
}

export function observation(state, actor) {
  return { ...counts(state), actor, round: state.round, maxHp: state.maxHp,
    hp: [state.hp[actor], state.hp[other(actor)]], known: state.known[actor],
    inventory: [...state.inventory[actor]], cuffed: [state.cuffed[actor], state.cuffed[other(actor)]],
    boosted: [state.boosted[actor], state.boosted[other(actor)]], wires: state.wires };
}

export function naiveRandomAI(view, random = Math.random) {
  const candidates = view.inventory.filter((item) =>
    (item !== 'cigs' || (!view.wires && view.hp[0] < view.maxHp)) &&
    (item !== 'cuffs' || !view.cuffed[1]) && (item !== 'saw' || !view.boosted[0]));
  if (candidates.length && random() < 0.34) return { type: 'item', item: candidates[Math.floor(random() * candidates.length)] };
  return { type: 'fire', target: random() < 0.5 ? 'self' : 'other' };
}

const expected = (p, live, blank) => p === 1 ? live() : p === 0 ? blank() : p * live() + (1 - p) * blank();
const chance = (live, blank, known) => known ? Number(known === 'L') : live / (live + blank);

// Exact posterior and expectiminimax over the current load. At the next load,
// remaining health and the opening turn are the continuation value.
export function bayesianBluffAI(view) {
  const cache = new Map();
  const { round, maxHp } = view;

  function estimate(a, b, turn) {
    return 1 / (1 + Math.exp((b - a) * 0.89 + (turn === 0 ? -0.33 : 0.33)));
  }

  function solve(pos) {
    const { l, b, hp, turn, cuff, boost, wires, known } = pos;
    if (!l && !b) return estimate(...hp, turn);
    const key = [l, b, ...hp, turn, ...cuff.map(Number), ...boost.map(Number), Number(wires), known].join(',');
    if (cache.has(key)) return cache.get(key);
    const self = scoreShot(pos, turn);
    const opponent = scoreShot(pos, other(turn));
    const value = turn === 0 ? Math.max(self, opponent) : Math.min(self, opponent);
    cache.set(key, value);
    return value;
  }

  function scoreShot(pos, target) {
    const { l, b, turn, cuff, boost, wires, known } = pos;
    const next = other(turn);
    function path(live) {
      const hp = [...pos.hp];
      const nextCuff = [...cuff];
      const nextBoost = [...boost];
      let nextTurn = turn;
      if (live) {
        hp[target] -= wires ? hp[target] : (boost[turn] ? 2 : 1);
        if (hp[target] <= 0) return target === 0 ? 0 : 1;
        nextBoost[turn] = false;
      }
      if (live || target !== turn) {
        if (cuff[next]) nextCuff[next] = false;
        else nextTurn = next;
      }
      return solve({ l: l - Number(live), b: b - Number(!live), hp, turn: nextTurn,
        cuff: nextCuff, boost: nextBoost, known: null, wires: wires || (round === 3 && Math.max(...hp) <= 2) });
    }
    return expected(chance(l, b, known), () => path(true), () => path(false));
  }

  function plan(pos, inventory) {
    if (!pos.l && !pos.b) return { value: estimate(...pos.hp, 0) };
    const self = scoreShot(pos, 0);
    const opponent = scoreShot(pos, 1);
    let best = { type: 'fire', target: opponent >= self ? 'other' : 'self', value: Math.max(self, opponent) };
    const p = chance(pos.l, pos.b, pos.known);
    const candidates = [...new Set(inventory)].sort((a, b) => (a === 'glass' ? -1 : b === 'glass' ? 1 : 0));
    for (const item of candidates) {
      const ix = inventory.indexOf(item);
      const remaining = [...inventory.slice(0, ix), ...inventory.slice(ix + 1)];
      const valueOf = (changes) => plan({ ...pos, ...changes }, remaining).value;
      let value;
      if (item === 'glass' && p > 0 && p < 1)
        value = expected(p, () => valueOf({ known: 'L' }), () => valueOf({ known: 'B' }));
      if (item === 'beer')
        value = expected(p, () => valueOf({ l: pos.l - 1, known: null }), () => valueOf({ b: pos.b - 1, known: null }));
      if (item === 'inverter')
        value = expected(p, () => valueOf({ l: pos.l - 1, b: pos.b + 1, known: 'B' }),
          () => valueOf({ l: pos.l + 1, b: pos.b - 1, known: 'L' }));
      if (item === 'cigs' && !pos.wires && pos.hp[0] < maxHp)
        value = valueOf({ hp: [pos.hp[0] + 1, pos.hp[1]] });
      if (item === 'cuffs' && !pos.cuff[1])
        value = valueOf({ cuff: [pos.cuff[0], true] });
      if (item === 'saw' && !pos.boost[0])
        value = valueOf({ boost: [true, pos.boost[1]] });
      if (value !== undefined && value - 0.009 > best.value + 1e-8)
        best = { type: 'item', item, value: value - 0.009 };
    }
    return { ...best, ev: { self, other: opponent }, probability: p };
  }

  return plan({ l: view.live, b: view.blank, hp: view.hp, turn: 0, cuff: view.cuffed,
    boost: view.boosted, wires: view.wires, known: view.known }, view.inventory);
}
