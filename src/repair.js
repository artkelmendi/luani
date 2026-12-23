// The repair, on a real car body: a shader takes one aligned pair of photos through
// wreck -> pulled straight -> sanded steel, which is where the workshop stops, then the painter's
// coat of colour. A 3D chain does the pulling.
// Light lines are bent by the shading of the panel, so dented metal breaks them.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

const { clamp, lerp } = THREE.MathUtils;
const seg = (p, a, b) => { const t = clamp((p - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const RATIO = 1536 / 710;
const HOOK = [0.497, 0.497]; // on the crushed wing, in image space

export async function createRepair(canvas, { small }) {
  const s = small ? '-m' : '';
  const load = (u) => new THREE.TextureLoader().loadAsync(u);
  const [wreck, fixed, mask] = await Promise.all([load(`${import.meta.env.BASE_URL}img/gri-para${s}.webp`), load(`${import.meta.env.BASE_URL}img/gri-pas${s}.webp`), load(`${import.meta.env.BASE_URL}img/gri-maske.webp`)]);
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
  renderer.autoClear = false;
  [wreck, fixed].forEach((t) => { t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = 4; });

  const u = {
    uRes: { value: new THREE.Vector2(1, 1) }, uDpr: { value: 1 }, uRect: { value: new THREE.Vector4() },
    uW: { value: wreck }, uF: { value: fixed }, uM: { value: mask }, uHook: { value: new THREE.Vector2(...HOOK) },
    uFix: { value: 0 }, uTug: { value: 0 }, uSand: { value: 0 }, uPaint: { value: 0 }, uLines: { value: 1 }, uScan: { value: 0 }, uLamp: { value: 1 },
  };
  const flat = new THREE.Scene(), flatCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  flat.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    uniforms: u, depthTest: false, depthWrite: false, transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    vertexShader: 'void main(){ gl_Position = vec4(position.xy, 0., 1.); }',
    fragmentShader: /* glsl */ `
      uniform vec2 uRes, uHook; uniform float uDpr, uFix, uTug, uSand, uPaint, uLines, uScan, uLamp; uniform vec4 uRect; uniform sampler2D uW, uF, uM;
      float h2(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(h2(i), h2(i+vec2(1,0)), f.x), mix(h2(i+vec2(0,1)), h2(i+vec2(1,1)), f.x), f.y); }
      vec4 tx(sampler2D t, vec2 q, float b){ return texture2D(t, vec2(q.x, 1. - q.y), b); }
      float lum(vec3 c){ return dot(c, vec3(.3, .59, .11)); }
      void main(){
        vec2 p = vec2(gl_FragCoord.x, uRes.y * uDpr - gl_FragCoord.y) / uDpr;
        vec2 q = (p - uRect.xy) / uRect.zw, k = vec2(${RATIO.toFixed(4)}, 1.);
        // shadow on the workshop floor
        vec2 sh = (q - vec2(.50, .915 - (q.x - .3) * .10)) / vec2(.49, .058);
        float shade = .62 * exp(-dot(sh, sh) * 1.5);
        vec2 s2 = (q - vec2(.553, .927)) / vec2(.075, .02); shade = max(shade, .8 * exp(-dot(s2, s2)));
        if (q.x < 0. || q.x > 1. || q.y < 0. || q.y > 1.) { gl_FragColor = vec4(0., 0., 0., shade); return; }

        vec2 toHook = (q - uHook) * k; float r = length(toHook);
        // sheet metal follows the chain before it lets go
        vec2 tug = vec2(-.35, .75) * uTug * .032 * exp(-r * r * 11.);
        vec4 W = tx(uW, q - tug, 0.);
        float n = vn(q * k * 9.) * .16 + vn(q * k * 34.) * .05;
        float front = uFix * 1.75 - r - n;
        float fx = smoothstep(0., .03, front);
        vec4 F = tx(uF, q, 0.);
        float m = tx(uM, q, 0.).r;

        // rough steel, then sanded steel, then colour, each pushed across on the slant of the logo
        float L = lum(F.rgb), slant = q.x * k.x + q.y * .47;
        float brush = vn(vec2(q.x * 420. + q.y * 60., q.y * 26.)) * .5 + vn(vec2(q.x * 900., q.y * 40.)) * .5;
        vec3 steel = (pow(L, 1.75) * 1.12 + .02) * vec3(.86, .94, 1.02) * (.74 + .46 * brush) * (.80 + .34 * vn(q * k * 21.));
        vec3 sanded = clamp(.70 + (L - .42) * .95, 0., 1.) * vec3(.985, 1., 1.01) * (.90 + .17 * brush);
        float spray = (h2(floor(gl_FragCoord.xy)) - .5) * .05 + (vn(q * k * 14.) - .5) * .07;
        float pr = smoothstep(-.06, .10, uSand * 1.75 - slant + .1 + spray);
        float pt = smoothstep(-.06, .10, uPaint * 1.75 - slant + .1 + spray);
        vec3 fin = F.rgb;
        // headlights only burn once the car is back together
        float l1 = length((q - vec2(.395, .535)) * k / vec2(.17, .065)), l2 = length((q - vec2(.068, .525)) * k / vec2(.09, .07));
        float lamp = max(smoothstep(1.1, .7, l1), smoothstep(1.1, .7, l2)) * smoothstep(.45, .75, L) * (1. - m);
        fin *= mix(1., mix(.32, 1.06, uLamp), lamp);
        vec3 work = mix(mix(steel, sanded, pr), F.rgb, pt);
        fin = mix(fin, work, m);

        vec4 c = mix(W, vec4(fin, F.a), fx);
        c.rgb += (1. - smoothstep(0., .035, abs(front - .01))) * .30 * step(.001, uFix) * step(uFix, .999) * smoothstep(.2, .5, lum(c.rgb));

        // light board reflections: the panel's own shading decides how the line runs
        vec4 bw = tx(uW, q, 3.2), bw2 = tx(uW, q, 1.6), bf = tx(uF, q, 4.6);
        float bendW = (lum(bw.rgb) - .5) * .20 + (lum(bw2.rgb) - .5) * .13;
        float bendF = (lum(bf.rgb) - .55) * .035;
        float ly = q.y + q.x * .13 - .06 * sin(q.x * 3.6) + mix(bendW, bendF, fx) + uScan;
        float sp = .118, d = abs(fract(ly / sp) - .5) * sp;
        float body = smoothstep(.26, .42, lum(c.rgb)) * smoothstep(.36, .44, q.y + (q.x - .3) * .28);
        float gloss = 1. - .92 * m * fx * (1. - pr) * (1. - pt);
        float line = (smoothstep(.0085, .0045, d) + .22 * exp(-d / .012)) * body * gloss * uLines;
        c.rgb = mix(c.rgb * (1. - .26 * uLines), vec3(1., .99, .97), clamp(line, 0., 1.));

        float a = c.a; gl_FragColor = vec4(c.rgb * a, a + shade * (1. - a));
      }`,
  })));

  /* the chain and hook from the frame bench, in a camera where z=0 is pixel-exact */
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(32, 1, 10, 9000);
  const pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromScene(new RoomEnvironment(), 0.03).texture; pm.dispose();
  const key = new THREE.DirectionalLight(0xffffff, 2.2); key.position.set(-2, 4, 5); scene.add(key);
  const steelM = new THREE.MeshStandardMaterial({ color: 0xc2ab72, roughness: 0.28, metalness: 0.95 }), orange = new THREE.MeshStandardMaterial({ color: 0xd63a06, roughness: 0.38, metalness: 0.15 }), darkM = new THREE.MeshStandardMaterial({ color: 0x1b1c1f, roughness: 0.5, metalness: 0.7 });
  const rig = new THREE.Group(); scene.add(rig);
  const DIR = new THREE.Vector3(-0.42, -0.8, 0.62).normalize(), up = new THREE.Vector3(0, 1, 0), aim = new THREE.Quaternion().setFromUnitVectors(up, DIR);
  // clamp jaws biting the edge of the wing
  const jaw = new THREE.Group(); jaw.quaternion.copy(aim); rig.add(jaw);
  const profile = new THREE.Shape(); profile.moveTo(-0.55, -0.35); profile.lineTo(0.55, -0.35); profile.lineTo(0.42, 0.55); profile.lineTo(0.2, 0.85); profile.lineTo(-0.2, 0.85); profile.lineTo(-0.42, 0.55); profile.closePath();
  const plate = new THREE.ExtrudeGeometry(profile, { depth: 0.16, bevelEnabled: true, bevelSize: 0.04, bevelThickness: 0.04, bevelSegments: 3 });
  [-0.3, 0.14].forEach((z) => { const o = new THREE.Mesh(plate, orange); o.position.z = z; jaw.add(o); });
  [-0.26, 0.26].forEach((x) => { const b = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.95, 6), darkM); b.rotation.x = Math.PI / 2; b.position.set(x, 0.12, 0); jaw.add(b); const w = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.06, 24), steelM); w.rotation.x = Math.PI / 2; w.position.set(x, 0.12, 0.37); jaw.add(w); });
  const eye = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.065, 12, 32), darkM); eye.position.y = 0.95; eye.rotation.y = Math.PI / 2; jaw.add(eye);
  const LINKS = 34, path = new THREE.CatmullRomCurve3([[-0.14, -0.2], [-0.14, 0.2], [0, 0.34], [0.14, 0.2], [0.14, -0.2], [0, -0.34]].map(([x, y]) => new THREE.Vector3(x, y, 0)), true, 'catmullrom', 0.6);
  const chain = new THREE.InstancedMesh(new THREE.TubeGeometry(path, 40, 0.062, 10, true), steelM, LINKS); chain.quaternion.copy(aim); chain.frustumCulled = false; rig.add(chain);
  { const mt = new THREE.Matrix4(); for (let i = 0; i < LINKS; i++) { mt.makeRotationY(i % 2 ? Math.PI / 2 : 0); mt.setPosition(0, 1.32 + i * 0.555, 0); chain.setMatrixAt(i, mt); } }

  const stacked = matchMedia('(max-aspect-ratio: 1/1)'); // same condition as styles.css
  let W = 1, H = 1, narrow = false, dirty = true, p = 0;
  function resize() {
    W = canvas.clientWidth; H = canvas.clientHeight; narrow = stacked.matches;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    renderer.setPixelRatio(dpr); renderer.setSize(W, H, false); u.uRes.value.set(W, H); u.uDpr.value = dpr;
    cam.aspect = W / H; cam.position.z = H / 2 / Math.tan(THREE.MathUtils.degToRad(16)); cam.updateProjectionMatrix(); dirty = true;
  }
  function pose(t) {
    const pull = seg(t, 0.33, 0.46), close = seg(t, 0.2, 0.32) * (1 - seg(t, 0.74, 0.9));
    u.uTug.value = seg(t, 0.29, 0.36) * (1 - seg(t, 0.4, 0.46)); u.uFix.value = pull;
    u.uSand.value = seg(t, 0.52, 0.64); u.uPaint.value = seg(t, 0.79, 0.91);
    u.uLines.value = Math.max(1 - seg(t, 0.2, 0.28), seg(t, 0.6, 0.68)); u.uScan.value = t * 0.55; u.uLamp.value = seg(t, 0.93, 0.955);
    let w, x, y;
    if (narrow) { w = lerp(Math.min(W * 1.16, H * 0.9), Math.min(W * 1.75, H * 1.02), close); x = lerp(-W * 0.03, -W * 0.27, close); y = H * 0.545 - (w / RATIO) * lerp(0.93, 0.86, close); }
    else { w = Math.min(W * 0.625, H * 1.25); w = lerp(w, w * 1.42, close); x = lerp(W * 0.985 - w, W * 0.375, close); y = H * lerp(0.885, 0.965, close) - (w / RATIO) * 0.93; }
    const h = w / RATIO; u.uRect.value.set(x, y, w, h);
    const inn = seg(t, 0.25, 0.3), out = seg(t, 0.465, 0.52), far = 1 - inn + out;
    rig.visible = far < 0.99;
    const size = h * 0.062, tense = u.uTug.value * h * 0.02, buzz = pull > 0.02 && pull < 0.95 ? Math.sin(t * 2600) * 0.8 : 0;
    rig.scale.setScalar(size);
    rig.position.set(x + w * HOOK[0] - W / 2 + DIR.x * (far * H * 0.9 + tense) + buzz, H / 2 - (y + h * HOOK[1]) + DIR.y * (far * H * 0.9 + tense), 14 + DIR.z * far * H * 0.9);
  }
  function render() {
    if (!dirty) return; dirty = false; pose(p);
    renderer.clear(); renderer.render(flat, flatCam); renderer.clearDepth(); renderer.render(scene, cam);
  }
  resize();
  return { resize, render, set(v) { if (v !== p) { p = v; dirty = true; } } };
}
