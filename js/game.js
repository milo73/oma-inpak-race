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
const renderer = new THREE.WebGLRenderer({antialias:true});
renderer.setPixelRatio(Math.min(window.devicePixelRatio||1, 2));
$('game').appendChild(renderer.domElement);
const scene = new THREE.Scene();
const SKY_NL = new THREE.Color(0x9fd8ff), SKY_FR = new THREE.Color(0xbfe3ff);
scene.background = SKY_NL.clone();
scene.fog = new THREE.Fog(0x9fd8ff, 90, 250);
const camera = new THREE.PerspectiveCamera(55, 1, 0.1, 600);
scene.add(new THREE.HemisphereLight(0xffffff, 0x557744, 0.85));
const sun = new THREE.DirectionalLight(0xffffff, 0.7); sun.position.set(12, 25, 14); scene.add(sun);

function resize(){
  const w = innerWidth, h = innerHeight;
  renderer.setSize(w, h); camera.aspect = w/h;
  camera.fov = camera.aspect < 0.9 ? 66 : 55;
  camera.updateProjectionMatrix();
}
addEventListener('resize', resize); resize();

const matCache = {};
function M(c){ const k = 'c'+c; return matCache[k] || (matCache[k] = new THREE.MeshLambertMaterial({color:c})); }
function box(w,h,d,m){ return new THREE.Mesh(new THREE.BoxGeometry(w,h,d), typeof m === 'object' ? m : M(m)); }

// Grond
const groundMat = new THREE.MeshLambertMaterial({color:0x6ab04c});
const ground = new THREE.Mesh(new THREE.PlaneGeometry(800, 800), groundMat);
ground.rotation.x = -Math.PI/2; ground.position.z = -150; scene.add(ground);
const GROUND = {nl:new THREE.Color(0x6ab04c), be:new THREE.Color(0x79b456), fr:new THREE.Color(0xb9b25a)};
let groundTarget = GROUND.nl.clone();

// Tekst op canvas
function textTex(lines, bg, fg, w=512, h=128, font=48){
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d');
  g.fillStyle = bg; g.fillRect(0,0,w,h);
  g.strokeStyle = fg; g.lineWidth = 8; g.strokeRect(8,8,w-16,h-16);
  g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = `bold ${font}px Fredoka, sans-serif`;
  const L = Array.isArray(lines) ? lines : [lines];
  L.forEach((l,k) => g.fillText(l, w/2, h/2 + (k - (L.length-1)/2) * font * 1.15));
  const t = new THREE.CanvasTexture(c); return t;
}
function wrapText(t, max){
  const words = t.split(' '), lines = []; let cur = '';
  for(const w of words){ if((cur + ' ' + w).trim().length > max){ if(cur) lines.push(cur); cur = w; } else cur = (cur + ' ' + w).trim(); }
  if(cur) lines.push(cur); return lines.slice(0,3);
}
const texCache = {};
function itemTex(def){
  if(texCache[def.n]) return texCache[def.n];
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = def.c; g.fillRect(0,0,256,256);
  g.fillStyle = 'rgba(255,255,255,.18)'; g.fillRect(0,0,256,44);
  g.strokeStyle = 'rgba(0,0,0,.3)'; g.lineWidth = 10; g.strokeRect(5,5,246,246);
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = '96px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif';
  g.fillText(def.e, 128, 98);
  g.fillStyle = '#fff'; g.shadowColor = 'rgba(0,0,0,.6)'; g.shadowBlur = 5;
  g.font = 'bold 27px Fredoka, sans-serif';
  const L = wrapText(def.n, 15);
  L.forEach((l,k) => g.fillText(l, 128, 190 + k*30 - (L.length-1)*15));
  return texCache[def.n] = new THREE.CanvasTexture(c);
}

