import * as T from 'three';
import { seeded } from './ai_engine.js';
import { ball, box, buildRoom, canvas, canvasTexture, lightVoid, mesh, palette, unlit } from './room.js';
import { buildDealer, buildGun, loadCoverAssets } from './cover-assets.js';
import { itemModel } from './objects.js';

const vec = (x, y, z) => new T.Vector3(x, y, z);
const Z = vec(0, 0, 1);
const clamp = (x, min = 0, max = 1) => T.MathUtils.clamp(x, min, max);
const ease = (x) => { const t = clamp(x); return t * t * (3 - 2 * t); };
const idlePos = () => vec(-.38, .247, .53);
const idleQ = new T.Quaternion().setFromEuler(new T.Euler(0, 2.57, 1.31));
const dealerHold = vec(-.051, .867, -1.44);
const dealerHoldQ = new T.Quaternion().setFromEuler(new T.Euler(-.041, .655, -.029));
const frame = {
  room: [[.03, 1.87, 4.53], [.02, .64, -1.28], 42],
  dealer: [[-.32, 1.64, 3.39], [0, 1.00, -2.01], 37],
  table: [[-.27, 2.45, 4.37], [.07, .42, -1.03], 45],
  monitor: [[.51, 1.71, 4.11], [.11, .71, -1.32], 42],
  landing: [[-.61, 1.64, 4.65], [-.70, .91, -1.50], 43],
  cover: [[.015, 1.56, 4.78], [.015, 1.292, -2.14], 35],
};
const portraits = {
  room: [[.03, 1.60, 5.22], [.01, .62, -1.26], 43],
  dealer: [[-.10, 1.60, 4.87], [0, .97, -1.86], 42],
  table: [[-.14, 1.96, 5.30], [0, .51, -1.04], 45],
  monitor: [[.10, 1.61, 4.96], [0, .70, -1.12], 43],
  landing: [[.02, 1.58, 5.24], [0, .58, -1.04], 44],
  cover: [[.02, 1.56, 5.78], [.02, 1.18, -1.86], 50],
};

function vaporMap() {
  const sprite = canvas(128), ctx = sprite.getContext('2d');
  const image = ctx.createImageData(128, 128);
  for (let y = 0; y < 128; y++) for (let x = 0; x < 128; x++) {
    const i = 4 * (y * 128 + x);
    const a = (x - 64) / 64, b = (y - 64) / 64;
    const warp = Math.hypot(a * (1.1 + .23 * Math.sin(b * 12)), b);
    const eddy = (.75 + .25 * Math.sin(x * .16 + y * .21) * Math.cos(x * .21 - y * .13)) ** 1.6;
    image.data[i] = 224; image.data[i + 1] = 215; image.data[i + 2] = 194;
    image.data[i + 3] = 230 * Math.max(0, 1 - warp) ** 2.1 * eddy;
  }
  ctx.putImageData(image, 0, 0);
  return canvasTexture(sprite);
}

function smoke(scene, texture, i) {
  const material = new T.SpriteMaterial({ map: texture, transparent: true, opacity: 0,
    depthWrite: false, color: 0xebe2ce, rotation: i * .66 });
  const cloud = new T.Sprite(material);
  scene.add(cloud);
  return cloud;
}

