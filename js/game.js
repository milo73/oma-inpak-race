// Spellogica: Three.js-scène, inpakken, racen en schermen.
// Leest CONFIG en TRIPS uit js/config.js.
// ===================== BASIS =====================
const $ = id => document.getElementById(id);
const rand = (a,b) => a + Math.random()*(b-a);
const pick = arr => arr[Math.floor(Math.random()*arr.length)];
const clamp = (v,a,b) => Math.max(a, Math.min(b, v));

let actx = null;
function beep(f=440, d=0.12, type='sine', vol=0.08, delay=0){
  try{
    if(!actx) actx = new (window.AudioContext||window.webkitAudioContext)();
    const t = actx.currentTime + delay;
    const o = actx.createOscillator(), g = actx.createGain();
    o.type = type; o.frequency.setValueAtTime(f, t);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
    o.connect(g); g.connect(actx.destination); o.start(t); o.stop(t + d + 0.02);
  }catch(e){}
}
const sfx = {
  pop: () => { beep(520,.08,'triangle',.1); beep(780,.1,'triangle',.08,.06); },
  bad: () => beep(140,.2,'sawtooth',.07),
  crash: () => { beep(90,.35,'sawtooth',.12); beep(60,.4,'square',.06,.05); },
  coin: () => { beep(880,.07,'square',.05); beep(1320,.1,'square',.05,.06); },
  ring: () => { for(let k=0;k<6;k++) beep(k%2?1400:1100,.07,'square',.05,k*.08); },
  boost: () => { beep(300,.25,'sawtooth',.05); beep(600,.25,'sawtooth',.04,.1); },
  win: () => { [523,659,784,1046].forEach((f,k)=>beep(f,.18,'triangle',.08,k*.12)); }
};

let toastTimer = null;
function toast(html, ms=2200){
  const t = $('toast'); t.innerHTML = html; t.classList.add('show');
  clearTimeout(toastTimer); toastTimer = setTimeout(()=>t.classList.remove('show'), ms);
}

// ===================== THREE =====================
// Filmische look: echte lucht, gouden-uur-zon, bloom op lichten en kleurcorrectie met vignet.
const renderer = new THREE.WebGLRenderer({antialias:true});
renderer.setPixelRatio(Math.min(window.devicePixelRatio||1, 1.5)); // ponytail: 1.5 i.p.v. 2 omdat bloom per pixel kost
renderer.outputEncoding = THREE.sRGBEncoding;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.9;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
$('game').appendChild(renderer.domElement);
const scene = new THREE.Scene();
const lin = c => new THREE.Color(c).convertSRGBToLinear();
const FOG_NL = lin(0xcdb79c), FOG_FR = lin(0xe6c494);
scene.background = new THREE.Color(0x000000);
scene.fog = new THREE.Fog(FOG_NL.clone(), 70, 260);
const camera = new THREE.PerspectiveCamera(55, 1, 0.1, 600);

// Zon laag rechts-voor: lange schaduwen en strijklicht over de lak
const SUN_DIR = new THREE.Vector3().setFromSphericalCoords(1, THREE.MathUtils.degToRad(80), THREE.MathUtils.degToRad(140));
function makeSky(scale){
  const s = new THREE.Sky(); s.scale.setScalar(scale);
  s.material.fragmentShader = s.material.fragmentShader.replace('vec4( retColor, 1.0 )', 'vec4( retColor * 0.4, 1.0 )'); // lucht minder overbelicht
  const u = s.material.uniforms;
  u.turbidity.value = 6; u.rayleigh.value = 2.5; u.mieCoefficient.value = 0.004; u.mieDirectionalG.value = 0.85;
  u.sunPosition.value.copy(SUN_DIR);
  return s;
}
if(THREE.Sky) scene.add(makeSky(550)); else scene.background.set(0xf0c9a0);
scene.add(new THREE.HemisphereLight(0xbcd2ff, 0x5a4a32, 0.3));
const sun = new THREE.DirectionalLight(0xffc28a, 3); sun.position.copy(SUN_DIR).multiplyScalar(50);
sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.03;
Object.assign(sun.shadow.camera, {left:-30, right:30, top:30, bottom:-30, near:1, far:120});
scene.add(sun);

// Omgevingsreflecties uit dezelfde lucht, zodat lak, chroom en glas de zonsondergang spiegelen
(function(){
  if(!THREE.Sky) return;
  const s = new THREE.Scene(); s.add(makeSky(50));
  scene.environment = new THREE.PMREMGenerator(renderer).fromScene(s, 0.02).texture;
})();