// ===================== AUTO =====================
const GW = 4, GD = 3, GH = 3; // kofferbak: 4 breed, 3 diep, 3 hoog (laag 3 steekt boven de auto uit)
function buildCar(){
  const g = new THREE.Group();
  const red = M(0xd62828), dark = M(0x222222);
  const glass = new THREE.MeshLambertMaterial({color:0x9fd3ff, transparent:true, opacity:0.5});
  const floor = box(4.4, 0.3, 3.3, 0x3a3a3a); floor.position.set(0, 0.35, 0); g.add(floor);
  [-2.1, 2.1].forEach(x => { const w = box(0.2, 2.0, 3.3, red); w.position.set(x, 1.5, 0); g.add(w); });
  const seat = box(4.4, 2.0, 0.25, 0x5a2a1a); seat.position.set(0, 1.5, -1.65); g.add(seat);
  const bump = box(4.6, 0.5, 0.35, dark); bump.position.set(0, 0.45, 1.8); g.add(bump);
  const body = box(4.4, 1.6, 5.6, red); body.position.set(0, 1.3, -4.6); g.add(body);
  const cab = box(4.0, 1.3, 3.4, glass); cab.position.set(0, 2.75, -3.6); g.add(cab);
  const roof = box(4.2, 0.15, 3.6, red); roof.position.set(0, 3.45, -3.6); g.add(roof);
  const stripe = box(4.45, 0.25, 5.62, 0xf5c542); stripe.position.set(0, 1.5, -4.6); g.add(stripe);
  [-1.6, 1.6].forEach(x => { const l = box(0.6, 0.35, 0.1, 0xff2222); l.position.set(x > 0 ? 2.1 : -2.1, 2.2, 1.66); l.scale.x = 0.5; g.add(l); });
  [-1.4, 1.4].forEach(x => { const l = box(0.8, 0.35, 0.1, 0xffffcc); l.position.set(x, 1.4, -7.42); g.add(l); });
  const skin = M(0xf1c7a1);
  const sg = new THREE.SphereGeometry(0.42, 16, 12);
  const hB = new THREE.Mesh(sg, skin); hB.position.set(-1, 2.8, -4.1); g.add(hB);
  const hairB = new THREE.Mesh(new THREE.SphereGeometry(0.47, 16, 12, 0, Math.PI*2, 0, Math.PI*0.55), M(0xd9c48f)); hairB.position.set(-1, 2.86, -4.0); g.add(hairB);
  const hG = new THREE.Mesh(sg, skin); hG.position.set(1, 2.8, -4.1); g.add(hG);
  const hairG = new THREE.Mesh(new THREE.SphereGeometry(0.45, 16, 12, 0, Math.PI*2, 0, Math.PI*0.4), M(0xbbbbbb)); hairG.position.set(1, 2.88, -4.05); g.add(hairG);
  const wg = new THREE.CylinderGeometry(0.62, 0.62, 0.5, 16); wg.rotateZ(Math.PI/2);
  const wheels = [];
  [[-2.25,0.9],[2.25,0.9],[-2.25,-5.9],[2.25,-5.9]].forEach(([x,z]) => { const w = new THREE.Mesh(wg, dark); w.position.set(x, 0.62, z); g.add(w); wheels.push(w); });
  const cargo = new THREE.Group(); g.add(cargo);
  g.userData = {wheels, cargo};
  return g;
}
const car = buildCar(); scene.add(car);

// ===================== THUIS =====================
const home = new THREE.Group(); scene.add(home);
(function(){
  const drive = box(9, 0.04, 30, 0xb5b5b5); drive.position.set(0, 0.02, -6); home.add(drive);
  const house = box(14, 6, 8, 0xf2e2c4); house.position.set(0, 3, -24); home.add(house);
  const roof = new THREE.Mesh(new THREE.ConeGeometry(10.5, 4.5, 4), M(0xb33a2a)); roof.rotation.y = Math.PI/4; roof.scale.z = 0.6; roof.position.set(0, 8.2, -24); home.add(roof);
  const door = box(2, 3.4, 0.2, 0x7a3b1f); door.position.set(0, 1.7, -19.9); home.add(door);
  [-4.5, 4.5].forEach(x => { const w = box(2.4, 2, 0.2, 0x9fd3ff); w.position.set(x, 3.4, -19.9); home.add(w); });
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(8, 1.5), new THREE.MeshBasicMaterial({map:textTex(`Huize ${CONFIG.oma} & ${CONFIG.opa}`, '#fff7e6', '#c8102e', 512, 96, 40)}));
  sign.position.set(0, 5.4, -19.85); home.add(sign);
  for(let k=0; k<8; k++){ const t = makeTree(); t.position.set((k%2 ? 1 : -1) * rand(9, 22), 0, rand(-30, 12)); home.add(t); }
})();

// ===================== WEG & DECOR =====================
const roadGroup = new THREE.Group(); roadGroup.visible = false; scene.add(roadGroup);
const road = box(16, 0.04, 700, 0x4a4a4a); road.position.set(0, 0.02, -280); roadGroup.add(road);
[-7.7, 7.7].forEach(x => { const l = box(0.25, 0.05, 700, 0xffffff); l.position.set(x, 0.05, -280); roadGroup.add(l); });
const dashes = [];
for(let k=0; k<44; k++) [-2.5, 2.5].forEach(x => { const d = box(0.25, 0.05, 3, 0xffffff); d.position.set(x, 0.05, 50 - k*10); roadGroup.add(d); dashes.push(d); });

function makeTree(){
  const g = new THREE.Group();
  const tr = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.4, 2, 8), M(0x7a4b2a)); tr.position.y = 1; g.add(tr);
  const top = new THREE.Mesh(new THREE.SphereGeometry(1.8, 10, 8), M(0x3f8f3a)); top.position.y = 3.2; g.add(top);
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

