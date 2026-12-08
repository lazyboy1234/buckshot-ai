import * as T from 'three';
import { ball, box, canvas, canvasTexture, mesh, metal, tube, unlit } from './room.js';

const UP = new T.Vector3(0, 1, 0);

function cylinder(parent, material, radius, length, x, y, z, axis = 'y', sides = 16) {
  const node = mesh(parent, new T.CylinderGeometry(radius, radius, length, sides), material, x, y, z);
  if (axis === 'z') node.rotation.x = Math.PI / 2;
  if (axis === 'x') node.rotation.z = Math.PI / 2;
  return node;
}

function label(words, ink, base, size) {
  const plate = canvas(384, 128);
  const ctx = plate.getContext('2d');
  ctx.fillStyle = base; ctx.fillRect(0, 0, 384, 128);
  ctx.strokeStyle = ink; ctx.strokeRect(7, 7, 370, 114);
  ctx.font = '900 ' + size + 'px "SF Pro", monospace';
  ctx.textBaseline = 'middle'; ctx.textAlign = 'center'; ctx.fillStyle = ink;
  ctx.fillText(words, 192, 65, 350);
  return new T.MeshStandardMaterial({ map: canvasTexture(plate), roughness: .69 });
}

function plateShape(points, thickness) {
  const shape = new T.Shape();
  points.forEach(([x, y], i) => i ? shape.lineTo(x, y) : shape.moveTo(x, y));
  shape.closePath();
  const geo = new T.ExtrudeGeometry(shape, { depth: thickness, bevelEnabled: true,
    bevelSegments: 2, bevelThickness: .015, bevelSize: .014 });
  geo.translate(0, 0, -thickness / 2);
  return geo;
}

export function shellModel(m, kind) {
  const shell = new T.Group();
  const color = metal(kind === 'L' ? 0x9b3129 : 0x1d7884, .54, .14);
  cylinder(shell, color, .042, .157, 0, 0, .027, 'z');
  cylinder(shell, m.shell, .045, .048, 0, 0, -.063, 'z');
  cylinder(shell, m.brass, .050, .012, 0, 0, -.092, 'z');
  cylinder(shell, m.iron, .020, .004, 0, 0, -.100, 'z');
  cylinder(shell, color, .038, .009, 0, 0, .109, 'z');
  const star = metal(kind === 'L' ? 0x612820 : 0x174351, .47, .23);
  for (let i = 0; i < 3; i++) {
    const seam = box(shell, star, .073, .004, .003, 0, 0, .115, false);
    seam.rotation.z = i * Math.PI / 3;
  }
  return shell;
}

