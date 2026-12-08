import * as T from 'three';
import { seeded } from './ai_engine.js';

export function mesh(parent, geometry, material, x = 0, y = 0, z = 0, cast = true) {
  const node = new T.Mesh(geometry, material);
  node.position.set(x, y, z);
  node.castShadow = cast;
  node.receiveShadow = true;
  parent.add(node);
  return node;
}

export function box(parent, material, w, h, d, x, y, z, cast = true) {
  return mesh(parent, new T.BoxGeometry(w, h, d), material, x, y, z, cast);
}

export function ball(parent, material, x, y, z, w, h, d, cast = true) {
  const sphere = mesh(parent, new T.SphereGeometry(1, 20, 14), material, x, y, z, cast);
  sphere.scale.set(w, h, d);
  return sphere;
}

export function tube(parent, material, radius, points, steps = 20, cast = true) {
  const curve = new T.CatmullRomCurve3(points.map((point) => new T.Vector3(...point)));
  return mesh(parent, new T.TubeGeometry(curve, steps, radius, 7, false), material, 0, 0, 0, cast);
}

export function metal(color, roughness = .48, metalness = .62) {
  return new T.MeshStandardMaterial({ color, roughness, metalness });
}

export function unlit(color) { return new T.MeshBasicMaterial({ color }); }

export function canvas(w, h = w) {
  const surface = document.createElement('canvas');
  surface.width = w; surface.height = h;
  return surface;
}

export function canvasTexture(surface, srgb = true) {
  const map = new T.CanvasTexture(surface);
  if (srgb) map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 8;
  return map;
}

function surface(kind, rgb, salt) {
  const dim = 1024;
  const albedo = canvas(dim);
  const rock = canvas(dim);
  const grit = canvas(dim);
  const color = albedo.getContext('2d');
  const bump = rock.getContext('2d');
  const rough = grit.getContext('2d');
  const a = color.createImageData(dim, dim);
  const b = bump.createImageData(dim, dim);
  const c = rough.createImageData(dim, dim);
  const random = seeded(salt);
  const cloud = Array.from({ length: 17 * 17 }, () => random());
  const stain = (x, y) => {
    const tx = x / 64, ty = y / 64;
    const ix = Math.floor(tx), iy = Math.floor(ty);
    const dx = tx - ix, dy = ty - iy;
    const fx = dx * dx * (3 - 2 * dx), fy = dy * dy * (3 - 2 * dy);
    const lineA = T.MathUtils.lerp(cloud[iy * 17 + ix], cloud[iy * 17 + ix + 1], fx);
    const lineB = T.MathUtils.lerp(cloud[(iy + 1) * 17 + ix], cloud[(iy + 1) * 17 + ix + 1], fx);
    return T.MathUtils.lerp(lineA, lineB, fy);
  };
  for (let y = 0; y < dim; y++) {
    for (let x = 0; x < dim; x++) {
      const at = 4 * (dim * y + x);
      const scale = random() - .5;
      const rust = stain(x, y) - .5;
      let wear = rust * 52 + scale * 34;
      if (kind === 'barrel') wear = rust * 22 + (scale + Math.sin(y * 1.1) * .3) * 19;
      if (kind === 'wall') wear = rust * 73 + scale * 25 - Math.max(0, Math.sin(x * .055 + y * .011)) * 13;
      if (kind === 'wood') {
        wear = Math.sin(x * .1 + rust * 3 + y * .006) * 13 + rust * 29 + scale * 17;
        const diamonds = Math.sin((x - y) * .23) * Math.sin((x + y) * .23);
        if (y > 192 && y < 835 && x > 61 && x < 962) wear += diamonds > 0 ? diamonds * 18 - 7 : -13;
      }
      for (let k = 0; k < 3; k++) {
        a.data[at + k] = rgb[k] + wear * (k === 0 && kind === 'wall' ? 1.15 : 1);
        b.data[at + k] = 128 + wear * 1.12;
        c.data[at + k] = 179 + rust * 94 + scale * 20;
      }
      a.data[at + 3] = b.data[at + 3] = c.data[at + 3] = 255;
    }
  }
  color.putImageData(a, 0, 0);
  bump.putImageData(b, 0, 0);
  rough.putImageData(c, 0, 0);
  for (let i = 0; i < 450; i++) {
    const x = random() * dim, y = random() * dim;
    if (kind === 'wood') continue;
    const length = 4 + random() * (kind === 'barrel' ? 244 : 102);
    const diag = kind === 'barrel' ? random() * 1.7 : (random() - .5) * length * .8;
    color.globalAlpha = random() * .27;
    color.strokeStyle = i % 4 ? '#d3c5a3' : '#20231e';
    color.lineWidth = 1 + random() * 2.8;
    color.beginPath(); color.moveTo(x, y); color.lineTo(x + length, y + diag); color.stroke();
  }
  color.globalAlpha = 1;

  if (kind === 'table') {
    const outline = (x, y, w, h) => {
      color.strokeStyle = '#d9d6bb';
      color.lineWidth = 3.4;
      color.strokeRect(x, y, w, h);
      color.lineWidth = 1.7;
      color.beginPath();
      for (const sx of [x, x + w]) for (const sy of [y, y + h]) {
        color.moveTo(sx - 7, sy); color.lineTo(sx + 7, sy);
        color.moveTo(sx, sy - 7); color.lineTo(sx, sy + 7);
      }
      color.stroke();
    };
    color.globalAlpha = .79;
    outline(28, 28, 968, 968);
    for (const y of [145, 726]) {
      for (const x of [72, 234, 622, 784]) outline(x, y, 144, 150);
    }
    outline(374, 357, 278, 305);
    color.strokeStyle = '#dbd7b6';
    color.lineWidth = 2;
    color.setLineDash([11, 8]);
    color.beginPath(); color.moveTo(42, 503); color.lineTo(352, 503);
    color.moveTo(674, 503); color.lineTo(984, 503); color.stroke();
    color.setLineDash([]);
    color.font = '700 21px monospace';
    color.fillStyle = '#b9bd9e';
    color.textAlign = 'center';
    color.fillText('DISPATCH', 512, 327);
    color.fillText('SERVICE  /  07', 512, 707);
    color.globalAlpha = .21;
    for (let n = 0; n < 1100; n++) {
      color.fillStyle = n % 2 ? '#41473b' : '#795f42';
      color.fillRect(random() * dim, random() * dim, 3 + random() * 10, 1 + random() * 4);
    }
    color.globalAlpha = 1;
  }
  return { map: canvasTexture(albedo), roughnessMap: canvasTexture(grit, false), bumpMap: canvasTexture(rock, false) };
}

