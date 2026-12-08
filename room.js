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

export function metal(color, roughness = .48, metalness = .62) {
  return new T.MeshStandardMaterial({ color, roughness, metalness });
}

export function unlit(color) { return new T.MeshBasicMaterial({ color }); }

export function canvas(w, h = w) {
  const surface = document.createElement('canvas');
  surface.width = w;
  surface.height = h;
  return surface;
}

export function canvasTexture(surface, srgb = true) {
  const map = new T.CanvasTexture(surface);
  if (srgb) map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 8;
  return map;
}

function tabletop() {
  const size = 1024;
  const print = canvas(size).getContext('2d');
  const relief = canvas(size).getContext('2d');
  const sheen = canvas(size).getContext('2d');
  const albedo = print.createImageData(size, size);
  const height = relief.createImageData(size, size);
  const roughness = sheen.createImageData(size, size);
  const random = seeded(2581);
  const cloud = Array.from({ length: 17 * 17 }, random);

  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const cx = x >> 6, cy = y >> 6;
    const u = T.MathUtils.smoothstep(x % 64, 0, 64), v = T.MathUtils.smoothstep(y % 64, 0, 64);
    const row = cy * 17 + cx;
    const stain = T.MathUtils.lerp(T.MathUtils.lerp(cloud[row], cloud[row + 1], u),
      T.MathUtils.lerp(cloud[row + 17], cloud[row + 18], u), v) - .5;
    const grit = random() - .5;
    const wear = 57 * stain + 24 * grit + 4 * Math.sin(y * 1.56 + x * 1.51);
    const i = (y * size + x) * 4;
    albedo.data[i] = 81 + wear;
    albedo.data[i + 1] = 92 + wear;
    albedo.data[i + 2] = 79 + wear;
    albedo.data[i + 3] = 255;
    const elevation = 128 + 34 * stain + 54 * grit;
    height.data[i] = height.data[i + 1] = height.data[i + 2] = elevation;
    height.data[i + 3] = 255;
    const gritLevel = 211 + 39 * stain + 32 * grit;
    roughness.data[i] = roughness.data[i + 1] = roughness.data[i + 2] = gritLevel;
    roughness.data[i + 3] = 255;
  }
  print.putImageData(albedo, 0, 0);
  relief.putImageData(height, 0, 0);
  sheen.putImageData(roughness, 0, 0);

  print.strokeStyle = '#d2d4c7';
  print.globalAlpha = .83;
  print.lineWidth = 3.0;
  for (const y of [143, 697]) {
    for (const [x, width] of [[48, 190], [238, 187], [600, 187], [787, 190]]) {
      print.strokeRect(x, y, width, 242);
    }
  }
  print.strokeRect(399, 91, 250, 94);
  print.globalAlpha = .24;
  print.lineWidth = 1;
  for (const y of [151, 704]) {
    for (const x of [54, 244, 605, 793]) print.strokeRect(x, y, 177, 229);
  }

  for (let i = 0; i < 1330; i++) {
    const x = random() * size, y = random() * size;
    const length = 3 + random() ** 2 * 148;
    const angle = random() * Math.PI * 2;
    const dx = length * Math.cos(angle), dy = .81 * length * Math.sin(angle);
    const bright = i % 4 !== 0;
    print.strokeStyle = bright ? '#a9ab98' : '#222b24';
    relief.strokeStyle = bright ? '#535353' : '#8f8f8f';
    for (const ctx of [print, relief]) {
      ctx.globalAlpha = (.08 + random() * .35) * (length > 35 ? 1 : .65);
      ctx.lineWidth = .5 + random() * 1.7;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + dx, y + dy);
      ctx.stroke();
    }
  }
  return new T.MeshStandardMaterial({
    map: canvasTexture(print.canvas),
    bumpMap: canvasTexture(relief.canvas, false), bumpScale: .013,
    roughnessMap: canvasTexture(sheen.canvas, false), roughness: .98, metalness: .02,
  });
}

export function palette() {
  return {
    steel: metal(0x454946, .59, .48),
    wood: metal(0x544232, .84, .02),
    iron: metal(0x282c28, .76, .37),
    edges: metal(0x4c4a3f, .70, .30),
    rusty: metal(0x625044, .80, .34),
    black: metal(0x100f0e, .91, .25),
    ivory: metal(0xb3aa96, .80, .02),
    brass: metal(0xa38a53, .46, .64),
    porcelain: metal(0xbcbdaf, .77, .02),
  };
}