export function buildGun(parent, m, prototype) {
  const root = new T.Group();
  parent.add(root);
  if (prototype) {
    cylinder(root, unlit(0x909191), .094, 2.08, 0, .11, .15, 'z');
    const pump = new T.Group();
    const port = new T.Object3D();
    const muzzle = new T.Object3D();
    muzzle.position.set(0, .11, 1.19);
    root.add(pump, muzzle, port);
    return { root, pump, port, muzzle, showShort() {} };
  }
  const receiver = mesh(root, plateShape([
    [-.465, -.075], [-.38, -.144], [.190, -.144], [.349, -.067], [.367, .079],
    [.198, .137], [-.409, .116],
  ], .199), m.steel);
  receiver.rotation.y = -Math.PI / 2;
  box(root, m.iron, .209, .036, .575, 0, .121, -.014);
  for (const side of [-1, 1]) {
    box(root, m.edges, .016, .043, .512, side * .106, -.082, .011);
    for (let i = 0; i < 3; i++) cylinder(root, m.brass, .014, .009, side * .112, -.022, -.331 + .079 * i, 'x', 8);
  }
  const inlay = label('DISPATCH 07', '#d0c49f', '#403b32', 37);
  const emblem = mesh(root, new T.PlaneGeometry(.277, .079), inlay, -.119, .031, -.011, false);
  emblem.rotation.y = -Math.PI / 2;

  box(root, m.black, .012, .12, .264, .109, .032, .095);
  box(root, m.edges, .017, .019, .262, .114, .093, .095);
  const bolt = box(root, m.iron, .021, .054, .120, .123, .019, .093);
  const port = new T.Object3D();
  port.position.set(.148, .053, .11);
  root.add(port);

  const stock = mesh(root, plateShape([
    [-1.16,.075],[-1.193,-.171],[-1.10,-.205],[-.73,-.085],[-.57,-.112],
    [-.405,-.065],[-.398,.078],[-.54,.09],[-.93,.097],
  ], .144), m.wood);
  stock.rotation.y = -Math.PI / 2;
  const butt = box(root, m.black, .188, .292, .055, 0, -.052, -1.161);
  butt.rotation.x = -.16;
  tube(root, m.edges, .022,
    [[0,-.104,-.414],[0,-.242,-.356],[0,-.265,-.156],[0,-.163,-.087]], 12);
  tube(root, m.iron, .018, [[0,-.131,-.302],[0,-.181,-.268],[0,-.205,-.287]], 8);
  const grip = box(root, m.wood, .141, .14, .23, 0, -.111, -.473);
  grip.rotation.x = .42;

  const pump = new T.Group();
  root.add(pump);
  const wood = cylinder(pump, m.wood, .127, .378, 0, -.046, .476, 'z', 10);
  wood.scale.set(1, 1.11, .91);
  const grooves = metal(0x4d2a18, .83, .08);
  for (let i = 0; i < 6; i++) {
    const band = mesh(pump, new T.TorusGeometry(.122, .010, 5, 10), grooves, 0, -.046, .323 + i * .061);
    band.scale.y = .91;
  }
  box(pump, m.iron, .148, .037, .36, 0, -.137, .479);
  cylinder(root, m.steel, .066, .543, 0, .116, .479, 'z', 18);
  cylinder(root, m.iron, .051, .546, 0, -.043, .480, 'z', 16);
  const front = new T.Group();
  root.add(front);
  cylinder(front, m.steel, .063, .519, 0, .116, .998, 'z', 18);
  cylinder(front, m.iron, .048, .451, 0, -.043, .963, 'z', 16);
  cylinder(front, m.edges, .072, .054, 0, .116, 1.262, 'z');
  cylinder(front, m.black, .050, .005, 0, .116, 1.291, 'z');
  cylinder(front, m.black, .039, .009, 0, -.043, 1.192, 'z');
  box(front, m.iron, .107, .092, .059, 0, .032, .977);
  box(front, m.rusty, .027, .031, .092, 0, .193, 1.192);
  const stub = new T.Group();
  root.add(stub);
  cylinder(stub, m.brass, .073, .026, 0, .116, .752, 'z');
  cylinder(stub, m.black, .05, .005, 0, .116, .767, 'z');
  cylinder(stub, m.edges, .06, .031, 0, -.043, .765, 'z');
  const muzzle = new T.Object3D();
  root.add(muzzle);

  function showShort(value, rack = 0) {
    front.visible = !value;
    stub.visible = value;
    bolt.position.z = .093 - rack * .18;
    muzzle.position.set(0, .116, value ? .796 : 1.315);
  }
  showShort(false);
  return { root, pump, port, muzzle, showShort };
}

const itemColors = {
  beer: 0x3b6642, cigs: 0xd5c4a7, cuffs: 0x92999c, saw: 0x9b432e, inverter: 0x2e5357,
};