export function palette() {
  const rugged = (kind, rgb, seed, metalness, bumpScale) =>
    new T.MeshStandardMaterial({ ...surface(kind, rgb, seed), roughness: .91, metalness, bumpScale });
  return {
    table: rugged('table', [80, 91, 66], 24, .54, .041),
    wall: rugged('wall', [64, 50, 44], 87, .19, .070),
    steel: rugged('barrel', [70, 73, 79], 74, .65, .026),
    wood: rugged('wood', [82, 46, 27], 11, .03, .028),
    shell: metal(0xba9b5e, .37, .72),
    iron: metal(0x393a37, .75, .59),
    edges: metal(0x564639, .68, .61),
    rusty: metal(0x795040, .77, .42),
    black: metal(0x171a17, .91, .17),
    ivory: metal(0xc8b597, .76, .08),
    fabric: metal(0x242629, .91, .03),
    brass: metal(0xbb8b50, .43, .72),
    porcelain: metal(0xcbb698, .77, .02),
    cream: unlit(0xcbb996),
    red: unlit(0xe7553b),
    green: unlit(0xb8e886),
  };
}

function capScrew(parent, material, x, y, z, radius = .035) {
  const fastener = mesh(parent, new T.CylinderGeometry(radius, radius * 1.05, .027, 6), material, x, y, z, false);
  fastener.rotation.y = .31;
  return fastener;
}

function printPlate(lines, ink, base, w = 512, h = 128) {
  const surface = canvas(w, h);
  const ctx = surface.getContext('2d');
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = ink;
  ctx.lineWidth = 2;
  ctx.strokeRect(8, 8, w - 16, h - 16);
  ctx.fillStyle = ink;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  lines.forEach((line, i) => {
    ctx.font = (i ? '600 23px ' : '800 42px ') + 'monospace';
    ctx.fillText(line, w / 2, h * (.39 + i * .3), w - 30);
  });
  return new T.MeshStandardMaterial({ map: canvasTexture(surface), roughness: .83, metalness: .15 });
}