export function buildRoom(scene, m) {
  const table = mesh(scene, new T.PlaneGeometry(4.86, 4.35), tabletop(), 0, .004, .05, false);
  table.rotation.x = -Math.PI / 2;
  box(scene, m.black, 5.01, .23, 4.50, 0, -.12, .05, false);
  for (const side of [-1, 1]) {
    const x = side * 2.46;
    const z = .05 + side * 2.19;
    box(scene, m.edges, .098, .103, 4.44, x, .022, .05, false);
    box(scene, m.edges, 5.01, .103, .098, 0, .022, z, false);
    box(scene, m.iron, .024, .031, 4.32, x - side * .053, .041, .05, false);
    box(scene, m.iron, 4.86, .031, .024, 0, .041, z - side * .053, false);
  }
}

const screenVertex = `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0., 1.);
  }
`;

export function lightVoid(scene) {
  const key = new T.SpotLight(0xeff2e8, 36, 11, .88, .59, 2);
  key.position.set(-.32, 3.39, -1.52);
  key.target.position.set(.06, -.48, -.72);
  key.castShadow = true;
  key.shadow.mapSize.set(1536, 1536);
  key.shadow.bias = -.00018;
  key.shadow.normalBias = .015;
  key.shadow.radius = 3;
  key.shadow.camera.near = .36;
  key.shadow.camera.far = 8;
  scene.add(key, key.target);
  scene.add(new T.AmbientLight(0xc2cdca, .29));

  const time = { value: 0 };
  const haze = new T.ShaderMaterial({
    uniforms: { clock: time }, toneMapped: false, depthWrite: false, depthTest: false,
    vertexShader: screenVertex,
    fragmentShader: `
      uniform float clock;
      varying vec2 vUv;
      float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float noise(vec2 p) {
        vec2 i = floor(p), f = fract(p);
        vec2 u = f*f*(3. - 2.*f);
        return mix(mix(hash(i), hash(i+vec2(1.,0.)), u.x),
                   mix(hash(i+vec2(0.,1.)), hash(i+vec2(1.,1.)), u.x), u.y);
      }
      float fbm(vec2 p) { return .58*noise(p) + .28*noise(2.1*p) + .14*noise(4.3*p); }
      void main() {
        vec2 p = vUv - vec2(.5,0.);
        float drift = clock * .024;
        float width = mix(.30,.105,p.y);
        float cone = exp(-pow(abs(p.x)/width, 1.68)) * smoothstep(.06,.99,p.y);
        vec2 turb = vec2(fbm(vUv*6. + drift), fbm(vUv*8. + 4. - drift));
        float wisps = fbm(vUv*vec2(10.,7.) + 2.7*turb + vec2(-drift,drift*.4));
        float cap = exp(-pow(p.x*7.7,2.)) * smoothstep(.77,1.,p.y);
        vec3 black = vec3(.003,.007,.007);
        vec3 lit = mix(vec3(.066,.119,.128), vec3(.251,.335,.327), cap*.65);
        float pockets = smoothstep(.10,.28,p.y)*(1.-smoothstep(.36,.71,p.y))
          * exp(-pow(abs(p.x+.045)*4.0, 2.6));
        float smoke = smoothstep(.44,.74,wisps)*pockets;
        gl_FragColor = vec4(black + lit*(cone*(.62+wisps*.75)+cap*.50)
                            + vec3(.034,.071,.073)*smoke,1.);
      }
    `,
  });
  const backdrop = mesh(scene, new T.PlaneGeometry(2, 2), haze, 0, 0, 0, false);
  backdrop.frustumCulled = backdrop.receiveShadow = false;
  backdrop.renderOrder = -1000;

  const film = new T.ShaderMaterial({
    uniforms: { clock: time }, toneMapped: false, depthWrite: false, depthTest: false,
    transparent: true, vertexShader: screenVertex,
    fragmentShader: `
      uniform float clock;
      varying vec2 vUv;
      void main() {
        vec2 d = (vUv-vec2(.5,.58))*vec2(1.,.78);
        float edge = smoothstep(.24,.65,length(d))*.52;
        float grit = fract(52.9829189 * fract(dot(gl_FragCoord.xy + floor(clock*12.)*.317,
                                                 vec2(.06711056,.00583715))));
        gl_FragColor = vec4(vec3(grit*.18), edge + .012 + grit*.012);
        gl_FragColor.rgb *= 1.-edge*1.85;
      }
    `,
  });
  const vignette = mesh(scene, new T.PlaneGeometry(2, 2), film, 0, 0, 0, false);
  vignette.frustumCulled = vignette.receiveShadow = false;
  vignette.renderOrder = 1000;
  return (t) => { time.value = t; };
}