export function itemModel(type, m) {
  const group = new T.Group();
  const painted = metal(itemColors[type] || 0x79654b, .61, .28);
  const silver = metal(0xa2a7a5, .59, .65);
  const cyan = unlit(0x62e0de);
  if (type === 'glass') {
    const rim = mesh(group, new T.TorusGeometry(.141, .030, 9, 28), m.brass, 0, .084, -.074);
    rim.rotation.x = -Math.PI / 2;
    const glass = new T.MeshPhysicalMaterial({ color: 0xa3bcb1, transparent: true,
      opacity: .42, roughness: .13, metalness: .29, side: T.DoubleSide, depthWrite: false });
    cylinder(group, glass, .120, .012, 0, .088, -.074, 'y', 28);
    cylinder(group, m.wood, .039, .237, 0, .083, .153, 'z');
    cylinder(group, m.edges, .044, .045, 0, .083, .043, 'z');
  } else if (type === 'beer') {
    cylinder(group, painted, .103, .248, 0, .132, 0, 'y', 24);
    for (const y of [.014, .253]) cylinder(group, silver, .108, .021, 0, y, 0, 'y', 24);
    const words = label('BRAKE', '#ddd6b9', '#3e6048', 58);
    mesh(group, new T.PlaneGeometry(.172, .072), words, 0, .135, .095, false);
    const tab = mesh(group, new T.TorusGeometry(.034, .009, 5, 12), silver, 0, .267, .020);
    tab.rotation.set(Math.PI / 2, 0, -.53);
  } else if (type === 'cigs') {
    const pack = box(group, painted, .22, .098, .272, 0, .053, .013);
    pack.rotation.y = .18;
    box(group, m.rusty, .215, .012, .091, .014, .107, .077);
    const top = mesh(group, new T.PlaneGeometry(.202, .116), label('FILTER', '#5a3528', '#c9b69b', 57), .004, .109, -.025, false);
    top.rotation.x = -Math.PI / 2;
    for (let i = 0; i < 3; i++) cylinder(group, m.porcelain, .019, .116, -.066 + i * .06, .06, -.129, 'z', 9);
  } else if (type === 'cuffs') {
    for (const dx of [-.121, .121]) {
      const ring = mesh(group, new T.TorusGeometry(.097, .023, 7, 17, Math.PI * 1.8), silver, dx, .046, dx * .42);
      ring.rotation.set(-Math.PI / 2, 0, dx < 0 ? -.76 : 2.5);
      box(group, m.iron, .075, .044, .061, dx * .5, .044, dx * .44 + .061);
    }
    for (let i = -1; i <= 1; i++) {
      const chain = mesh(group, new T.TorusGeometry(.028, .008, 5, 10), m.edges, i * .034, .037, 0);
      chain.rotation.x = i % 2 ? .7 : Math.PI / 2;
    }
  } else if (type === 'saw') {
    const blade = [
      [-.27,-.035],[-.258,.045],[.16,.058],[.20,-.028],
    ];
    for (let i = 0; i < 10; i++) blade.push([.175 - i * .040, i % 2 ? -.057 : -.078]);
    const teeth = mesh(group, plateShape(blade, .012), silver, -.033, .041, 0);
    teeth.rotation.x = -Math.PI / 2;
    const handle = mesh(group, new T.TorusGeometry(.074, .033, 7, 15), painted, .251, .058, .009);
    handle.rotation.x = -Math.PI / 2; handle.scale.x = 1.24;
    cylinder(group, m.brass, .024, .035, .153, .072, .002);
  } else if (type === 'inverter') {
    box(group, painted, .252, .134, .242, 0, .078, 0);
    for (const dx of [-.119, .119]) box(group, m.iron, .029, .147, .232, dx, .087, 0);
    for (let i = 0; i < 4; i++) box(group, cyan, .143, .009, .011, 0, .151, -.056 + i * .036);
    for (const x of [-.066, .066]) cylinder(group, m.brass, .020, .068, x, .09, -.149, 'z');
    cylinder(group, m.rusty, .029, .021, 0, .155, .089);
  }
  group.userData.item = type;
  return group;
}

