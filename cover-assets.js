import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

const vector = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z);
const position = (object) => object.getWorldPosition(vector());
const rotation = (object) => object.getWorldQuaternion(new T.Quaternion());
const unit = (degrees) => degrees * Math.PI / 180;

export async function loadCoverAssets() {
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const load = async (name) => {
    const { scene } = await loader.loadAsync(new URL('./assets/models/' + name + '.glb', import.meta.url).href);
    scene.traverse((object) => {
      if (!object.isMesh) return;
      object.castShadow = object.receiveShadow = true;
      // Bind-pose bounds do not include the posed arms and knees.
      if (object.isSkinnedMesh) object.frustumCulled = false;
    });
    return scene;
  };
  const [model, mask, gun, shells] = await Promise.all(['dealer', 'mask', 'shotgun', 'shells'].map(load));
  return {
    model, mask, gun,
    shell(kind) {
      const shell = new T.Group();
      shell.add(shells.getObjectByName(kind === 'L' ? 'Live' : 'Blank').clone());
      return shell;
    },
  };
}

function widenBarrels(barrels) {
  const { geometry, scale, position: center } = barrels;
  const vertices = geometry.getAttribute('position');
  const normals = geometry.getAttribute('normal');
  const normal = vector();
  const { lerp, smoothstep } = T.MathUtils;

  for (let i = 0; i < vertices.count; i++) {
    const y = vertices.getY(i) * scale.y + center.y;
    const z = vertices.getZ(i) * scale.z + center.z;
    // Leave the common mount narrow. The forward tube sits lower and behind the bore.
    const tube = 1 - smoothstep(y, .047, .080);
    const flare = smoothstep(z, .28, .66);
    const width = 1 + flare * lerp(.44, .29, tube);
    const height = 1 + flare * lerp(.44, .22, tube);
    const axis = lerp(.11865, .0134, tube);
    const drop = tube * .039 * smoothstep(z, .77, 1.15);
    const setback = tube * .090 * smoothstep(z, .81, 1.27);
    vertices.setXYZ(i, vertices.getX(i) * width,
      (axis + (y - axis) * height - drop - center.y) / scale.y,
      vertices.getZ(i) - setback / scale.z);
    normal.set(normals.getX(i) / width, normals.getY(i) / height, normals.getZ(i)).normalize();
    normals.setXYZ(i, normal.x, normal.y, normal.z);
  }
  vertices.needsUpdate = normals.needsUpdate = true;
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
}

export function buildGun(scene, gun) {
  const root = new T.Group();
  root.scale.set(1.62, 1.77, 1.035);
  const muzzle = new T.Object3D();
  const port = new T.Object3D();
  port.position.set(-.080, .014, -.086);
  const pump = new T.Group();
  const foreEnd = gun.getObjectByName('Pump');
  const actionBars = gun.getObjectByName('ActionBars');
  const barrels = gun.getObjectByName('Barrels');
  widenBarrels(barrels);
  const slide = gun.getObjectByName('Slide');
  const slideAt = slide.position.z;
  const barrelLength = new T.Group();
  barrelLength.add(barrels);
  gun.add(barrelLength);
  pump.add(foreEnd, actionBars);
  root.add(gun, pump, muzzle, port);
  scene.add(root);

  function showShort(short, rack) {
    const length = short ? .72 : 1;
    barrelLength.scale.z = pump.scale.z = length;
    pump.position.z = -.23 * rack;
    slide.position.z = slideAt - .19 * rack;
    muzzle.position.set(0, .116, 1.315 * length);
  }

  showShort(false, 0);
  return { root, muzzle, port, showShort, rack: pump };
}

function handBasis(forward, palm) {
  const y = forward.clone().normalize();
  const x = y.clone().cross(palm).normalize();
  return new T.Matrix4().makeBasis(x, y, x.clone().cross(y));
}