export function chargeMonitor(parent, m) {
  const group = new T.Group();
  group.position.set(1.91, .16, -.44);
  group.rotation.set(-.21, -.27, -.035);
  parent.add(group);
  box(group, m.edges, 1.11, .70, .48, 0, .18, -.02);
  box(group, m.iron, 1.15, .65, .37, 0, .19, .032);
  box(group, m.black, 1.01, .52, .059, -.01, .235, .235);
  box(group, m.rusty, 1.2, .085, .55, 0, -.155, -.026);
  for (const x of [-.39, .39]) {
    box(group, m.black, .34, .12, .37, x, -.18, -.02, false);
    for (let i = 0; i < 6; i++) box(group, m.black, .04, .14, .04, x + .043 * (i - 2), .513, .008, false);
  }
  const screen = canvas(640, 312);
  const ctx = screen.getContext('2d');
  const texture = canvasTexture(screen);
  mesh(group, new T.PlaneGeometry(.936, .454), new T.MeshBasicMaterial({ map: texture, toneMapped: false }), -.012, .238, .269, false);
  const leds = [];
  for (let i = 0; i < 5; i++) {
    leds.push(box(group, i < 3 ? m.green : m.red, .023, .015, .013, .332 + i * .040, -.076, .267, false));
    box(group, m.brass, .038, .034, .022, -.43 + i * .104, -.077, .269, false);
  }
  const wireA = tube(group, m.rusty, .023, [[.48,.16,-.13],[.68,.18,-.23],[.73,.08,-.29],[.72,-.18,-.40]]);
  const wireB = tube(group, m.rusty, .023, [[.48,.16,-.13],[.68,.17,-.23],[.76,.055,-.18],[.66,.035,-.04]]);
  wireB.visible = false;
  const contact = new T.PointLight(0xcdf58b, .64, 1.1, 1.6);
  contact.position.set(0, .2, .47);
  group.add(contact);

  const bolt = (x, y, dead) => {
    ctx.fillStyle = dead ? '#31563a' : '#c7ff9b';
    ctx.beginPath();
    ctx.moveTo(x + 13, y); ctx.lineTo(x + 39, y); ctx.lineTo(x + 23, y + 22);
    ctx.lineTo(x + 41, y + 22); ctx.lineTo(x + 10, y + 61); ctx.lineTo(x + 18, y + 35);
    ctx.lineTo(x + 2, y + 35); ctx.fill();
  };
  let last = '';
  function update(state, t) {
    const flicker = state.wires && Math.floor(t * 4) % 4 !== 1;
    const hp = state.hp || [2, 2];
    const stamp = [state.round, state.live, state.blank, ...hp, state.result, state.maxHp, flicker].join('/');
    if (last === stamp) return;
    last = stamp;
    wireA.visible = !state.wires; wireB.visible = state.wires;
    const won = state.result === 0 && state.round === 3;
    const lost = state.result === 1;
    ctx.fillStyle = '#0b2519'; ctx.fillRect(0, 0, 640, 312);
    ctx.strokeStyle = '#75b783'; ctx.lineWidth = 2; ctx.strokeRect(14, 14, 612, 284);
    ctx.fillStyle = '#a1dfa0'; ctx.font = '700 29px monospace';
    ctx.fillText('DEALER', 37, 60); ctx.fillText('YOU', 362, 60);
    ctx.strokeStyle = '#2c643d'; ctx.beginPath(); ctx.moveTo(317, 30); ctx.lineTo(317, 173); ctx.stroke();
    for (let index = 0; index < (state.maxHp || 2); index++) {
      bolt(34 + index * 49, 79, index >= hp[1]); bolt(361 + index * 49, 79, index >= hp[0]);
    }
    ctx.strokeStyle = '#2c643d'; ctx.beginPath(); ctx.moveTo(29, 161); ctx.lineTo(610, 161); ctx.stroke();
    ctx.font = '800 33px monospace';
    ctx.fillStyle = won || lost || flicker ? '#eea570' : '#a8ed8b';
    ctx.fillText(won ? 'DEALER FLATLINED' : lost ? 'YOU FLATLINED' : flicker ? 'WIRES CUT - NO HEAL' :
      'LOAD ' + (state.live ?? 2) + ' LIVE  /  ' + (state.blank ?? 2) + ' BLANK', 36, 205, 568);
    ctx.font = '700 27px monospace';
    ctx.fillStyle = '#a6d08f';
    ctx.fillText(won ? '$70,000 COLLECTED' : 'ROUND 0' + (state.round || 1) + '  /  03', 36, 254);
    ctx.fillStyle = '#010a0934';
    for (let y = 1; y < 313; y += 5) ctx.fillRect(0, y, 640, 2);
    texture.needsUpdate = true;
    contact.color.setHex(state.wires ? 0xf46a3b : 0xcdf58b);
    for (let i = 0; i < leds.length; i++) leds[i].visible = !state.wires || flicker || i % 2 === 0;
  }
  return { group, update, contact };
}