// Nabewerking: bloom + kleurcorrectie (teal/oranje), contrast, vignet en filmkorrel
const GRADE = {
  uniforms:{tDiffuse:{value:null}, time:{value:0}},
  vertexShader:'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader:`uniform sampler2D tDiffuse; uniform float time; varying vec2 vUv;
    void main(){
      vec3 c = clamp(texture2D(tDiffuse, vUv).rgb, 0.0, 1.0);
      c = mix(c * 12.92, 1.055 * pow(c, vec3(1.0/2.4)) - 0.055, step(0.0031308, c)); // lineair -> sRGB
      float l = dot(c, vec3(0.299, 0.587, 0.114));
      c = mix(vec3(l), c, 1.05);
      c = (c - 0.5) * 1.1 + 0.5;
      c += mix(vec3(-0.01, 0.005, 0.02), vec3(0.035, 0.012, -0.03), smoothstep(0.2, 0.8, l));
      vec2 d = vUv - 0.5; c *= 1.0 - dot(d, d) * 0.85;
      c += (fract(sin(dot(vUv + time, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) * 0.025;
      gl_FragColor = vec4(c, 1.0);
    }`
};
let composer = null, gradePass = null;
if(THREE.EffectComposer && THREE.UnrealBloomPass){ // zonder CDN-extra's valt het spel terug op gewoon renderen
  composer = new THREE.EffectComposer(renderer);
  composer.addPass(new THREE.RenderPass(scene, camera));
  composer.addPass(new THREE.UnrealBloomPass(new THREE.Vector2(256, 256), 0.45, 0.5, 0.88));
  composer.addPass(gradePass = new THREE.ShaderPass(GRADE));
} else scene.fog.color.convertLinearToSRGB();
let baseFov = 55;
function resize(){
  const w = innerWidth, h = innerHeight;
  renderer.setSize(w, h); if(composer) composer.setSize(w, h);
  camera.aspect = w/h;
  camera.fov = baseFov = camera.aspect < 0.9 ? 66 : 55;
  camera.updateProjectionMatrix();
}
addEventListener('resize', resize); resize();

// ===================== MATERIALEN & VORMEN =====================
const geoCache = {};
const cached = (k, f) => geoCache[k] || (geoCache[k] = f());
function M(c){ return cached('m'+c, () => new THREE.MeshStandardMaterial({color:lin(c), roughness:0.85})); }
function S(c, roughness=0.6, metalness=0, extra={}){ return new THREE.MeshStandardMaterial({color:lin(c), roughness, metalness, ...extra}); }
function P(c, roughness=0.3, extra={}){ return new THREE.MeshPhysicalMaterial({color:lin(c), roughness, clearcoat:1, clearcoatRoughness:0.06, ...extra}); }
function glow(c, i){ return new THREE.MeshStandardMaterial({color:0x000000, emissive:lin(c), emissiveIntensity:i}); }
const MAT = {
  chrome:S(0xeeeeee, 0.1, 1), alu:S(0xc9ccd0, 0.3, 1), rubber:S(0x151515, 0.92), plastic:S(0x1c1c1c, 0.55), dark:S(0x0a0a0a, 0.12),
  glass:new THREE.MeshPhysicalMaterial({color:0x0d151d, roughness:0.03, metalness:0.2, transparent:true, opacity:0.62, envMapIntensity:1.2}),
  led:glow(0xeef4ff, 3), tail:glow(0xff2216, 1.8)
};
function box(w,h,d,m){ return new THREE.Mesh(cached(`b${w}_${h}_${d}`, () => new THREE.BoxGeometry(w,h,d)), typeof m === 'object' ? m : M(m)); }
function cyl(rt, rb, h, mat, seg=24){ return new THREE.Mesh(cached(`c${rt}_${rb}_${h}_${seg}`, () => new THREE.CylinderGeometry(rt, rb, h, seg)), mat); }
function ball(r, mat){ return new THREE.Mesh(cached('s'+r, () => new THREE.SphereGeometry(r, 24, 16)), mat); }
function torus(R, t, mat, arc=Math.PI*2){ return new THREE.Mesh(cached(`t${R}_${t}_${arc}`, () => new THREE.TorusGeometry(R, t, 10, 32, arc)), mat); }
function add(g, m, x=0, y=0, z=0){ m.position.set(x, y, z); g.add(m); return m; }
function shadows(g){ g.traverse(o => { if(o.isMesh){ o.castShadow = true; o.receiveShadow = true; } }); return g; }
// Afgeronde doos (koffers, koelboxen)
function rbox(X, Y, Z, r, mat){
  return new THREE.Mesh(cached(`rb${X}_${Y}_${Z}_${r}`, () => {
    const b = Math.min(r, Z/3) * 0.6, w = X/2 - b, h = Y/2 - b, rr = Math.max(0.005, Math.min(r - b, w, h));
    const s = new THREE.Shape();
    s.absarc(w - rr, h - rr, rr, 0, Math.PI/2); s.absarc(-w + rr, h - rr, rr, Math.PI/2, Math.PI);
    s.absarc(-w + rr, -h + rr, rr, Math.PI, Math.PI*1.5); s.absarc(w - rr, -h + rr, rr, Math.PI*1.5, Math.PI*2);
    const geo = new THREE.ExtrudeGeometry(s, {depth:Z - 2*b, bevelEnabled:true, bevelThickness:b, bevelSize:b, bevelSegments:3, curveSegments:6});
    return geo.translate(0, 0, -(Z - 2*b)/2);
  }), mat);
}
// Zijprofiel (z, y) uitgetrokken over de breedte: zo krijgen auto's een echt silhouet
function sideMesh(key, pts, width, bevel, mat){
  return new THREE.Mesh(cached(key, () => {
    const s = new THREE.Shape(); s.moveTo(pts[0][0], pts[0][1]);
    for(let k=1; k<pts.length; k++) s.lineTo(pts[k][0], pts[k][1]);
    const d = width - 2*bevel;
    const geo = new THREE.ExtrudeGeometry(s, {depth:d, bevelEnabled:true, bevelThickness:bevel, bevelSize:bevel, bevelSegments:3});
    return geo.rotateY(-Math.PI/2).translate(d/2, 0, 0);
  }), mat);
}
function chaikin(p, n){
  for(let k=0; k<n; k++){
    const q = [p[0]];
    for(let i=0; i<p.length-1; i++){ const a = p[i], b = p[i+1]; q.push([a[0]*.75 + b[0]*.25, a[1]*.75 + b[1]*.25], [a[0]*.25 + b[0]*.75, a[1]*.25 + b[1]*.75]); }
    q.push(p[p.length-1]); p = q;
  }
  return p;
}

// Canvas-texturen
function canvasTex(w, h, draw, repeat){
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding; t.anisotropy = renderer.capabilities.getMaxAnisotropy();
  if(repeat){ t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repeat[0], repeat[1]); }
  return t;
}
function textTex(lines, bg, fg, w=512, h=128, font=48){
  return canvasTex(w, h, g => {
    g.fillStyle = bg; g.fillRect(0,0,w,h);
    g.strokeStyle = fg; g.lineWidth = 8; g.strokeRect(8,8,w-16,h-16);
    g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = `bold ${font}px Fredoka, sans-serif`;
    const L = Array.isArray(lines) ? lines : [lines];
    L.forEach((l,k) => g.fillText(l, w/2, h/2 + (k - (L.length-1)/2) * font * 1.15));
  });
}
const TEX = {
  grass:canvasTex(256, 256, (g, s) => { g.fillStyle = '#a9b39f'; g.fillRect(0,0,s,s); for(let k=0; k<6000; k++){ const v = 140 + Math.random()*115|0; g.fillStyle = `rgb(${v*.88|0},${v},${v*.78|0})`; g.fillRect(Math.random()*s, Math.random()*s, 1.5, 3); } }, [120, 120]),
  asphalt:canvasTex(256, 256, (g, s) => { g.fillStyle = '#4a4a4a'; g.fillRect(0,0,s,s); for(let k=0; k<9000; k++){ const v = 40 + Math.random()*60|0; g.fillStyle = `rgb(${v},${v},${v})`; g.fillRect(Math.random()*s, Math.random()*s, 1.5, 1.5); } }, [2, 90]),
  brick:canvasTex(256, 256, g => { g.fillStyle = '#cfc6b8'; g.fillRect(0,0,256,256); for(let r=0; r<16; r++) for(let c=-1; c<8; c++){ g.fillStyle = `hsl(${10 + Math.random()*12},${42 + Math.random()*18}%,${30 + Math.random()*12}%)`; g.fillRect(c*32 + (r%2)*16 + 1, r*16 + 1, 30, 14); } }, [3, 2]),
  wood:canvasTex(256, 256, (g, s) => { g.fillStyle = '#b07a46'; g.fillRect(0,0,s,s); for(let k=0; k<60; k++){ g.strokeStyle = `rgba(${70 + Math.random()*40|0},${40 + Math.random()*20|0},20,${.15 + Math.random()*.25})`; g.lineWidth = Math.random()*3 + .5; const y = Math.random()*s; g.beginPath(); g.moveTo(0, y); g.bezierCurveTo(s/3, y + rand(-6,6), 2*s/3, y + rand(-6,6), s, y); g.stroke(); } }),
  wicker:canvasTex(128, 128, (g, s) => { g.fillStyle = '#7a4c22'; g.fillRect(0,0,s,s); for(let y=0; y<s; y+=8) for(let x=0; x<s; x+=16){ const o = (y/8) % 2; g.fillStyle = o ? '#c49058' : '#a8743e'; g.fillRect(x + o*8, y + 1, 14, 6); } }, [2, 1]),
  ball:canvasTex(256, 128, (g, w, h) => { g.fillStyle = '#f4f4f4'; g.fillRect(0,0,w,h); g.fillStyle = '#161616'; for(let r=0; r<3; r++) for(let c=0; c<6; c++){ const x = c*w/6 + (r%2)*w/12, y = r*h/3 + h/6; g.beginPath(); for(let k=0; k<5; k++){ const a = k*Math.PI*2/5 - Math.PI/2; g.lineTo(x + Math.cos(a)*14, y + Math.sin(a)*12); } g.fill(); } })
};
function plateTex(text){
  return canvasTex(520, 112, g => {
    g.fillStyle = '#f2c200'; g.fillRect(0,0,520,112);
    g.fillStyle = '#1d3f9a'; g.fillRect(0,0,58,112);
    g.fillStyle = '#fff'; g.font = 'bold 30px Arial, sans-serif'; g.textAlign = 'center'; g.fillText('NL', 29, 94);
    g.fillStyle = '#111'; g.font = 'bold 76px "Arial Narrow", Arial, sans-serif'; g.textBaseline = 'middle'; g.fillText(text, 290, 60);
    g.strokeStyle = '#111'; g.lineWidth = 6; g.strokeRect(3,3,514,106);
  });
}
const plate = tex => new THREE.Mesh(cached('plate', () => new THREE.PlaneGeometry(1.3, 0.28)), cached('pm'+tex.uuid, () => S(0xffffff, .4, 0, {map:tex})));
const PL = 'BDFGHJKLNPRSTVXZ';
const PLATES = Array.from({length:8}, () => plateTex(`${pick(PL)}${pick(PL)}-${100 + Math.floor(Math.random()*900)}-${pick(PL)}`));

// Grond
const groundMat = new THREE.MeshStandardMaterial({color:lin(0x7d9a52), map:TEX.grass, roughness:1});
const ground = new THREE.Mesh(new THREE.PlaneGeometry(800, 800), groundMat);
ground.rotation.x = -Math.PI/2; ground.position.z = -150; ground.receiveShadow = true; scene.add(ground);
const GROUND = {nl:lin(0x7d9a52), be:lin(0x88a05a), fr:lin(0xb8a55e)};
let groundTarget = GROUND.nl.clone();

// ===================== AUTO'S =====================
function arcPts(cz, cy, r, n=12){ const out = []; for(let k=0; k<=n; k++){ const a = Math.PI - Math.PI*k/n; out.push([cz + r*Math.cos(a), cy + r*Math.sin(a)]); } return out; }
function wheel(R, sx){
  const g = new THREE.Group();
  const tyre = new THREE.Mesh(cached('ty'+R, () => new THREE.TorusGeometry(R - 0.21, 0.21, 12, 36).rotateY(Math.PI/2)), MAT.rubber);
  tyre.scale.x = 1.7; g.add(tyre);
  const disc = cyl(R - 0.3, R - 0.3, 0.56, MAT.plastic, 28); disc.rotation.z = Math.PI/2; g.add(disc);
  const ring = add(g, torus(R - 0.43, 0.045, MAT.alu), sx*0.29); ring.rotation.y = Math.PI/2;
  for(let k=0; k<5; k++){
    const arm = new THREE.Group(); arm.rotation.x = k*Math.PI*2/5;
    add(arm, box(0.06, R - 0.46, 0.13, MAT.alu), sx*0.3, (R - 0.46)/2, 0); g.add(arm);
  }
  const hub = add(g, cyl(0.1, 0.1, 0.06, MAT.chrome, 16), sx*0.32); hub.rotation.z = Math.PI/2;
  return g;
}
// o: {W, base, R, wheels:[z...], bevel, paint, top (zijprofiel achter→voor), cabin, roof?, roofMat?}
function vehicle(key, o){
  const g = new THREE.Group();
  const top = chaikin(o.top, 2), front = top[top.length-1], rear = top[0], ar = o.R + 0.16;
  const out = [...top, [front[0] + 0.2, o.base]];
  [...o.wheels].sort((a,b) => a - b).forEach(z => out.push([z - ar, o.base], ...arcPts(z, o.R, ar), [z + ar, o.base]));
  out.push([rear[0] - 0.2, o.base]);
  g.add(sideMesh(key + 'body', out, o.W, o.bevel, o.paint));
  g.add(sideMesh(key + 'cab', chaikin(o.cabin, 2), o.W - 0.5, 0.12, MAT.glass));
  if(o.roof) g.add(sideMesh(key + 'roof', o.roof, o.W - 0.42, 0.06, o.roofMat));
  const wheels = [];
  o.wheels.forEach(z => [-1, 1].forEach(sx => { const w = wheel(o.R, sx); w.position.set(sx*(o.W/2 - 0.4), o.R, z); g.add(w); wheels.push(w); }));
  g.userData.wheels = wheels;
  return g;
}

const GW = 4, GD = 3, GH = 3; // bagage op het dakrek: 4 breed, 3 diep, 3 hoog (laag 3 zit los en kan eraf vliegen)
const CARGO = {y:3.88, z:-0.75}; // positie van het dakrek-grid t.o.v. de auto
function volvoTex(){
  return canvasTex(512, 96, g => {
    g.fillStyle = '#fff'; g.font = 'bold 66px Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    'VOLVO'.split('').forEach((ch, k) => g.fillText(ch, 96 + k*80, 50));
  });
}
function buildCar(){
  const A = CONFIG.auto, paint = P(A.kleur, .3, {metalness:.6}), pl = MAT.plastic;
  // Volvo XC40: hoge motorkap, rechte neus, oplopende raamlijn en een zwevend wit dak
  const g = vehicle('xc40', {W:4.4, base:.62, R:.86, wheels:[.15, -6.25], bevel:.12, paint, roofMat:P(A.dak, .25),
    top:[[1.85,.75],[2.02,1],[2.08,1.75],[1.98,2.5],[1.2,2.64],[.5,2.52],[-4.6,2.36],[-5.2,2.33],[-7.1,2.15],[-7.9,1.98],[-8.2,1.6],[-8.25,1.05],[-8.05,.75]],
    cabin:[[1.9,2.3],[1.85,2.55],[1.62,3.55],[1.25,3.8],[-2.8,3.95],[-3.4,3.8],[-4.95,2.4],[-4.95,2.3]],
    roof:[[1.95,3.6],[1.98,3.82],[1.3,3.97],[-2.8,4.11],[-3.45,3.92],[-3.3,3.86],[-2.8,3.93],[1.25,3.78],[1.62,3.55]]});
  [-1, 1].forEach(s => {
    add(g, box(.06, .32, 3.9, pl), s*2.21, .82, -3.05);                         // zwarte sideskirt
    add(g, box(.5, .34, .26, paint), s*2.42, 2.68, -4.45);                      // spiegel
    add(g, box(.3, .1, .12, pl), s*2.22, 2.6, -4.45);
    [-2.9, -.5].forEach(z => add(g, box(.05, .07, .38, MAT.chrome), s*2.23, 2.25, z)); // deurgrepen
    [-4.5, -1.7, .95].forEach(z => add(g, box(.03, 1.5, .025, pl), s*2.215, 1.65, z)); // deurnaden
    add(g, box(1.05, .36, .3, MAT.dark), s*1.42, 1.78, -8.12);                 // koplamp
    add(g, box(.82, .06, .05, MAT.led), s*1.42, 1.8, -8.28);                   // 'Thor's hammer'
    add(g, box(.06, .28, .05, MAT.led), s*1.04, 1.78, -8.28);
    add(g, box(.26, 1.15, .12, MAT.tail), s*1.9, 2.3, 2.12);                   // boemerang-achterlicht
    add(g, box(.6, .16, .12, MAT.tail), s*1.66, 1.8, 2.16);
    add(g, box(.1, .1, 4.3, MAT.alu), s*1.72, 4.24, -.75);                      // dakrails
    [-2.7, 1.2].forEach(z => add(g, box(.12, .14, .2, pl), s*1.72, 4.17, z));
    add(g, box(1.1, 1.25, .3, S(0x2a2a2a, .8)), s*.95, 2.75, -1.8);             // stoelen
  });
  [-1.95, .45].forEach(z => add(g, box(4.3, .08, .16, pl), 0, 4.32, z));        // dakdragers
  // grille met Volvo-teken
  add(g, box(1.9, .55, .1, MAT.dark), 0, 1.38, -8.3);
  [[0, 1.67, 2, .05], [0, 1.09, 2, .05]].forEach(([x, y, w, h]) => add(g, box(w, h, .1, MAT.chrome), x, y, -8.31));
  add(g, box(.9, .04, .05, MAT.chrome), 0, 1.38, -8.37).rotation.z = .45;
  add(g, torus(.13, .025, MAT.chrome), 0, 1.38, -8.37);
  add(g, box(4, .4, .3, pl), 0, .82, -8.18);
  add(g, box(1.6, .12, .2, MAT.alu), 0, .7, -8.3);
  // achterkant
  add(g, box(4.3, .42, .3, pl), 0, .85, 2);
  add(g, box(1.4, .1, .15, MAT.alu), 0, .72, 2.12);
  add(g, plate(plateTex(A.kenteken)), 0, 1.38, 2.2);
  add(g, new THREE.Mesh(new THREE.PlaneGeometry(1.4, .26), S(0xffffff, .2, 1, {map:volvoTex(), transparent:true})), 0, 2.02, 2.2);
  // oma (stuur, links) en opa
  const skin = S(0xf1c7a1, .6);
  add(g, ball(.4, skin), -.95, 3.05, -2.25);
  add(g, new THREE.Mesh(new THREE.SphereGeometry(.45, 16, 12, 0, Math.PI*2, 0, Math.PI*.55), S(0xd9c48f, .8)), -.95, 3.11, -2.15);
  add(g, ball(.4, skin), .95, 3.05, -2.25);
  add(g, new THREE.Mesh(new THREE.SphereGeometry(.43, 16, 12, 0, Math.PI*2, 0, Math.PI*.4), S(0xbbbbbb, .8)), .95, 3.13, -2.2);
  shadows(g);
  const cargo = new THREE.Group(); cargo.position.set(0, CARGO.y, CARGO.z); g.add(cargo);
  g.userData.cargo = cargo;
  return g;
}
const car = buildCar(); scene.add(car);

// ===================== THUIS =====================
const BRICK = S(0xffffff, .9, 0, {map:TEX.brick});
const home = new THREE.Group(); scene.add(home);
(function(){
  const drive = box(9, 0.04, 30, S(0x8a8a8a, .9, 0, {map:TEX.asphalt})); drive.position.set(0, 0.02, -6); home.add(drive);
  const house = box(14, 6, 8, BRICK); house.position.set(0, 3, -24); home.add(house);
  const roof = new THREE.Mesh(new THREE.ConeGeometry(10.5, 4.5, 4), M(0x6b2a22)); roof.rotation.y = Math.PI/4; roof.scale.z = 0.6; roof.position.set(0, 8.2, -24); home.add(roof);
  const door = box(2, 3.4, 0.2, S(0x3d2a1e, .4)); door.position.set(0, 1.7, -19.9); home.add(door);
  [-4.5, 4.5].forEach(x => { const w = box(2.4, 2, 0.2, MAT.glass); w.position.set(x, 3.4, -19.9); home.add(w); const f = box(2.6, 2.2, 0.15, 0xf4f1ea); f.position.set(x, 3.4, -19.95); home.add(f); });
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(8, 1.5), new THREE.MeshBasicMaterial({map:textTex(`Huize ${CONFIG.oma} & ${CONFIG.opa}`, '#fff7e6', '#c8102e', 512, 96, 40)}));
  sign.position.set(0, 5.4, -19.85); home.add(sign);
  for(let k=0; k<8; k++){ const t = makeTree(); t.position.set((k%2 ? 1 : -1) * rand(9, 22), 0, rand(-30, 12)); home.add(t); }
  shadows(home);
})();

// ===================== WEG & DECOR =====================
const roadGroup = new THREE.Group(); roadGroup.visible = false; scene.add(roadGroup);
const road = box(16, 0.04, 700, S(0xffffff, .9, 0, {map:TEX.asphalt})); road.position.set(0, 0.02, -280); road.receiveShadow = true; roadGroup.add(road);
const LINE = S(0xf4f4f4, .6);
[-7.7, 7.7].forEach(x => { const l = box(0.25, 0.05, 700, LINE); l.position.set(x, 0.05, -280); roadGroup.add(l); });
const GALV = S(0xb8bcc0, .35, .8);
[-9.1, 9.1].forEach(x => { const r = box(0.08, 0.32, 700, GALV); r.position.set(x, 0.7, -280); r.castShadow = true; roadGroup.add(r); });
const dashes = [];
for(let k=0; k<44; k++){
  [-2.5, 2.5].forEach(x => { const d = box(0.25, 0.05, 3, LINE); d.position.set(x, 0.05, 50 - k*10); roadGroup.add(d); dashes.push(d); });
  [-9.25, 9.25].forEach(x => { const p = box(0.14, 0.8, 0.14, GALV); p.position.set(x, 0.4, 50 - k*10); p.castShadow = true; roadGroup.add(p); dashes.push(p); }); // vangrailpaaltjes
}

function makeTree(){
  const g = new THREE.Group();
  add(g, cyl(0.22, 0.38, 2.6, M(0x5b4030), 8), 0, 1.3, 0);
  const geo = cached('leaf', () => new THREE.IcosahedronGeometry(1, 1));
  for(let k=0; k<4; k++){
    const b = new THREE.Mesh(geo, M(pick([0x3d6e2f, 0x4a7d36, 0x2f5e27, 0x5b8a3c]))); b.scale.setScalar(rand(1.1, 1.6));
    b.position.set(rand(-.9, .9), rand(3, 4.2), rand(-.9, .9)); b.rotation.set(rand(0, 3), rand(0, 3), 0); g.add(b);
  }
  g.scale.setScalar(rand(.85, 1.25));
  return g;
}
function makeCypress(){
  const g = new THREE.Group();
  const top = new THREE.Mesh(new THREE.ConeGeometry(0.9, 7, 8), M(0x2f5d2a)); top.position.y = 3.5; g.add(top);
  return g;
}
function makeWindmill(){
  const g = new THREE.Group();
  const tower = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 2.2, 9, 8), M(0x6b4a3a)); tower.position.y = 4.5; g.add(tower);
  const cap = new THREE.Mesh(new THREE.ConeGeometry(1.6, 2, 8), M(0x3a3a3a)); cap.position.y = 10; g.add(cap);
  const blades = new THREE.Group(); blades.position.set(0, 9, 1.8);
  for(let k=0; k<4; k++){ const b = box(0.7, 6, 0.1, 0xf4efe0); b.position.y = 3; const arm = new THREE.Group(); arm.add(b); arm.rotation.z = k*Math.PI/2; blades.add(arm); }
  g.add(blades); g.userData.spin = blades;
  return g;
}
function makeLavender(){
  const g = new THREE.Group();
  for(let k=0; k<4; k++){ const r = box(1, 0.8, 10, 0x8e6bbf); r.position.set(k*2, 0.4, 0); g.add(r); }
  return g;
}
function makeGantry(text){
  const g = new THREE.Group();
  [-8.5, 8.5].forEach(x => { const p = box(0.5, 8, 0.5, 0x888888); p.position.set(x, 4, 0); g.add(p); });
  const beam = box(17.5, 0.5, 0.5, 0x888888); beam.position.y = 8; g.add(beam);
  const board = new THREE.Mesh(new THREE.PlaneGeometry(12, 2.4), new THREE.MeshBasicMaterial({map:textTex(text, '#1f4fa8', '#ffffff', 640, 128, 54), side:THREE.DoubleSide}));
  board.position.set(0, 9.2, 0.3); g.add(board);
  return g;
}

// Verkeer: hatchback, sedan en stationwagen (7,2 lang, 3,6 breed)
const HATCH_TOP = [[3.45,.65],[3.62,.95],[3.65,1.65],[3.5,2.05],[-1.3,2],[-1.7,1.98],[-3.3,1.72],[-3.62,1.4],[-3.62,.95],[-3.45,.65]];
const TRAFFIC = [
  {top:HATCH_TOP, cabin:[[3.3,1.85],[3.35,2.05],[3,3],[2.5,3.18],[-.6,3.2],[-1.85,2],[-1.85,1.85]]},
  {top:[[3.45,.65],[3.62,.95],[3.65,1.75],[3.45,2.08],[2.3,2.12],[-1.2,2.02],[-1.6,2],[-3.3,1.75],[-3.62,1.4],[-3.62,.95],[-3.45,.65]],
   cabin:[[2.6,1.9],[2.45,2.1],[1.4,2.95],[.9,3.05],[-.5,3.08],[-1.75,2.02],[-1.75,1.9]]},
  {top:HATCH_TOP, cabin:[[3.4,1.85],[3.45,2.05],[3.3,3],[3,3.12],[-.6,3.15],[-1.85,2],[-1.85,1.85]]}
];
function makeOtherCar(color){
  const k = Math.floor(Math.random()*TRAFFIC.length), t = TRAFFIC[k];
  const g = vehicle('tr'+k, {W:3.6, base:.5, R:.62, wheels:[2.35, -2.35], bevel:.1, top:t.top, cabin:t.cabin,
    paint:cached('paint'+color, () => P(color, .3, {metalness:.5}))});
  [-1, 1].forEach(s => add(g, box(.7, .26, .08, MAT.tail), s*1.2, 1.7, 3.72));
  add(g, plate(pick(PLATES)), 0, 1.15, 3.76);
  return g;
}
function makeCaravanCombo(){
  const g = new THREE.Group();
  const front = makeOtherCar(pick([0x2e7d32, 0x546e7a, 0x8d6e63])); front.position.z = -4.5; g.add(front);
  g.add(sideMesh('caravan', [[7.6,.75],[7.65,3.55],[7.35,3.9],[.7,3.9],[-.25,3.3],[-.4,1.3],[-.1,.75]], 4, .2, cached('cvMat', () => P(0xf4f2ea, .4))));
  add(g, box(4.04, .28, 7.8, S(0xc98a3a, .5)), 0, 1.6, 3.65);
  [1.5, 5.5].forEach(z => add(g, box(4.06, .8, 1.6, MAT.dark), 0, 2.75, z));
  add(g, box(2.2, .8, .06, MAT.dark), 0, 2.8, 7.86);
  add(g, box(.04, 2.1, 1, S(0xe9e6dc, .5)), 2.03, 1.95, 3.6);
  [-1, 1].forEach(s => { add(g, box(.4, .25, .06, MAT.tail), s*1.6, 1.1, 7.86); const w = wheel(.6, s); w.position.set(s*2, .6, 3.6); g.add(w); });
  add(g, box(.25, .15, 1, MAT.plastic), 0, .7, -.85);
  return g;
}
function makePepernoot(){
  const g = new THREE.Group(), m = cached('pepMat', () => S(0x8a4f22, .8));
  [[0,0,0],[0.55,0.15,0.2],[-0.45,0.2,-0.2]].forEach(p => { const s = add(g, ball(.42, m), ...p); s.scale.y = 0.75; });
  add(g, torus(1.1, .08, cached('pepGlow', () => S(0xf5c542, .25, 1, {emissive:lin(0x664400)})))).rotation.x = Math.PI/2;
  return g;
}
function makeCadeau(){
  const g = new THREE.Group(), gold = cached('gold', () => S(0xf5c542, .25, 1));
  g.add(rbox(1.5, 1.5, 1.5, .06, cached('wrap', () => P(0xc8102e, .35))));
  g.add(box(1.54, 1.54, 0.3, gold)); g.add(box(0.3, 1.54, 1.54, gold));
  [-1, 1].forEach(s => { const b = add(g, torus(.22, .06, gold), s*.2, .9, 0); b.rotation.y = s*.6; });
  return g;
}

// ===================== BAGAGE =====================
// Elk item vult zijn vakjes (X × Y × Z, lange kant langs x) met een echt model. Kies het model met `look` in config.js.
const LOOK = {
  doos(g, X, Y, Z, c){
    add(g, rbox(X*.98, Y*.8, Z*.98, .03, S('#f1ece2', .7)), 0, -Y*.1, 0);
    add(g, rbox(X, Y*.3, Z, .03, S(c, .45)), 0, Y*.35, 0);
  },
  mand(g, X, Y, Z){
    const by = -Y/2 + Y*.28;
    add(g, rbox(X*.9, Y*.56, Z*.8, .06, S(0xffffff, .95, 0, {map:TEX.wicker})), 0, by, 0);
    add(g, torus(X*.3, .03, S(0x7a4c22, .8), Math.PI), 0, by + Y*.2, 0);
    add(g, cyl(.11, .11, Y*.62, P(0xb3202a, .3)), X*.22, -Y/2 + Y*.31 + .04, 0);   // thermoskan
    add(g, cyl(.08, .08, .08, MAT.alu), X*.22, -Y/2 + Y*.62 + .08, 0);
    for(let k=0; k<4; k++) add(g, cyl(.15, .15, .025, S(0xc98d3e, .7)), -X*.18, -Y/2 + Y*.56 + .015 + k*.03, 0); // stroopwafels
  },
  sporttas(g, X, Y, Z, c){
    const r = Math.min(Y, Z)/2 * .95, L = X - r, m = S(c, .85), t = new THREE.Group();
    add(t, cyl(r, r, L, m, 20)).rotation.z = Math.PI/2;
    [-1, 1].forEach(s => { add(t, ball(r, m), s*L/2).scale.x = .5; add(t, torus(.14, .025, MAT.plastic, Math.PI), s*L*.15, r*.95, 0).rotation.y = Math.PI/2; });
    add(t, box(L*.9, .03, .05, MAT.plastic), 0, r, 0);
    t.scale.y = .8; t.position.y = -Y/2 + r*.8; g.add(t);
  },
  bal(g, X, Y, Z){ const r = Math.min(X, Y, Z)/2 * .9; add(g, ball(r, S(0xffffff, .45, 0, {map:TEX.ball})), 0, -Y/2 + r, 0); },
  stick(g, X, Y, Z, c){
    const m = P(c, .35), y = -Y/2 + .06;
    add(g, box(X*.8, .07, .12, m), -X*.08, y, 0);
    add(g, box(.34, .09, .24, m), X*.4 - .12, y, .07).rotation.y = .5;
    add(g, box(X*.22, .08, .13, MAT.plastic), -X*.38, y, 0);
  },
  taart(g, X, Y, Z, c){
    const b = -Y/2, cream = S('#fffaf2', .6);
    add(g, cyl(.44, .44, .03, S(0xffffff, .2)), 0, b + .015, 0);
    add(g, cyl(.38, .38, .3, S(c, .75)), 0, b + .18, 0);
    add(g, cyl(.27, .27, .2, S('#fff6f0', .7)), 0, b + .43, 0);
    add(g, torus(.37, .04, cream), 0, b + .33, 0).rotation.x = Math.PI/2;
    add(g, torus(.26, .035, cream), 0, b + .53, 0).rotation.x = Math.PI/2;
    for(let k=0; k<6; k++){ const a = k*Math.PI/3; add(g, ball(.05, P(0xc0102a, .2)), Math.cos(a)*.18, b + .58, Math.sin(a)*.18); }
  },
  zak(g, X, Y, Z){
    const m = S(0xb88a58, .95), h = Y*.78;
    add(g, cyl(.43, .5, h, m, 4), 0, -Y/2 + h/2, 0).rotation.y = Math.PI/4;
    add(g, box(.6, .1, .12, m), 0, -Y/2 + h + .03, 0);
    add(g, box(.3, .18, .01, S(0xc8102e, .6)), 0, -Y/2 + h*.55, .36);
  },
  handtas(g, X, Y, Z, c){
    const m = S(c, .4), h = Y*.55, p = new THREE.Group();
    add(p, cyl(.42, .56, h, m, 4), 0, -Y/2 + h/2, 0).rotation.y = Math.PI/4;
    p.scale.z = .45; g.add(p);
    add(g, torus(.2, .025, m, Math.PI), 0, -Y/2 + h, 0);
    add(g, box(.1, .06, .03, cached('gold', () => S(0xf5c542, .25, 1))), 0, -Y/2 + h*.8, .2);
  },
  koffer(g, X, Y, Z, c){
    const h = Y - .2, m = P(c, .25), y = -Y/2 + .1 + h/2;
    add(g, rbox(X*.96, h, Z*.9, .14, m), 0, y, 0);
    [-1, 0, 1].forEach(k => [-1, 1].forEach(s => add(g, box(.07, h*.85, .03, m), k*X*.22, y, s*Z*.45)));
    [-1, 1].forEach(sx => [-1, 1].forEach(sz => add(g, cyl(.06, .06, .05, MAT.rubber, 12), sx*X*.4, -Y/2 + .06, sz*Z*.3).rotation.z = Math.PI/2));
    [-1, 1].forEach(s => add(g, cyl(.025, .025, .1, MAT.alu, 8), s*X*.15, -Y/2 + .1 + h + .05, 0));
    add(g, box(X*.34, .04, .07, MAT.plastic), 0, -Y/2 + .1 + h + .1, 0);
  },
  rol(g, X, Y, Z, c){
    const r = Math.min(Y, Z)/2 * .92, y = -Y/2 + r;
    add(g, cyl(r, r, X*.96, S(c, .9)), 0, y, 0).rotation.z = Math.PI/2;
    [-1, 1].forEach(s => add(g, torus(r + .01, .025, MAT.plastic), s*X*.25, y, 0).rotation.y = Math.PI/2);
  },
  koelbox(g, X, Y, Z, c, lid='#f4f4f4', metal=0){
    add(g, rbox(X*.96, Y*.7, Z*.92, .08, S(c, .45 - metal*.15, metal)), 0, -Y/2 + Y*.35, 0);
    add(g, rbox(X, Y*.16, Z*.96, .08, S(lid, .4, metal)), 0, -Y/2 + Y*.78, 0);
    add(g, box(X*.5, .05, .06, MAT.plastic), 0, -Y/2 + Y*.92, 0);
    [-1, 1].forEach(s => add(g, box(.05, .1, .06, MAT.plastic), s*X*.24, -Y/2 + Y*.88, 0));
  },
  gereedschap(g, X, Y, Z, c){ LOOK.koelbox(g, X, Y, Z, c, c, .6); },
  flamingo(g, X, Y, Z){
    const m = P(0xff7aa8, .2), R = Math.min(X, Z)/2 - .26;
    add(g, torus(R, .22, m), 0, -Y/2 + .22, 0).rotation.x = Math.PI/2;
    const curve = new THREE.CatmullRomCurve3([[R,0,0], [R + .05,.25,0], [R - .02,.45,0], [R - .2,.5,0]].map(p => new THREE.Vector3(...p)));
    add(g, new THREE.Mesh(new THREE.TubeGeometry(curve, 16, .07, 8), m), 0, -Y/2 + .3, 0);
    add(g, ball(.11, m), R - .22, -Y/2 + .8, 0);
    add(g, cyl(0, .05, .14, MAT.plastic, 8), R - .36, -Y/2 + .78, 0).rotation.z = Math.PI/2;
  },
  fles(g, X, Y, Z){
    [[-.18, -.12, .5, 0xff8f00], [.15, -.15, .6, 0xffffff], [.02, .18, .42, 0xffd54f]].forEach(([x, z, h, c]) => {
      add(g, cyl(.11, .12, h, P(c, .3), 16), x, -Y/2 + h/2, z);
      add(g, cyl(.05, .06, .08, MAT.plastic, 12), x, -Y/2 + h + .04, z);
    });
  },
  kist(g, X, Y, Z){
    const w = cached('woodMat', () => S(0xffffff, .85, 0, {map:TEX.wood})), h = Y*.75, y0 = -Y/2;
    add(g, box(X*.96, .05, Z*.9, w), 0, y0 + .025, 0);
    [-1, 1].forEach(s => {
      [.2, .6].forEach(f => add(g, box(X*.98, h*.3, .05, w), 0, y0 + h*f, s*Z*.45));
      add(g, box(.05, h, Z*.92, w), s*X*.47, y0 + h/2, 0);
    });
    add(g, new THREE.Mesh(new THREE.PlaneGeometry(X*.5, h*.22), cached('bdx', () => S(0xffffff, .8, 0, {map:textTex('BORDEAUX', 'rgba(0,0,0,0)', '#3a1a0a', 512, 96, 60), transparent:true}))), 0, y0 + h*.6, Z*.45 + .03);
  }
};
function makeBooth(){
  const g = new THREE.Group();
  const b = box(3.2, 3, 2.5, 0xe8e8e8); b.position.y = 1.5; g.add(b);
  const bar = box(4.4, 0.25, 0.25, 0xd32f2f); bar.position.set(0, 1.4, 1.4); g.add(bar);
  const light = new THREE.Mesh(new THREE.SphereGeometry(0.35, 10, 8), new THREE.MeshBasicMaterial({color:0xff2222})); light.position.set(0, 3.4, 1.3); g.add(light);
  return g;
}
function makeHouseKids(){
  const g = new THREE.Group();
  const h = box(10, 5, 7, 0xfde0c5); h.position.y = 2.5; g.add(h);
  const roof = new THREE.Mesh(new THREE.ConeGeometry(8, 3.5, 4), M(0x2c5f8a)); roof.rotation.y = Math.PI/4; roof.scale.z = 0.7; roof.position.y = 6.7; g.add(roof);
  const s = new THREE.Mesh(new THREE.PlaneGeometry(9, 2.2), new THREE.MeshBasicMaterial({map:textTex([CONFIG.kids.slice(0,2).join(' • '), CONFIG.kids.slice(2).join(' • ')], '#fff7e6', '#c8102e', 512, 128, 40), side:THREE.DoubleSide}));
  s.position.set(0, 3, 3.6); s.rotation.y = -0.6; g.add(s);
  return g;
}
function makeCamping(){
  const g = new THREE.Group();
  const tent = new THREE.Mesh(new THREE.ConeGeometry(3, 3, 4), M(0x4c8a3c)); tent.rotation.y = Math.PI/4; tent.position.y = 1.5; g.add(tent);
  const pole = box(0.15, 6, 0.15, 0xdddddd); pole.position.set(4, 3, 0); g.add(pole);
  ['#0055a4', '#ffffff', '#ef4135'].forEach((c,k) => { const f = box(0.7, 1.4, 0.05, parseInt(c.slice(1),16)); f.position.set(4.45 + k*0.7, 5.2, 0); g.add(f); });
  const s = new THREE.Mesh(new THREE.PlaneGeometry(8, 1.8), new THREE.MeshBasicMaterial({map:textTex('Camping Provence', '#fff7e6', '#8e6bbf', 512, 110, 46), side:THREE.DoubleSide}));
  s.position.set(-1, 4.5, 2); s.rotation.y = -0.6; g.add(s);
  return g;
}

// ===================== STATUS =====================
let state = 'menu', paused = false;
let tripIdx = 0, trip = null;
let totalScore = 0;
let T = null; // per-rit data

function newTripData(){
  return {packed:[], forgotten:[], lost:[], coffeeFront:false, coffeeCharges:0, squished:false, timeBonus:0,
          pep:0, crashes:0, geduld:100, geduldPenalty:0, cadeaus:0};
}

// ===================== INPAKKEN =====================
let hm, queue, cur, handled, totalItems, timeLeft, firedEvents, taartItem;
let ghost = null, ghostCell = {i:1, j:1}, ghostValid = false, ghostY = 0;
const raycaster = new THREE.Raycaster(), pickPlane = new THREE.Plane(new THREE.Vector3(0,1,0), -(CARGO.y + 1.5)), ndc = new THREE.Vector2();
let pointerDownOnCanvas = false;

function clearCargo(){ const cg = car.userData.cargo; while(cg.children.length) cg.remove(cg.children[0]); }

function startPack(){
  state = 'pack'; paused = false;
  T = newTripData();
  home.visible = true; roadGroup.visible = false; clearDecor();
  car.position.set(0, 0, 0); car.rotation.set(0, 0, 0);
  clearCargo();
  hm = Array.from({length:GW}, () => Array(GD).fill(0));
  queue = trip.items.map(d => ({...d}));
  totalItems = queue.length + trip.events.reduce((a,e) => a + e.add.length, 0);
  handled = 0; firedEvents = new Set(); taartItem = null;
  timeLeft = trip.time;
  $('packTitle').textContent = trip.short + ' ' + trip.icon;
  $('packHud').classList.remove('hidden'); $('raceHud').classList.add('hidden');
  hideOverlay();
  nextItem();
}

function setCur(def){
  cur = def ? {...def, w:def.s[0], d:def.s[1], h:def.s[2]} : null;
  if(ghost){ car.userData.cargo.remove(ghost); ghost = null; }
  if(!cur) return;
  const gm = new THREE.MeshBasicMaterial({color:0x33dd66, transparent:true, opacity:0.45, depthWrite:false});
  ghost = new THREE.Mesh(new THREE.BoxGeometry(1,1,1), gm);
  const edges = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(1,1,1)), new THREE.LineBasicMaterial({color:0xffffff}));
  ghost.add(edges);
  car.userData.cargo.add(ghost);
  updateGhost();
  renderPackUI();
}

function updateGhost(){
  if(!cur || !ghost) return;
  const i = clamp(ghostCell.i, 0, GW - cur.w), j = clamp(ghostCell.j, 0, GD - cur.d);
  ghostCell.i = i; ghostCell.j = j;
  let y = 0;
  for(let a=i; a<i+cur.w; a++) for(let b=j; b<j+cur.d; b++) y = Math.max(y, hm[a][b]);
  ghostY = y; ghostValid = y + cur.h <= GH;
  ghost.scale.set(cur.w - 0.04, cur.h - 0.04, cur.d - 0.04);
  ghost.position.set(-2 + i + cur.w/2, 0.5 + y + cur.h/2, -1.5 + j + cur.d/2);
  const top = y + cur.h === GH;
  ghost.material.color.set(!ghostValid ? 0xff3333 : top ? 0xffa500 : 0x33dd66);
  const squash = cur && taartItem && !T.squished && overlaps({i, j, w:cur.w, d:cur.d}, taartItem);
  let tip;
  if(!ghostValid) tip = '❌ Past hier niet: te hoog gestapeld. Probeer een andere plek of draai het.';
  else if(squash) tip = '🎂 Pas op! Dan komt het bovenop de taart…';
  else if(top) tip = '⚠️ Bovenste laag zit los op het dakrek: kan er onderweg af vliegen!';
  else tip = cur.coffee ? '☕ Tip: zet de koffie <b>voorin bij oma</b>, dan heb je onderweg koffieboosts!' : 'Tik in de kofferbak om neer te zetten. ' + (cur.w !== cur.d ? 'Draai voor een andere richting.' : '');
  $('packTip').innerHTML = tip;
}

function overlaps(a, b){ return a.i < b.i + b.w && a.i + a.w > b.i && a.j < b.j + b.d && a.j + a.d > b.j; }

function renderPackUI(){
  if(!cur) return;
  $('curEmo').textContent = cur.e;
  $('curName').textContent = cur.n;
  $('curSize').textContent = `${cur.w}×${cur.d}×${cur.h} ${cur.fragile ? '· breekbaar!' : ''}`;
  $('nextList').textContent = queue.length ? 'Straks: ' + queue.slice(0,4).map(q => q.e).join(' ') : 'Laatste item!';
  $('packCount').textContent = `${Math.min(handled+1, totalItems)}/${totalItems}`;
  $('btnFront').classList.toggle('hidden', !cur.coffee);
  $('btnRotate').classList.toggle('hidden', !!cur.coffee || cur.w === cur.d);
}

function itemMesh(def, w, d, h){
  const g = new THREE.Group(), inner = new THREE.Group(), turn = d > w;
  (LOOK[def.look] || LOOK.doos)(inner, (turn ? d : w) - .06, h - .06, (turn ? w : d) - .06, def.c);
  if(turn) inner.rotation.y = Math.PI/2;
  g.add(inner);
  return shadows(g);
}

function placeCurrent(){
  if(state !== 'pack' || paused || !cur) return;
  updateGhost();
  if(!ghostValid){ sfx.bad(); toast('Dat past daar niet! 🙅‍♀️', 1200); return; }
  const it = {def:cur, i:ghostCell.i, j:ghostCell.j, y:ghostY, w:cur.w, d:cur.d, h:cur.h};
  if(taartItem && !T.squished && overlaps(it, taartItem) && it.y >= taartItem.y + taartItem.h){
    T.squished = true; taartItem.mesh.scale.y = 0.3; taartItem.mesh.position.y -= 0.35;
    sfx.crash(); toast('SPLAT! 🎂 De taart is geplet…', 2000);
  }
  const mesh = itemMesh(cur, it.w, it.d, it.h);
  mesh.position.set(-2 + it.i + it.w/2, 0.5 + it.y + it.h/2, -1.5 + it.j + it.d/2);
  mesh.userData.dropFrom = 2.5; mesh.userData.baseY = mesh.position.y; mesh.position.y += 2.5;
  car.userData.cargo.add(mesh); it.mesh = mesh;
  for(let a=it.i; a<it.i+it.w; a++) for(let b=it.j; b<it.j+it.d; b++) hm[a][b] = it.y + it.h;
  if(cur.fragile) taartItem = it;
  T.packed.push(it);
  sfx.pop();
  advance();
}

function coffeeFront(){
  if(state !== 'pack' || paused || !cur || !cur.coffee) return;
  T.coffeeFront = true; T.coffeeCharges = 3;
  sfx.coin(); toast('☕ Koffie & stroopwafels liggen voorin. Oma is klaar voor vertrek!', 1800);
  advance();
}

function skipCurrent(){
  if(state !== 'pack' || paused || !cur) return;
  T.forgotten.push(cur); sfx.bad();
  toast(`${cur.e} blijft thuis…`, 1200);
  advance();
}

function rotateCurrent(){
  if(state !== 'pack' || paused || !cur) return;
  [cur.w, cur.d] = [cur.d, cur.w];
  if(cur.d > GD){ [cur.w, cur.d] = [cur.d, cur.w]; sfx.bad(); toast('Zo past het niet in de diepte!', 1200); return; }
  beep(600, .05, 'triangle', .06);
  updateGhost(); renderPackUI();
}

function advance(){
  handled++;
  const ev = trip.events.find((e,k) => !firedEvents.has(k) && handled >= e.at);
  if(ev){
    firedEvents.add(trip.events.indexOf(ev));
    queue.unshift(...ev.add.map(d => ({...d})));
    setCur(null);
    paused = true; sfx.ring();
    showOverlay(`<div class="big"><span class="ring">${ev.who}</span></div><p>${ev.text}</p><button id="okEv">Oké… 🙄</button>`);
    $('okEv').onclick = () => { hideOverlay(); paused = false; nextItem(); };
    return;
  }
  nextItem();
}

function nextItem(){
  if(!queue.length){ setCur(null); finishPack(false); return; }
  setCur(queue.shift());
}

function finishPack(timeUp){
  if(state !== 'pack') return;
  state = 'packdone';
  if(timeUp){
    if(cur) T.forgotten.push(cur);
    T.forgotten.push(...queue); queue = [];
    setCur(null);
    sfx.bad(); toast('⏰ Tijd is op! Rijden maar, de rest blijft thuis.', 2200);
  } else {
    T.timeBonus = Math.round(timeLeft) * 5;
    sfx.win(); toast('Alles ingepakt! 🎉 Instappen!', 1800);
  }
  setTimeout(() => {
    $('packHud').classList.add('hidden');
    startRace();
  }, 1900);
}

// pointer
function pointerToCell(ev){
  const r = renderer.domElement.getBoundingClientRect();
  ndc.x = ((ev.clientX - r.left) / r.width) * 2 - 1;
  ndc.y = -((ev.clientY - r.top) / r.height) * 2 + 1;
  raycaster.setFromCamera(ndc, camera);
  const p = new THREE.Vector3();
  if(!raycaster.ray.intersectPlane(pickPlane, p)) return false;
  const pz = p.z - CARGO.z;
  if(Math.abs(p.x) > 4.2 || pz < -3.5 || pz > 4) return false;
  if(!cur) return false;
  ghostCell.i = Math.round(p.x + 2 - cur.w/2);
  ghostCell.j = Math.round(pz + 1.5 - cur.d/2);
  updateGhost();
  return true;
}
const cv = renderer.domElement;
cv.addEventListener('pointerdown', e => {
  if(state === 'pack' && !paused){ pointerDownOnCanvas = pointerToCell(e); }
  if(state === 'race' && e.pointerType !== 'mouse'){ touchSteer = e.clientX < innerWidth/2 ? -1 : 1; }
});
cv.addEventListener('pointermove', e => {
  if(state === 'pack' && !paused){ if(e.pointerType === 'mouse' || pointerDownOnCanvas) pointerToCell(e); }
  if(state === 'race' && touchSteer && e.pointerType !== 'mouse'){ touchSteer = e.clientX < innerWidth/2 ? -1 : 1; }
});
cv.addEventListener('pointerup', e => {
  if(state === 'pack' && !paused){
    const ok = pointerToCell(e);
    if(ok && (pointerDownOnCanvas || e.pointerType === 'mouse')) placeCurrent();
    pointerDownOnCanvas = false;
  }
  touchSteer = 0;
});
cv.addEventListener('pointercancel', () => { touchSteer = 0; pointerDownOnCanvas = false; });

$('btnRotate').onclick = rotateCurrent;
$('btnSkip').onclick = skipCurrent;
$('btnFront').onclick = coffeeFront;

// ===================== RACEN =====================
let speed = 0, dist = 0, carX = 0, carVX = 0, boostT = 0, invulnT = 0, shakeT = 0, nextSpawn = 0, nextScenery = 0, nextNav = 0, meterToastT = 0, arriveT = 0;
let obstacles = [], decor = [], flying = [];
let milestonesDone, finishSpawned, region;
let keyL = false, keyR = false, btnL = false, btnR = false, touchSteer = 0;
const LANES = [-5, 0, 5];

function clearDecor(){
  [...obstacles, ...decor].forEach(o => scene.remove(o.mesh));
  flying.forEach(f => scene.remove(f.mesh));
  obstacles = []; decor = []; flying = [];
}

function startRace(){
  state = 'race'; paused = false;
  home.visible = false; roadGroup.visible = true; clearDecor();
  speed = 0; dist = 0; carX = 0; carVX = 0; boostT = 0; invulnT = 0; shakeT = 0; arriveT = 0;
  nextSpawn = 60; nextScenery = 0; nextNav = rand(8, 14); meterToastT = 0;
  milestonesDone = new Set(); finishSpawned = false; region = 'nl';
  groundTarget = GROUND.nl.clone(); groundMat.color.copy(GROUND.nl);
  if(composer) scene.fog.color.copy(FOG_NL);
  car.userData.cargo.children.forEach(m => { if(m.userData.baseY !== undefined) m.position.y = m.userData.baseY; });
  // vooruit wat decor plaatsen
  for(let z=20; z>-240; z-=14) spawnScenery(z);
  $('raceHud').classList.remove('hidden');
  $('meterLabel').textContent = trip.meter;
  $('progDest').textContent = tripIdx === 0 ? '🏡' : '🇫🇷';
  $('coffeeBtn').classList.toggle('hidden', !T.coffeeFront);
  updateCoffeeBtn();
  setTimeout(() => toast(T.coffeeFront ? '🚗 Rijden maar! Tik op ☕ voor een koffieboost.' : '🚗 Rijden maar! Ontwijk het verkeer, pak de pepernoten 🍪', 2600), 200);
}

function updateCoffeeBtn(){ $('coffeeBtn').textContent = `☕ ×${T.coffeeCharges}`; $('coffeeBtn').style.opacity = T.coffeeCharges ? 1 : .4; }
function useCoffee(){
  if(state !== 'race' || !T.coffeeCharges) return;
  T.coffeeCharges--; boostT = 3; T.geduld = Math.min(100, T.geduld + 30);
  sfx.boost(); updateCoffeeBtn();
  toast(pick([`☕ ${CONFIG.oma} schenkt koffie in. ${CONFIG.opa}: "Mmm, stroopwafel!"`, '☕ Koffieboost! Vol gas!', '🧇 Stroopwafel-power!']), 1800);
}
$('coffeeBtn').onclick = useCoffee;

function addObj(list, mesh, x, z, w, d, type, own){
  mesh.position.set(x, 0, z); scene.add(mesh);
  shadows(mesh);
  const o = {mesh, x, w, d, type, own, hit:false}; list.push(o); return o;
}

function spawnTraffic(){
  const order = [0,1,2].sort(() => Math.random() - .5);
  const two = Math.random() < 0.3 + tripIdx*0.15;
  const z = -230;
  for(let k=0; k < (two ? 2 : 1); k++){
    const L = LANES[order[k]];
    if(Math.random() < 0.3) addObj(obstacles, makeCaravanCombo(), L, z + rand(-4,4), 4, 16, 'caravan', 7);
    else addObj(obstacles, makeOtherCar(pick([0x1e88e5, 0xfdd835, 0x8e24aa, 0x43a047, 0xffffff, 0x212121, 0xff7043])), L, z + rand(-4,4), 3.6, 7, 'car', 11);
  }
  const free = LANES[order[2]];
  if(Math.random() < 0.65){
    const cad = Math.random() < 0.13;
    const m = cad ? makeCadeau() : makePepernoot();
    const o = addObj(obstacles, m, free, z + rand(-20, 10), 2, 2, cad ? 'cadeau' : 'pep', 0);
    o.mesh.position.y = 1.3;
  }
}

function spawnScenery(z){
  [-1, 1].forEach(side => {
    const r = Math.random();
    let m, x = side * rand(11, 30);
    if(region === 'fr'){
      if(r < 0.45) m = makeCypress();
      else if(r < 0.75){ m = makeLavender(); x = side * rand(13, 26); }
      else m = makeTree();
    } else {
      if(r < 0.12 && region === 'nl'){ m = makeWindmill(); x = side * rand(22, 40); }
      else if(r < 0.85) m = makeTree();
    }
    if(m){ m.rotation.y = rand(0, 6); if(m.userData.spin) m.rotation.y = side > 0 ? -0.4 : 0.4; addObj(decor, m, x, z + rand(-5,5), 0, 0, 'decor', 0); }
  });
}

function handleMilestones(){
  const ms = trip.milestones || [];
  ms.forEach((m, k) => {
    const key = 's' + k, keyAct = 'a' + k;
    if(!milestonesDone.has(key) && dist >= m.d - 220){
      milestonesDone.add(key);
      if(m.sign) addObj(decor, makeGantry(m.sign), 0, -220, 0, 0, 'decor', 0);
      if(m.peage){
        const open = Math.floor(Math.random()*3);
        const canopy = box(18, 0.6, 5, 0x1f4fa8); canopy.position.y = 5.5;
        const cg = new THREE.Group(); cg.add(canopy);
        const lbl = new THREE.Mesh(new THREE.PlaneGeometry(8, 1.6), new THREE.MeshBasicMaterial({map:textTex('PÉAGE', '#1f4fa8', '#ffffff', 400, 90, 56)}));
        lbl.position.set(0, 6.6, 2.6); cg.add(lbl);
        const okLight = new THREE.Mesh(new THREE.SphereGeometry(0.5, 10, 8), new THREE.MeshBasicMaterial({color:0x22ff44}));
        okLight.position.set(LANES[open], 4.6, 2.6); cg.add(okLight);
        addObj(decor, cg, 0, -220, 0, 0, 'decor', 0);
        LANES.forEach((x, l) => { if(l !== open) addObj(obstacles, makeBooth(), x, -220, 4.2, 2.6, 'booth', 0); });
        // geen verkeer vlak voor de péage
        nextSpawn = Math.max(nextSpawn, dist + 80);
      }
    }
    if(!milestonesDone.has(keyAct) && dist >= m.d){
      milestonesDone.add(keyAct);
      if(m.toast) toast(m.toast, 2400);
      if(m.region){ region = m.region; groundTarget = GROUND[m.region].clone(); }
    }
    if(m.peage && !milestonesDone.has('t' + k) && dist >= m.d - 160){ milestonesDone.add('t' + k); toast(m.toast, 2400); }
  });
  if(!finishSpawned && dist >= trip.length - 220){
    finishSpawned = true;
    addObj(decor, makeGantry(tripIdx === 0 ? '🏁  Bijna bij de kleinkinderen!' : '🏁  Bienvenue en Provence'), 0, -220, 0, 0, 'decor', 0);
    const dest = tripIdx === 0 ? makeHouseKids() : makeCamping();
    addObj(decor, dest, 15, -228, 0, 0, 'decor', 0);
  }
}

function crash(o){
  o.hit = true; invulnT = 1.3; shakeT = 0.4; speed *= 0.45; T.crashes++;
  sfx.crash();
  const top = T.packed.filter(it => it.y + it.h === GH && it.mesh.parent);
  const any = T.packed.filter(it => it.mesh.parent && it.y + it.h >= 2);
  let victim = null;
  if(top.length && Math.random() < 0.8) victim = pick(top);
  else if(any.length && Math.random() < 0.15) victim = pick(any);
  if(victim){
    const wp = new THREE.Vector3(); victim.mesh.getWorldPosition(wp);
    car.userData.cargo.remove(victim.mesh);
    victim.mesh.position.copy(wp); scene.add(victim.mesh);
    flying.push({mesh:victim.mesh, vx:rand(-8, 8), vy:rand(8, 12), vz:rand(4, 10), life:2.5, rs:rand(-8,8)});
    T.packed = T.packed.filter(p => p !== victim);
    T.lost.push(victim.def);
    toast(`💥 Boem! Daar vliegt ${victim.def.e} ${victim.def.n} van de auto!`, 2400);
  } else {
    toast(pick(['💥 Boem! Gelukkig goed ingepakt: niks verloren.', `💥 Oei! ${CONFIG.opa}: "Ik zei toch links!"`, '💥 Auw! Even opletten, oma!']), 1800);
  }
}

function updateRace(dt){
  if(state === 'arrive'){
    speed = Math.max(0, speed - 30*dt);
    arriveT += dt;
    if(arriveT > 2.2 && state === 'arrive'){ state = 'results'; showResults(); }
  } else {
    const prog = dist / trip.length;
    const target = (boostT > 0 ? 54 : 30 + tripIdx*4 + prog*9);
    speed += (target - speed) * Math.min(1, dt * (boostT > 0 ? 2.5 : 0.8));
    if(speed < 16) speed += 10*dt;
    boostT -= dt; invulnT -= dt;
    // geduld
    T.geduld = Math.max(0, T.geduld - (3.2 + tripIdx*0.6) * dt);
    if(T.geduld <= 0){ T.geduldPenalty += 3*dt; meterToastT -= dt; if(meterToastT <= 0){ meterToastT = 5; toast(pick(trip.meterEmpty), 2000); } }
    nextNav -= dt; if(nextNav <= 0){ nextNav = rand(12, 20); toast(pick(trip.nav), 1800); }
    // sturen
    const steer = (keyL || btnL ? -1 : 0) + (keyR || btnR ? 1 : 0) + touchSteer;
    const s = clamp(steer, -1, 1);
    carVX += (s * 16 - carVX) * Math.min(1, dt * 9);
    carX = clamp(carX + carVX * dt, -5.6, 5.6);
    if(Math.abs(carX) === 5.6) carVX = 0;
    // spawnen
    if(dist >= nextSpawn && dist < trip.length - 260){ spawnTraffic(); nextSpawn = dist + rand(40, 62) - tripIdx*6; }
    handleMilestones();
    if(dist >= trip.length){ state = 'arrive'; sfx.win(); toast(trip.arrive, 3000); }
  }
  dist += speed * dt;
  if(dist >= nextScenery){ spawnScenery(-240); nextScenery = dist + 14; }

  // bewegen
  const move = (list) => {
    for(let k=list.length-1; k>=0; k--){
      const o = list[k];
      o.mesh.position.z += (speed - o.own) * dt;
      if(o.mesh.userData.spin) o.mesh.userData.spin.rotation.z += dt * 0.8;
      if(o.type === 'pep' || o.type === 'cadeau'){ o.mesh.rotation.y += dt * 3; o.mesh.position.y = 1.3 + Math.sin(performance.now()/250 + k) * 0.25; }
      if(o.mesh.position.z > 45){ scene.remove(o.mesh); list.splice(k, 1); }
    }
  };
  move(obstacles); move(decor);
  road.material.map.offset.y += speed * dt * 90 / 700;
  dashes.forEach(d => { d.position.z += speed * dt; if(d.position.z > 50) d.position.z -= 440; });

  // botsingen (auto: x ±2.2, z -8.3..2.1)
  if(state === 'race'){
    for(const o of obstacles){
      if(o.hit) continue;
      const oz = o.mesh.position.z;
      const zOver = (oz - o.d/2) < 2.1 && (oz + o.d/2) > -8.3;
      const xOver = Math.abs(o.x - carX) < (o.w/2 + 2.1);
      if(zOver && xOver){
        if(o.type === 'pep'){ o.hit = true; scene.remove(o.mesh); T.pep++; T.geduld = Math.min(100, T.geduld + 14); sfx.coin(); }
        else if(o.type === 'cadeau'){ o.hit = true; scene.remove(o.mesh); T.cadeaus++; boostT = 2.5; sfx.boost(); toast('🎁 Cadeautje van Sint: Pieten-turbo!', 1600); }
        else if(invulnT <= 0) crash(o);
      }
    }
    obstacles = obstacles.filter(o => !(o.hit && (o.type === 'pep' || o.type === 'cadeau')));
  }

  // vliegende spullen
  for(let k=flying.length-1; k>=0; k--){
    const f = flying[k]; f.life -= dt;
    f.vy -= 20*dt; f.mesh.position.x += f.vx*dt; f.mesh.position.y = Math.max(0.5, f.mesh.position.y + f.vy*dt); f.mesh.position.z += (f.vz + speed)*dt;
    f.mesh.rotation.x += f.rs*dt; f.mesh.rotation.z += f.rs*dt*0.7;
    if(f.life <= 0 || f.mesh.position.z > 45){ scene.remove(f.mesh); flying.splice(k, 1); }
  }

  // auto
  car.position.x = carX;
  car.rotation.y = -carVX * 0.012;
  car.rotation.z = carVX * 0.004;
  car.visible = !(invulnT > 0 && Math.floor(invulnT*12) % 2 === 0);
  car.userData.wheels.forEach(w => w.rotation.x -= speed * dt / 0.62);
  car.position.y = boostT > 0 ? Math.sin(performance.now()/40)*0.04 : 0;

  // omgeving kleur
  groundMat.color.lerp(groundTarget, Math.min(1, dt*0.8));
  if(region === 'fr' && composer) scene.fog.color.lerp(FOG_FR, Math.min(1, dt*0.5));
  // filmische FOV-kick bij koffie/turbo
  const fov = baseFov + (boostT > 0 ? 9 : 0);
  if(Math.abs(camera.fov - fov) > 0.05){ camera.fov += (fov - camera.fov) * Math.min(1, dt*4); camera.updateProjectionMatrix(); }

  // camera
  const portrait = camera.aspect < 0.9;
  let cx = carX * (portrait ? 0.75 : 0.5), cy = portrait ? 14 : 11, cz = portrait ? 20 : 16;
  if(shakeT > 0){ shakeT -= dt; cx += rand(-.4,.4); cy += rand(-.3,.3); }
  camera.position.set(cx, cy, cz);
  camera.lookAt(carX * (portrait ? 0.8 : 0.6), 2.5, portrait ? -14 : -12);

  // HUD
  const p = clamp(dist / trip.length, 0, 1);
  $('progFill').style.width = (p*100) + '%';
  $('progCar').style.left = (p*100) + '%';
  $('raceKm').textContent = `nog ${Math.max(0, Math.round((1-p) * trip.kmTotal))} km`;
  $('raceScore').textContent = `🍪 ${T.pep}`;
  $('meterFill').style.width = T.geduld + '%';
  $('meterFill').style.background = T.geduld > 50 ? '#3cb371' : T.geduld > 20 ? '#f5a623' : '#e53935';
}

addEventListener('keydown', e => {
  if(e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') keyL = true;
  if(e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') keyR = true;
  if(e.key === ' '){ if(state === 'race') useCoffee(); e.preventDefault(); }
  if(state === 'pack' && !paused){
    if(e.key === 'r' || e.key === 'R') rotateCurrent();
  }
});
addEventListener('keyup', e => {
  if(e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') keyL = false;
  if(e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') keyR = false;
});
function holdBtn(el, set){
  el.addEventListener('pointerdown', e => { e.preventDefault(); set(true); });
  ['pointerup','pointerleave','pointercancel'].forEach(t => el.addEventListener(t, () => set(false)));
}
holdBtn($('ctrlL'), v => btnL = v);
holdBtn($('ctrlR'), v => btnR = v);

// ===================== SCHERMEN =====================
function showOverlay(html){ $('card').innerHTML = html; $('overlay').classList.remove('hidden'); $('card').scrollTop = 0; }
function hideOverlay(){ $('overlay').classList.add('hidden'); }

function showMenu(){
  state = 'menu';
  $('packHud').classList.add('hidden'); $('raceHud').classList.add('hidden');
  home.visible = true; roadGroup.visible = false; clearDecor(); clearCargo();
  car.position.set(0,0,0); car.rotation.set(0,0,0); car.visible = true;
  groundMat.color.copy(GROUND.nl);
  showOverlay(`
    <div class="big">🎁🚗🧳</div>
    <h1>Oma ${CONFIG.oma}'s<br>Grote Inpak-Race</h1>
    <p class="small">Aangeboden door Sinterklaas en zijn Pieten</p>
    <p>Altijd onderweg: naar de kleinkinderen óf naar Frankrijk. Pak de auto zo snel en slim mogelijk in en race naar je bestemming!</p>
    <button id="startBtn">Start het spel</button>
    ${scoresHTML()}
  `);
  $('startBtn').onclick = () => { totalScore = 0; tripIdx = 0; showTripIntro(); };
}

function showTripIntro(){
  trip = TRIPS[tripIdx];
  state = 'intro';
  showOverlay(`
    <div class="big">${trip.icon}</div>
    <h2>${trip.title}</h2>
    <p>${trip.intro}</p>
    <div class="oops">
      <div>🧳 <b>Inpakken:</b> tik in de kofferbak om iets neer te zetten. Draai lange spullen. Je hebt ${trip.time} seconden!</div>
      <div>⚠️ Spullen in de bovenste laag steken uit en kunnen eraf vliegen als je botst.</div>
      <div>🚗 <b>Rijden:</b> ◀ ▶ (of de pijltjestoetsen). Pak 🍪 pepernoten en 🎁 cadeautjes.</div>
    </div>
    <button id="goBtn">Inpakken maar!</button>
  `);
  $('goBtn').onclick = () => { beep(660,.1,'triangle',.08); startPack(); };
}

function showResults(){
  $('raceHud').classList.add('hidden');
  const packedCount = T.packed.length + T.lost.length + (T.coffeeFront ? 1 : 0);
  const rows = [];
  let s = 0;
  const add = (label, pts) => { rows.push(`<li><span>${label}</span><span>${pts >= 0 ? '+' : ''}${pts}</span></li>`); s += pts; };
  add(`🧳 Ingepakt: ${packedCount} spullen`, packedCount * 100);
  if(T.timeBonus) add('⏱️ Tijdbonus', T.timeBonus);
  add(T.coffeeFront ? '☕ Koffie voorin bij oma' : '☕ Koffie niet voorin…', T.coffeeFront ? 100 : 0);
  add(`🍪 Pepernoten: ${T.pep}`, T.pep * 10);
  if(T.cadeaus) add(`🎁 Cadeautjes: ${T.cadeaus}`, T.cadeaus * 25);
  if(T.crashes) add(`💥 Botsingen: ${T.crashes}`, -T.crashes * 25);
  add(`😊 Geduld bij aankomst`, Math.round(T.geduld) - Math.round(T.geduldPenalty));
  if(T.squished) add('🎂 Geplette taart', -100);
  if(T.forgotten.length) add(`🙈 Vergeten: ${T.forgotten.length}`, -T.forgotten.length * 50);
  if(T.lost.length) add(`🛣️ Onderweg verloren: ${T.lost.length}`, -T.lost.length * 75);
  totalScore += s;
  const oops = [
    ...T.forgotten.map(d => `<div>${d.e} <b>${d.n}</b>: ${d.v}</div>`),
    ...T.lost.map(d => `<div>${d.e} <b>${d.n}</b> ligt nu ergens langs de snelweg. ${d.v}</div>`),
    ...(T.squished ? ['<div>🎂 <b>Taart</b>: geplet. De kleinkinderen eten hem toch op, met een lepel.</div>'] : [])
  ];
  const last = tripIdx === TRIPS.length - 1;
  showOverlay(`
    <div class="big">${tripIdx === 0 ? '🏡' : '🌻'}</div>
    <h2>${trip.short}: aangekomen!</h2>
    <p>${trip.arrive}</p>
    <ul class="res">${rows.join('')}</ul>
    ${oops.length ? `<div class="oops"><b>Wat er misging:</b>${oops.join('')}</div>` : '<p>🌟 Perfect: niks vergeten en niks verloren!</p>'}
    <div class="score">${s} punten</div>
    <button id="nextBtn">${last ? 'Naar de uitslag 🎁' : 'Volgende rit ➜'}</button>
  `);
  $('nextBtn').onclick = () => { if(last) showFinal(); else { tripIdx++; showTripIntro(); } };
}

function titleFor(sc){
  if(sc >= 3000) return '🏆 Inpak-Kampioen van Nederland';
  if(sc >= 2000) return '⭐ Super-Oma';
  return '😄 Gezellige Chaos-Oma';
}

function showFinal(){
  state = 'final';
  const k = CONFIG.kids;
  showOverlay(`
    <div class="big">🎉</div>
    <h1>Eindscore</h1>
    <div class="score">${totalScore}</div>
    <p><b>${titleFor(totalScore)}</b></p>
    <div class="poem">
      Lieve ${CONFIG.oma}, Sint heeft het goed gezien,<br>
      jij bent de drukste oma van Nederland misschien.<br>
      Met ${CONFIG.opa} naar Frankrijk, de kofferbak vol,<br>
      terug om op te passen: je agenda is bomvol!<br><br>
      Voor ${k[0]} het tennis, voor ${k[1]} een voetballes,<br>
      voor ${k[2]} de hockeystick, en ${k[3]}, die doet echt alles.<br>
      Je pakt de auto in, sneller dan een Piet,<br>
      maar de koffie met stroopwafels, die vergeet je niet!<br><br>
      Of het nu de Provence is, de Dordogne of de Loire,<br>
      of de bank bij de kleinkinderen: jij staat altijd klaar.<br>
      Daarom zegt de Sint: jij verdient een prijs!<br>
      Lees hieronder maar, dan word je vanzelf wel wijs.<br><br>
      <span class="small">Sint &amp; Piet</span>
    </div>
    <div class="hint">🎁 ${CONFIG.cadeauHint}</div>
    <p class="small" style="margin-top:14px">Zet je score in de familie-ranglijst:</p>
    <input id="nameIn" value="${CONFIG.oma}" maxlength="16"><br>
    <button id="saveBtn" class="gold">Opslaan</button>
    <div id="scoreList">${scoresHTML()}</div>
    <button id="againBtn">Nog een keer spelen</button>
  `);
  let saved = false;
  $('saveBtn').onclick = () => {
    if(saved) return; saved = true;
    saveScore(($('nameIn').value || 'Anoniem').trim(), totalScore);
    $('scoreList').innerHTML = scoresHTML(); $('saveBtn').textContent = 'Opgeslagen ✓';
  };
  $('againBtn').onclick = () => showMenu();
  sfx.win();
}

function getScores(){ try{ return JSON.parse(localStorage.getItem('omaInpakRace') || '[]'); }catch(e){ return []; } }
function saveScore(name, score){
  try{ const l = getScores(); l.push({name, score}); l.sort((a,b) => b.score - a.score); localStorage.setItem('omaInpakRace', JSON.stringify(l.slice(0, 8))); }catch(e){}
}
function scoresHTML(){
  const l = getScores(); if(!l.length) return '';
  const medals = ['🥇','🥈','🥉'];
  return `<p class="small" style="margin-top:14px"><b>Familie-ranglijst</b></p><table>${l.map((r,k) => `<tr><td>${medals[k] || (k+1)+'.'}</td><td style="text-align:left">${r.name.replace(/</g,'&lt;')}</td><td><b>${r.score}</b></td></tr>`).join('')}</table>`;
}

// ===================== LOOP =====================
let last = performance.now(), menuT = 0;
function loop(now){
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  if(state === 'menu' || state === 'intro'){
    menuT += dt * 0.3;
    const r = camera.aspect < 0.9 ? 22 : 17;
    camera.position.set(Math.sin(menuT) * r, 8, Math.cos(menuT) * r - 3);
    camera.lookAt(0, 2.5, -3);
  } else if(state === 'pack' || state === 'packdone'){
    const portrait = camera.aspect < 0.9;
    const d = portrait ? 15.5 : 10.5;
    camera.position.set(0, d*0.85 + CARGO.y, d*0.75 + CARGO.z);
    camera.lookAt(0, (portrait ? -1.6 : -0.3) + CARGO.y, (portrait ? 2.4 : 1.2) + CARGO.z);
    if(state === 'pack' && !paused){
      timeLeft -= dt;
      const tl = Math.max(0, Math.ceil(timeLeft));
      $('packTimer').textContent = '⏱ ' + tl;
      $('packTimer').classList.toggle('warn', timeLeft < 10);
      if(timeLeft <= 0) finishPack(true);
    }
    car.userData.cargo.children.forEach(m => {
      if(m.userData.dropFrom > 0){ m.userData.dropFrom = Math.max(0, m.userData.dropFrom - dt*14); m.position.y = m.userData.baseY + m.userData.dropFrom; }
    });
    if(ghost) ghost.material.opacity = 0.35 + Math.sin(now/180) * 0.12;
  } else if(state === 'race' || state === 'arrive'){
    updateRace(dt);
  }
  if(composer){ gradePass.uniforms.time.value = now * 0.001 % 100; composer.render(); } else renderer.render(scene, camera);
  requestAnimationFrame(loop);
}
showMenu();
requestAnimationFrame(loop);