const relaxedCurl = [.67, 1.04, .68];
const gripCurl = [
  // Close the lower fingers around the handle; the index bends less to reach the guard.
  { Thumb: [.24, .56, .43], Index: [.50, .85, .50], Middle: [.97, 1.19, .88],
    Ring: [1.04, 1.28, .92], Pinky: [1.10, 1.29, .93] },
  { Thumb: [.65, .77, .54], Index: [.33, .86, .60], Middle: [.44, .94, .61],
    Ring: [.37, .88, .61], Pinky: [.31, .78, .58] },
];

function armRig(model, side, screenSide) {
  const joint = (part) => model.getObjectByName(side + part);
  const upper = joint('Arm'), elbow = joint('ForeArm'), wrist = joint('Hand');
  const middle = joint('HandMiddle1'), index = joint('HandIndex1'), pinky = joint('HandPinky1');
  const first = position(elbow).sub(position(upper));
  const second = position(wrist).sub(position(elbow));
  const upperAxis = first.clone().applyQuaternion(rotation(upper).invert()).normalize();
  const elbowAxis = second.clone().applyQuaternion(rotation(elbow).invert()).normalize();
  const upperRest = upper.quaternion.clone(), elbowRest = elbow.quaternion.clone();

  const palm = position(middle).sub(position(wrist)).cross(position(index).sub(position(pinky))).normalize();
  if (palm.y > 0) palm.negate();
  const restPalm = new T.Quaternion().setFromRotationMatrix(handBasis(
    position(middle).sub(position(wrist)), palm,
  )).invert().multiply(rotation(wrist));
  const fingers = ['Thumb', 'Index', 'Middle', 'Ring', 'Pinky'].flatMap((name) =>
    [1, 2, 3].map((segment) => {
      const bone = joint('Hand' + name + segment);
      const next = joint('Hand' + name + (segment + 1));
      const axis = position(next).sub(position(bone)).cross(palm).normalize()
        .applyQuaternion(rotation(bone).invert());
      return { bone, axis, rest: bone.quaternion.clone(), name, segment };
    }));
  const elbowBindRotation = rotation(elbow);
  const forearmPalm = palm.clone().applyQuaternion(elbowBindRotation.clone().invert());
  const twistBones = [joint('ForeArm1'), joint('ForeArm2')].map((bone, i) => ({
    bone, rest: bone.quaternion.clone(), amount: i ? .48 : .23,
    axis: elbowAxis.clone().applyQuaternion(elbowBindRotation).applyQuaternion(rotation(bone).invert()),
  }));
  const upperLength = first.length(), foreLength = second.length();
  const idlePole = screenSide < 0 ? vector(-1.16, .13, -1.54) : vector(1.16, .09, -1.10);
  const actionPole = vector(screenSide * 1.43, .23, -1.69);

  function point(bone, rest, axis, at) {
    const desired = at.clone().sub(position(bone)).normalize().applyQuaternion(rotation(bone.parent).invert());
    const from = axis.clone().applyQuaternion(rest);
    bone.quaternion.setFromUnitVectors(from, desired).multiply(rest);
    bone.updateMatrixWorld(true);
  }

  return function solve(at, forward, face, curl, grasp, brace, collapsed) {
    const shoulder = position(upper);
    const armLength = upperLength * model.parent.scale.x;
    const forearmLength = foreLength * model.parent.scale.x;
    const direction = at.clone().sub(shoulder).normalize();
    const shortest = Math.abs(armLength - forearmLength) + .006;
    const reach = T.MathUtils.clamp(at.distanceTo(shoulder), shortest, armLength + forearmLength - .006);
    const along = (armLength ** 2 + reach ** 2 - forearmLength ** 2) / (2 * reach);
    const bend = actionPole.clone().lerp(idlePole, brace).sub(shoulder);
    bend.addScaledVector(direction, -bend.dot(direction)).normalize();
    const elbowCenter = shoulder.clone().addScaledVector(direction, along);
    const elbowRadius = Math.sqrt(Math.max(0, armLength ** 2 - along ** 2));
    const up = vector(0, 1, 0).addScaledVector(direction, -direction.y);
    const rise = up.length();
    const elbowHeight = T.MathUtils.lerp(.246, .174, brace);
    const belowFelt = !collapsed && elbowCenter.y + bend.y * elbowRadius < elbowHeight - .008;
    if ((brace > 0 || belowFelt) && elbowRadius * rise > .001) {
      // Rotate the elbow on its IK circle to keep the arm above the table.
      up.divideScalar(rise);
      const outward = direction.clone().cross(up);
      const height = T.MathUtils.clamp((elbowHeight - elbowCenter.y) / (elbowRadius * rise), -1, 1);
      const side = outward.dot(bend) < 0 ? -1 : 1;
      const rest = up.multiplyScalar(height).addScaledVector(outward, side * Math.sqrt(1 - height ** 2));
      bend.lerp(rest, belowFelt ? 1 : brace).normalize();
    }
    const hinge = elbowCenter.addScaledVector(bend, elbowRadius);
    const end = shoulder.addScaledVector(direction, reach);
    point(upper, upperRest, upperAxis, hinge);
    point(elbow, elbowRest, elbowAxis, end);

    // Spread wrist roll along the forearm instead of twisting only at the hand seam.
    const forearmDirection = end.clone().sub(hinge).normalize();
    const currentPalm = forearmPalm.clone().applyQuaternion(rotation(elbow)).projectOnPlane(forearmDirection).normalize();
    const desiredPalm = face.clone().projectOnPlane(forearmDirection).normalize();
    const roll = Math.atan2(forearmDirection.dot(currentPalm.clone().cross(desiredPalm)), currentPalm.dot(desiredPalm));
    const twist = T.MathUtils.clamp(roll, -1.65, 1.65);
    for (const { bone, rest, axis, amount } of twistBones) {
      bone.quaternion.copy(rest);
      bone.rotateOnAxis(axis, amount * twist);
    }
    const wanted = new T.Quaternion().setFromRotationMatrix(handBasis(forward, face)).multiply(restPalm);
    wrist.quaternion.copy(rotation(wrist.parent).invert()).multiply(wanted);
    wrist.scale.setScalar(1.10 + .13 * brace);
    const curlRotation = new T.Quaternion();
    for (const { bone, axis, rest, name, segment } of fingers) {
      const jointCurl = grasp?.[name][segment - 1] ??
        relaxedCurl[segment - 1] * (name === 'Thumb' ? .43 : 1);
      bone.quaternion.copy(rest).multiply(curlRotation.setFromAxisAngle(axis, curl * jointCurl));
    }
  };
}