function porcelainHead(m) {
  const head = new T.Group();
  const geo = new T.SphereGeometry(1, 48, 32);
  const vertex = geo.attributes.position;
  const hues = [];
  const base = new T.Color(0xc1af99);
  const dirt = new T.Color(0x7c6755);
  for (let i = 0; i < vertex.count; i++) {
    const x = vertex.getX(i), y = vertex.getY(i), z = vertex.getZ(i);
    const cheek = Math.exp(-((Math.abs(x) - .62) ** 2 * 19 + (y + .15) ** 2 * 9));
    const socket = Math.exp(-((Math.abs(x) - .43) ** 2 * 30 + (y - .23) ** 2 * 27));
    const jaw = T.MathUtils.smoothstep(y, -.95, -.22);
    const mark = .17 + .11 * Math.sin(x * 16 + y * 8) * Math.sin(z * 13 - y * 19) + .028 * Math.sin(i * 29.18);
    vertex.setXYZ(i, x * (.277 + .151 * jaw) * (1 + .08 * cheek),
      y * .49 + .016 * Math.sin(x * 6), z * .32 + (z > .22 ? cheek * .051 - socket * .112 : 0));
    const shade = base.clone().lerp(dirt, T.MathUtils.clamp(mark + socket * .36 + (y < -.64 ? .17 : 0), 0, 1));
    hues.push(shade.r, shade.g, shade.b);
  }
  geo.computeVertexNormals();
  geo.setAttribute('color', new T.Float32BufferAttribute(hues, 3));
  const cast = new T.MeshStandardMaterial({ vertexColors: true, roughness: .82, metalness: .09 });
  const skull = mesh(head, geo, cast);
  const dark = metal(0x110d0d, .93, .035);
  const stain = metal(0x644438, .91, .07);
  const lid = metal(0xa19075, .74, .08);
  const eyeMat = new T.MeshBasicMaterial({ color: 0xffbf68, toneMapped: false });
  const eyes = [];
  for (const side of [-1, 1]) {
    const x = side * .173;
    const socket = ball(head, dark, x, .102, .258, .131, .100, .044);
    socket.rotation.z = side * -.14;
    ball(head, stain, x + side * .027, .205, .254, .125, .034, .060);
    tube(head, lid, .024, [[x-.112,.127,.277],[x-.087,.178,.291],[x+.020,.177,.304],[x+.108,.135,.271]], 12);
    const pupil = ball(head, eyeMat, x, .108, .298, .020, .021, .011, false);
    ball(pupil, unlit(0x24150d), 0, 0, .81, .37, .68, .27, false);
    eyes.push({ pupil, x });
    ball(head, m.porcelain, x + side * .104, -.080, .276, .101, .072, .054);
    ball(head, stain, x + side * .087, -.126, .247, .097, .033, .034);
    ball(head, dark, side * .323, -.021, .143, .044, .171, .067);
  }
  const nose = ball(head, m.porcelain, -.015, -.001, .306, .075, .142, .091);
  nose.rotation.z = -.13;
  for (const dx of [-.036,.036]) {
    const nostril = ball(head, dark, dx, -.091, .363, .033, .046, .021);
    nostril.rotation.z = dx > 0 ? .44 : -.44;
  }
  const mouth = new T.Shape();
  mouth.moveTo(-.272, -.159);
  mouth.bezierCurveTo(-.125, -.214, .138, -.236, .271, -.160);
  mouth.bezierCurveTo(.214, -.321, .080, -.361, -.081, -.324);
  mouth.bezierCurveTo(-.203, -.294, -.242, -.212, -.272, -.159);
  mesh(head, new T.ShapeGeometry(mouth, 20), dark, 0, 0, .280);
  tube(head, stain, .024, [[-.274,-.157,.280],[-.117,-.202,.327],[.097,-.218,.323],[.27,-.158,.280]], 19);
  const jaw = new T.Group();
  head.add(jaw);
  const mandible = ball(jaw, m.porcelain, -.010, -.337, .22, .190, .070, .114);
  mandible.rotation.z = -.07;
  const teethMat = metal(0xc9bf9f, .77, .03);
  for (let i = 0; i < 13; i++) {
    const x = (i - 6) * .033;
    const y = -.221 + Math.abs(x) * .16;
    const z = .339 - x * x * .83;
    const tooth = box(head, i % 5 === 0 ? lid : teethMat, .027, .045 + .01 * (i % 3), .032, x, y, z);
    tooth.rotation.set(-.15, x * -2, (i % 3 - 1) * .12);
    if (i !== 3 && i !== 11) {
      const lower = box(jaw, teethMat, .023, .035, .028, x + .009, y - .084 + Math.abs(x) * .10, z - .013);
      lower.rotation.z = -x * .55;
    }
  }

  const seam = [[-.219,.325,.199],[-.192,.264,.258],[-.227,.207,.278],[-.266,.179,.247],[-.300,.092,.251]];
  tube(head, stain, .009, seam, 15, false);
  for (let i = 0; i < 3; i++) {
    const staple = box(head, m.brass, .050, .013, .024, -.213 - i * .030, .274 - i * .056, .262 + (i % 2) * .020, false);
    staple.rotation.z = -.46;
  }
  for (const dx of [-.327, .325]) ball(head, m.brass, dx, .132, .222, .03, .031, .026);
  return { head, skull, eyes, jaw };
}

function makeHand(scene, m, sign) {
  const wrist = new T.Group();
  scene.add(wrist);
  ball(wrist, m.ivory, 0, 0, .102, .123, .050, .137);
  ball(wrist, m.fabric, 0, 0, -.014, .126, .097, .080);
  const digits = [];
  for (let i = 0; i < 5; i++) {
    const thumb = i === 4;
    const finger = new T.Group();
    const length = thumb ? .132 : .15 + .038 * Math.sin((i + .3) * .91);
    finger.position.set((thumb ? -.145 : (i - 1.5) * .055) * sign, -.006, thumb ? .078 : .197);
    finger.rotation.y = (thumb ? -1.00 : (i - 1.5) * .11) * sign;
    wrist.add(finger);
    const joint = new T.Group();
    joint.position.z = length * .54;
    finger.add(joint);
    ball(finger, m.ivory, 0, 0, length * .28, .029, .029, length * .34);
    ball(joint, m.ivory, 0, 0, length * .17, .024, .024, length * .23);
    const tip = ball(joint, m.porcelain, 0, .002, length * .48, .020, .020, length * .19);
    ball(tip, metal(0x9f8b6f, .56, .05), 0, .72, .19, .81, .35, .61, false);
    digits.push({ finger, joint });
  }

  const upper = mesh(scene, new T.CylinderGeometry(.167, .219, 1, 11), m.fabric);
  const fore = mesh(scene, new T.CylinderGeometry(.097, .162, 1, 11), m.fabric);
  const elbow = ball(scene, m.fabric, 0, 0, 0, .157, .154, .173);
  function limb(node, from, to) {
    const delta = to.clone().sub(from);
    node.position.copy(from).addScaledVector(delta, .5);
    node.quaternion.setFromUnitVectors(UP, delta.clone().normalize());
    node.scale.y = delta.length();
  }
  function pose(point, shoulder, curl, roll) {
    const bend = shoulder.clone().lerp(point, .56);
    bend.x += sign * .235;
    bend.y = Math.min(point.y + .25, bend.y) - .12;
    wrist.position.copy(point);
    wrist.lookAt(point.x * .66, point.y - .13, point.z + .35);
    wrist.rotateZ(roll);
    for (const { finger, joint } of digits) {
      finger.rotation.x = .12 + curl * .49;
      joint.rotation.x = curl * .84;
    }
    limb(upper, shoulder, bend);
    limb(fore, bend, point);
    elbow.position.copy(bend);
  }
  return { wrist, pose };
}

