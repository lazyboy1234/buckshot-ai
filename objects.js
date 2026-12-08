import * as T from 'three';
import { box, canvas, canvasTexture, mesh, metal, unlit } from './room.js';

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