export async function makeWorld(mount, { prototype = false, debug = false, cover = false } = {}) {
  const assets = await loadCoverAssets();
  const scene = new T.Scene();
  scene.background = new T.Color(0x020403);
  const renderer = new T.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.outputColorSpace = T.SRGBColorSpace;
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.02;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFSoftShadowMap;
  mount.append(renderer.domElement);

  const camera = new T.PerspectiveCamera(42, 1, .10, 35);
  const aimAt = new T.Vector3();
  let portrait = false, initialized = false, gripBlend = 1;
  const m = palette();
  buildRoom(scene, m);
  const light = lightVoid(scene);
  const gun = buildGun(scene, assets.gun);
  const dealer = buildDealer(scene, assets.model, assets.mask);
  if (cover) {
    for (const [kind, x, z, yaw] of [['L', -.653, -.32, 2.46], ['B', -.382, -.02, 2.46]]) {
      const shell = assets.shell(kind);
      shell.position.set(x, .076, z);
      shell.rotation.y = yaw;
      shell.scale.setScalar(1.58);
      scene.add(shell);
    }
  }
  const plasma = new T.PointLight(0xff6e25, 0, 7, 1.6);
  scene.add(plasma);
  const flashMat = new T.MeshBasicMaterial({ color: 0xffb947, transparent: true,
    opacity: 0, blending: T.AdditiveBlending, depthWrite: false, toneMapped: false });
  const flash = ball(scene, flashMat, 0, 0, 0, 1, 1, 1, false);
  flash.visible = false;
  const flashCore = mesh(flash, new T.IcosahedronGeometry(.66, 0),
    new T.MeshBasicMaterial({ color: 0xffebbd, toneMapped: false }), 0, 0, 0, false);

  let vaporTexture;
  const gunSmoke = prototype ? [] : Array.from({ length: 7 }, (_, i) => smoke(scene, vaporMapShared(), i + 3));
  const cigSmoke = prototype ? [] : Array.from({ length: 6 }, (_, i) => smoke(scene, vaporMapShared(), i + 8));
  function vaporMapShared() { return vaporTexture ||= vaporMap(); }
  const stick = new T.Group();
  scene.add(stick);
  stick.visible = false;
  if (!prototype) {
    const paper = new T.CylinderGeometry(.020, .018, .24, 10);
    mesh(stick, paper, m.ivory).rotation.z = Math.PI / 2;
    ball(stick, unlit(0xf97933), .12, 0, 0, .021, .020, .020, false);
    ball(stick, unlit(0xffd18a), .131, 0, 0, .009, .014, .014, false);
  }

  let firstAim, activeShot, itemEffect, shaft, ejection, stockIn, transientCamera;
  let hitAt = -30, deathAt = Infinity, smokeAt = -30, wireAt = -30;
  let layout = [[], []];
  const fliers = [], tray = [];
  const crate = new T.Group();
  const lid = new T.Group();
  if (!prototype) {
    scene.add(crate);
    crate.position.set(-.19, .02, -.98);
    box(crate, m.edges, 1.24, .056, .57, 0, .03, 0);
    box(crate, m.iron, 1.26, .24, .043, 0, .15, -.275);
    box(crate, m.iron, 1.26, .24, .043, 0, .15, .274);
    for (const x of [-.60, .60]) box(crate, m.iron, .049, .242, .57, x, .15, 0);
    lid.position.set(0, .276, -.277);
    crate.add(lid);
    box(lid, m.steel, 1.29, .062, .57, 0, .015, .278);
    box(lid, m.rusty, 1.25, .015, .06, 0, .051, .514);
    for (const x of [-.36, .36]) box(crate, m.brass, .108, .087, .035, x, .167, .302);
  }
  crate.visible = false;
  const smokeFrom = vec(0, 0, 0);
  const particles = Array.from({ length: prototype ? 14 : 24 }, (_, i) => {
    const mat = new T.MeshBasicMaterial({ color: 0xfdd3a2, toneMapped: false, transparent: true, depthWrite: false });
    const piece = mesh(scene, new T.TetrahedronGeometry(.032 + (i % 3) * .017), mat, 0, 0, 0, false);
    piece.visible = false;
    return piece;
  });
  const arcPoints = new Float32Array(14 * 3);
  const arcGeometry = new T.BufferGeometry();
  arcGeometry.setAttribute('position', new T.BufferAttribute(arcPoints, 3));
  const arc = new T.Line(arcGeometry, new T.LineBasicMaterial({ color: 0xadf9ff, toneMapped: false,
    transparent: true, opacity: .84, blending: T.AdditiveBlending, depthWrite: false }));
  arc.frustumCulled = false;
  arc.visible = false;
  const relay = new T.PointLight(0x52fff3, 0, 1.35, 1.4);
  scene.add(arc, relay);
  const ray = new T.Raycaster();
  const panel = debug ? [
    new T.BoxHelper(dealer.skull, 0x7bfb79),
    new T.BoxHelper(gun.root, 0x7bfb79),
    new T.BoxHelper(dealer.jaw || dealer.skull, 0xe76d55),
  ] : [];
  panel.forEach((node) => { node.material.depthTest = false; scene.add(node); });

  function paintSize() {
    const width = mount.clientWidth, height = mount.clientHeight;
    portrait = width / height < .76;
    const limit = portrait ? 1.35 : 1.45;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, limit));
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
  }
  paintSize();
  window.addEventListener('resize', paintSize, { passive: true });

  function load(inventory, left, t, nextRound) {
    firstAim = activeShot = itemEffect = null;
    if (nextRound) {
      deathAt = Infinity;
      hitAt = -30;
    }
    for (const row of layout) for (const item of row) scene.remove(item);
    for (const shell of tray) scene.remove(shell.node);
    for (const shell of fliers) scene.remove(shell.node);
    tray.length = fliers.length = 0;
    stockIn = { t, supplies: !debug && Boolean(inventory[0].length) };
    layout = prototype ? [[], []] : inventory.map((items, actor) => items.map((type, index) => {
      const node = itemModel(type, m);
      node.userData.actor = actor;
      node.userData.home = vec([-1.86, -1.02, .98, 1.84][index], 0, actor ? -1.40 : 1.29);
      node.position.copy(node.userData.home);
      node.rotation.y = (actor ? Math.PI : 0) + [.24, -.39, .26, -.36][index];
      scene.add(node);
      return node;
    }));
    const total = left.live + left.blank;
    for (let i = 0; i < total; i++) {
      const isLive = i < left.live;
      const node = assets.shell(isLive ? 'L' : 'B');
      node.scale.setScalar(1.14);
      scene.add(node);
      tray.push({ node, x: (i - (total - 1) / 2) * .168, sign: isLive ? -1 : 1, t: t + .32 + i * .11 });
    }
  }

  function aim(actor, target, at, fireAt, clip = false) {
    firstAim = { actor, target, at, fireAt, clip };
    activeShot = null;
  }

  function fire(event, t) {
    activeShot = { t, event };
    if (event.target === 1 && event.damage) hitAt = t;
    if (event.damage) {
      gun.root.updateMatrixWorld(true);
      gun.muzzle.getWorldPosition(smokeFrom);
      smokeAt = t;
    }
  }

  function eject(shell, t, actor) {
    ejection = { t };
    const node = assets.shell(shell);
    const rng = seeded(Math.round(t * 90) + shell.charCodeAt(0) + actor * 991);
    const from = gun.port.getWorldPosition(new T.Vector3());
    from.y = Math.max(.27, from.y);
    const target = vec(-.25 + rng() * 1.11, .045, .19 + rng() * 1.02);
    scene.add(node);
    fliers.push({ node, from, target, t, spin: rng() * 16 + 8 });
    if (fliers.length > 12) scene.remove(fliers.shift().node);
  }

  function take(actor, type, t, detail) {
    const index = layout[actor].findIndex((node) => node.userData.item === type);
    const node = layout[actor].splice(index, index < 0 ? 0 : 1)[0];
    if (itemEffect?.node) scene.remove(itemEffect.node);
    const home = node ? node.position.clone() : vec(-.9, 0, actor ? -1.4 : 1.29);
    itemEffect = { node, actor, type, t, home, detail };
    if (type === 'saw') shaft = { t };
  }

  function finish(t, dealerLost) {
    if (dealerLost) deathAt = t;
  }

  function cut(t) { wireAt = t; }

  function direct(focus, expires = Infinity) { transientCamera = { focus, expires }; }

  function setGun(t, dt, state, ready) {
    const age = firstAim ? t - firstAim.at : -1;
    const fired = activeShot ? t - activeShot.t : -1;
    const useItem = itemEffect && t - itemEffect.t < 1.82;
    const rackAge = ejection ? t - ejection.t : 20;
    const pump = rackAge >= -.18 && rackAge < .35 ?
      Math.sin(Math.PI * clamp((rackAge + .18) / .53)) : 0;
    const maintain = firstAim ? ease(age / .88) * (fired < 0 ? 1 : 1 - ease((fired - .30) / 1.75)) : 0;
    const recoil = fired >= 0 && fired < .66 ? Math.sin(Math.min(Math.PI, fired * 11 + .67)) * Math.exp(-fired * 6) : 0;
    const actor = maintain > .02 ? firstAim.actor : state.turn;
    const short = fired >= 0 && fired < 1.42 ? Boolean(activeShot.event.short) :
      Boolean(state.boosted?.[actor]) && !(shaft && t - shaft.t < .76);
    const playerHolding = ready && state.turn === 0;
    const held = cover || !playerHolding;
    gripBlend = cover ? 1 : T.MathUtils.lerp(gripBlend, held ? 1 : 0, 1 - Math.exp(-dt * 7.5));
    const stockAge = stockIn ? t - stockIn.t : 10;
    const onTable = !cover && (stockAge < 2.25 || (useItem && itemEffect.actor === 1));
    const holding = onTable ? 0 : gripBlend;
    const settle = onTable ? 0 : ease((stockAge - 2.25) / .46);
    let at = idlePos();
    if (playerHolding && !useItem) at.add(vec(.12, .06, .24));
    at.lerp(dealerHold, holding * settle);
    at.y += Math.sin(t * 1.87) * .018 * holding * settle;
    const angle = idleQ.clone().slerp(dealerHoldQ, holding * settle);
    gun.showShort(short, pump);
    if (maintain > 0) {
      const shooter = firstAim.actor;
      const facesSelf = firstAim.target === 'self';
      const squared = firstAim.clip;
      const muzzleWorld = shooter === 1 ?
        facesSelf ? vec(-.51, 1.08, -2.01) : vec(-.13, .79, -.66) :
        facesSelf ? vec(.33, .91, 2.32) : vec(.11, .58, .25);
      if (squared) new T.Box3().setFromObject(dealer.jaw || dealer.skull).getCenter(muzzleWorld);
      const aimPoint = shooter === 1 ? facesSelf ? vec(-.44, 1.05, -2.62) : vec(.17, 1.25, 3.70) :
        facesSelf ? vec(.68, 1.55, 3.78) : vec(.03, 1.06, -2.62);
      const aimingAtDealer = shooter === 1 ? facesSelf : !facesSelf;
      if (aimingAtDealer && !squared) {
        dealer.skull.getWorldPosition(aimPoint);
        if (shooter === 1) muzzleWorld.copy(aimPoint).add(vec(-.30, -.20, .63));
      }
      if (squared) aimPoint.copy(muzzleWorld).add(vec(.05, .23, -2));
      const heading = aimPoint.sub(muzzleWorld).normalize();
      const turned = new T.Quaternion().setFromUnitVectors(Z, heading);
      const muzzleLocal = gun.muzzle.position.clone().multiply(gun.root.scale);
      const root = muzzleWorld.clone().sub(muzzleLocal.applyQuaternion(turned));
      root.addScaledVector(heading, -recoil * (activeShot?.event.short ? .46 : .26));
      root.y += recoil * .08;
      at.lerp(root, maintain);
      angle.slerp(turned, maintain);
    }
    gun.root.position.copy(at);
    gun.root.quaternion.copy(angle);
    gun.root.rotateX(recoil * .17);
    gun.root.updateMatrixWorld(true);
    const heldByDealer = maintain > .09 ? firstAim.actor === 1 : holding * settle > .82;
    return { maintain, fired, heldByDealer, brace: holding * settle * (1 - maintain) };
  }

  function updateProps(t) {
    let left, right, puffs = null, sparks = null;
    const yr = stockIn ? t - stockIn.t : 50;
    for (const row of layout) for (const [i, node] of row.entries()) {
      const home = node.userData.home;
      const u = ease((yr - .43 - i * .12) / .56);
      node.position.copy(home);
      if (yr < 1.8) {
        node.visible = yr > .53 + i * .12;
        node.position.lerp(vec(-.19 + (i - 1.5) * .18, .25, -.98), 1 - u);
        node.position.y += Math.sin(u * Math.PI) * .28;
        node.rotation.z = (1 - u) * .62 * (i % 2 ? 1 : -1);
      } else node.visible = true;
    }
    if (!prototype) {
      crate.visible = Boolean(stockIn?.supplies && yr > 0 && yr < 2.75);
      crate.position.y = .02 - ease((yr - 1.96) / .77) * .52;
      lid.rotation.x = -1.84 * ease((yr - .08) / .46);
    }
    for (const { node, x, t: spawn, sign } of tray) {
      const age = t - spawn;
      const loaded = ease((age - 1.30) / .64);
      node.visible = age > 0 && loaded < 1;
      node.position.set(T.MathUtils.lerp(x, .13, loaded), .075 + Math.max(0, .28 - age) * .75 +
        Math.sin(Math.PI * loaded) * .30, T.MathUtils.lerp(-.09 + sign * .019, .21, loaded));
      node.rotation.set(.24 * loaded, Math.PI * loaded * 1.4, (1 - loaded) * .05);
    }
    for (const { node, from, target, t: start, spin } of fliers) {
      const age = t - start, u = clamp(age / .62);
      node.visible = age >= 0;
      node.position.copy(from).lerp(target, ease(u));
      node.position.y += Math.sin(Math.PI * u) * (.33 + .12 * Math.cos(spin)) +
        Math.abs(Math.sin(clamp((age - .53) / .53) * Math.PI * 2.7)) * .13 * (1 - clamp((age - .53) / .53));
      node.rotation.set(spin * Math.min(age, 1.05), spin * Math.min(age, 1.0) * .72, u * 2.32);
    }
    if (itemEffect) {
      const { t: start, home, actor, type, node } = itemEffect;
      const age = t - start, lift = ease((age - .39) / .56);
      const targetZ = actor ? -1.81 : .98;
      const target = {
        glass: vec(-.22, actor ? .81 : .53, targetZ),
        beer: vec(.42, actor ? .68 : .48, targetZ),
        cigs: vec(.38, actor ? .76 : .47, targetZ - .04),
        cuffs: vec(.72, .13, actor ? .91 : -1.02),
        saw: vec(-.45 + Math.sin(age * 27) * .083, .31, .24),
        inverter: vec(.29, .17, -.02),
      }[type];
      const at = home.clone().lerp(target, lift);
      at.y += Math.sin(Math.PI * lift) * .22;
      if (node) {
        node.position.copy(at);
        node.rotation.x = type === 'glass' ? lift * -1.32 : type === 'saw' ? .50 + Math.sin(age * 21) * .15 : lift * .32;
        node.rotation.y += Math.sin(t * 13) * .011;
        node.visible = age < (type === 'glass' ? 1.04 : type === 'cuffs' ? 2.65 : 1.78);
        if (!node.visible) scene.remove(node);
      }
      if (actor && age < 1.87) {
        const s = home.x < 0 ? -1 : 1;
        const into = ease(age / .42) * (1 - ease((age - 1.30) / .58));
        const idle = vec(s * .90, .121, -1.97);
        const contact = at.clone().add(vec(s * .04, -.015, -.19));
        if (s === 1) right = idle.lerp(contact, into);
        else left = idle.lerp(contact, into);
        if (type === 'cuffs') right = vec(.92, .09, -1.68).lerp(at.clone().add(vec(.20, .08, -.26)), into);
      }
      if (type === 'cigs' && age > .78 && age < 5.6) {
        if (actor) stick.position.copy(dealer.jaw.getWorldPosition(vec())).add(vec(.26, .062, .11));
        else stick.position.set(.65, .61, 1.71);
        stick.rotation.set(0, actor ? -.55 : .84, -.16 + .09 * Math.sin(age * 2));
        puffs = { t: start + .78, from: stick.position.clone().add(vec(.13, 0, .06)) };
        if (actor && age < 3.0) {
          const puff = ease((age - .78) / .36) * (1 - ease((age - 2.2) / .8));
          right = (right || vec(.88, .121, -1.97)).lerp(stick.position.clone().add(vec(.10,-.10,.11)), puff);
        }
      }
      if (type === 'glass' || type === 'saw' || type === 'inverter') {
        sparks = { type, age: age - (type === 'glass' ? 1.04 : .64), from: at };
      }
    }
    stick.visible = Boolean(puffs);
    if (t - wireAt < 1.06) sparks = { type: 'wires', age: t - wireAt, from: vec(2.48, .31, -.56) };
    if (prototype && t >= deathAt && t - deathAt < .8) {
      sparks = { type: 'shatter', age: t - deathAt, from: vec(0, .67, -2.57) };
    }
    arc.visible = Boolean(sparks && (sparks.type === 'inverter' || sparks.type === 'wires') &&
      sparks.age >= 0 && sparks.age < .66 && Math.sin(sparks.age * 45) > -.36);
    relay.intensity = arc.visible ? 3.6 * (1 - sparks.age / .72) : 0;
    if (arc.visible) {
      const inverter = sparks.type === 'inverter';
      arc.material.color.setHex(inverter ? 0x9afaff : 0xffcb82);
      relay.color.setHex(inverter ? 0x59f4ff : 0xff933b);
      relay.position.copy(sparks.from).add(vec(0, .12, 0));
      const start = sparks.from.clone().add(vec(-.24, .15, .04));
      const end = sparks.from.clone().add(vec(.29, .18, -.16));
      for (let i = 0; i < arcPoints.length / 3; i++) {
        const u = i / (arcPoints.length / 3 - 1), wiggle = Math.sin(Math.PI * u);
        const contact = start.clone().lerp(end, u);
        contact.y += .10 * (Math.sin(i * 2.9 + t * 69) + 1.6) * wiggle;
        contact.z += .073 * Math.sin(i * 3.7 - t * 61) * wiggle;
        contact.toArray(arcPoints, i * 3);
      }
      arcGeometry.attributes.position.needsUpdate = true;
    }
    const hues = { glass: 0xc9e1e5, saw: 0xfaa03b, inverter: 0x71f0ff, wires: 0xffa969, shatter: 0xf5f5f1 };
    for (const [i, piece] of particles.entries()) {
      const u = sparks ? sparks.age - i * .008 : 9;
      piece.visible = Boolean(sparks) && u >= 0 && u < .73;
      if (!piece.visible) continue;
      piece.material.opacity = 1 - u / .73;
      piece.material.color.setHex(hues[sparks.type]);
      piece.position.copy(sparks.from).add(vec(Math.sin(i * 121.2) * u * .82,
        u * (1.10 + Math.sin(i * 61) * .7) - 1.2 * u ** 2, Math.cos(i * 71) * u * .64));
      piece.rotation.set(i + 7 * u, i * .3 + u * 9, -.3 + i * .3);
      piece.scale.set(prototype ? 2.8 : 1.7, i % 3 ? .60 : 1.14, 1);
    }
    return { left, right, puffs };
  }

  function updateClouds(t, onset, from, clouds, opacity, rate) {
    for (const [i, cloud] of clouds.entries()) {
      const u = t - onset - i * rate;
      cloud.visible = u >= 0 && u < 3.65;
      if (!cloud.visible) continue;
      cloud.position.copy(from).add(vec(.16 * u + Math.sin(i * 9.2) * .08, u * .29,
        Math.cos(i * 3.7) * .12 + Math.sin(u * .82) * .29));
      cloud.scale.setScalar(.18 + u * .32 + (i % 3) * .12);
      cloud.material.opacity = opacity * Math.sin(Math.PI * clamp(u / 3.65));
      cloud.material.rotation = .35 * u + i * .6;
    }
  }

  function draw(t, dt, state, phase, ready, speak, render = true) {
    const selected = cover ? 'cover' : phase === 'landing' ? 'landing' :
      transientCamera && transientCamera.expires > t ? transientCamera.focus : 'room';
    const preset = (portrait ? portraits : frame)[selected];
    const targetPos = vec(...preset[0]), targetAim = vec(...preset[1]);
    const jolt = activeShot && activeShot.t <= t ? Math.exp(-(t - activeShot.t) * 7) * (activeShot.event.damage ? .043 : .009) : 0;
    const handHeld = cover ? 0 : Math.sin(t * .41) * .062 + Math.sin(t * .9) * .021;
    targetPos.x += handHeld + Math.sin(t * 74) * jolt;
    targetPos.y += cover ? 0 : Math.sin(t * .86) * .031 + Math.cos(t * 55) * jolt;
    targetAim.x += cover ? 0 : Math.sin(t * .58) * .054;
    if (prototype) {
      targetPos.x += Math.sin(t * .84) * .46;
      targetPos.y += Math.sin(t * .91 + .7) * .18;
      targetPos.z += Math.cos(t * .86) * .31;
      targetAim.x += Math.sin(t * .65 - .38) * .23;
    }
    const easeTime = initialized ? 1 - Math.exp(-dt * 1.95) : 1;
    camera.position.lerp(targetPos, easeTime);
    aimAt.lerp(targetAim, easeTime);
    camera.fov = T.MathUtils.lerp(camera.fov, preset[2], easeTime);
    camera.lookAt(aimAt);
    if (!cover) camera.rotateZ(Math.sin(t * .46) * .003 + jolt * Math.sin(t * 66) * .12);
    camera.updateProjectionMatrix();
    initialized = true;

    const { maintain, fired, heldByDealer, brace } = setGun(t, dt, state, ready);
    const { left, right, puffs } = updateProps(t);
    const hit = t >= hitAt ? Math.exp(-Math.max(0, t - hitAt) * 2.4) : 0;
    const dead = t >= deathAt ? ease((t - deathAt) / 1.46) : 0;
    dealer.pose({ t, hit, dead, left, right, cover, grip: heldByDealer ? gun.root : null,
      rack: gun.rack.position.z, rackScale: gun.rack.scale.z, brace, intent: Math.max(speak * .74, maintain * .39),
      speak, focus: gun.root.position.x });
    updateClouds(t, smokeAt, smokeFrom, gunSmoke, .50, .085);
    updateClouds(t, puffs?.t ?? -20, puffs?.from || smokeFrom, cigSmoke, .56, .28);
    flash.visible = fired >= 0 && fired < .11 && Boolean(activeShot?.event.damage);
    if (flash.visible) {
      gun.muzzle.getWorldPosition(flash.position);
      flash.quaternion.copy(gun.root.quaternion);
      const scale = activeShot.event.short ? 1.38 : 1;
      flash.scale.set(.22 * scale, .18 * scale, (.42 - fired * 1.9) * scale);
      flash.material.opacity = (1 - fired / .11) * .82;
      flashCore.rotation.z = t * 43;
      plasma.position.copy(flash.position);
      plasma.intensity = (1 - fired / .11) * 76 * scale;
    } else plasma.intensity = 0;
    light(t);
    for (const node of panel) node.update();
    if (render) renderer.render(scene, camera);
  }

  function hitItem(x, y) {
    const rect = renderer.domElement.getBoundingClientRect();
    ray.setFromCamera(new T.Vector2((x - rect.left) / rect.width * 2 - 1,
      1 - (y - rect.top) / rect.height * 2), camera);
    const touched = ray.intersectObjects(layout[0], true)[0];
    if (!touched) return null;
    let node = touched.object;
    while (node.parent && node.userData.actor !== 0) node = node.parent;
    return node.userData.item;
  }

  function jawClip() {
    scene.updateMatrixWorld(true);
    return new T.Box3().setFromObject(dealer.jaw || dealer.skull)
      .containsPoint(gun.muzzle.getWorldPosition(new T.Vector3()));
  }

  return { renderer, draw, load, aim, fire, take, eject, finish, cut, direct, hitItem, jawClip };
}