export function buildDealer(scene, m, prototype) {
  const body = new T.Group();
  body.position.set(0, 0, -2.57);
  scene.add(body);
  if (prototype) {
    const face = ball(body, unlit(0xf3f3ef), 0, .65, 0, .46, .46, .46, false);
    return { body, skull: face, head: face, hands: [], pose({ hit, dead }) {
      face.position.y = .65 + hit * .45 - dead * .64;
      face.position.z = -hit * .41;
      face.visible = dead < .65;
      face.scale.setScalar(dead ? .28 : .46);
    } };
  }
  const chest = ball(body, m.fabric, 0, -.012, -.29, .68, .86, .41);
  chest.rotation.x = -.09;
  for (const s of [-1, 1]) {
    const shoulder = ball(body, m.fabric, s * .492, .438, -.219, .330, .25, .31);
    shoulder.rotation.z = s * .31;
    const lapel = box(body, m.black, .156, .683, .065, s * .203, .275, .100);
    lapel.rotation.z = s * -.29;
    tube(body, m.edges, .010, [[s*.08,.224,.115],[s*.237,.451,.071],[s*.346,.60,.020]], 10, false);
  }
  cylinder(body, m.ivory, .116, .32, 0, .579, -.089);
  const face = porcelainHead(m);
  face.head.position.set(0, 1.03, -.067);
  body.add(face.head);
  const hands = [makeHand(scene, m, -1), makeHand(scene, m, 1)];
  const scratch = metal(0x635044, .92, .02);
  for (const [i, hand] of hands.entries()) {
    const s = i ? 1 : -1;
    tube(hand.wrist, scratch, .006, [[s*.065,.041,.040],[s*.010,.051,.105],[s*.037,.039,.177]], 9, false);
  }

  function pose({ t, hit, dead, speak, focus, intent, left, right, hold }) {
    body.position.y = -.37 + Math.sin(t * 1.44) * .024 - hit * .14 - dead * .58;
    body.position.z = -2.82 - hit * .38 - dead * .42 + intent * .09;
    body.rotation.x = -.33 - hit * .31 - dead * .80 + intent * .17;
    face.head.rotation.x = -.07 + .055 * Math.sin(1.18 * t) - hit * .24 - intent * .09;
    face.head.rotation.y = T.MathUtils.clamp(focus * .24, -.45, .45) + .13 * Math.sin(.60 * t) * (.35 + speak);
    face.head.rotation.z = .048 * Math.sin(t * .8) + speak * .10 - hit * .23;
    face.jaw.position.y = -speak * (.018 + Math.abs(Math.sin(t * 20)) * .056);
    const blink = Math.sin(t * .64 + .49) > .995;
    for (const { pupil, x } of face.eyes) {
      pupil.position.x = x + focus * .024;
      pupil.position.y = .111 - intent * .023;
      pupil.scale.y = blink || dead > .70 ? .003 : .019;
    }
    body.updateMatrixWorld(true);
    for (const [i, hand] of hands.entries()) {
      const sign = i ? 1 : -1;
      const at = i ? right : left;
      const idle = new T.Vector3(sign * .97, .093 + Math.sin(t * 1.8 + i) * .015 - dead * .21, -2.12 - dead * .43);
      const shoulder = body.localToWorld(new T.Vector3(sign * .58, .43, -.12));
      hand.pose(at || idle, shoulder, hold ? .79 : .22 + .15 * Math.sin(t * 1.7 + sign), sign * .095);
    }
  }
  return { body, ...face, hands, pose };
}
