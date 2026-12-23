// Hero scene: one LED tube does everything. It reveals the logo, then becomes
// the before/after handle on the car. All coordinates are CSS pixels, y down.
import * as THREE from 'three';
import { SVGLoader } from 'three/addons/loaders/SVGLoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

const SPARKS = 220;

const LINE = /* glsl */ `
  uniform vec2 uRes; uniform float uDpr; uniform vec2 uBar; uniform float uSlant; uniform float uLen; uniform float uGlow;
  vec2 cssPx(){ return vec2(gl_FragCoord.x, uRes.y * uDpr - gl_FragCoord.y) / uDpr; }
  float perp(vec2 p){ return ((p.x - uBar.x) - (uBar.y - p.y) * uSlant) / sqrt(1. + uSlant * uSlant); }
  float along(vec2 p){ return dot(p - uBar, normalize(vec2(uSlant, -1.))); }
`;

export function createHero(canvas, { wreckUrl, fixedUrl, logoUrl }) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.autoClear = false;

  const u = {
    uRes: { value: new THREE.Vector2(1, 1) }, uDpr: { value: 1 },
    uBar: { value: new THREE.Vector2(-300, 0) }, uSlant: { value: 0.4722 },
    uLen: { value: 600 }, uGlow: { value: 0 },
    uWreck: { value: null }, uFixed: { value: null },
    uRect: { value: new THREE.Vector4(0, 0, 1, 1) },
    uCar: { value: 0 }, uMove: { value: 0 }, uTime: { value: 0 }, uFloor: { value: 0 }, uHead: { value: 1 },
    uClip: { value: 1 }, uFade: { value: 1 },
  };

  /* ---------- car + tube, drawn as one full-screen quad ---------- */
  const flat = new THREE.Scene();
  const flatCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  flat.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    uniforms: u, depthTest: false, depthWrite: false,
    vertexShader: 'void main(){ gl_Position = vec4(position.xy, 0., 1.); }',
    fragmentShader: /* glsl */ `
      ${LINE}
      uniform sampler2D uWreck, uFixed; uniform vec4 uRect; uniform float uCar, uMove, uTime, uFloor, uHead;
      float tube(vec2 p){ return length(vec2(perp(p), max(abs(along(p)) - uLen * .5, 0.))); }
      void main(){
        vec2 p = cssPx();
        float side = perp(p), d = tube(p);
        vec2 uv = (p - uRect.xy) / uRect.zw;
        // the artwork ends where the photo ends: smear its dark edge outwards and let it die off
        vec2 over = max(-uv, 0.) * uRect.zw;
        vec2 under = max(uv - 1., 0.) * uRect.zw;
        float edge = exp(-(over.x + under.x) / 170.) * exp(-(over.y + under.y) / 60.);
        vec2 q = clamp(uv, .002, .998);

        // metal gives a little where the light is working on it
        float near = exp(-abs(side) / 46.);
        vec2 pull = vec2(sin(along(p) * .045 + uTime * 9.), cos(along(p) * .06 - uTime * 7.)) * near * uMove * .007;
        vec3 wreck = texture2D(uWreck, vec2(q.x, 1. - q.y) + pull).rgb;
        vec3 fixd = texture2D(uFixed, vec2(q.x, 1. - q.y) + pull * .35).rgb;

        // headlights strike up on the repaired side
        float l1 = length((q - vec2(.105, .47)) * vec2(1.5, 1.) / vec2(.085, .055));
        float l2 = length((q - vec2(.618, .468)) * vec2(1.5, 1.) / vec2(.15, .06));
        float lamps = max(smoothstep(1.2, .5, l1), smoothstep(1.2, .5, l2)) * smoothstep(.45, .8, min(fixd.r, min(fixd.g, fixd.b)));
        fixd *= mix(1., uHead, lamps);

        vec3 col = mix(wreck, fixd, smoothstep(-.8, .8, side)) * edge;
        col *= .8 + .95 * uGlow * exp(-d / 150.) + .25 * uGlow * exp(-d / 420.);
        col *= uCar;
        col *= mix(1., .42, smoothstep(uRes.y * .8, uRes.y, p.y));

        // the tube itself, its halo, and its smear on the wet floor
        float body = smoothstep(3.4, 2.2, d);
        float halo = exp(-d / 9.) * .55 + exp(-d / 42.) * .2 + exp(-d / 150.) * .05;
        vec2 m = vec2(p.x, 2. * uFloor - p.y);
        float mir = p.y > uFloor ? exp(-abs(perp(m)) / 26.) * smoothstep(uLen * .5 + 30., uLen * .5 - 60., abs(along(m))) * exp(-(p.y - uFloor) / 90.) : 0.;
        col += uGlow * (vec3(1., .985, .96) * body + vec3(1., .93, .88) * (halo + mir * .22));

        gl_FragColor = vec4(max(col, vec3(.0196, .0196, .0235)), 1.);
      }`,
  })));

  /* ---------- extruded logo and sparks, in a camera where z=0 is pixel-exact ---------- */
  const scene = new THREE.Scene();
  const cam = new THREE.PerspectiveCamera(30, 1, 10, 9000);
  const pmrem = new THREE.PMREMGenerator(renderer);
  const env = pmrem.fromScene(new RoomEnvironment(), 0.03).texture;
  pmrem.dispose();

  const acrylic = (color, emissive) => {
    const m = new THREE.MeshPhysicalMaterial({ color, emissive, roughness: 0.22, clearcoat: 1, clearcoatRoughness: 0.05, envMap: env, envMapIntensity: 0.5, transparent: true });
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, { uRes: u.uRes, uDpr: u.uDpr, uBar: u.uBar, uSlant: u.uSlant, uLen: u.uLen, uGlow: u.uGlow, uClip: u.uClip, uFade: u.uFade });
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;')
        .replace('#include <project_vertex>', '#include <project_vertex>\nvW = (modelMatrix * vec4(transformed, 1.)).xyz;');
      s.fragmentShader = s.fragmentShader
        .replace('#include <common>', `#include <common>\nvarying vec3 vW; uniform float uClip, uFade;${LINE}`)
        .replace('#include <clipping_planes_fragment>', 'if (uClip > .5 && perp(cssPx()) > 0.) discard;')
        .replace('#include <opaque_fragment>', /* glsl */ `
          vec3 T = vec3(uBar.x - uRes.x * .5, uRes.y * .5 - uBar.y, 70.);
          vec3 D = normalize(vec3(uSlant, 1., 0.));
          vec3 R = reflect(normalize(vW - cameraPosition), normal);
          vec3 c = cross(R, D);
          float miss = abs(dot(vW - T, c)) / max(length(c), .001);
          float hit = dot(cross(T - vW, D), c) > 0. ? 1. : 0.;
          float streak = hit * (exp(-miss * miss / 90.) * 1.3 + exp(-miss / 40.) * .3);
          float dist = length(cross(vW - T, D));
          outgoingLight = outgoingLight * (.62 + 1.4 * uGlow * exp(-dist / 260.)) + uGlow * streak * vec3(1., .97, .94);
          diffuseColor.a *= uFade;
          #include <opaque_fragment>`);
    };
    return m;
  };

  const logo = new THREE.Group();
  const pose = { x: 0, y: 0, w: 600, ry: 0, rx: 0, on: false };
  scene.add(logo);
  const red = acrylic(0xe5142e, 0x5a0410), white = acrylic(0xf3f3f4, 0x2a2a2c);

  /* ---------- sparks ---------- */
  const sp = Array.from({ length: SPARKS }, () => ({ life: 0, x: 0, y: 0, vx: 0, vy: 0, max: 1 }));
  const sGeo = new THREE.BufferGeometry();
  const sPos = new Float32Array(SPARKS * 9), sCol = new Float32Array(SPARKS * 9);
  sGeo.setAttribute('position', new THREE.BufferAttribute(sPos, 3).setUsage(THREE.DynamicDrawUsage));
  sGeo.setAttribute('color', new THREE.BufferAttribute(sCol, 3).setUsage(THREE.DynamicDrawUsage));
  const sparks = new THREE.Mesh(sGeo, new THREE.MeshBasicMaterial({ vertexColors: true, blending: THREE.AdditiveBlending, transparent: true, depthTest: false, side: THREE.DoubleSide, toneMapped: false }));
  sparks.frustumCulled = false;
  scene.add(sparks);
  let cursor = 0, W = 1, H = 1;
  const emit = (n, speed) => {
    const [rx, ry, rw, rh] = u.uRect.value.toArray();
    for (let i = 0; i < n; i++) {
      const y = ry + rh * (0.27 + Math.random() * 0.56);
      const x = u.uBar.value.x + (u.uBar.value.y - y) * u.uSlant.value;
      if (x < rx + rw * 0.04 || x > rx + rw * 0.86) continue;
      const s = sp[cursor = (cursor + 1) % SPARKS], a = Math.random() * Math.PI * 2, v = 60 + Math.random() * 380;
      s.x = x; s.y = y; s.vx = Math.cos(a) * v - Math.sign(speed) * 130; s.vy = Math.sin(a) * v * 0.7 - 140;
      s.max = s.life = 0.35 + Math.random() * 0.75;
    }
  };
  const stepSparks = (dt) => {
    const c = new THREE.Color();
    sp.forEach((s, i) => {
      const o = i * 9;
      if (s.life <= 0) { sPos.fill(0, o, o + 9); return; }
      s.life -= dt; s.vy += 1100 * dt; s.vx *= 1 - 0.9 * dt;
      s.x += s.vx * dt; s.y += s.vy * dt;
      if (s.y > u.uFloor.value && s.vy > 0) { s.y = u.uFloor.value; s.vy *= -0.38; s.vx *= 0.7; }
      const k = Math.max(s.life / s.max, 0), len = 0.03, sx = s.x - W / 2, sy = H / 2 - s.y;
      const tx = sx - s.vx * len, ty = sy + s.vy * len, m = Math.hypot(s.vx, s.vy) || 1, wx = (s.vy / m) * 1.3, wy = (s.vx / m) * 1.3;
      sPos.set([sx + wx, sy + wy, 1, sx - wx, sy - wy, 1, tx, ty, 1], o);
      c.setRGB(1, 0.35 + 0.55 * k, 0.08 + 0.55 * k * k).multiplyScalar(Math.min(1, k * 1.6));
      sCol.set([c.r, c.g, c.b, c.r, c.g, c.b, 0.15 * k, 0.02 * k, 0], o);
    });
    sGeo.attributes.position.needsUpdate = sGeo.attributes.color.needsUpdate = true;
  };

  /* ---------- layout ---------- */
  function resize() {
    W = canvas.clientWidth; H = canvas.clientHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, W < 760 ? 2 : 1.75);
    renderer.setPixelRatio(dpr); renderer.setSize(W, H, false);
    u.uRes.value.set(W, H); u.uDpr.value = dpr;
    cam.aspect = W / H; cam.position.z = H / 2 / Math.tan(THREE.MathUtils.degToRad(15)); cam.updateProjectionMatrix();
    const narrow = W / H < 1;
    let w, h, x, y;
    if (narrow) { w = Math.max(W * 1.42, H * 0.62); h = w / 1.5; x = -w * 0.015; y = H * 0.51 - h * 0.5; }
    else { h = Math.min(H * 0.88, (W * 0.86) / 1.5); w = h * 1.5; x = W - w; y = H * 0.45 - h * 0.47; }
    u.uRect.value.set(x, y, w, h);
    u.uFloor.value = y + h * 0.86;
    u.uSlant.value = narrow ? 0.3 : 0.4722;
    u.uLen.value = h * 0.93;
    u.uBar.value.y = y + h * 0.455;
  }

  /* ---------- loop ---------- */
  let last = 0, prevX = u.uBar.value.x;
  function render(now) {
    const dt = Math.min(0.05, now - last || 0.016); last = now;
    const v = (u.uBar.value.x - prevX) / Math.max(dt, 0.001); prevX = u.uBar.value.x;
    const live = u.uCar.value > 0.4;
    u.uTime.value = now;
    u.uMove.value += (Math.min(1, Math.abs(v) / 500) * (live ? 1 : 0) - u.uMove.value) * 0.18;
    if (live && Math.abs(v) > 40) emit(Math.min(9, 1 + Math.abs(v) / 160) | 0, v);
    stepSparks(dt);
    logo.visible = pose.on;
    if (pose.on) {
      const s = pose.w / 730;
      logo.position.set(pose.x - W / 2, H / 2 - pose.y, 0); logo.scale.set(s, -s, s); logo.rotation.set(pose.rx, pose.ry, 0);
    }
    renderer.clear(); renderer.render(flat, flatCam); renderer.clearDepth(); renderer.render(scene, cam);
  }

  const load = (url) => new THREE.TextureLoader().loadAsync(url).then((t) => {
    t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; return t; // colours stay as authored: no colour-space conversion
  });
  const ready = Promise.all([load(wreckUrl), load(fixedUrl), new SVGLoader().loadAsync(logoUrl)]).then(([a, b, svg]) => {
    u.uWreck.value = a; u.uFixed.value = b;
    svg.paths.forEach((path, i) => {
      const small = i === 3;
      const geo = new THREE.ExtrudeGeometry(path.toShapes(), { depth: small ? 7 : 20, bevelEnabled: true, bevelThickness: small ? 0.5 : 1.6, bevelSize: small ? 0.25 : 0.8, bevelOffset: small ? -0.2 : -0.7, bevelSegments: small ? 1 : 3, curveSegments: 10 });
      geo.translate(-480, -521.5, 0);
      logo.add(new THREE.Mesh(geo, i === 0 || i === 2 ? red : white));
    });
    resize();
  });

  return {
    ready, resize, render, pose, u,
    get rect() { return u.uRect.value; },
    size: () => [W, H],
  };
}