export function buildRoom(scene, m) {
  const room = new T.Group();
  scene.add(room);
  box(room, m.wall, 20, .20, 19, 0, -1.7, 0, false);
  box(room, m.wall, 14, 5.9, .25, 0, 1.2, -4.35, false);
  const sides = [[-5.5, -1], [5.5, 1]];
  for (const [x, sign] of sides) {
    box(room, m.wall, .26, 5.9, 11.2, x, 1.2, .24, false);
    for (const y of [-.95, 1.28, 2.86]) {
      box(room, m.iron, .21, .15, 11.2, x - sign * .14, y, .14);
      box(room, m.rusty, 11, .12, .15, 0, y, -4.14);
    }
  }
  for (const x of [-4.9, -2.7, 2.74, 5.0]) {
    box(room, m.edges, .16, 5.35, .34, x, 1.04, -4.14);
    box(room, m.iron, .31, 5.31, .11, x, 1.04, -3.985);
    for (let y = -.8; y < 3.6; y += .66) ball(room, m.brass, x, y, -3.913, .035, .035, .023, false);
  }
  const hatch = new T.Group();
  hatch.position.set(.05, 1.24, -4.14);
  room.add(hatch);
  box(hatch, m.edges, 3.76, 3.48, .30, 0, 0, 0);
  box(hatch, m.black, 3.49, 3.13, .14, 0, .02, .193);
  for (let i = 0; i < 11; i++) {
    const louver = box(hatch, i % 4 === 0 ? m.iron : m.black, 3.37, .18, .25, 0, -1.47 + .269 * i, .233);
    louver.rotation.x = -.32;
  }
  const warning = printPlate(['CHARGE ROOM', 'DOOR SEALS FROM INSIDE'], '#cbb08c', '#3b3129');
  mesh(room, new T.PlaneGeometry(1.19, .30), warning, -3.63, 1.87, -4.013, false);

  for (let side of [-1, 1]) {
    const shelf = new T.Group();
    shelf.position.set(side * 3.75, 0, -3.34);
    shelf.rotation.y = side * -.13;
    room.add(shelf);
    for (const x of [-.72, .72]) for (const z of [-.27, .27])
      box(shelf, m.iron, .065, 2.4, .065, x, .46, z);
    for (const y of [-.52, .24, 1.02]) {
      box(shelf, m.edges, 1.55, .075, .67, 0, y, 0);
      for (let i = 0; i < 5; i++) {
        const x = -.57 + i * .28;
        if ((i + side + y) > 3.5) continue;
        const h = .17 + (i % 3) * .085;
        const mat = i % 2 ? m.edges : m.iron;
        mesh(shelf, new T.CylinderGeometry(.089, .093, h, 10), mat, x, y + h / 2 + .042, .03 + Math.sin(i * 3) * .13, false);
        mesh(shelf, new T.CylinderGeometry(.101, .101, .025, 10), m.rusty, x, y + h + .04, .03 + Math.sin(i * 3) * .13, false);
      }
    }
  }

  const cable = metal(0x302720, .94, .2);
  for (let i = 0; i < 7; i++) {
    const j = i * .13;
    tube(room, i % 3 ? cable : m.rusty, .023 + i % 3 * .008,
      [[-5.2,3.16-j*.25,-3.76],[-3.3,2.48-j,-3.67],[-.88,2.1-j*.62,-3.64],[1.69,2.36-j*.72,-3.8],[5.15,3.10-j*.68,-3.77]], 26);
  }
  for (const [x, s] of sides) {
    tube(room, m.edges, .066, [[x*.96,4.2,-3.75],[x*.97,3.13,-3.72],[x*.9,2.76,-3.60],[x*.87,-.79,-3.60]], 18);
    tube(room, m.rusty, .035, [[x*.91,3.6,-3.6],[x*.73,3.14,-3.52],[x*.76,2.04,-3.53],[x*.74,1.38,-3.53]], 17);
    const housing = box(room, m.black, .45, .79, .27, s * 2.38, 1.61, -3.91);
    housing.rotation.z = .1 * s;
    for (let i = 0; i < 3; i++) box(room, i === 0 ? m.red : m.rusty, .095, .044, .05, s * 2.38, 1.41 + .13 * i, -3.76);
  }

  const table = new T.Group();
  scene.add(table);
  box(table, m.iron, 5.52, .19, 4.35, 0, -.152, .05);
  const surface = mesh(table, new T.PlaneGeometry(5.31, 4.14), m.table, 0, -.002, .05, false);
  surface.rotation.x = -Math.PI / 2;
  for (const z of [-2.07, 2.17]) {
    box(table, m.edges, 5.53, .10, .135, 0, -.046, z);
    box(table, m.rusty, 5.45, .025, .033, 0, .006, z);
    for (let i = 0; i < 8; i++) capScrew(table, m.brass, -2.55 + .73 * i, .005, z);
  }
  for (const x of [-2.72, 2.72]) {
    box(table, m.edges, .15, .105, 4.18, x, -.046, .05);
    for (let i = 0; i < 6; i++) capScrew(table, m.edges, x, .009, -1.84 + .76 * i);
    for (const z of [-1.88, 1.96]) {
      box(table, m.iron, .17, 1.45, .19, x * .85, -.83, z);
      box(table, m.edges, .27, .23, .28, x * .85, -.28, z);
    }
  }
  for (let i = 0; i < 7; i++) box(table, m.iron, .19, .055, .32, -.57 + i * .19, .018, -.108);
  box(table, m.edges, 1.51, .125, .41, 0, -.027, -.107);
  const monitor = chargeMonitor(table, m);
  tube(table, m.rusty, .025, [[2.25,.13,-.7],[2.60,.04,-.78],[2.76,-.20,-.85],[2.80,-.78,-1.81]], 17);
  tube(table, m.iron, .023, [[2.31,.09,-.68],[2.61,.035,-.55],[2.77,-.16,-.60],[2.78,-.82,-1.86]], 17);

  const lamp = new T.Group();
  lamp.position.set(.03, 2.86, -.64);
  lamp.rotation.z = -.05;
  room.add(lamp);
  const points = [[.075,.4],[.095,.35],[.10,.17],[.24,.125],[.43,-.005],[.455,-.082],[.441,-.107],[.361,-.105]]
    .map(([r,y]) => new T.Vector2(r, y));
  mesh(lamp, new T.LatheGeometry(points, 32), m.iron);
  tube(room, cable, .041, [[.02,2.98,-.64],[.045,3.53,-.65],[.52,3.71,-.66],[.62,4.30,-.69]], 14);
  const bulbMaterial = new T.MeshBasicMaterial({ color: 0xffe6b2, toneMapped: false });
  ball(lamp, bulbMaterial, 0, -.13, 0, .21, .12, .21, false);
  for (let j = 0; j < 3; j++) {
    const ring = mesh(lamp, new T.TorusGeometry(.37 - j * .059, .017, 6, 25), m.iron, 0, -.15 - j * .095, 0);
    ring.rotation.x = Math.PI / 2;
  }
  for (let i = 0; i < 10; i++) {
    const angle = i * Math.PI / 5;
    const x = Math.cos(angle), z = Math.sin(angle);
    tube(lamp, m.iron, .016, [[.37*x,-.13,.37*z],[.335*x,-.24,.335*z],[.22*x,-.36,.22*z]], 6);
  }
  const hazard = new T.PointLight(0xff2a16, 0, 10, 1.6);
  hazard.position.set(2.84, 1.79, -2.62);
  scene.add(hazard);
  box(room, m.black, .48, .17, .29, 2.83, 1.82, -3.03);
  const hazardLens = box(room, m.red, .35, .09, .036, 2.83, 1.82, -2.868, false);
  hazardLens.visible = false;
  return { room, table, monitor, lamp, bulbMaterial, hazard, hazardLens };
}