const triggerGrip = vector(-.115, -.140, -.708);
const triggerBrace = vector(-.127, -.111, -.700);
const pumpGrip = vector(-.119, -.200, .638);
const triggerDirection = vector(.22, .07, .97).normalize();
const triggerBraceDirection = vector(.37, -.14, .918).normalize();
const pumpDirection = vector(-.28, .95, .12).normalize();
const triggerPalm = vector(.96, -.20, -.06).normalize();
const triggerBracePalm = vector(.94, -.08, -.26).normalize();
const pumpPalm = vector(.94, .29, .16).normalize();

export function buildDealer(scene, model, mask) {
  const body = new T.Group();
  const rig = new T.Group();
  const rigScale = 2.90;
  model.updateMatrixWorld(true);
  const arms = [armRig(model, 'Right', -1), armRig(model, 'Left', 1)];
  const hips = model.getObjectByName('Hips');
  const head = model.getObjectByName('Head');
  const spine = model.getObjectByName('Spine2');
  const boundHead = rotation(head).invert();
  const hipsAt = position(hips);
  rig.scale.setScalar(rigScale);
  rig.position.copy(hipsAt).multiplyScalar(-rigScale);
  rig.add(model);
  body.add(rig);
  scene.add(body);

  for (const side of ['Right', 'Left']) {
    model.getObjectByName(side + 'UpLeg').rotateX(unit(78));
    model.getObjectByName(side + 'Leg').rotateX(unit(-83));
  }
  const spineRest = spine.quaternion.clone();
  scene.add(mask);
  mask.scale.setScalar(1.30);
  mask.traverse((part) => { if (part.isMesh) part.receiveShadow = false; });
  const jaw = new T.Mesh(new T.BoxGeometry(.36, .19, .12), new T.MeshBasicMaterial());
  jaw.position.set(0, -.30, .18);
  jaw.visible = false;
  const skull = new T.Object3D();
  skull.position.z = .12;
  const lowerTeeth = mask.getObjectByName('Jaw');
  mask.add(jaw, skull);

  function pose({ t, hit, dead, left, right, speak, focus, intent, grip, rack, rackScale, cover, brace }) {
    const breath = Math.sin(t * 1.87) * .019;
    body.position.set(.012, -.53 + breath - .33 * hit - .75 * dead, -2.53 - .25 * hit - .78 * dead);
    body.rotation.set(.27 + intent * .10 - .32 * hit - 1.04 * dead, -.045 * Math.sin(t * .38),
      .019 * Math.sin(t * .62) + .22 * dead);
    spine.quaternion.copy(spineRest);
    spine.rotateX(.10 + .027 * Math.sin(t * 1.87) - .19 * hit);
    body.updateMatrixWorld(true);

    mask.position.copy(position(head)).add(vector(.002, .258, -.485).applyQuaternion(body.quaternion));
    mask.quaternion.copy(rotation(head)).multiply(boundHead);
    mask.rotateX(-.20 - intent * .04 + .035 * Math.sin(t * 1.31) - .19 * hit);
    mask.rotateY((cover ? 0 : T.MathUtils.clamp(focus * .17, -.20, .20)) + .070 * Math.sin(t * .74));
    mask.rotateZ(.036 * Math.sin(t * .81) + .12 * hit);
    lowerTeeth.position.y = -speak * (.004 + Math.abs(Math.sin(t * 16)) * .013);
    mask.updateMatrixWorld(true);

    // Hunch the upper body without moving the mask or its aim point.
    spine.rotateX(.14 * (1 - dead));
    spine.updateMatrixWorld(true);

    const hands = [left, right];
    const poses = [[triggerGrip, triggerDirection, triggerPalm], [pumpGrip, pumpDirection, pumpPalm]];
    for (const [i, solve] of arms.entries()) {
      const sign = i ? 1 : -1;
      const [contact, fingers, palm] = poses[i];
      let at = hands[i]?.clone() ?? vector(sign * .88, .267 + .010 * Math.sin(t * 1.78 + i), -1.97);
      const grabbing = Boolean(grip) && !hands[i] && dead < .1;
      const direction = grabbing ? fingers.clone().lerp(i ? fingers : triggerBraceDirection, brace)
        .applyQuaternion(grip.quaternion) :
        vector(-sign * .27, -.10 + dead * .20, .96);
      const normal = grabbing ? palm.clone().lerp(i ? palm : triggerBracePalm, brace)
        .applyQuaternion(grip.quaternion) : vector(0, -1, -.12);
      if (grabbing) {
        at = contact.clone();
        if (i) at.z = at.z * rackScale + rack;
        else at.lerp(triggerBrace, brace);
        at.applyMatrix4(grip.matrixWorld);
      } else if (dead) {
        // Retract over the back rail before the wrists drop with the slumping torso.
        const retract = T.MathUtils.smoothstep(dead, 0, .45);
        const fall = T.MathUtils.smoothstep(dead, .36, .95);
        at.y += .13 * Math.sin(retract * Math.PI * .65) - .49 * fall;
        at.z -= .75 * retract + .10 * fall;
      } else if (hands[i]) {
        at.y = Math.max(at.y, .247);
      }
      solve(at, direction, normal, grabbing ? 1 : hands[i] ? .53 : .15, grabbing ? gripCurl[i] : undefined,
        grabbing ? brace * (1 - hit) : 0, dead > .15);
    }
  }
  return { pose, skull, jaw };
}