function makeOtherCar(color){
  const g = new THREE.Group();
  const b = box(3.6, 1.4, 7, color); b.position.y = 1.2; g.add(b);
  const c = box(3.2, 1.1, 3.6, 0x9fd3ff); c.position.set(0, 2.4, 0.4); g.add(c);
  const wg = new THREE.CylinderGeometry(0.55, 0.55, 0.4, 12); wg.rotateZ(Math.PI/2);
  [[-1.8,2.3],[1.8,2.3],[-1.8,-2.3],[1.8,-2.3]].forEach(([x,z]) => { const w = new THREE.Mesh(wg, M(0x222222)); w.position.set(x, 0.55, z); g.add(w); });
  [-1.2, 1.2].forEach(x => { const l = box(0.6, 0.3, 0.1, 0xff3333); l.position.set(x, 1.4, 3.52); g.add(l); });
  return g;
}
function makeCaravanCombo(){
  const g = new THREE.Group();
  const front = makeOtherCar(pick([0x2e7d32, 0x546e7a, 0x8d6e63])); front.position.z = -4.5; g.add(front);
  const cv = box(4, 3.4, 8, 0xf7f7f2); cv.position.set(0, 2.2, 3.6); g.add(cv);
  const st = box(4.05, 0.35, 8.05, 0xe39b2d); st.position.set(0, 2.0, 3.6); g.add(st);
  const win = box(2, 0.9, 0.1, 0x9fd3ff); win.position.set(0, 2.9, 7.62); g.add(win);
  const wg = new THREE.CylinderGeometry(0.55, 0.55, 0.4, 12); wg.rotateZ(Math.PI/2);
  [-2, 2].forEach(x => { const w = new THREE.Mesh(wg, M(0x222222)); w.position.set(x, 0.55, 3.6); g.add(w); });
  return g;
}
const pepGeo = new THREE.SphereGeometry(0.42, 10, 8);
function makePepernoot(){
  const g = new THREE.Group();
  [[0,0,0],[0.55,0.15,0.2],[-0.45,0.2,-0.2]].forEach(p => { const s = new THREE.Mesh(pepGeo, M(0xa0622d)); s.scale.y = 0.75; s.position.set(...p); g.add(s); });
  const glow = new THREE.Mesh(new THREE.TorusGeometry(1.1, 0.08, 6, 20), M(0xf5c542)); glow.rotation.x = Math.PI/2; g.add(glow);
  return g;
}
function makeCadeau(){
  const g = new THREE.Group();
  const b = box(1.5, 1.5, 1.5, 0xc8102e); g.add(b);
  const r1 = box(1.55, 1.55, 0.3, 0xf5c542); g.add(r1);
  const r2 = box(0.3, 1.55, 1.55, 0xf5c542); g.add(r2);
  return g;
}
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
const raycaster = new THREE.Raycaster(), pickPlane = new THREE.Plane(new THREE.Vector3(0,1,0), -1.5), ndc = new THREE.Vector2();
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
  else if(top) tip = '⚠️ Bovenste laag steekt boven de auto uit: kan er onderweg af vliegen!';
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
  const m = new THREE.Mesh(new THREE.BoxGeometry(w - 0.06, h - 0.06, d - 0.06), new THREE.MeshLambertMaterial({map:itemTex(def)}));
  return m;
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
  if(Math.abs(p.x) > 4.2 || p.z < -3.5 || p.z > 4) return false;
  if(!cur) return false;
  ghostCell.i = Math.round(p.x + 2 - cur.w/2);
  ghostCell.j = Math.round(p.z + 1.5 - cur.d/2);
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
  scene.background.copy(SKY_NL);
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
  dashes.forEach(d => { d.position.z += speed * dt; if(d.position.z > 50) d.position.z -= 440; });

  // botsingen (auto: x ±2.2, z -7.4..1.9)
  if(state === 'race'){
    for(const o of obstacles){
      if(o.hit) continue;
      const oz = o.mesh.position.z;
      const zOver = (oz - o.d/2) < 1.9 && (oz + o.d/2) > -7.4;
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
  if(region === 'fr') scene.background.lerp(SKY_FR, Math.min(1, dt*0.5));

  // camera
  const portrait = camera.aspect < 0.9;
  let cx = carX * (portrait ? 0.75 : 0.5), cy = portrait ? 10.5 : 7.8, cz = portrait ? 19 : 15;
  if(shakeT > 0){ shakeT -= dt; cx += rand(-.4,.4); cy += rand(-.3,.3); }
  camera.position.set(cx, cy, cz);
  camera.lookAt(carX * (portrait ? 0.8 : 0.6), 1.5, portrait ? -14 : -12);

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
  groundMat.color.copy(GROUND.nl); scene.background.copy(SKY_NL);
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
      Voor ${k[0]} het tennis, voor ${k[1]} een goal,<br>
      voor ${k[2]} de hockeystick, en ${k[3]} doet het allemaal.<br>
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
    camera.lookAt(0, 1.5, -3);
  } else if(state === 'pack' || state === 'packdone'){
    const portrait = camera.aspect < 0.9;
    const d = portrait ? 15.5 : 10.5;
    camera.position.set(0, d*0.85, d*0.75 + (portrait ? 0 : 0));
    camera.lookAt(0, portrait ? -1.6 : -0.3, portrait ? 2.4 : 1.2);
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
  renderer.render(scene, camera);
  requestAnimationFrame(loop);
}
showMenu();
requestAnimationFrame(loop);
