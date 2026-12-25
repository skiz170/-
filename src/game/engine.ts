// @ts-nocheck
import * as THREE from 'three';

export function initGame(mountEl: HTMLElement): () => void {
  let _mounted = true;
  let _rafId = 0;
  const _intervals: ReturnType<typeof setInterval>[] = [];
  const _timeouts: ReturnType<typeof setTimeout>[] = [];
  const _listeners: Array<[EventTarget, string, EventListenerOrEventListenerObject, any]> = [];
  const _extraDom: Element[] = [];
  const _on = (t: EventTarget, e: string, fn: any, opts?: any) => { t.addEventListener(e, fn, opts); _listeners.push([t, e, fn, opts]); };
  const _setInterval = (fn: any, ms: number) => { const id = setInterval(() => { if (_mounted) fn(); }, ms); _intervals.push(id); return id; };
  const _setTimeout = (fn: any, ms: number) => { const id = setTimeout(() => { if (_mounted) fn(); }, ms); _timeouts.push(id); return id; };

const $ = id => document.getElementById(id);
const rand = (a, b) => a + Math.random() * (b - a);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, k) => a + (b - a) * k;
const TAU = Math.PI * 2;
const easeOut = k => 1 - Math.pow(1 - k, 3);
const fmt = n => { n = Math.floor(n); if (n >= 1e9) return (n / 1e9).toFixed(1) + 'B'; if (n >= 1e6) return (n / 1e6).toFixed(1) + 'M'; if (n >= 1e4) return (n / 1e3).toFixed(1) + 'K'; return String(n); };
function turn(cur, target, k) { const d = ((target - cur + Math.PI) % TAU + TAU) % TAU - Math.PI; return cur + d * k; }

// ===== ميزانية الإضاءة: عدد ثابت من الأضواء النقطية الأقرب فقط (أداء) =====
const ALLPL = []; const LIGHT_K = 2;
class PL extends THREE.PointLight { constructor(...a) { super(...a); ALLPL.push(this); } }
let _lbT = 0; const _lbv = new THREE.Vector3();
function lightBudget(dt) {
  _lbT -= dt; if (_lbT > 0) return; _lbT = .15;
  const act = [];
  for (let i = ALLPL.length - 1; i >= 0; i--) { const l = ALLPL[i]; let o = l, ok = false; while (o) { if (o === scene) { ok = true; break; } o = o.parent; } if (!ok) { if (!l.parent) ALLPL.splice(i, 1); continue; } act.push(l); }
  const px = (typeof P !== 'undefined' ? P.x : 0), pz = (typeof P !== 'undefined' ? P.z : 0);
  for (const l of act) { l.getWorldPosition(_lbv); l._d = Math.hypot(_lbv.x - px, _lbv.z - pz) - (l.distance || 10) * .5; }
  act.sort((a, b) => a._d - b._d); act.forEach((l, i) => { l.visible = i < LIGHT_K; });
  // مبدأ ثابت: إذا الأضواء أقل من K نضيف أضواء خاملة كي لا يتغير عدد الأضواء ويعاد تجميع الشيدر
}
// ================= البيانات =================
const HAIR = ['حليق', 'قصير', 'طويل', 'مربوط'];
const HAIRC = [0x1a1209, 0x5b3a1e, 0xc9a227, 0xb03030, 0xe8e8e8, 0x3a5fcf];
const SKIN = [0xffe0c4, 0xf1c27d, 0xd9a066, 0xa86b3c, 0x6b4226];
const CLOTH = ['فارس الفولاذ', 'محارب الظل', 'فارس الصحراء'];
const CAPEC = [0xc0392b, 0x2e5bff, 0x1e8e4e, 0x8e44ad, 0x222222, 0xe0a800];
const QUALITY = ['خفيفة جدًا', 'متوازنة', 'عالية'];

// الندرة: أبيض ← أخضر ← أزرق ← ذهبي ← أحمر (الأقوى)
const RAR = [
  { n: 'عادي', cls: 'tier-white', col: 0xf2f2f2, hex: '#f2f2f2', mul: 1, w: 60 },
  { n: 'غير شائع', cls: 'tier-green', col: 0x5be37a, hex: '#5be37a', mul: 1.35, w: 25 },
  { n: 'نادر', cls: 'tier-blue', col: 0x4aa8ff, hex: '#4aa8ff', mul: 1.8, w: 11 },
  { n: 'ملحمي', cls: 'tier-gold', col: 0xffd23f, hex: '#ffd23f', mul: 2.4, w: 3.5 },
  { n: 'أسطوري', cls: 'tier-red', col: 0xff3b4e, hex: '#ff3b4e', mul: 3.2, w: .5 }
];
const TIERS = RAR;

// أنواع الأسلحة: كل نوع له إحساس وقدرة خاصة مختلفة
const WT = {
  sword: { name: 'سيف', icon: '⚔️', base: 12, rate: .45, reach: 2.8, dot: .25, combo: [1, 1.25, 2.2], fin: 'ring', desc: 'متوازن، كومبو ثلاثي ينتهي بموجة حول الجسد', sp: { name: 'موجة القطع', cd: 7, desc: 'موجة نصل تخترق الأعداء أمامك' } },
  dagger: { name: 'خنجر', icon: '🗡️', base: 7, rate: .26, reach: 2.1, dot: .1, combo: [1, 1, 1.8], fin: 'none', crit: .2, desc: 'سريع جدًا بضربات حرجة عالية', sp: { name: 'قفزة الظل', cd: 5, desc: 'اندفاع سريع عبر الأعداء مع حصانة قصيرة' } },
  axe: { name: 'فأس', icon: '🪓', base: 18, rate: .62, reach: 3.0, dot: -.35, combo: [1, 1.2, 2.0], fin: 'ring', desc: 'ضربات واسعة تصيب من حولك', sp: { name: 'دوّامة الغضب', cd: 9, desc: 'تدور وتقطع كل من حولك لعدة ثوانٍ' } },
  spear: { name: 'رمح', icon: '🔱', base: 11, rate: .5, reach: 4.4, dot: .7, combo: [1, 1, 1.8], fin: 'line', desc: 'مدى طويل وطعنات مستقيمة', sp: { name: 'طعنة البرق', cd: 8, desc: 'طعنة طويلة بصاعقة تخترق الصف كله' } },
  hammer: { name: 'مطرقة', icon: '🔨', base: 26, rate: .85, reach: 2.9, dot: -.1, combo: [1, 1.15, 1.8], fin: 'quake', desc: 'بطيئة وساحقة وتُصعق بها الأعداء', sp: { name: 'زلزال', cd: 12, desc: 'ضربة أرضية تصعق كل من حولك' } }
};
const AFX = {
  burn: { n: '🔥 حرق', d: 'تشعل الأعداء' },
  ls: { n: '🩸 سرقة حياة', d: 'تعالج جزءًا من ضررك' },
  shock: { n: '⚡ صاعقة', d: 'فرصة لصاعقة تقفز بين الأعداء' },
  crit: { n: '🎯 دقة', d: '+10٪ ضربة حرجة' },
  frost: { n: '❄️ تجميد', d: 'تبطئ الأعداء' }
};
const KIND_ICON = { weapon: '⚔️', armor: '🛡️', amulet: '📿', boots: '👢' };
const KIND_NAME = { weapon: 'سلاح', armor: 'درع', amulet: 'تميمة', boots: 'حذاء' };
const MATS = [
  { k: 'iron', n: 'حديد', ic: '🔩' }, { k: 'crystal', n: 'بلورة', ic: '🔮' },
  { k: 'ember', n: 'جمرة', ic: '🔥' }, { k: 'essence', n: 'جوهر', ic: '✨' }
];
const NAMES = {
  sword: ['الفجر', 'الحارس', 'الشفق', 'الصقر', 'القدر'], dagger: ['الظل', 'الأفعى', 'الهمس', 'العقرب', 'الليل'],
  axe: ['الجلاد', 'الدب', 'العاصفة', 'الغضب', 'الجبل'], spear: ['الريح', 'النسر', 'الرعد', 'السماء', 'القنّاص'],
  hammer: ['الجبّار', 'الزلزال', 'الصخر', 'الحدّاد', 'الطود'],
  armor: ['درع الحارس', 'درع الفولاذ', 'درع التنين', 'درع الظلال', 'درع الفارس'],
  amulet: ['تميمة الحظ', 'قلادة الصقر', 'تميمة اللهب', 'قلادة القمر'],
  boots: ['حذاء الريح', 'خفّ الظل', 'حذاء الفهد', 'حذاء الصحراء']
};

// الدنجنات الثلاثة، كل واحد له أجواء وأعداء وزعيم نهائي فريد
const DUN = [
  { name: 'المعبد المهجور', icon: '🏛️', biome: 0, mat: 0, rec: 1, mult: 1, col: '#a070ff', pcol: 0xa070ff,
    desc: 'معبد قديم سقط من السماء، يسكنه جنود لا يموتون.', enemies: ['skeleton', 'zombie', 'spider'], hazard: null,
    boss: { type: 'king', name: 'ملك الهياكل', title: 'سيّد المعبد الملعون', hp: 2600, dmg: 40, gold: 600, r: 2.4 } },
  { name: 'الغابة الملعونة', icon: '🌲', biome: 1, mat: 1, rec: 8, mult: 3, col: '#5cffa0', pcol: 0x5cff9a,
    desc: 'أحراش مظلمة ومستنقعات سامة، تجوبها وحوش جائعة.', enemies: ['wolf', 'spider', 'zombie'], hazard: 'poison',
    boss: { type: 'dino', name: 'مفترس الأحراش', title: 'ملك الغابة المدرّع', hp: 6000, dmg: 52, gold: 1800, r: 3.6 } },
  { name: 'جحيم البركان', icon: '🌋', biome: 2, mat: 2, rec: 15, mult: 9, col: '#ff7a3a', pcol: 0xff6a2a,
    desc: 'فوهة بركان حيّة، تحرسها مخلوقات من نار وصخر.', enemies: ['zombie', 'skeleton', 'wolf', 'spider'], hazard: 'lava',
    boss: { type: 'dragon', name: 'التنين الناري', title: 'سيّد اللهب الأبدي', hp: 12000, dmg: 66, gold: 5400, r: 3.4 } }
];
const ROOM_TYPES = ['combat', 'combat', 'combat', 'treasure', 'elite', 'survive', 'combat', 'rest', 'gauntlet', 'boss'];
const ROOM_NAME = { combat: '⚔️ قتال', treasure: '💰 غرفة الكنز', elite: '⭐ حارس النخبة', survive: '⏱️ نجاة', rest: '💧 واحة راحة', gauntlet: '🔥 الاختبار', boss: '👑 الزعيم' };
const CARD_ROOMS = [3, 5, 7, 9];

// فئات البداية
const CLASSES = [
  { id: 'warrior', icon: '⚔️', name: 'المحارب', desc: 'ضرر +25٪ • صحة +10٪ • الضربة القاضية أقوى +30٪', mods: { dmg: .25, hp: .10, fin: .30 } },
  { id: 'assassin', icon: '🗡️', name: 'القاتل', desc: 'سرعة الضرب +25٪ • سرعة الحركة +15٪ • حرج +12٪ • التدحرج أسرع بـ 30٪', mods: { as: .25, spd: .15, crit: .12, rollCd: .30 } },
  { id: 'guardian', icon: '🛡️', name: 'الحارس', desc: 'صحة +40٪ • تقليل الضرر 20٪ • تجدد 0.8٪ بالثانية • طاقة +20', mods: { hp: .40, def: .20, regen: .008, stam: 20 } }
];
// بطاقات التطوير (عادي / نادر / ملحمي)
const CARDS = [
  { id: 'dmg', icon: '🗡️', name: 'قوة النصل', k: 'dmg', v: [.12, .20, .32], t: v => '+' + Math.round(v * 100) + '٪ ضرر' },
  { id: 'as', icon: '💨', name: 'رشاقة', k: 'as', v: [.10, .16, .25], t: v => '+' + Math.round(v * 100) + '٪ سرعة الضرب' },
  { id: 'spd', icon: '👟', name: 'خفة', k: 'spd', v: [.08, .12, .18], t: v => '+' + Math.round(v * 100) + '٪ سرعة الحركة' },
  { id: 'hp', icon: '❤️', name: 'جلد حديدي', k: 'hp', v: [.15, .25, .40], t: v => '+' + Math.round(v * 100) + '٪ صحة قصوى' },
  { id: 'def', icon: '🛡️', name: 'درع الصبر', k: 'def', v: [.06, .10, .16], t: v => '-' + Math.round(v * 100) + '٪ من الضرر المستلم' },
  { id: 'crit', icon: '🎯', name: 'عين الصقر', k: 'crit', v: [.08, .14, .22], t: v => '+' + Math.round(v * 100) + '٪ ضربة حرجة' },
  { id: 'critDmg', icon: '💥', name: 'ضربة قاتلة', k: 'critDmg', v: [.30, .50, .80], t: v => '+' + Math.round(v * 100) + '٪ ضرر حرج' },
  { id: 'ls', icon: '🩸', name: 'عطش الدم', k: 'ls', v: [.03, .05, .08], t: v => Math.round(v * 100) + '٪ سرقة حياة' },
  { id: 'regen', icon: '✨', name: 'تجدد', k: 'regen', v: [.004, .007, .012], t: v => '+' + (v * 100).toFixed(1) + '٪ صحة بالثانية' },
  { id: 'gold', icon: '🪙', name: 'حظ التاجر', k: 'gold', v: [.20, .35, .60], t: v => '+' + Math.round(v * 100) + '٪ ذهب' },
  { id: 'stam', icon: '🫁', name: 'نَفَس طويل', k: 'stam', v: [20, 35, 55], t: v => '+' + v + ' طاقة قصوى' },
  { id: 'burn', icon: '🔥', name: 'لهب', k: 'burn', v: [.25, .40, .60], t: v => 'ضرباتك تحرق: ' + Math.round(v * 100) + '٪ من الضرر' },
  { id: 'shock', icon: '⚡', name: 'عاصفة', k: 'shock', v: [.12, .20, .30], t: v => Math.round(v * 100) + '٪ فرصة صاعقة متسلسلة' },
  { id: 'reach', icon: '📏', name: 'ذراع طويلة', k: 'reach', v: [.3, .5, .8], t: v => '+' + v + ' مدى السلاح' },
  { id: 'xp', icon: '📚', name: 'حكمة', k: 'xp', v: [.25, .40, .60], t: v => '+' + Math.round(v * 100) + '٪ خبرة' },
  { id: 'heal', icon: '🧪', name: 'إكسير', k: null, v: [.40, .65, 1], t: v => 'يشفيك فورًا ' + Math.round(v * 100) + '٪ من صحتك' }
];
const CARD_RN = ['عادي', 'نادر', 'ملحمي'];

// ================= الحفظ =================
const SAVE_KEY = 'dungeonSave2';
function defSave() {
  return {
    v: 2, nid: 2, level: 1, xp: 0, gold: 200,
    mats: { iron: 0, crystal: 0, ember: 0, essence: 0 },
    inv: [{ id: 1, kind: 'weapon', type: 'sword', d: 0, r: 0, lv: 0, name: 'سيف المبتدئ', aff: [] }],
    equip: { weapon: 1, armor: null, amulet: null, boots: null },
    pot: { heal: 2, stam: 0, rev: 0, scroll: 0 },
    dun: [{ cleared: false, best: 0 }, { cleared: false, best: 0 }, { cleared: false, best: 0 }],
    stats: { kills: 0, deaths: 0, bosses: 0, rooms: 0, goldEarned: 0, time: 0, runs: 0, cleared: 0, chests: 0, items: 0 },
    stock: [], intro: true,
    look: { hair: 1, hairColor: 1, skin: 1, cloth: 0, cape: 0, height: 100 },
    set: { music: 40, sfx: 70, sens: 5, quality: 0, keys: { fwd: 'KeyW', back: 'KeyS', left: 'KeyA', right: 'KeyD', roll: 'Space', run: 'ShiftLeft', use: 'KeyE', special: 'KeyQ', potion: 'KeyR', inv: 'KeyI' } }
  };
}
let S;
function merge(base, o) { for (const k in o) { if (o[k] && typeof o[k] === 'object' && !Array.isArray(o[k]) && base[k] && typeof base[k] === 'object' && !Array.isArray(base[k])) merge(base[k], o[k]); else base[k] = o[k]; } return base; }
function loadSave() {
  S = defSave();
  try {
    const r = JSON.parse(localStorage.getItem(SAVE_KEY) || 'null');
    if (r) merge(S, r);
    else { const old = JSON.parse(localStorage.getItem('arenaSave') || 'null'); if (old) { if (old.look) merge(S.look, old.look); if (old.set) { const k = S.set.keys; merge(S.set, old.set); S.set.keys = Object.assign({}, k, old.set.keys || {}); } } }
  } catch (e) { S = defSave(); }
}
function save() { try { localStorage.setItem(SAVE_KEY, JSON.stringify(S)); } catch (e) {} }
loadSave();


// ================= المشهد =================
const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance', stencil: false });
const _gl = renderer.getContext();
const _dbg = _gl.getExtension('WEBGL_debug_renderer_info');
const _gpuName = _dbg ? String(_gl.getParameter(_dbg.UNMASKED_RENDERER_WEBGL)) : '';
const isSoftGl = /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(_gpuName);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.shadowMap.enabled = false;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.1;
mountEl.appendChild(renderer.domElement);
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(62, innerWidth / innerHeight, .15, 360);
let _contextLost = false;
_on(renderer.domElement, 'webglcontextlost', e => { e.preventDefault(); _contextLost = true; });
_on(renderer.domElement, 'webglcontextrestored', () => { _contextLost = false; });

function skyTex(cols = ['#150c45', '#5d3490', '#ff8a5a', '#ffd08a']) {
  const c = document.createElement('canvas'); c.width = 2; c.height = 128;
  const x = c.getContext('2d'), g = x.createLinearGradient(0, 0, 0, 128);
  g.addColorStop(0, cols[0]); g.addColorStop(.5, cols[1]); g.addColorStop(.85, cols[2]); g.addColorStop(1, cols[3]);
  x.fillStyle = g; x.fillRect(0, 0, 2, 128);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
scene.background = skyTex();
scene.fog = new THREE.Fog(0x6a3a9c, 110, 280);

const hemi = new THREE.HemisphereLight(0xdbd4ff, 0x4a3d58, 1.15); scene.add(hemi);
const sun = new THREE.DirectionalLight(0xffe6c4, 1.35);
sun.position.set(25, 45, 15); sun.castShadow = false;
sun.shadow.camera.left = -32; sun.shadow.camera.right = 32; sun.shadow.camera.top = 32; sun.shadow.camera.bottom = -32; sun.shadow.camera.far = 110;
sun.shadow.mapSize.set(1024, 1024); sun.shadow.bias = -.0005;
scene.add(sun);

function applyQuality() {
  const q = S.set.quality;
  const dpr = isSoftGl ? 1 : (q === 0 ? Math.min(devicePixelRatio || 1, .9) : q === 1 ? Math.min(devicePixelRatio || 1, 1.0) : Math.min(devicePixelRatio || 1, 1.25));
  renderer.setPixelRatio(dpr);
  renderer.setSize(innerWidth, innerHeight);
  const useShadow = !isSoftGl && q === 2;
  renderer.shadowMap.enabled = useShadow;
  sun.castShadow = useShadow;
  if (useShadow && sun.shadow.mapSize.x !== 1024) {
    sun.shadow.mapSize.set(1024, 1024);
    if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; }
  }
}
_on(window, 'resize', () => { camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); renderer.setSize(innerWidth, innerHeight); });

// ================= أدوات البناء (خامات خفيفة وسريعة) =================
function mat(c, o = {}) {
  const isShiny = !!o.shiny || (o.m !== undefined && o.m >= .55 && !o.flat);
  const cfg = { color: c, emissive: o.e ?? 0x000000, emissiveIntensity: o.ei ?? 1, flatShading: !!o.flat, side: o.side || THREE.FrontSide, transparent: !!o.tr, opacity: o.op ?? 1 };
  const m = isShiny ? new THREE.MeshPhongMaterial({ ...cfg, shininess: o.sh ?? 72, specular: o.sp ?? 0x888899 }) : new THREE.MeshLambertMaterial(cfg);
  if (o.e !== undefined) m.userData.flash = false;
  return m;
}
function M(geo, m, x = 0, y = 0, z = 0) { const me = new THREE.Mesh(geo, m); me.position.set(x, y, z); me.castShadow = true; return me; }
const sph = (r, w = 10, h = 8) => new THREE.SphereGeometry(r, Math.min(w, 12), Math.min(h, 10));
const cap = (r, l) => new THREE.CapsuleGeometry(r, l, 3, 8);
const cyl = (rt, rb2, h, s = 10) => new THREE.CylinderGeometry(rt, rb2, h, Math.min(s, 14));
const cone = (r, h, s = 9) => new THREE.ConeGeometry(r, h, Math.min(s, 12));
function limb(r, l, m, x, y, z) { const p = new THREE.Group(); p.position.set(x, y, z); p.add(M(cap(r, l), m, 0, -(l / 2 + r), 0)); return p; }
const _shadowTex = (() => {
  const c = document.createElement('canvas'); c.width = 64; c.height = 64;
  const ctx = c.getContext('2d'), g = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
  g.addColorStop(0, 'rgba(6,4,18,0.52)'); g.addColorStop(0.55, 'rgba(6,4,18,0.22)'); g.addColorStop(1, 'rgba(6,4,18,0)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
})();
const _shadowGeo = new THREE.PlaneGeometry(1, 1);
const _shadowMat = new THREE.MeshBasicMaterial({ map: _shadowTex, transparent: true, depthWrite: false, opacity: .88 });
function addBlobShadow(parent, radius = .85, y = .045) {
  const s = new THREE.Mesh(_shadowGeo, _shadowMat);
  s.rotation.x = -Math.PI / 2; s.position.y = y; s.scale.set(radius * 2.2, radius * 2.2, 1);
  s.renderOrder = 2; s.castShadow = false; s.receiveShadow = false; s.userData.keep = true;
  parent.add(s); return s;
}

// ================= الساحة =================
const R = 30; const ringMats = [];
const arena = new THREE.Group(); scene.add(arena);
const stoneMat = mat(0x8a84a8, { r: .9 });
const floor = M(new THREE.CylinderGeometry(R, R - 2, 2, 32), stoneMat, 0, -1, 0); floor.castShadow = false; floor.receiveShadow = true; arena.add(floor);
const rockUnder = M(new THREE.ConeGeometry(R - 2, 22, 16), mat(0x5a4a5a, { r: 1, flat: true }), 0, -13, 0); rockUnder.rotation.x = Math.PI; rockUnder.castShadow = false; arena.add(rockUnder);
[7, 15, 23].forEach((r, i) => {
  const ring = new THREE.Mesh(new THREE.RingGeometry(r - .12, r + .12, 72), new THREE.MeshBasicMaterial({ color: 0x8b6cff, transparent: true, opacity: .55 - i * .1, side: THREE.DoubleSide }));
  ring.rotation.x = -Math.PI / 2; ring.position.y = .03; arena.add(ring); ringMats.push(ring.material);
});
for (let i = 0; i < 8; i++) {
  const a = i / 8 * TAU, ln = new THREE.Mesh(new THREE.PlaneGeometry(.2, 16), new THREE.MeshBasicMaterial({ color: 0x8b6cff, transparent: true, opacity: .3 }));
  ln.rotation.x = -Math.PI / 2; ln.rotation.z = -a; ln.position.set(Math.sin(a) * 8, .03, Math.cos(a) * 8); arena.add(ln); ringMats.push(ln.material);
}
const flames = [], torchLights = [];
for (let i = 0; i < 12; i++) {
  const a = i / 12 * TAU, cx = Math.sin(a) * 27, cz = Math.cos(a) * 27, broken = i % 4 === 2, h = broken ? 3.2 : 7;
  arena.add(M(cyl(.9, 1.05, .6, 14), stoneMat, cx, .3, cz));
  arena.add(M(cyl(.65, .75, h, 14), stoneMat, cx, .6 + h / 2, cz));
  if (!broken) { arena.add(M(cyl(1, .8, .5, 14), stoneMat, cx, .6 + h + .25, cz)); }
  else { const ch = M(cyl(.6, .7, 1.6, 10), stoneMat, cx + Math.sin(a) * 1.8, .8, cz + Math.cos(a) * 1.8); ch.rotation.z = 1.2; arena.add(ch); }
  if (i % 3 === 0) {
    const tx = Math.sin(a) * 25.8, tz = Math.cos(a) * 25.8;
    arena.add(M(cyl(.12, .1, 1, 8), mat(0x3a2a1a), tx, 3, tz));
    const fl = M(cone(.28, .8, 10), mat(0xff9a2a, { e: 0xff7a10, ei: 2.5 }), tx, 3.8, tz); fl.castShadow = false; arena.add(fl); flames.push(fl);
    const pl = new PL(0xff9a4a, 1.6, 22); pl.position.set(tx, 4, tz); arena.add(pl); torchLights.push(pl);
  }
}
const crystals = [];
for (let i = 0; i < 8; i++) {
  const a = rand(0, TAU), d = rand(36, 50), col = [0x7c5cff, 0x4ad8ff, 0xff5cc8, 0x5cffb0][i % 4];
  const c = M(new THREE.OctahedronGeometry(rand(1, 2.2)), mat(col, { e: col, ei: 1.5, r: .2 }), Math.sin(a) * d, rand(-6, 8), Math.cos(a) * d);
  c.castShadow = false; c.scale.y = 1.8; c.userData.p = rand(0, 6); c.userData.y0 = c.position.y; arena.add(c); crystals.push(c);
}
const starGeo = new THREE.BufferGeometry(), sp = [];
for (let i = 0; i < 160; i++) { const a = rand(0, TAU), b = rand(.15, 1.4); sp.push(Math.sin(a) * Math.cos(b) * 260, Math.sin(b) * 260, Math.cos(a) * Math.cos(b) * 260); }
starGeo.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3));
scene.add(new THREE.Points(starGeo, new THREE.PointsMaterial({ color: 0xffffff, size: 1.3, sizeAttenuation: false, fog: false })));


// ================= العوالم =================
const BIOMES = [
  { name: '🏛️ المعبد العائم', sky: ['#150c45', '#5d3490', '#ff8a5a', '#ffd08a'], fog: 0x6a3a9c, floor: 0x8a84a8, ring: 0x8b6cff, torch: 0xff9a4a, flame: 0xff9a2a, crystals: [0x7c5cff, 0x4ad8ff, 0xff5cc8, 0x5cffb0], hemi: 0xcfc4ff, sun: 0xffe2b8, mote: 0xffd9a0, moteVy: .5 },
  { name: '🌲 الغابة المنسية', sky: ['#06200f', '#1f6b4a', '#8fdc9a', '#e8f5b0'], fog: 0x2f6b4a, floor: 0x6f8f6a, ring: 0x5cffb0, torch: 0x7affb0, flame: 0x5cff9a, crystals: [0x5cffb0, 0x9aff5c, 0x4ad8a0, 0xd8ff5c], hemi: 0xc8ffd8, sun: 0xfff2c0, mote: 0xb8ff8a, moteVy: .6 },
  { name: '🌋 جحيم البركان', sky: ['#1a0505', '#6b1a10', '#ff6a20', '#ffc060'], fog: 0x7a2a10, floor: 0x4c3c42, ring: 0xff5a1a, torch: 0xff4010, flame: 0xff4a10, crystals: [0xff5a1a, 0xffb02a, 0xff2a4a, 0xffd23f], hemi: 0xffc8a0, sun: 0xffb070, mote: 0xff7a2a, moteVy: 1.6 },
  { name: '❄️ قمة الجليد', sky: ['#0a1a3a', '#2a5a9a', '#9ad0ff', '#e8f6ff'], fog: 0x5a8ac0, floor: 0xa9c4dc, ring: 0x7ad8ff, torch: 0x80d0ff, flame: 0x70c8ff, crystals: [0x7ad8ff, 0xb8f0ff, 0x9a8cff, 0xffffff], hemi: 0xd8ecff, sun: 0xe8f4ff, mote: 0xffffff, moteVy: -1.4 },
  { name: '🏰 قاعة الأبطال', sky: ['#243a8a', '#b06aa8', '#ff9a70', '#ffe0a8'], fog: 0xe0a488, floor: 0x9a94b8, ring: 0xffd76a, torch: 0xffb060, flame: 0xffa030, crystals: [0xffd76a, 0x7fe8ff, 0xff9ad0, 0xb8ff9a], hemi: 0xffe8d0, sun: 0xffd9a0, mote: 0xffe6a0, moteVy: .6 }
];
let curBiome = -1;
const biomeOf = w => Math.floor((w - 1) / 10) % BIOMES.length;
function applyBiome(i) {
  if (i === curBiome) return; curBiome = i; const B = BIOMES[i];
  if (scene.background && scene.background.dispose) scene.background.dispose();
  scene.background = skyTex(B.sky); scene.fog.color.setHex(B.fog);
  stoneMat.color.setHex(B.floor); hemi.color.setHex(B.hemi); sun.color.setHex(B.sun);
  ringMats.forEach(m => m.color.setHex(B.ring));
  flames.forEach(f => { f.material.color.setHex(B.flame); f.material.emissive.setHex(B.flame); });
  torchLights.forEach(l => l.color.setHex(B.torch));
  crystals.forEach((c, k) => { const col = B.crystals[k % 4]; c.material.color.setHex(col); c.material.emissive.setHex(col); });
  if (typeof tintWorld === 'function') tintWorld(i);
}

// ================= الجسيمات (خفيفة وسريعة) =================
const MAXP = 240, pPos = new Float32Array(MAXP * 3), pCol = new Float32Array(MAXP * 3), pBase = new Float32Array(MAXP * 3), pVel = new Float32Array(MAXP * 3), pLife = new Float32Array(MAXP), pMax = new Float32Array(MAXP), pGrav = new Float32Array(MAXP);
let pHead = 0, pActive = 0;
for (let i = 0; i < MAXP; i++) pPos[i * 3 + 1] = -999;
const pGeo = new THREE.BufferGeometry();
pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3));
pGeo.setAttribute('color', new THREE.BufferAttribute(pCol, 3));
const dotTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 32; const x = c.getContext('2d'), g = x.createRadialGradient(16, 16, 0, 16, 16, 16); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 32, 32); return new THREE.CanvasTexture(c); })();
const pts = new THREE.Points(pGeo, new THREE.PointsMaterial({ size: .55, map: dotTex, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
pts.frustumCulled = false; scene.add(pts);
const tmpC = new THREE.Color();
function emit(x, y, z, vx, vy, vz, color, life, grav = 4) {
  const i = pHead; pHead = (pHead + 1) % MAXP; tmpC.set(color);
  if (pLife[i] <= 0) pActive++;
  pPos[i * 3] = x; pPos[i * 3 + 1] = y; pPos[i * 3 + 2] = z;
  pVel[i * 3] = vx; pVel[i * 3 + 1] = vy; pVel[i * 3 + 2] = vz;
  pBase[i * 3] = tmpC.r; pBase[i * 3 + 1] = tmpC.g; pBase[i * 3 + 2] = tmpC.b;
  pLife[i] = life; pMax[i] = life; pGrav[i] = grav;
}
function burst(x, y, z, n, color, spd = 5, life = .6, grav = 4) { const cnt = Math.min(n, 22); for (let i = 0; i < cnt; i++) { const a = rand(0, TAU), b = rand(-.3, 1), s = rand(.3, 1) * spd; emit(x, y, z, Math.cos(a) * s, b * s, Math.sin(a) * s, color, life * rand(.6, 1), grav); } }
function updateParticles(dt) {
  if (pActive <= 0) return;
  let dirty = false;
  for (let i = 0; i < MAXP; i++) {
    if (pLife[i] <= 0) continue;
    dirty = true;
    pLife[i] -= dt;
    if (pLife[i] <= 0) { pPos[i * 3 + 1] = -999; pCol[i * 3] = pCol[i * 3 + 1] = pCol[i * 3 + 2] = 0; pActive = Math.max(0, pActive - 1); continue; }
    pVel[i * 3 + 1] -= pGrav[i] * dt;
    pPos[i * 3] += pVel[i * 3] * dt; pPos[i * 3 + 1] += pVel[i * 3 + 1] * dt; pPos[i * 3 + 2] += pVel[i * 3 + 2] * dt;
    const k = pLife[i] / pMax[i];
    pCol[i * 3] = pBase[i * 3] * k; pCol[i * 3 + 1] = pBase[i * 3 + 1] * k; pCol[i * 3 + 2] = pBase[i * 3 + 2] * k;
  }
  if (dirty) { pGeo.attributes.position.needsUpdate = true; pGeo.attributes.color.needsUpdate = true; }
}

// حلقات التأثير
const fxs = [];
function ringFx(x, z, r0, r1, col, life, op = .8) {
  const g = new THREE.RingGeometry(.9, 1, 48), m = new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: op, side: THREE.DoubleSide, depthWrite: false });
  const me = new THREE.Mesh(g, m); me.rotation.x = -Math.PI / 2; me.position.set(x, .08, z); me.scale.setScalar(r0); scene.add(me);
  fxs.push({ me, g, m, t: 0, life, r0, r1, op });
}
function updateFx(dt) {
  for (let i = fxs.length - 1; i >= 0; i--) {
    const f = fxs[i]; f.t += dt; const k = f.t / f.life;
    if (k >= 1) { scene.remove(f.me); f.g.dispose(); f.m.dispose(); fxs.splice(i, 1); continue; }
    f.me.scale.setScalar(lerp(f.r0, f.r1, k)); f.m.opacity = f.op * (1 - k);
  }
}


// تأثيرات مؤقتة: قوس السيف وخطوط التحذير
const timed = [];
function addTimed(obj, m, life, op, o = {}) { scene.add(obj); timed.push({ obj, m, t: 0, life, op, grow: o.grow || 0, warn: !!o.warn }); }
function updateTimed(dt) {
  for (let i = timed.length - 1; i >= 0; i--) {
    const f = timed[i]; f.t += dt; const k = f.t / f.life;
    if (k >= 1) { scene.remove(f.obj); f.obj.traverse(o => { if (o.geometry) o.geometry.dispose(); }); f.m.dispose(); timed.splice(i, 1); continue; }
    f.m.opacity = f.warn ? f.op * (.35 + .65 * k) : f.op * (1 - k * k);
    if (f.grow) f.obj.scale.setScalar(1 + f.grow * k);
  }
}
function lineFx(x, z, dx, dz, len, w, life, col) {
  const g = new THREE.PlaneGeometry(w, len); g.translate(0, len / 2, 0);
  const m = new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: .5, side: THREE.DoubleSide, depthWrite: false });
  const me = new THREE.Mesh(g, m); me.rotation.x = -Math.PI / 2;
  const grp = new THREE.Group(); grp.add(me); grp.position.set(x, .07, z); grp.rotation.y = Math.atan2(-dx, -dz);
  addTimed(grp, m, life, .55, { warn: true });
}

// نصوص عائمة + شرائط صحة الأعداء
const ftLayer = document.createElement('div'); document.body.appendChild(ftLayer); _extraDom.push(ftLayer);
const ehpLayer = document.createElement('div'); document.body.appendChild(ehpLayer); _extraDom.push(ehpLayer);
const ehpPool = [];
function updateEnemyBars() {
  const show = mode === 'play';
  let used = 0;
  if (show) {
    for (const e of enemies) {
      if (!e || e.boss || e.dead || e.hp <= 0 || (e.hp >= e.maxHp * .999 && !e.mini && e !== lockTgt)) continue;
      let node = ehpPool[used];
      if (!node) {
        const el = document.createElement('div'); el.className = 'ehp';
        const bar = document.createElement('i'); el.appendChild(bar);
        ehpLayer.appendChild(el); node = { el, bar }; ehpPool.push(node);
      }
      tv.set(e.x, e.y + (e.mini ? 4.3 : 2.9), e.z).project(camera);
      if (tv.z > 1 || tv.x < -1.1 || tv.x > 1.1 || tv.y < -1.1 || tv.y > 1.1) { node.el.style.display = 'none'; continue; }
      node.el.style.display = 'block';
      node.el.style.width = (e.mini ? 74 : 52) + 'px';
      node.bar.style.width = clamp(e.hp / e.maxHp * 100, 0, 100) + '%';
      node.bar.style.background = e.mini ? 'linear-gradient(90deg,#ffd23f,#ff7a3a)' : (e === lockTgt ? 'linear-gradient(90deg,#ffd76a,#ff5470)' : 'linear-gradient(90deg,#ff4d6a,#ff9a5a)');
      node.el.style.transform = `translate(${(tv.x * .5 + .5) * innerWidth}px,${(-tv.y * .5 + .5) * innerHeight}px) translate(-50%,-100%)`;
      used++;
    }
  }
  for (let i = used; i < ehpPool.length; i++) ehpPool[i].el.style.display = 'none';
}
const fts = [], tv = new THREE.Vector3();
function floatText(x, y, z, txt, color, size = 20) {
  const d = document.createElement('div'); d.className = 'ft'; d.textContent = txt; d.style.color = color; d.style.fontSize = size + 'px';
  ftLayer.appendChild(d); fts.push({ d, x, y, z, life: .9 });
  if (fts.length > 40) fts.shift().d.remove();
}
function updateFloatTexts(dt) {
  for (let i = fts.length - 1; i >= 0; i--) {
    const f = fts[i]; f.life -= dt; f.y += 1.3 * dt;
    if (f.life <= 0) { f.d.remove(); fts.splice(i, 1); continue; }
    tv.set(f.x, f.y, f.z).project(camera);
    if (tv.z > 1) { f.d.style.opacity = 0; continue; }
    f.d.style.opacity = Math.min(1, f.life / .5);
    f.d.style.transform = `translate(${(tv.x * .5 + .5) * innerWidth}px,${(-tv.y * .5 + .5) * innerHeight}px) translate(-50%,-50%)`;
  }
}

// ================= الصوت =================
let AC = null, musicG = null, sfxG = null, mstep = 0, _muted = false, _savedVol = { music: 40, sfx: 70 };
function initAudio() {
  if (AC) { if (AC.state === 'suspended') AC.resume(); return; }
  try { AC = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return; }
  musicG = AC.createGain(); sfxG = AC.createGain(); musicG.connect(AC.destination); sfxG.connect(AC.destination);
  applyVol(); startAmbient(); _setInterval(musicTick, 260); _setInterval(ambTick, 300);
}
function toggleMute() {
  initAudio();
  _muted = !_muted;
  if (_muted) { _savedVol = { music: S.set.music, sfx: S.set.sfx }; S.set.music = 0; S.set.sfx = 0; }
  else { S.set.music = _savedVol.music || 40; S.set.sfx = _savedVol.sfx || 70; }
  applyVol();
  const qb = $('qBtnMute'); if (qb) qb.textContent = _muted ? '🔇' : '🔊';
  if ($('setMusic')) $('setMusic').value = S.set.music;
  if ($('setSfx')) $('setSfx').value = S.set.sfx;
}
function applyVol() { if (!AC) return; musicG.gain.value = S.set.music / 100 * .3; sfxG.gain.value = S.set.sfx / 100; if (ambG) ambG.gain.value = S.set.sfx / 100 * .6; }
function tone(f, d, type = 'sine', v = .12, slide = 0, dest = null) {
  if (!AC || AC.state !== 'running') return;
  const o = AC.createOscillator(), g = AC.createGain(), t = AC.currentTime;
  o.type = type; o.frequency.setValueAtTime(f, t);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, slide), t + d);
  g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.0001, t + d);
  o.connect(g); g.connect(dest || sfxG); o.start(t); o.stop(t + d + .02);
}
const NOTES = [220, 246.9, 261.6, 329.6, 392, 440, 523.3];
const PAT = [0, 2, 4, 5, 4, 2, 3, 1, 0, 2, 4, 6, 5, 4, 2, 3];
const sfx = {
  swing: () => tone(320, .14, 'sawtooth', .05, 90),
  hit: () => { tone(150, .12, 'square', .1, 60); tone(900, .05, 'triangle', .06); },
  coin: () => { tone(988, .08, 'square', .04); setTimeout(() => tone(1319, .12, 'square', .04), 60); },
  hurt: () => tone(130, .3, 'sawtooth', .14, 50),
  roll: () => tone(200, .18, 'sine', .08, 480),
  roar: () => tone(75, .9, 'sawtooth', .18, 40),
  fire: () => tone(520, .22, 'sawtooth', .05, 160),
  wave: () => [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => tone(f, .22, 'triangle', .1), i * 90)),
  buy: () => { tone(660, .1, 'square', .05); setTimeout(() => tone(990, .15, 'square', .05), 90); },
  die: () => tone(220, 1.1, 'sawtooth', .16, 40)
};

// ================= الشخصية =================
function buildWeapon(item) {
  const t = item && item.type || 'sword', r = item ? item.r : 0, col = RAR[r].col, g = new THREE.Group();
  const bm = mat(col, { r: .2, m: .8, e: col, ei: r >= 2 ? .7 : .12 }), gold = mat(0xc9a227, { m: .8, r: .3 }), wood = mat(0x4a2e1a, { r: .8 });
  let tipY = 1;
  const blade = (L, w, y0) => {
    const sh = new THREE.Shape(); sh.moveTo(-w, 0); sh.lineTo(-w, L); sh.lineTo(0, L + .22); sh.lineTo(w, L); sh.lineTo(w, 0); sh.closePath();
    const bg = new THREE.ExtrudeGeometry(sh, { depth: .025, bevelEnabled: false }); bg.translate(0, 0, -.0125);
    return M(bg, bm, 0, y0, 0);
  };
  if (t === 'sword') {
    const L = .9 + r * .1, w = .05 + r * .015;
    g.add(M(cyl(.03, .03, .3, 10), wood)); g.add(M(sph(.05), gold, 0, -.17, 0));
    const gd = M(cap(.035, .32), gold, 0, .17, 0); gd.rotation.z = Math.PI / 2; g.add(gd);
    g.add(blade(L, w, .2)); tipY = .2 + L + .1;
    if (r >= 3) for (const s of [-1, 1]) { const wg = M(cone(.06, .35, 8), bm, s * .2, .2, 0); wg.rotation.z = -s * 1.2; g.add(wg); }
    if (r === 4) for (let i = 0; i < 3; i++) g.add(M(cone(.05, .3, 8), bm, 0, .6 + i * .3, .04));
  } else if (t === 'dagger') {
    const L = .48 + r * .05, w = .045 + r * .008;
    g.add(M(cyl(.028, .028, .22, 10), wood)); g.add(M(sph(.04), gold, 0, -.13, 0));
    const gd = M(cap(.03, .2), gold, 0, .13, 0); gd.rotation.z = Math.PI / 2; g.add(gd);
    g.add(blade(L, w, .14)); tipY = .14 + L + .1;
    if (r >= 3) { const b2 = blade(L * .6, w * .8, .14); b2.position.x = .08; b2.rotation.z = -.15; g.add(b2); }
  } else if (t === 'axe') {
    g.add(M(cyl(.035, .035, 1.4, 10), wood, 0, .55, 0)); g.add(M(sph(.05), gold, 0, -.17, 0));
    const hs = new THREE.Shape(); hs.moveTo(0, .0); hs.lineTo(.2, .08); hs.lineTo(.55 + r * .04, .3); hs.lineTo(.6 + r * .04, -.2); hs.lineTo(.2, -.12); hs.lineTo(0, -.1); hs.closePath();
    const hg = new THREE.ExtrudeGeometry(hs, { depth: .05, bevelEnabled: false }); hg.translate(0, 0, -.025);
    const head = M(hg, bm, .03, 1.0, 0); g.add(head);
    if (r >= 2) { const h2 = M(hg, bm, -.03, 1.0, 0); h2.scale.x = -1; g.add(h2); }
    g.add(M(cone(.06, .3, 8), bm, 0, 1.35, 0)); tipY = 1.4;
  } else if (t === 'spear') {
    g.add(M(cyl(.03, .03, 2.1, 10), wood, 0, .75, 0)); g.add(M(sph(.05), gold, 0, -.3, 0));
    g.add(M(cone(.09 + r * .01, .55 + r * .05, 10), bm, 0, 1.95, 0));
    const gd = M(cap(.03, .22), gold, 0, 1.66, 0); gd.rotation.z = Math.PI / 2; g.add(gd);
    if (r >= 3) for (const s of [-1, 1]) { const wg = M(cone(.05, .3, 8), bm, s * .13, 1.72, 0); wg.rotation.z = -s * .6; g.add(wg); }
    tipY = 2.3;
  } else {
    g.add(M(cyl(.04, .04, 1.2, 10), wood, 0, .45, 0)); g.add(M(sph(.06), gold, 0, -.17, 0));
    const hd = M(new THREE.BoxGeometry(.55 + r * .03, .4, .4), bm, 0, 1.1, 0); g.add(hd);
    for (const s of [-1, 1]) g.add(M(new THREE.BoxGeometry(.06, .46, .46), gold, s * .22, 1.1, 0));
    if (r >= 3) for (const s of [-1, 1]) { const sp = M(cone(.07, .2, 8), bm, s * (.34 + r * .015), 1.1, 0); sp.rotation.z = -s * Math.PI / 2; g.add(sp); }
    tipY = 1.4;
  }
  const tip = new THREE.Object3D(); tip.position.set(0, tipY, 0); g.add(tip);
  if (r >= 2) { const light = new PL(col, [0, 0, .8, 1.3, 2.4][r], 7); light.position.set(0, tipY * .6, 0); g.add(light); }
  return { g, tip };
}

function buildHero(look, wItem, auraN) {
  const root = new THREE.Group(), body = new THREE.Group(), inner = new THREE.Group();
  body.position.y = 1; inner.position.y = -1; body.add(inner); root.add(body);
  const cl = look.cloth, skin = mat(SKIN[look.skin], { r: .8 }), accentC = CAPEC[look.cape] ?? 0xc0392b;
  const PAL = [
    { armor: 0x3b4861, plate: 0xb6c4db, trim: 0xf2c95c, under: 0x1e2536, boot: 0x262b38, shiny: true },   // فارس الفولاذ
    { armor: 0x1f2136, plate: 0x35395c, trim: accentC, under: 0x141524, boot: 0x1a1826, shiny: true },    // محارب الظل
    { armor: 0xded5c0, plate: 0xefe7d4, trim: 0xe0b248, under: 0x3e352c, boot: 0x3b2c20, shiny: false }   // فارس الصحراء
  ][cl] || { armor: 0x3b4861, plate: 0xb6c4db, trim: 0xf2c95c, under: 0x1e2536, boot: 0x262b38, shiny: true };

  const armorM = mat(PAL.armor, { shiny: PAL.shiny, sh: 55, sp: 0x556688 });
  const plateM = mat(PAL.plate, { shiny: PAL.shiny, sh: 85, sp: 0x99aacc });
  const trimM = mat(PAL.trim, { shiny: true, sh: 90, sp: 0xffe6a0 });
  const accentM = mat(accentC, { shiny: true, sh: 60, sp: 0xffffff });
  const coreM = mat(accentC, { e: accentC, ei: 1.5 });
  const underM = mat(PAL.under);
  const bootM = mat(PAL.boot, { shiny: cl !== 2, sh: 35, sp: 0x555566 });
  const strapM = mat(0x3a2518);
  const hairM = mat(HAIRC[look.hairColor]);
  const eyeGlowM = mat(cl === 1 ? accentC : 0x7fe8ff, { e: cl === 1 ? accentC : 0x4ad8ff, ei: 1.8 });

  // ---- الساقان الرياضيتان مع الدروع والأحذية ----
  const mkLeg = side => {
    const p = new THREE.Group(); p.position.set(side * .15, .98, 0);
    // فخذ قوي
    const thigh = M(cyl(.115, .095, .44, 8), underM, 0, -.22, 0); p.add(thigh);
    // درع فخذ خارجي
    const tPlate = M(new THREE.BoxGeometry(.09, .28, .18), cl === 1 ? armorM : plateM, side * .09, -.22, .01); p.add(tPlate);
    // ركبة حادة
    const knee = M(new THREE.BoxGeometry(.13, .13, .13), plateM, 0, -.44, .055); knee.rotation.x = Math.PI / 4; p.add(knee);
    p.add(M(new THREE.BoxGeometry(.06, .06, .04), trimM, 0, -.44, .115));
    // ساق مدرّعة (greave)
    const shin = M(cyl(.105, .085, .38, 8), cl === 1 ? armorM : plateM, 0, -.67, 0); p.add(shin);
    p.add(M(new THREE.BoxGeometry(.05, .34, .04), trimM, 0, -.67, .095));
    // حذاء قتالي حاد الزوايا
    const boot = M(new THREE.BoxGeometry(.16, .13, .29), bootM, 0, -.91, .06); p.add(boot);
    const toe = M(new THREE.BoxGeometry(.13, .09, .1), plateM, 0, -.92, .19); toe.rotation.x = .2; p.add(toe);
    return p;
  };
  const legL = mkLeg(-1), legR = mkLeg(1);
  inner.add(legL, legR);

  // ---- الحوض والحزام ----
  const pelvis = M(cyl(.22, .19, .24, 8), underM, 0, .98, 0); pelvis.scale.z = .78; inner.add(pelvis);
  const belt = M(new THREE.BoxGeometry(.48, .1, .34), strapM, 0, 1.04, 0); inner.add(belt);
  const buckle = M(new THREE.BoxGeometry(.12, .12, .05), trimM, 0, 1.04, .175); inner.add(buckle);
  inner.add(M(new THREE.BoxGeometry(.06, .06, .02), coreM, 0, 1.04, .2));
  // صفائح جانبية للحوض (بدون رداء خلفي)
  for (const s of [-1, 1]) {
    const hip = M(new THREE.BoxGeometry(.07, .28, .24), cl === 2 ? accentM : plateM, s * .25, .92, 0);
    hip.rotation.z = s * -.18; inner.add(hip);
    const hipTrim = M(new THREE.BoxGeometry(.08, .05, .25), trimM, s * .26, .8, 0);
    hipTrim.rotation.z = s * -.18; inner.add(hipTrim);
  }
  if (cl === 0) {
    // شريحة أمامية قصيرة فخمة (بدون رداء بالخلف)
    const tab = M(new THREE.BoxGeometry(.19, .36, .03), accentM, 0, .82, .18); inner.add(tab);
    inner.add(M(new THREE.BoxGeometry(.2, .05, .038), trimM, 0, .65, .18));
  } else if (cl === 2) {
    const sash = M(new THREE.BoxGeometry(.5, .08, .355), accentM, 0, 1.0, 0); inner.add(sash);
  }

  // ---- الجذع على شكل V بطولي ----
  const waist = M(cyl(.24, .2, .32, 8), underM, 0, 1.24, 0); waist.scale.z = .76; inner.add(waist);
  const chest = M(new THREE.CylinderGeometry(.32, .23, .42, 8), cl === 1 ? armorM : plateM, 0, 1.54, 0);
  chest.scale.z = .74; chest.rotation.y = Math.PI / 8; inner.add(chest);
  // تفاصيل صدر أمامية وخلفية أنيقة (بدون عباءة)
  const sternum = M(new THREE.BoxGeometry(.08, .34, .06), trimM, 0, 1.53, .22); inner.add(sternum);
  const core = M(new THREE.OctahedronGeometry(.065), coreM, 0, 1.56, .255); inner.add(core);
  // حزام متقاطع وتفاصيل ظهر مشدود (يظهر بشكل واضح وجميل من الخلف)
  for (const s of [-1, 1]) {
    const strapF = M(new THREE.BoxGeometry(.055, .48, .04), strapM, s * .11, 1.44, .215); strapF.rotation.z = s * -.38; inner.add(strapF);
    const strapB = M(new THREE.BoxGeometry(.055, .5, .04), strapM, s * .1, 1.45, -.205); strapB.rotation.z = s * .36; inner.add(strapB);
    const bladePlate = M(new THREE.BoxGeometry(.16, .24, .05), armorM, s * .13, 1.58, -.215); bladePlate.rotation.y = s * -.12; inner.add(bladePlate);
  }
  const spine = M(new THREE.BoxGeometry(.06, .48, .05), trimM, 0, 1.44, -.215); inner.add(spine);
  inner.add(M(new THREE.OctahedronGeometry(.055), coreM, 0, 1.58, -.245));
  // ياقة مدرّعة (بدون رداء)
  const collar = M(new THREE.CylinderGeometry(.17, .23, .12, 8), cl === 1 ? accentM : armorM, 0, 1.78, 0);
  collar.scale.z = .86; inner.add(collar);
  inner.add(M(cyl(.08, .09, .14, 8), skin, 0, 1.84, 0));

  // ---- الأكتاف والأذرع القوية ----
  const mkArm = side => {
    const p = new THREE.Group(); p.position.set(side * .38, 1.66, 0);
    // كتف مدرّع حاد الطبقات (pauldron)
    const pBase = M(new THREE.BoxGeometry(.25, .17, .26), cl === 1 ? armorM : plateM, side * .03, .06, 0);
    pBase.rotation.z = side * -.28; p.add(pBase);
    const pTrim = M(new THREE.BoxGeometry(.27, .045, .28), cl === 1 ? accentM : trimM, side * .04, .01, 0);
    pTrim.rotation.z = side * -.28; p.add(pTrim);
    if (cl === 0) {
      const spike = M(cone(.05, .16, 4), trimM, side * .13, .15, 0); spike.rotation.z = side * -.55; p.add(spike);
    }
    // عضد
    p.add(M(cyl(.085, .072, .28, 7), underM, side * .01, -.16, 0));
    // ساعد مدرّع (gauntlet)
    p.add(M(cyl(.086, .074, .26, 7), cl === 1 ? armorM : plateM, side * .01, -.42, 0));
    p.add(M(new THREE.BoxGeometry(.095, .05, .12), trimM, side * .01, -.31, 0));
    if (cl === 1) p.add(M(new THREE.BoxGeometry(.04, .16, .04), coreM, side * .085, -.42, 0));
    // قبضة اليد
    p.add(M(new THREE.BoxGeometry(.11, .12, .11), bootM, side * .01, -.6, 0));
    return p;
  };
  const armL = mkArm(-1), armR = mkArm(1);
  inner.add(armL, armR);

  // ---- الرأس البطولي (نِسب واقعية بدون شكل دمية أو خدود وردية) ----
  const headG = new THREE.Group(); headG.position.set(0, 1.93, 0); inner.add(headG);
  const skull = M(new THREE.SphereGeometry(.175, 10, 8), skin, 0, .14, 0); skull.scale.set(.94, 1.04, 1.02); headG.add(skull);
  // فك منحوت أكثر جدية
  const jaw = M(new THREE.BoxGeometry(.22, .13, .18), skin, 0, .05, .03); jaw.rotation.x = .08; headG.add(jaw);
  // عيون حادة تحت حاجب محدّد
  for (const s of [-1, 1]) {
    const eye = M(new THREE.BoxGeometry(.06, .022, .02), cl === 1 ? eyeGlowM : mat(0x181c28), s * .065, .145, .162);
    eye.rotation.z = s * -.12; headG.add(eye);
    const brow = M(new THREE.BoxGeometry(.078, .02, .028), hairM, s * .068, .178, .168);
    brow.rotation.z = s * -.18; headG.add(brow);
  }
  const nose = M(new THREE.BoxGeometry(.032, .065, .045), mat(new THREE.Color(SKIN[look.skin]).multiplyScalar(.88).getHex()), 0, .115, .172); headG.add(nose);

  // ---- الخوذة / الشعر / الشماغ (بدون ذيل/عباءة طويلة خلفية) ----
  if (cl === 0) {
    // خوذة فارس مفتوحة الوجه أنيقة مع تاج وحدّ علوي
    const dome = M(new THREE.SphereGeometry(.192, 10, 7, 0, TAU, 0, Math.PI * .54), plateM, 0, .16, -.01); headG.add(dome);
    const rim = M(new THREE.TorusGeometry(.188, .02, 5, 14), trimM, 0, .185, 0); rim.rotation.x = Math.PI / 2 - .08; headG.add(rim);
    const visor = M(new THREE.BoxGeometry(.032, .13, .055), trimM, 0, .205, .18); headG.add(visor);
    for (const s of [-1, 1]) {
      const cheekG = M(new THREE.BoxGeometry(.04, .14, .14), armorM, s * .17, .07, .05); headG.add(cheekG);
    }
    const crest = M(new THREE.BoxGeometry(.05, .11, .28), accentM, 0, .355, -.02); headG.add(crest);
  } else if (cl === 1) {
    // عصابة رأس قتالية وقناع سفلي لمحارب الظل
    const mask = M(new THREE.BoxGeometry(.25, .1, .16), underM, 0, .055, .06); headG.add(mask);
    const band = M(new THREE.TorusGeometry(.184, .022, 5, 14), accentM, 0, .21, -.005); band.rotation.x = Math.PI / 2 - .08; headG.add(band);
    headG.add(M(new THREE.BoxGeometry(.06, .045, .025), trimM, 0, .215, .178));
  } else {
    // عمامة/شماغ مرتّب حول الرأس بدون ذيل خلف الظهر
    const wrap = M(new THREE.SphereGeometry(.205, 10, 7, 0, TAU, 0, Math.PI * .52), mat(0xf4eee0), 0, .17, -.01); headG.add(wrap);
    const eqal = M(new THREE.TorusGeometry(.192, .026, 5, 14), mat(0x1e1a18), 0, .235, -.005); eqal.rotation.x = Math.PI / 2 - .08; headG.add(eqal);
    const band = M(new THREE.TorusGeometry(.198, .016, 5, 14), trimM, 0, .205, -.005); band.rotation.x = Math.PI / 2 - .08; headG.add(band);
  }
  // الشعر (يظهر في محارب الظل وتحت الخوذة بشكل خفيف)
  if (look.hair > 0 && cl !== 2) {
    if (cl === 1) {
      const topH = M(new THREE.SphereGeometry(.19, 10, 7, 0, TAU, 0, Math.PI * .5), hairM, 0, .165, -.015); headG.add(topH);
      // خصل أمامية حادة (spiky stylized hair)
      for (let i = -2; i <= 2; i++) {
        const spk = M(cone(.05, .15, 4), hairM, i * .06, .31, .09 - Math.abs(i) * .02);
        spk.rotation.x = -.55; spk.rotation.z = -i * .18; headG.add(spk);
      }
    }
    if (look.hair === 2 && cl === 1) {
      const back = M(new THREE.BoxGeometry(.26, .22, .12), hairM, 0, .06, -.15); headG.add(back);
    } else if (look.hair === 3) {
      const bun = M(sph(.075, 7, 6), hairM, 0, .24, -.2); headG.add(bun);
    }
  }

  // ---- السلاح ----
  const wp = buildWeapon(wItem), wg = wp.g; wg.position.set(.01, -.6, .03); wg.rotation.x = Math.PI / 2; armR.add(wg);

  // ---- هالة إنجاز الدنجن (خفيفة) ----
  const aura = new THREE.Group();
  for (let i = 0; i < Math.min(auraN, 2); i++) {
    const t = new THREE.Mesh(new THREE.TorusGeometry(.56 + i * .1, .02, 5, 22), new THREE.MeshBasicMaterial({ color: 0xffd76a, transparent: true, opacity: .65 }));
    t.rotation.x = Math.PI / 2; t.position.y = .12 + i * .35; aura.add(t);
  }
  inner.add(aura);
  root.scale.setScalar((look.height / 100) * 1.06);
  return { root, body, legL, legR, armL, armR, cape: null, tip: wp.tip, aura, head: headG };
}

// ================= الوحوش =================
function eyeMat(c) { return mat(c, { e: c, ei: 2.5 }); }
function bSpider() {
  const g = new THREE.Group(), m = mat(0x2a1838, { r: .5 }), eye = eyeMat(0xff2020);
  const b = M(sph(.55), m, 0, .8, 0); b.scale.set(1, .85, 1.3); g.add(b);
  const ab = M(sph(.45), mat(0x3a1a4a, { r: .5 }), 0, .95, -.75); ab.scale.set(1, .9, 1.2); g.add(ab);
  g.add(M(sph(.12), mat(0xff3366, { e: 0xaa1144 }), 0, 1.3, -.8));
  g.add(M(sph(.3), m, 0, .85, .7));
  [[-.1, .95, .96], [.1, .95, .96], [-.18, .9, .93], [.18, .9, .93]].forEach(p => g.add(M(sph(.055), eye, p[0], p[1], p[2])));
  const legs = [];
  for (let i = 0; i < 8; i++) {
    const s = i < 4 ? 1 : -1, k = i % 4, p = new THREE.Group(); p.position.set(s * .4, .8, (k - 1.5) * .38);
    const u = M(cyl(.045, .04, .8, 8), m, s * .34, .22, 0); u.rotation.z = -s * 1.0;
    const l = M(cyl(.04, .025, .9, 8), m, s * .8, 0, 0); l.rotation.z = s * (Math.PI + .29);
    p.add(u, l); g.add(p); legs.push(p);
  }
  return { g, anim: (e, t) => { legs.forEach((p, i) => { p.rotation.y = Math.sin(t * 14 + i * 1.3) * .35 * e.moving; p.rotation.z = Math.abs(Math.sin(t * 14 + i)) * .12 * e.moving; }); b.scale.y = e.state === 'wind' ? .85 + Math.sin(t * 40) * .08 : .85; } };
}
function bWolf() {
  const g = new THREE.Group(), m = mat(0x6b6b78, { r: .9 }), dk = mat(0x3a3a46, { r: .9 }), eye = eyeMat(0xff3030);
  const b = M(cap(.4, .9), m, 0, 1.0, 0); b.rotation.x = Math.PI / 2; g.add(b);
  const ch = M(sph(.45), m, 0, 1.08, .55); g.add(ch);
  const head = new THREE.Group(); head.position.set(0, 1.2, .95); g.add(head);
  head.add(M(sph(.32), m, 0, 0, 0));
  const sn = M(cone(.16, .45, 10), dk, 0, -.05, .4); sn.rotation.x = Math.PI / 2; head.add(sn);
  head.add(M(sph(.06), mat(0x111111), 0, -.03, .62));
  for (const s of [-1, 1]) { head.add(M(cone(.09, .26, 8), dk, s * .17, .3, -.05)); head.add(M(sph(.045), eye, s * .13, .08, .26)); }
  const legs = [];
  [[-.25, .55], [.25, .55], [-.25, -.55], [.25, -.55]].forEach(p => { const l = limb(.09, .55, dk, p[0], .95, p[1]); l.add(M(sph(.1), dk, 0, -.74, .05)); g.add(l); legs.push(l); });
  const tail = M(cap(.08, .5), m, 0, 1.1, -1.2); tail.rotation.x = -.8; g.add(tail);
  return { g, anim: (e, t) => { legs.forEach((l, i) => l.rotation.x = Math.sin(t * 13 + (i % 3 === 0 ? 0 : Math.PI)) * .7 * e.moving); head.rotation.x = e.state === 'wind' ? -.5 : 0; tail.rotation.z = Math.sin(t * 6) * .3; } };
}
function bSkeleton(bone = 0xe8e4d4, big = false) {
  const g = new THREE.Group(), bm = mat(bone, { r: .6 }), eye = eyeMat(big ? 0xb04dff : 0xff2a2a), blk = mat(0x080808);
  g.add(M(sph(.2), bm, 0, 1.0, 0));
  g.add(M(cyl(.04, .04, .75, 8), bm, 0, 1.35, 0));
  for (let i = 0; i < 4; i++) { const r = M(new THREE.TorusGeometry(.22 - i * .02, .025, 8, 18), bm, 0, 1.2 + i * .13, 0); r.rotation.x = Math.PI / 2; r.scale.y = .7; g.add(r); }
  g.add(M(sph(.21), bm, 0, 1.95, 0));
  const jaw = M(sph(.13), bm, 0, 1.8, .06); jaw.scale.y = .5; g.add(jaw);
  for (const s of [-1, 1]) { g.add(M(sph(.055), blk, s * .08, 1.97, .17)); g.add(M(sph(.025), eye, s * .08, 1.97, .2)); }
  const armL = limb(.04, .5, bm, -.3, 1.68, 0), armR = limb(.04, .5, bm, .3, 1.68, 0); g.add(armL, armR);
  const legL = limb(.05, .55, bm, -.12, 1.0, 0), legR = limb(.05, .55, bm, .12, 1.0, 0);
  for (const l of [legL, legR]) l.add(M(sph(.07), bm, 0, -.68, .06));
  g.add(legL, legR);
  let bow = null;
  if (!big) { bow = M(new THREE.TorusGeometry(.45, .02, 6, 16, Math.PI), mat(0x6b4a2a), 0, -.55, .15); bow.rotation.set(0, Math.PI / 2, 0); armL.add(bow); armL.rotation.x = -1.3; }
  return { g, armL, armR, anim: (e, t) => { legL.rotation.x = Math.sin(t * 8) * .6 * e.moving; legR.rotation.x = -Math.sin(t * 8) * .6 * e.moving; if (big) { armR.rotation.x = e.state === 'wind' ? -2.6 : Math.sin(t * 2) * .1; armL.rotation.x = Math.sin(t * 2 + 1) * .15; } else armR.rotation.x = e.state === 'wind' ? -.8 : 0; } };
}
function bZombie() {
  const g = new THREE.Group(), skin = mat(0x7fa868, { r: .8 }), shirt = mat(0x4a5a6a, { r: .9 }), pants = mat(0x3a3a44, { r: .9 });
  const torso = M(cap(.3, .5), shirt, 0, 1.35, 0); torso.scale.z = .8; torso.rotation.x = .15; g.add(torso);
  const head = new THREE.Group(); head.position.set(0, 1.95, .08); head.rotation.z = .2; g.add(head);
  head.add(M(sph(.26), skin, 0, 0, 0));
  const zh = M(sph(.28), mat(0x2a2218, { r: 1 }), 0, .08, -.06); zh.scale.set(1, .6, 1); head.add(zh);
  for (const s of [-1, 1]) head.add(M(sph(.04), eyeMat(0xffe14a), s * .1, .02, .23));
  head.add(M(sph(.07), mat(0x4a0a0a), 0, -.1, .22));
  const armL = limb(.1, .5, skin, -.38, 1.65, 0), armR = limb(.1, .5, skin, .38, 1.65, 0);
  armL.rotation.x = armR.rotation.x = -1.3; g.add(armL, armR);
  const legL = limb(.13, .55, pants, -.17, 1.0, 0), legR = limb(.13, .55, pants, .17, 1.0, 0); g.add(legL, legR);
  g.add(M(sph(.07), mat(0x8a1a1a), .18, 1.4, .22), M(sph(.06), mat(0x8a1a1a), -.2, 1.2, .2));
  return { g, anim: (e, t) => { legL.rotation.x = Math.sin(t * 5) * .5 * e.moving; legR.rotation.x = -Math.sin(t * 5) * .5 * e.moving; armL.rotation.x = -1.3 + Math.sin(t * 4) * .15; armR.rotation.x = -1.3 + Math.cos(t * 4) * .15 + (e.state === 'wind' ? -.9 : 0); head.rotation.z = .2 + Math.sin(t * 3) * .08; } };
}
function bDragon() {
  const g = new THREE.Group(), inner = new THREE.Group(); g.add(inner);
  const sc = mat(0xa3202a, { r: .45, m: .2 }), dk = mat(0x5a0f18, { r: .5 }), belly = mat(0xe8b25a, { r: .6 }), eye = eyeMat(0xffe14a);
  const body = M(cap(.85, 1.8), sc, 0, 0, 0); body.rotation.x = Math.PI / 2; inner.add(body);
  const bel = M(cap(.7, 1.6), belly, 0, -.25, .05); bel.rotation.x = Math.PI / 2; inner.add(bel);
  const neck = M(cap(.38, 1.1), sc, 0, .7, 1.7); neck.rotation.x = 1.0; inner.add(neck);
  const head = new THREE.Group(); head.position.set(0, 1.28, 2.62); inner.add(head);
  const hd = M(sph(.5), sc, 0, 0, 0); hd.scale.set(1, .8, 1.3); head.add(hd);
  const sn = M(cap(.24, .5), sc, 0, -.12, .75); sn.rotation.x = Math.PI / 2; head.add(sn);
  for (const s of [-1, 1]) { const h = M(cone(.09, .75, 8), dk, s * .26, .42, -.1); h.rotation.x = -.7; head.add(h); head.add(M(sph(.07), eye, s * .28, .12, .42)); }
  const tail = new THREE.Group(); tail.position.set(0, 0, -1.5); inner.add(tail);
  const tc = M(cone(.55, 3.0, 12), sc, 0, 0, -1.4); tc.rotation.x = -Math.PI / 2; tail.add(tc);
  const wsh = new THREE.Shape(); wsh.moveTo(0, 0); [[.8, 1.3], [1.8, 1.0], [2.4, 1.6], [3.2, .2], [2.6, -.3], [1.8, -.8], [1, -.7]].forEach(p => wsh.lineTo(p[0], p[1])); wsh.closePath();
  const wings = [];
  for (const s of [-1, 1]) {
    const pv = new THREE.Group(); pv.position.set(s * .7, .75, .2);
    const w = M(new THREE.ShapeGeometry(wsh), mat(0x7a1020, { r: .6, side: THREE.DoubleSide, e: 0x300408, ei: .8 }), 0, 0, 0); w.rotation.x = -Math.PI / 2; w.scale.set(s * 1.3, 1.3, 1.3);
    pv.add(w); inner.add(pv); wings.push({ pv, s });
  }
  [[-.6, 1], [.6, 1], [-.6, -1], [.6, -1]].forEach(p => { const l = limb(.22, .5, sc, p[0], -.3, p[1] * 1.0); inner.add(l); });
  for (let i = 0; i < 7; i++) { const sp2 = M(cone(.12, .45, 8), dk, 0, .9, 1.4 - i * .55); inner.add(sp2); }
  g.scale.setScalar(1.5);
  return { g, anim: (e, t) => { wings.forEach(w => w.pv.rotation.z = w.s * (Math.sin(t * 5) * .55)); inner.position.y = Math.sin(t * 2) * .15; tail.rotation.y = Math.sin(t * 2.5) * .35; head.rotation.x = e.state === 'dwind' ? -.4 : Math.sin(t * 1.5) * .05; } };
}
function bDino() {
  const g = new THREE.Group(), sk = mat(0x5a6b3a, { r: .75 }), ar = mat(0x3a3a46, { r: .4, m: .6 }), li = mat(0xb8c08a, { r: .8 });
  const body = M(sph(1.2), sk, 0, 2.3, 0); body.scale.set(1, 1.05, 1.7); g.add(body);
  const neck = M(cap(.6, .8), sk, 0, 3.0, 1.7); neck.rotation.x = .9; g.add(neck);
  const head = new THREE.Group(); head.position.set(0, 3.6, 2.5); g.add(head);
  const hd = M(sph(.8), sk, 0, 0, 0); hd.scale.set(.9, .85, 1.5); head.add(hd);
  const jaw = M(sph(.6), li, 0, -.5, .3); jaw.scale.set(.85, .4, 1.6); head.add(jaw);
  for (let i = 0; i < 6; i++) { const th = M(cone(.07, .3, 6), mat(0xffffff), (i % 2 ? .22 : -.22), -.32, .5 + Math.floor(i / 2) * .3); th.rotation.x = Math.PI; head.add(th); }
  for (const s of [-1, 1]) { head.add(M(sph(.1), eyeMat(0xffd000), s * .45, .2, .45)); const hr = M(cone(.12, .5, 8), ar, s * .35, .6, .1); hr.rotation.x = -.5; head.add(hr); }
  for (let i = 0; i < 7; i++) { const pl = M(cone(.4, 1.0, 8), ar, 0, 3.55 - i * .09, 1.4 - i * .55); pl.scale.x = .7; g.add(pl); }
  for (const s of [-1, 1]) { const a = limb(.14, .45, sk, s * .85, 2.4, 1.5); a.rotation.x = -.6; g.add(a); g.add(M(cone(.2, .7, 8), ar, s * 1.15, 3.0, .2)); }
  const legs = [];
  for (const s of [-1, 1]) { const l = limb(.42, 1.0, sk, s * .85, 1.9, -.1); const ft2 = M(sph(.5), sk, 0, -1.9, .3); ft2.scale.set(1, .6, 1.4); l.add(ft2); g.add(l); legs.push(l); }
  const tail = new THREE.Group(); tail.position.set(0, 2.2, -1.8); g.add(tail);
  const tc = M(cone(.85, 4, 12), sk, 0, 0, -2.0); tc.rotation.x = -Math.PI / 2; tail.add(tc);
  g.scale.setScalar(1.4);
  return { g, anim: (e, t) => { legs[0].rotation.x = Math.sin(t * 5) * .5 * e.moving; legs[1].rotation.x = -Math.sin(t * 5) * .5 * e.moving; tail.rotation.y = Math.sin(t * 2) * .25; head.rotation.x = e.state === 'cwind' ? .4 : e.state === 'stun' ? .5 + Math.sin(t * 15) * .1 : Math.sin(t * 1.5) * .05; g.position.y = 0; } };
}
function bGolem() {
  const g = new THREE.Group(), rk = mat(0x716c7e, { r: .95, flat: true }), moss = mat(0x4a7a3a, { r: 1 });
  const tor = M(sph(1.1, 14, 10), rk, 0, 3.0, 0); tor.scale.set(1.3, 1.5, 1.0); g.add(tor);
  const core = M(new THREE.OctahedronGeometry(.5), mat(0xff8a2a, { e: 0xff6a10, ei: 3 }), 0, 3.2, .95); core.scale.y = 1.4; g.add(core);
  g.add(M(sph(.55, 12, 9), rk, 0, 4.95, .1));
  for (const s of [-1, 1]) g.add(M(sph(.1), eyeMat(0xff8a2a), s * .22, 5.0, .6));
  const arms = [];
  for (const s of [-1, 1]) { g.add(M(sph(.7, 12, 9), rk, s * 1.65, 4.0, 0)); const a = limb(.4, 1.3, rk, s * 1.65, 4.0, 0); a.add(M(sph(.65, 12, 9), rk, 0, -2.3, 0)); g.add(a); arms.push(a); }
  const legs = [];
  for (const s of [-1, 1]) { const l = limb(.5, 1.0, rk, s * .65, 1.9, 0); const ft2 = M(sph(.6, 12, 9), rk, 0, -2.0, .2); ft2.scale.set(1, .55, 1.3); l.add(ft2); g.add(l); legs.push(l); }
  [[.8, 4.1, .6], [-1.1, 3.4, .5], [.2, 2.4, .9]].forEach(p => g.add(M(sph(.3, 8, 6), moss, p[0], p[1], p[2])));
  g.scale.setScalar(1.2);
  return { g, anim: (e, t) => { legs[0].rotation.x = Math.sin(t * 3) * .35 * e.moving; legs[1].rotation.x = -Math.sin(t * 3) * .35 * e.moving; const up = e.state === 'gwind'; arms[0].rotation.x = up ? -2.8 : Math.sin(t * 3) * .2 * e.moving - .1; arms[1].rotation.x = up ? -2.8 : -Math.sin(t * 3) * .2 * e.moving - .1; core.scale.setScalar(1 + Math.sin(t * 4) * .15); } };
}
function bKing() {
  const sk = bSkeleton(0xcdd0e8, true), g = sk.g, gold = mat(0xffd23f, { m: .8, r: .3, e: 0x553300 });
  const crown = M(new THREE.TorusGeometry(.2, .035, 8, 20), gold, 0, 2.17, 0); crown.rotation.x = Math.PI / 2; g.add(crown);
  for (let i = 0; i < 5; i++) { const a = i / 5 * TAU; g.add(M(cone(.045, .22, 6), gold, Math.sin(a) * .2, 2.3, Math.cos(a) * .2)); }
  const robe = M(cyl(.33, .55, 1.1, 18, 1), mat(0x2a1850, { r: .8, side: THREE.DoubleSide }), 0, .65, 0); g.add(robe);
  const capeG = new THREE.PlaneGeometry(.95, 1.5, 1, 4); capeG.translate(0, -.75, 0);
  const cp = new THREE.Group(); cp.position.set(0, 1.85, -.25); cp.add(new THREE.Mesh(capeG, mat(0x5a1fa0, { side: THREE.DoubleSide, r: .8, e: 0x1a0540, ei: .6 }))); g.add(cp);
  const sw = new THREE.Group(); sw.position.set(0, -.6, 0); sw.rotation.x = Math.PI / 2;
  sw.add(M(cyl(.04, .04, .35, 8), mat(0x222222), 0, 0, 0));
  sw.add(M(new THREE.BoxGeometry(.14, 1.5, .04), mat(0x2a1850, { e: 0xa030ff, ei: 1.5, m: .8, r: .3 }), 0, .95, 0));
  sk.armR.add(sw);
  const aura = M(sph(1.4, 16, 12), mat(0xa030ff, { e: 0xa030ff, ei: .6, tr: true, op: .12 }), 0, 1.4, 0); aura.castShadow = false; g.add(aura);
  g.scale.setScalar(2.2);
  const base = sk.anim;
  return { g, anim: (e, t) => { base(e, t); cp.rotation.x = .15 + e.moving * .4 + Math.sin(t * 3) * .08; aura.scale.setScalar(1 + Math.sin(t * 2) * .08); } };
}

const ET = {
  spider: { hp: 40, dmg: 6, spd: 5.2, r: .8, reach: 1.7, gold: 2, atkCd: .9, build: bSpider, col: 0x8a2a8a },
  wolf: { hp: 70, dmg: 9, spd: 6.4, r: .9, reach: 1.9, gold: 3, atkCd: 1.0, build: bWolf, col: 0x8a8a9a },
  skeleton: { hp: 60, dmg: 8, spd: 3.2, r: .6, reach: 0, gold: 4, atkCd: 2.2, build: () => bSkeleton(), col: 0xe8e4d4 },
  zombie: { hp: 170, dmg: 14, spd: 2.2, r: .85, reach: 1.9, gold: 5, atkCd: 1.3, build: bZombie, col: 0x7fa868 },
  dragon: { spd: 5, build: bDragon, boss: true, col: 0xff5a2a },
  dino: { spd: 4, build: bDino, boss: true, col: 0x9ab04a },
  golem: { spd: 2.6, build: bGolem, boss: true, col: 0xff8a2a },
  king: { spd: 3.4, build: bKing, boss: true, col: 0xb04dff }
};



// ================= العالم: خامات وسماء وجزر عائمة =================
const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const pick = a => a[Math.floor(Math.random() * a.length)];
const aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
function canvasTex(w, h, draw, rep = 0) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = aniso;
  if (rep) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rep, rep); } return t;
}
function rrect(x, a, b, w, h, r) { x.beginPath(); x.moveTo(a + r, b); x.arcTo(a + w, b, a + w, b + h, r); x.arcTo(a + w, b + h, a, b + h, r); x.arcTo(a, b + h, a, b, r); x.arcTo(a, b, a + w, b, r); x.closePath(); }
// أرضية مرصوفة بالحجر
const cobbleTex = canvasTex(512, 512, (x, w, h) => {
  x.fillStyle = '#7a7690'; x.fillRect(0, 0, w, h); const n = 8, s = w / n;
  for (let j = 0; j < n; j++) { const off = (j % 2) * s / 2; for (let i = -1; i <= n; i++) {
    const px = i * s + off + rand(-3, 3), py = j * s + rand(-3, 3), g = Math.floor(rand(190, 250));
    x.fillStyle = `rgb(${g},${g - 3},${g + 9})`; rrect(x, px + 3, py + 3, s - 6, s - 6, 13); x.fill();
    x.fillStyle = 'rgba(255,255,255,.16)'; rrect(x, px + 6, py + 6, s - 16, (s - 12) * .38, 10); x.fill();
    x.fillStyle = 'rgba(0,0,0,.10)'; rrect(x, px + 6, py + s * .62, s - 16, s * .3, 10); x.fill(); } }
  for (let k = 0; k < 1200; k++) { x.fillStyle = `rgba(${Math.random() < .5 ? '0,0,0' : '255,255,255'},.07)`; x.fillRect(rand(0, w), rand(0, h), rand(1, 3), rand(1, 3)); }
}, 10);
stoneMat.map = cobbleTex; stoneMat.bumpMap = cobbleTex; stoneMat.bumpScale = 1.6; stoneMat.needsUpdate = true;

// توهج ناعم (لا يكلّف إضاءة حقيقية)
function glowSprite(col, size, op = .8) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: dotTex, color: col, transparent: true, opacity: op, blending: THREE.AdditiveBlending, depthWrite: false }));
  s.scale.setScalar(size); s.userData.base = size; return s;
}
const starTex = canvasTex(64, 64, (x) => {
  const g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(.25, 'rgba(255,255,255,.5)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g; x.fillRect(0, 0, 64, 64); x.fillStyle = 'rgba(255,255,255,.9)';
  x.beginPath(); x.moveTo(32, 0); x.lineTo(36, 28); x.lineTo(64, 32); x.lineTo(36, 36); x.lineTo(32, 64); x.lineTo(28, 36); x.lineTo(0, 32); x.lineTo(28, 28); x.closePath(); x.fill();
});

// شمس وهالة
const sunDisc = glowSprite(0xffd9a0, 90, .9); sunDisc.material.fog = false; sunDisc.position.set(170, 95, 90); scene.add(sunDisc);
const sunHalo = glowSprite(0xffb070, 260, .28); sunHalo.material.fog = false; sunHalo.position.copy(sunDisc.position); scene.add(sunHalo);
sun.target.position.set(0, 0, 0); scene.add(sun.target);

// جزر عائمة بعيدة
const ISLC = [
  { g: 0x7fa08a, r: 0x5a4a6a, e: 0 }, { g: 0x4fa85a, r: 0x4a4a3a, e: 0 }, { g: 0x3a2a2a, r: 0x2a1a1a, e: 1 }, { g: 0xdff3ff, r: 0x7a9ac0, e: 0 }, { g: 0x74c460, r: 0x6a5a70, e: 0 }
];
const islGrass = mat(0x7fa08a, { r: 1, flat: true }), islRock = mat(0x5a4a6a, { r: 1, flat: true, e: 0xff3a10, ei: 0 });
const islands = [], worldAnim = [];
for (let i = 0; i < 9; i++) {
  const g = new THREE.Group(), s = rand(7, 16), a = i / 9 * TAU + rand(-.2, .2), d = rand(95, 150);
  const rock = M(cone(s, s * 1.5, 7), islRock, 0, -s * .75, 0); rock.rotation.x = Math.PI; rock.castShadow = false; g.add(rock);
  const top = M(cyl(s, s * .95, 1.2, 9), islGrass, 0, .3, 0); top.castShadow = false; g.add(top);
  const kind = i % 3;
  if (kind === 0) for (let k = 0; k < 3; k++) { const t = M(cone(1.4, 3.6, 7), mat(0x2f7a4a, { r: 1, flat: true, tint: 1 }), rand(-s * .5, s * .5), 2.4, rand(-s * .5, s * .5)); t.castShadow = false; t.userData.tree = 1; g.add(t); }
  else if (kind === 1) { for (let k = 0; k < 3; k++) { const p = M(cyl(.5, .6, rand(2, 4.5), 8), islGrass, rand(-s * .5, s * .5), 2, rand(-s * .5, s * .5)); p.castShadow = false; g.add(p); } }
  else { const h = M(new THREE.BoxGeometry(3, 2, 3), mat(0xe0cfb0, { r: 1, flat: true }), 0, 1.9, 0); h.castShadow = false; g.add(h); const ro = M(cone(2.5, 1.8, 4), mat(0xb84a3a, { r: 1, flat: true }), 0, 3.7, 0); ro.rotation.y = Math.PI / 4; ro.castShadow = false; g.add(ro); }
  g.position.set(Math.sin(a) * d, rand(-12, 30), Math.cos(a) * d); g.userData = { y0: g.position.y, p: rand(0, 6), sp: rand(.15, .35) };
  scene.add(g); islands.push(g);
}
function tintWorld(i) {
  const c = ISLC[i] || ISLC[0], B = BIOMES[i];
  islGrass.color.setHex(c.g); islRock.color.setHex(c.r); islRock.emissiveIntensity = c.e ? .6 : 0;
  sunDisc.material.color.setHex(B.sun); sunHalo.material.color.setHex(B.sun); sunDisc.visible = sunHalo.visible = i !== 2;
  crystals.forEach(cr => cr.visible = i !== 4);
  scene.fog.near = i === 4 ? 140 : 95; scene.fog.far = i === 4 ? 320 : 250;
}
function updateWorld2(dt, t) {
  islands.forEach(g => { g.position.y = g.userData.y0 + Math.sin(t * g.userData.sp + g.userData.p) * 1.6; g.rotation.y += dt * .02; });
}

if (!S.set.q5) { S.set.q5 = 1; S.set.quality = 0; }


// ================= الردهة (القاعدة الرئيسية) =================
const lobby = new THREE.Group(); lobby.visible = false; scene.add(lobby);
const stations = [], lobbyObs = [], lobbyLabels = [], portals = [];
const LOB = { smith: null, merch: null, anvil: null, water: null, orb: null, dummy: null };
const polar = (deg, r) => { const a = deg * Math.PI / 180; return [Math.sin(a) * r, -Math.cos(a) * r]; };
function faceCenter(g, x, z) { g.position.set(x, 0, z); g.rotation.y = Math.atan2(-x, -z); lobby.add(g); }
function frontOf(g, dist) { const a = g.rotation.y; return [g.position.x + Math.sin(a) * dist, g.position.z + Math.cos(a) * dist]; }
function addLabel(x, y, z, html) {
  const d = document.createElement('div'); d.className = 'lbl'; d.innerHTML = html; document.body.appendChild(d); _extraDom.push(d);
  const o = { x, y, z, d }; lobbyLabels.push(o); return o;
}
function addStation(id, x, z, r, label, act, extra = {}) { const s = { id, x, z, r, label, act, ...extra }; stations.push(s); return s; }

function buildNPC(kind) {
  const g = new THREE.Group(), smith = kind === 'smith';
  const skin = mat(smith ? 0xc98a5c : 0xd9a878, { r: .7 }), cloth = mat(smith ? 0x6a3a22 : 0x2f7a72, { r: .85 });
  const pants = mat(0x2a2a33, { r: .8 }), boot = mat(0x2a1a10, { r: .8 });
  const legL = limb(.13, .5, pants, -.16, .95, 0), legR = limb(.13, .5, pants, .16, .95, 0);
  for (const l of [legL, legR]) l.add(M(sph(.16), boot, 0, -.72, .05));
  g.add(legL, legR);
  const torso = M(cap(.3, .45), cloth, 0, 1.35, 0); torso.scale.z = .85; g.add(torso);
  const head = new THREE.Group(); head.position.set(0, 1.98, 0); g.add(head);
  head.add(M(sph(.25), skin));
  for (const s of [-1, 1]) head.add(M(sph(.03), mat(0x151515), s * .09, .03, .22));
  const armL = limb(.095, .45, cloth, -.4, 1.65, 0), armR = limb(.095, .45, cloth, .4, 1.65, 0);
  for (const a of [armL, armR]) a.add(M(sph(.1), skin, 0, -.62, 0));
  g.add(armL, armR);
  if (smith) {
    g.add(M(new THREE.BoxGeometry(.62, .85, .06), mat(0x3a2a1a, { r: .9 }), 0, 1.2, .27));
    const beard = M(cone(.2, .45, 10), mat(0x5a3a22, { r: .9 }), 0, -.22, .15); beard.rotation.x = Math.PI; head.add(beard);
    { const hr = M(sph(.255), mat(0x5a3a22, { r: .9 }), 0, .1, -.04); hr.scale.set(1, .55, 1); head.add(hr); }
    const band = M(new THREE.TorusGeometry(.25, .03, 8, 20), mat(0xc0392b), 0, .1, 0); band.rotation.x = Math.PI / 2; head.add(band);
    const hm = new THREE.Group(); hm.position.set(0, -.62, .06); hm.rotation.x = Math.PI / 2;
    hm.add(M(cyl(.04, .04, .75, 8), mat(0x4a2e1a), 0, .1, 0)); hm.add(M(new THREE.BoxGeometry(.3, .22, .22), mat(0x8a909c, { m: .8, r: .3 }), 0, .5, 0));
    armR.add(hm);
  } else {
    g.add(M(cyl(.32, .52, 1.2, 18), cloth, 0, .72, 0));
    const tb = M(sph(.3), mat(0xf4f1ea, { r: .9 }), 0, .17, 0); tb.scale.y = .7; head.add(tb);
    head.add(M(sph(.05), mat(0xff4a8a, { e: 0xff2a6a, ei: 1.5 }), 0, .2, .27));
    const bs = M(cone(.1, .3, 8), mat(0x3a2a1a), 0, -.18, .2); bs.rotation.x = Math.PI; head.add(bs);
    g.add(M(new THREE.BoxGeometry(.6, .7, .3), mat(0x7a4a22, { r: .9 }), 0, 1.4, -.35));
  }
  return { g, head, armL, armR, legL, legR };
}

function buildLobby() {
  const stone = mat(0x8a84a8, { r: .9 }), dark = mat(0x4a4458, { r: .9 }), wood = mat(0x7a4a22, { r: .85 }), darkWood = mat(0x4a2e1a, { r: .9 });
  const add = (o, g = lobby) => { g.add(o); return o; };

  // --- النافورة في المنتصف ---
  const fo = new THREE.Group(); fo.position.set(0, 0, 0); lobby.add(fo); LOB.fo = fo;
  fo.add(M(cyl(3.5, 3.7, .9, 32), stone, 0, .45, 0));
  fo.add(M(cyl(3.0, 3.0, .1, 32), stone, 0, .86, 0));
  const water = M(cyl(2.9, 2.9, .08, 32), mat(0x3ab8ff, { e: 0x1a88ff, ei: 1.2, tr: true, op: .8, r: .1 }), 0, .9, 0); water.castShadow = false; fo.add(water); LOB.water = water;
  fo.add(M(cyl(.45, .6, 2.6, 14), stone, 0, 2.1, 0));
  const orb = M(sph(.65, 20, 14), mat(0x7fe8ff, { e: 0x4ad8ff, ei: 2.2, r: .1 }), 0, 3.9, 0); fo.add(orb); LOB.orb = orb;
  const fl = new PL(0x7fe8ff, 2.2, 22); fl.position.set(0, 4, 0); fo.add(fl);
  for (let i = 0; i < 4; i++) { const a = i / 4 * TAU + .4; const c = M(cone(.28, 1.4, 6), mat(0x7c5cff, { e: 0x5a3aff, ei: 1.4, r: .2 }), Math.sin(a) * 2.2, 1.5, Math.cos(a) * 2.2); c.rotation.z = Math.sin(a) * .3; c.rotation.x = Math.cos(a) * .3; fo.add(c); }
  lobbyObs.push({ x: 0, z: 0, r: 4.0 });

  // --- بوابات الدنجنات ---
  [-38, 0, 38].forEach((deg, i) => {
    const [x, z] = polar(deg, 19.5), g = new THREE.Group(); faceCenter(g, x, z);
    for (const s of [-1, 1]) {
      g.add(M(cyl(.62, .72, 6.4, 14), stone, s * 2.5, 3.2, 0));
      g.add(M(new THREE.BoxGeometry(1.7, .5, 1.7), dark, s * 2.5, .25, 0));
      g.add(M(new THREE.BoxGeometry(1.3, .45, 1.3), dark, s * 2.5, 6.5, 0));
      lobbyObs.push({ x: x + Math.cos(g.rotation.y) * s * 2.5, z: z - Math.sin(g.rotation.y) * s * 2.5, r: .95 });
    }
    g.add(M(new THREE.BoxGeometry(6.8, 1.0, 1.5), stone, 0, 7.0, 0));
    g.add(M(cone(.8, 1.4, 4), dark, 0, 8.2, 0));
    const dcol = DUN[i].pcol, openG = new THREE.Group(), lockG = new THREE.Group(); g.add(openG, lockG);
    const discM = new THREE.MeshBasicMaterial({ color: dcol, transparent: true, opacity: .8, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false });
    const disc = new THREE.Mesh(new THREE.CircleGeometry(2.2, 40), discM); disc.position.set(0, 3.5, 0); openG.add(disc);
    const rings = [];
    [.7, 1.3, 1.9].forEach((rr, k) => { const t = new THREE.Mesh(new THREE.TorusGeometry(rr, .06, 8, 36), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: .6, blending: THREE.AdditiveBlending })); t.position.set(0, 3.5, .02 * k); openG.add(t); rings.push(t); });
    const pl = new PL(dcol, 2.8, 16); pl.position.set(0, 3.5, 1.2); g.add(pl);
    const blk = new THREE.Mesh(new THREE.CircleGeometry(2.2, 40), new THREE.MeshBasicMaterial({ color: 0x14121e, transparent: true, opacity: .93, side: THREE.DoubleSide })); blk.position.set(0, 3.5, 0); lockG.add(blk);
    const chm = mat(0x6a5a4a, { m: .8, r: .4 });
    for (const s of [-1, 1]) { const c = M(new THREE.BoxGeometry(5.2, .16, .16), chm, 0, 3.5, .1); c.rotation.z = s * .65; lockG.add(c); }
    lockG.add(M(new THREE.BoxGeometry(.8, .9, .4), mat(0xc9a227, { m: .8, r: .3 }), 0, 3.5, .2));
    const rl = new PL(0xff3040, 1.2, 10); rl.position.set(0, 3.5, 1.5); lockG.add(rl);
    const [sx, sz] = frontOf(g, 4.2);
    const lb = addLabel(x, 9.6, z, '');
    const p = { i, g, openG, lockG, discM, rings, pl, disc, lb }; portals.push(p);
    addStation('portal' + i, sx, sz, 3.6, DUN[i].icon + ' بوابة ' + DUN[i].name, () => openUI('portals', { focus: i }));
  });

  // --- ورشة الحدّاد (شرق) ---
  { const [x, z] = polar(100, 18.5), g = new THREE.Group(); faceCenter(g, x, z);
    g.add(M(cyl(5.4, 5.6, .35, 28), stone, 0, .17, 0));
    g.add(M(new THREE.BoxGeometry(7.2, 3.6, .7), dark, 0, 2.15, -3.3));
    const fur = M(new THREE.BoxGeometry(2.8, 2.6, 2.0), mat(0x3a3646, { r: .95 }), -2.1, 1.65, -2.1); g.add(fur);
    const mouth = M(new THREE.BoxGeometry(1.5, .95, .12), mat(0xff7a1a, { e: 0xff5a10, ei: 2.6 }), -2.1, 1.2, -1.07); mouth.castShadow = false; g.add(mouth); LOB.mouth = mouth;
    g.add(M(cyl(.55, .65, 3.2, 10), dark, -2.1, 4.2, -2.6));
    const fl2 = new PL(0xff7a2a, 3, 18); fl2.position.set(-2.1, 1.6, -.4); g.add(fl2); LOB.forgeLight = fl2;
    g.add(M(cyl(.5, .56, .75, 12), darkWood, 0, .72, .1));
    g.add(M(new THREE.BoxGeometry(1.5, .3, .55), mat(0x8a909c, { m: .85, r: .3 }), 0, 1.25, .1));
    const horn = M(cone(.16, .6, 8), mat(0x8a909c, { m: .85, r: .3 }), .95, 1.25, .1); horn.rotation.z = -Math.PI / 2; g.add(horn);
    for (const [px, pz] of [[-4.3, 2.6], [4.3, 2.6], [-4.3, -2.2], [4.3, -2.2]]) g.add(M(cyl(.2, .22, 3.8, 10), darkWood, px, 2.2, pz));
    const roof = M(cone(6.6, 2.4, 4), mat(0x8a3a2a, { r: .9 }), 0, 5.35, 0); roof.rotation.y = Math.PI / 4; g.add(roof);
    for (const [bx, bz] of [[3.3, -1.6], [4.0, -.6]]) g.add(M(cyl(.55, .5, 1.1, 12), wood, bx, .9, bz));
    const rack = M(new THREE.BoxGeometry(2.4, 2.0, .2), darkWood, 3.0, 1.6, -3.0); g.add(rack);
    [0xf2f2f2, 0x4aa8ff, 0xffd23f].forEach((c, k) => { const sw = M(new THREE.BoxGeometry(.1, 1.5, .06), mat(c, { m: .8, r: .3, e: c, ei: .3 }), 2.4 + k * .6, 1.9, -2.85); g.add(sw); });
    const npc = buildNPC('smith'); npc.g.position.set(.9, .35, 1.1); npc.g.rotation.y = Math.atan2(-.9, -1.0); g.add(npc.g); LOB.smith = npc;
    LOB.anvilPos = new THREE.Vector3(); LOB.anvilG = g; LOB.anvilLocal = new THREE.Vector3(0, 1.5, .1);
    lobbyObs.push({ x: x + Math.sin(g.rotation.y) * -3, z: z + Math.cos(g.rotation.y) * -3, r: 3.6 });
    const [sx, sz] = frontOf(g, 4.4);
    addLabel(x, 7.6, z, '🔨 الحدّاد<small>طوّر أسلحتك</small>');
    addStation('smith', sx, sz, 4, '🔨 الحدّاد', () => openUI('smith'));
  }

  // --- متجر التاجر (غرب) ---
  { const [x, z] = polar(-100, 18.5), g = new THREE.Group(); faceCenter(g, x, z);
    g.add(M(new THREE.BoxGeometry(8, .3, 6), wood, 0, .15, 0));
    g.add(M(new THREE.BoxGeometry(5.6, 1.2, 1.5), wood, 0, .9, .8));
    g.add(M(new THREE.BoxGeometry(5.9, .15, 1.8), mat(0xe8d8b0, { r: .9 }), 0, 1.55, .8));
    for (const [px, pz] of [[-3.5, 2.4], [3.5, 2.4], [-3.5, -2.4], [3.5, -2.4]]) g.add(M(cyl(.15, .17, 3.8, 10), darkWood, px, 2.1, pz));
    for (let k = -3; k <= 3; k++) { const st = M(new THREE.BoxGeometry(1.1, .1, 5.6), mat(k % 2 ? 0xf4ead0 : 0xc0392b, { r: .9 }), k * 1.05, 4.15 - Math.abs(k) * .02, 0); st.rotation.x = .2; g.add(st); }
    g.add(M(new THREE.BoxGeometry(7, .2, .9), darkWood, 0, 2.1, -2.5)); g.add(M(new THREE.BoxGeometry(7, .2, .9), darkWood, 0, 1.2, -2.5));
    [0xff4d6d, 0x4ad8ff, 0x5be37a, 0xffd23f, 0xc06bff].forEach((c, k) => { for (let j = 0; j < 2; j++) { const px = -2.8 + k * 1.4 + j * .5; g.add(M(sph(.22, 10, 8), mat(c, { e: c, ei: .9, r: .2, tr: true, op: .9 }), px, 2.35, -2.5)); g.add(M(cyl(.08, .1, .2, 8), darkWood, px, 2.58, -2.5)); g.add(M(sph(.2, 10, 8), mat(c, { e: c, ei: .8, r: .2, tr: true, op: .9 }), px, 1.45, -2.5)); } });
    for (const [bx, bz] of [[-3.4, 1.4], [3.2, 1.6]]) g.add(M(new THREE.BoxGeometry(1, .9, 1), wood, bx, .75, bz));
    const sack = M(sph(.6, 10, 8), mat(0xc9a878, { r: 1 }), 3.3, .75, -1.2); sack.scale.y = 1.2; g.add(sack);
    const npc = buildNPC('merch'); npc.g.position.set(0, .3, -.5); g.add(npc.g); LOB.merch = npc;
    const lp = new PL(0xffc880, 2.2, 16); lp.position.set(0, 3.4, 0); g.add(lp);
    lobbyObs.push({ x: x + Math.sin(g.rotation.y) * -2, z: z + Math.cos(g.rotation.y) * -2, r: 3.6 });
    const [sx, sz] = frontOf(g, 4.4);
    addLabel(x, 7.0, z, '🛒 التاجر<small>جرعات وأغراض</small>');
    addStation('shop', sx, sz, 4, '🛒 التاجر', () => openUI('shop'));
  }

  // --- لوحة الإحصائيات ---
  { const [x, z] = polar(150, 16), g = new THREE.Group(); faceCenter(g, x, z);
    for (const s of [-1, 1]) g.add(M(cyl(.18, .2, 4.2, 10), darkWood, s * 1.9, 2.1, 0));
    g.add(M(new THREE.BoxGeometry(4.2, 2.8, .2), wood, 0, 3.0, 0));
    g.add(M(new THREE.BoxGeometry(4.5, .25, .35), darkWood, 0, 4.5, 0));
    for (let k = 0; k < 6; k++) { const pp = M(new THREE.BoxGeometry(.9, 1.1, .03), mat(0xe8d8b0, { r: 1 }), -1.5 + (k % 3) * 1.5, 3.5 - Math.floor(k / 3) * 1.25, .13); pp.rotation.z = (k % 2 ? .06 : -.05); g.add(pp); }
    const ban = M(new THREE.PlaneGeometry(1.3, 2.4), mat(0x6a2fa8, { side: THREE.DoubleSide }), 2.8, 3.1, .1); g.add(ban);
    { const cn = M(cyl(.35, .35, .05, 16), mat(0xffd23f, { e: 0x886600, ei: .6, m: .8 }), 2.8, 3.4, .15); cn.rotation.x = Math.PI / 2; g.add(cn); }
    const bl = new PL(0xffd9a0, 1.4, 10); bl.position.set(0, 4.8, 1.2); g.add(bl);
    lobbyObs.push({ x, z, r: 2.4 });
    const [sx, sz] = frontOf(g, 3.4);
    addLabel(x, 6.2, z, '📊 لوحة البطل<small>مستواك وإحصائياتك</small>');
    addStation('stats', sx, sz, 3.4, '📊 لوحة البطل', () => openUI('stats'));
  }

  // --- خزنة المعدات ---
  { const [x, z] = polar(-150, 16), g = new THREE.Group(); faceCenter(g, x, z);
    g.add(M(new THREE.BoxGeometry(2.8, 1.3, 1.7), wood, 0, .65, 0));
    const lid = M(new THREE.CylinderGeometry(.85, .85, 2.8, 14, 1, false, 0, Math.PI), wood, 0, 1.3, 0); lid.rotation.z = Math.PI / 2; lid.rotation.y = Math.PI / 2; g.add(lid);
    const gm = mat(0xffd23f, { m: .8, r: .3, e: 0x664400, ei: .5 });
    for (const px of [-.9, .9]) g.add(M(new THREE.BoxGeometry(.18, 1.4, 1.8), gm, px, .75, 0));
    g.add(M(sph(.17), gm, 0, 1.1, .9));
    g.add(M(new THREE.BoxGeometry(3.2, .18, 1.0), darkWood, 3.2, 1.0, 0));
    [0xf2f2f2, 0x4aa8ff, 0xff3b4e].forEach((c, k) => { const sw = M(new THREE.BoxGeometry(.1, 1.2, .06), mat(c, { m: .8, r: .3, e: c, ei: .4 }), 2.2 + k * .8, 1.7, 0); sw.rotation.z = .12; g.add(sw); });
    const gl = new PL(0xffd76a, 1.8, 10); gl.position.set(0, 2.4, 1.2); g.add(gl);
    lobbyObs.push({ x, z, r: 1.9 });
    const [sx, sz] = frontOf(g, 3.2);
    addLabel(x, 4.2, z, '🎒 خزنة المعدات<small>جرد وتجهيز</small>');
    addStation('stash', sx, sz, 3.2, '🎒 الجرد والمعدات', () => openUI('inv'));
  }

  // --- ديكور: دمية تدريب وأعمدة فوانيس وشجيرات ---
  { const [x, z] = polar(62, 12.5), d = new THREE.Group(); d.position.set(x, 0, z); lobby.add(d);
    d.add(M(cyl(.14, .18, 2.2, 8), darkWood, 0, 1.1, 0)); const cr = M(cyl(.1, .1, 1.6, 8), darkWood, 0, 1.7, 0); cr.rotation.z = Math.PI / 2; d.add(cr);
    d.add(M(sph(.35, 12, 10), mat(0xc9a878, { r: 1 }), 0, 2.45, 0)); d.add(M(cyl(.45, .5, .9, 12), mat(0xc9a878, { r: 1 }), 0, 1.5, 0));
    LOB.dummy = d; lobbyObs.push({ x, z, r: .9 }); }
  for (let i = 0; i < 10; i++) {
    const a = i / 10 * TAU + .3, r = 22.2, x = Math.sin(a) * r, z = Math.cos(a) * r;
    const near = stations.some(s => Math.hypot(s.x - x, s.z - z) < 7.5); if (near) continue;
    const lp = new THREE.Group(); lp.position.set(x, 0, z); lobby.add(lp);
    lp.add(M(cyl(.1, .14, 3, 8), darkWood, 0, 1.5, 0));
    lp.add(M(sph(.28, 10, 8), mat(0xffd070, { e: 0xffb040, ei: 2.2 }), 0, 3.15, 0));
    lobbyObs.push({ x, z, r: .5 });
  }
  const bushM = mat(0x2f7a4a, { r: 1, flat: true });
  for (let i = 0; i < 14; i++) { const a = rand(0, TAU), r = rand(21, 24.5), x = Math.sin(a) * r, z = Math.cos(a) * r; if (stations.some(s => Math.hypot(s.x - x, s.z - z) < 5)) continue; const b = M(sph(rand(.5, .9), 8, 6), bushM, x, .4, z); b.scale.y = .7; lobby.add(b); }
  lobby.traverse(o => { if (o.isMesh) o.receiveShadow = true; });
}
buildLobby();

function setPortalState(p, unlocked) {
  p.openG.visible = unlocked; p.lockG.visible = !unlocked;
  p.pl.intensity = unlocked ? 2.8 : .3;
  const dd = S.dun[p.i];
  p.lb.d.innerHTML = DUN[p.i].icon + ' ' + DUN[p.i].name + '<small>' + (unlocked ? (dd.cleared ? '✅ مكتمل' : '🔓 مفتوح') + ' • أفضل غرفة: ' + dd.best + '/10' : '🔒 مقفل') + '</small>';
}
function refreshPortals() { portals.forEach(p => setPortalState(p, p.i === 0 || S.dun[p.i - 1].cleared)); }
const isUnlocked = i => i === 0 || S.dun[i - 1].cleared;

const lobbyTmp = new THREE.Vector3();
function updateLobbyAnim(dt, t) {
  LOB.fo.visible = Math.hypot(camera.position.x, camera.position.z) > 5.5 || camera.position.y > 7;
  LOB.orb.position.y = 3.9 + Math.sin(t * 1.6) * .2; LOB.orb.rotation.y = t;
  LOB.water.material.emissiveIntensity = 1 + Math.sin(t * 2) * .25;
  portals.forEach((p, i) => { p.disc.rotation.z += dt * (isUnlocked(i) ? 1.2 : 0); p.rings.forEach((r, k) => { r.rotation.z += dt * (k % 2 ? -1 : 1) * (1 + k * .6); }); if (isUnlocked(i) && Math.random() < .25) emit(p.g.position.x + rand(-1.6, 1.6), rand(.5, 6), p.g.position.z + rand(-1, 1), 0, rand(.5, 2), 0, DUN[i].pcol, 1, 0); });
  LOB.forgeLight.intensity = 2.8 + Math.sin(t * 11) * .5 + Math.random() * .3;
  LOB.mouth.material.emissiveIntensity = 2.4 + Math.sin(t * 9) * .4;
  const sm = LOB.smith, ph = (t * 1.7) % 1;
  sm.armR.rotation.x = ph < .72 ? lerp(-.5, -2.5, ph / .72) : lerp(-2.5, .2, (ph - .72) / .28);
  sm.head.rotation.x = ph > .72 && ph < .85 ? .18 : 0;
  const strike = ph >= .72 && LOB.lastPh < .72; LOB.lastPh = ph;
  if (strike) {
    LOB.anvilG.updateMatrixWorld(); lobbyTmp.copy(LOB.anvilLocal).applyMatrix4(LOB.anvilG.matrixWorld);
    burst(lobbyTmp.x, lobbyTmp.y, lobbyTmp.z, 8, 0xffb040, 4, .35);
    if (Math.hypot(P.x - lobbyTmp.x, P.z - lobbyTmp.z) < 16 && (mode === 'lobby' || mode === 'ui')) sfx.clang(.5);
  }
  const mc = LOB.merch; mc.head.rotation.y = Math.sin(t * .8) * .35; mc.head.rotation.z = Math.sin(t * 1.3) * .05;
  const near = Math.hypot(P.x - LOB.merch.g.getWorldPosition(lobbyTmp).x, P.z - lobbyTmp.z) < 9;
  mc.armL.rotation.x = near ? -2.4 + Math.sin(t * 6) * .35 : 0; mc.armL.rotation.z = near ? -.3 : 0;
  LOB.smith.g.getWorldPosition(lobbyTmp);
}
LOB.lastPh = 0;
function updateLabels() {
  const vis = lobby.visible && (mode === 'lobby' || mode === 'ui');
  for (const l of lobbyLabels) {
    if (!vis) { l.d.style.display = 'none'; continue; }
    tv.set(l.x, l.y, l.z).project(camera);
    const dist = Math.hypot(P.x - l.x, P.z - l.z);
    if (tv.z > 1 || (mode === 'lobby' && dist > 34)) { l.d.style.display = 'none'; continue; }
    l.d.style.display = 'block'; l.d.style.opacity = mode === 'ui' ? .35 : 1;
    l.d.style.transform = 'translate(' + ((tv.x * .5 + .5) * innerWidth) + 'px,' + ((-tv.y * .5 + .5) * innerHeight) + 'px) translate(-50%,-50%)';
  }
}


// ================= بلدة الردهة =================
const town = new THREE.Group(); lobby.add(town);
const hillH = (x, z) => { const r = Math.hypot(x, z), k = smooth(40, 58, r); return k * (2.2 + Math.sin(x * .12) * 1.6 + Math.cos(z * .1 + 1) * 1.4 + Math.sin((x + z) * .07) * 1.2) - .05; };
const PATH_A = [45, 135, 225, 315].map(d => d * Math.PI / 180);
const houses = [], chimneys = [], villagers = [], butterflies = [], lanterns = [], runeOrbs = [], ducks = [];
let windmill = null, mageRing = null;
const winMat = mat(0xffd890, { e: 0xffb040, ei: 1.5 }), winMatV = mat(0xc9a8ff, { e: 0xa070ff, ei: 1.8 });
const plaster = [mat(0xe8d8bc, { r: 1, flat: true }), mat(0xd8c0a0, { r: 1, flat: true }), mat(0xcfd8c0, { r: 1, flat: true }), mat(0xe0c8c0, { r: 1, flat: true })];
const timber = mat(0x4a2e1a, { r: .9 }), foundation = mat(0x7a7488, { r: 1, flat: true });
const roofs = [0xb84a3a, 0x3a6aa8, 0x5a8a3a, 0x8a4aa8, 0xc98a2a].map(c => mat(c, { r: .9, flat: true }));
const T_ = (o, g = town) => { g.add(o); o.receiveShadow = true; return o; };

function roofPrism(w, h, l, m) { const s = new THREE.Shape(); s.moveTo(-w / 2, 0); s.lineTo(0, h); s.lineTo(w / 2, 0); s.closePath(); const g = new THREE.ExtrudeGeometry(s, { depth: l, bevelEnabled: false }); g.translate(0, 0, -l / 2); return M(g, m); }
function window3(g, x, y, z, vio) { const f = M(new THREE.BoxGeometry(.95, .95, .1), timber, x, y, z); const w = M(new THREE.BoxGeometry(.75, .75, .12), vio ? winMatV : winMat, x, y, z + .02); w.castShadow = false; g.add(f, w); const bar = M(new THREE.BoxGeometry(.8, .06, .14), timber, x, y, z + .03); const bar2 = M(new THREE.BoxGeometry(.06, .8, .14), timber, x, y, z + .03); g.add(bar, bar2); }
function flowerBox(g, x, y, z) { g.add(M(new THREE.BoxGeometry(1, .22, .3), timber, x, y, z)); for (let i = 0; i < 5; i++) g.add(M(sph(.1, 6, 5), mat([0xff5a8a, 0xffd23f, 0xff8a3a, 0xc06bff][i % 4], { r: 1 }), x - .4 + i * .2, y + .18, z)); }
function lanternGlow(g, x, y, z, col = 0xffb050, size = 2.6) { const l = M(new THREE.BoxGeometry(.2, .3, .2), mat(0xffd070, { e: 0xffb040, ei: 2 }), x, y, z); l.castShadow = false; g.add(l); const s = glowSprite(col, size, .7); s.position.set(x, y, z); g.add(s); }
function cottage(o = {}) {
  const g = new THREE.Group(), w = o.w || 5.4, d = o.d || 5, h = o.h || 3, pm = pick(plaster), rm = o.roof || pick(roofs);
  g.add(M(new THREE.BoxGeometry(w + .3, 2.4, d + .3), foundation, 0, -.3, 0));
  g.add(M(new THREE.BoxGeometry(w, h, d), pm, 0, .9 + h / 2, 0));
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) g.add(M(new THREE.BoxGeometry(.25, h, .25), timber, sx * w / 2, .9 + h / 2, sz * d / 2));
  g.add(M(new THREE.BoxGeometry(w + .1, .18, d + .1), timber, 0, .9 + h * .55, 0));
  const rf = roofPrism(w + 1.4, 2.2 + h * .2, d + 1.2, rm); rf.position.y = .9 + h; g.add(rf);
  const ch = M(new THREE.BoxGeometry(.7, 2.2, .7), foundation, w * .28, .9 + h + 1.8, -d * .15); g.add(ch); chimneys.push({ g, lx: w * .28, ly: .9 + h + 3.0, lz: -d * .15 });
  g.add(M(new THREE.BoxGeometry(1, 1.8, .14), mat(0x6a3a1a, { r: .9 }), 0, 1.8, d / 2 + .05)); g.add(M(sph(.07, 6, 5), mat(0xffd23f, { m: .8 }), .3, 1.8, d / 2 + .15));
  g.add(M(new THREE.BoxGeometry(1.5, .12, .7), foundation, 0, .98, d / 2 + .35));
  window3(g, -w * .3, 2.5, d / 2 + .02); window3(g, w * .3, 2.5, d / 2 + .02); window3(g, w / 2 + .02, 2.5, 0); g.children[g.children.length - 1].rotation.y = Math.PI / 2;
  flowerBox(g, -w * .3, 1.85, d / 2 + .2); flowerBox(g, w * .3, 1.85, d / 2 + .2);
  lanternGlow(g, 1.0, 2.9, d / 2 + .3);
  if (o.banner) { const b = M(new THREE.PlaneGeometry(.8, 1.8), mat(o.banner, { side: THREE.DoubleSide, r: .9 }), -w / 2 - .1, 3.2, d / 2 - .8); b.rotation.y = Math.PI / 2; b.userData.sway = 1; g.add(b); worldAnim.push(b); }
  return g;
}
function signTex(txt) { return canvasTex(256, 128, (x, w, h) => { x.fillStyle = '#5a3a1e'; x.fillRect(0, 0, w, h); x.strokeStyle = '#c9a227'; x.lineWidth = 8; x.strokeRect(6, 6, w - 12, h - 12); x.fillStyle = '#ffe9a8'; x.font = 'bold 44px sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(txt, w / 2, h / 2 + 4); }); }
function tavern() {
  const g = cottage({ w: 8, d: 6, h: 3.4, roof: roofs[0], banner: 0xc0392b });
  const up = M(new THREE.BoxGeometry(8.8, 2.6, 6.8), mat(0xd8c0a0, { r: 1, flat: true }), 0, 5.4, 0); g.add(up);
  const rf = roofPrism(10, 2.8, 7.6, roofs[4]); rf.position.y = 6.7; g.add(rf);
  for (let i = -1; i <= 1; i++) window3(g, i * 2.4, 5.4, 3.45);
  const sg = new THREE.Group(); sg.position.set(-3.4, 3.6, 3.6); sg.add(M(new THREE.BoxGeometry(.1, .1, 1.2), timber, 0, .6, -.6));
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(1.5, .75), new THREE.MeshLambertMaterial({ map: signTex('🍺 نُزُل التنين'), side: THREE.DoubleSide })); sign.position.set(0, 0, .35); sign.rotation.y = Math.PI / 2; sign.userData.sway = .5; sg.add(sign); g.add(sg); worldAnim.push(sign);
  for (let i = 0; i < 3; i++) g.add(M(cyl(.45, .5, .9, 10), mat(0x7a4a22, { r: .9 }), 3 + i * .1 - (i === 2 ? .9 : 0), .5, 3.9 + (i === 2 ? .3 : 0) + i * .15));
  lanternGlow(g, -1.5, 2.9, 3.4, 0xffa040, 3.4); return g;
}
function mageTower() {
  const g = new THREE.Group(), purple = mat(0x6a4aa8, { r: .9, flat: true });
  g.add(M(cyl(2.9, 3.2, 3, 10), foundation, 0, .3, 0)); g.add(M(cyl(2.3, 2.8, 6, 10), mat(0xc8b8e0, { r: 1, flat: true }), 0, 4.8, 0));
  g.add(M(cyl(3.1, 3.1, .35, 10), timber, 0, 7.9, 0)); g.add(M(cyl(1.9, 2.2, 3.2, 10), purple, 0, 9.6, 0));
  const rf = M(cone(2.8, 4, 10), mat(0x3a2a7a, { r: .8, flat: true }), 0, 13.2, 0); g.add(rf);
  g.add(M(sph(.35, 10, 8), mat(0xffd76a, { e: 0xffb000, ei: 2.5 }), 0, 15.4, 0)); const fg = glowSprite(0xffd76a, 5, .8); fg.position.y = 15.4; g.add(fg);
  for (let k = 0; k < 6; k++) { const a = k / 6 * TAU, wm = M(new THREE.BoxGeometry(.55, 1.1, .2), winMatV, Math.sin(a) * 2.35, 4 + (k % 2) * 2.2, Math.cos(a) * 2.35); wm.rotation.y = a; wm.castShadow = false; g.add(wm); }
  for (let k = 0; k < 4; k++) { const a = k / 4 * TAU, wm = M(new THREE.BoxGeometry(.5, .9, .2), winMatV, Math.sin(a) * 1.95, 9.8, Math.cos(a) * 1.95); wm.rotation.y = a; g.add(wm); }
  const ring = M(new THREE.TorusGeometry(4, .08, 6, 40), mat(0xb08aff, { e: 0x8a5aff, ei: 2 }), 0, 11, 0); ring.rotation.x = Math.PI / 2; ring.castShadow = false; g.add(ring); mageRing = ring;
  for (let k = 0; k < 3; k++) { const o = M(sph(.3, 8, 6), mat(0xe0c8ff, { e: 0xb080ff, ei: 2.5 }), 0, 11, 0); o.castShadow = false; o.userData.orb = k; ring.add(o); }
  return g;
}
function windmillBuild() {
  const g = new THREE.Group();
  g.add(M(cyl(1.8, 2.7, 8, 10), mat(0xe8dcc0, { r: 1, flat: true }), 0, 3.5, 0)); g.add(M(cyl(2, 2, .3, 10), timber, 0, 7.6, 0));
  g.add(M(cone(2.4, 2.6, 10), roofs[0], 0, 9, 0)); g.add(M(new THREE.BoxGeometry(1, 1.8, .14), mat(0x6a3a1a), 0, 1.5, 2.45));
  window3(g, 0, 5.2, 2.0);
  const hub = new THREE.Group(); hub.position.set(0, 8, 2.4); g.add(hub); hub.add(M(sph(.35, 8, 6), timber));
  for (let k = 0; k < 4; k++) { const bl = new THREE.Group(); bl.rotation.z = k * Math.PI / 2; bl.add(M(new THREE.BoxGeometry(.2, 5.4, .1), timber, 0, 2.9, 0)); const cl = M(new THREE.BoxGeometry(1.1, 4.2, .05), mat(0xf4ead0, { r: 1, side: THREE.DoubleSide }), .6, 3.2, .05); cl.castShadow = false; bl.add(cl); hub.add(bl); }
  windmill = hub; return g;
}
function castle() {
  const g = new THREE.Group(), st = mat(0xb8b2c8, { r: .95, flat: true }), dk = mat(0x8a84a0, { r: .95, flat: true });
  g.add(M(new THREE.BoxGeometry(22, 3, 14), dk, 0, -.5, 0)); g.add(M(new THREE.BoxGeometry(16, 14, 10), st, 0, 8, -1));
  g.add(M(new THREE.BoxGeometry(17, 1.2, 11), dk, 0, 15.6, -1));
  for (let i = -7; i <= 7; i += 2) { g.add(M(new THREE.BoxGeometry(1.1, 1.3, 1.1), st, i, 16.8, 4.2)); g.add(M(new THREE.BoxGeometry(1.1, 1.3, 1.1), st, i, 16.8, -6.2)); }
  for (const sx of [-1, 1]) {
    g.add(M(cyl(3, 3.4, 22, 12), st, sx * 10, 9, 2)); g.add(M(cyl(3.6, 3.6, 1, 12), dk, sx * 10, 20.4, 2)); g.add(M(cone(4, 6.5, 12), roofs[1], sx * 10, 24, 2));
    g.add(M(sph(.3, 8, 6), mat(0xffd76a, { e: 0xffaa00, ei: 2 }), sx * 10, 27.4, 2));
    for (let k = 0; k < 3; k++) { const wm = M(new THREE.BoxGeometry(.7, 1.6, .2), winMat, sx * 10 + (k - 1) * 1.8, 9 + k * 3.4, 5.15); wm.castShadow = false; g.add(wm); }
    const fl = M(new THREE.PlaneGeometry(2.2, 1.3), mat(0xc0392b, { side: THREE.DoubleSide }), sx * 10 + 1.2, 29, 2); fl.userData.sway = 1.5; g.add(fl); worldAnim.push(fl); g.add(M(cyl(.07, .07, 3.5, 6), timber, sx * 10, 27.8, 2));
  }
  const arch = M(new THREE.BoxGeometry(5, 7, .6), mat(0xffe0a0, { e: 0xffb860, ei: 1.3 }), 0, 4.2, 4.2); arch.castShadow = false; g.add(arch);
  g.add(M(new THREE.BoxGeometry(5.6, 1, 1.2), dk, 0, 8, 4.4)); for (const sx of [-1, 1]) g.add(M(new THREE.BoxGeometry(1, 8, 1.2), dk, sx * 3, 4, 4.4));
  const tw = glowSprite(0xffd890, 14, .5); tw.position.set(0, 5, 5); g.add(tw);
  for (let k = 0; k < 4; k++) { const wm = M(new THREE.BoxGeometry(.9, 2, .2), winMat, -5.4 + k * 3.6, 11, 4.05); wm.castShadow = false; g.add(wm); }
  for (let k = 0; k < 3; k++) { const b = M(new THREE.PlaneGeometry(1.8, 4.5), mat([0xc0392b, 0x6a2fa8, 0xc0392b][k], { side: THREE.DoubleSide }), -4 + k * 4, 6.6, 4.35); b.userData.sway = 1; g.add(b); worldAnim.push(b); }
  return g;
}

// ---- الأرض: عشب وتلال ----
{
  const geo = new THREE.RingGeometry(29.6, 70, 48, 8); geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position, col = new Float32Array(pos.count * 3), c1 = new THREE.Color(0x6fc060), c2 = new THREE.Color(0x3f8a4a), tc = new THREE.Color();
  for (let i = 0; i < pos.count; i++) { const x = pos.getX(i), z = pos.getZ(i), r = Math.hypot(x, z); pos.setY(i, hillH(x, z)); tc.copy(c1).lerp(c2, clamp(smooth(36, 64, r) * .8 + Math.sin(x * .3) * Math.cos(z * .27) * .25, 0, 1)); col.set([tc.r, tc.g, tc.b], i * 3); }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3)); geo.computeVertexNormals();
  const grass = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true })); grass.receiveShadow = true; town.add(grass);
  const rk = M(cone(70, 52, 30), mat(0x6a5a70, { r: 1, flat: true }), 0, -27, 0); rk.rotation.x = Math.PI; rk.castShadow = false; town.add(rk);
  // مسارات
  const pm = mat(0xd8cbb0, { r: 1 });
  PATH_A.forEach(a => { const p = M(new THREE.PlaneGeometry(3.6, 13), pm, Math.sin(a) * 36.2, .02, Math.cos(a) * 36.2); p.rotation.x = -Math.PI / 2; p.rotation.z = a; p.castShadow = false; p.receiveShadow = true; town.add(p);
    for (const s of [-1, 1]) { const lx = Math.sin(a) * 31 + Math.cos(a) * s * 2.6, lz = Math.cos(a) * 31 - Math.sin(a) * s * 2.6; const post = M(cyl(.1, .13, 3, 8), timber, lx, 1.5, lz); town.add(post); lanternGlow(town, lx, 3.1, lz, 0xffc060, 3); lobbyObs.push({ x: lx, z: lz, r: .35 }); } });
}
// ---- سياج ----
{
  const N = 120, posts = new THREE.InstancedMesh(new THREE.BoxGeometry(.28, 1.3, .28), timber, N), rails = new THREE.InstancedMesh(new THREE.BoxGeometry(2.1, .12, .1), timber, N * 2), m = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(1, 1, 1), p = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  let pi = 0, ri = 0;
  for (let i = 0; i < N; i++) {
    const a = i / N * TAU; if (PATH_A.some(pa => Math.abs(Math.atan2(Math.sin(a - pa), Math.cos(a - pa))) < .14)) continue;
    const x = Math.sin(a) * 33.4, z = Math.cos(a) * 33.4; q.setFromAxisAngle(up, a); p.set(x, .65, z); m.compose(p, q, sc); posts.setMatrixAt(pi++, m);
    const a2 = a + TAU / N * .5, rx = Math.sin(a2) * 33.4, rz = Math.cos(a2) * 33.4;
    if (!PATH_A.some(pa => Math.abs(Math.atan2(Math.sin(a2 - pa), Math.cos(a2 - pa))) < .14)) for (const hy of [.5, 1.0]) { q.setFromAxisAngle(up, a2 + Math.PI / 2); p.set(rx, hy, rz); m.compose(p, q, sc); rails.setMatrixAt(ri++, m); }
  }
  posts.count = pi; rails.count = ri; posts.castShadow = true; town.add(posts, rails);
}
// ---- المباني ----
{
  const kinds = ['cottage', 'cottage', 'tavern', 'cottage', 'tower', 'cottage', 'windmill', 'cottage', 'tower', 'cottage', 'tavern', 'cottage'];
  let ki = 0;
  for (let i = 0; i < 16; i++) {
    const adeg = i * 22.5, a = adeg * Math.PI / 180; if (i !== 0 && PATH_A.some(pa => Math.abs(adeg - pa * 180 / Math.PI) < 5)) continue;
    const isCastle = i === 0, r = isCastle ? 62 : 45 + rand(-1.5, 3), x = Math.sin(a) * r, z = Math.cos(a) * r, k = isCastle ? 'castle' : kinds[ki++ % kinds.length];
    const g = k === 'castle' ? castle() : k === 'tavern' ? tavern() : k === 'tower' ? mageTower() : k === 'windmill' ? windmillBuild() : cottage({ w: rand(4.6, 6.4), d: rand(4.4, 5.6), h: rand(2.6, 3.4), banner: Math.random() < .4 ? pick([0xc0392b, 0x2f7a72, 0x6a2fa8]) : 0 });
    g.position.set(x, hillH(x, z), z); g.rotation.y = Math.atan2(-x, -z) + (k === 'tower' ? 0 : rand(-.12, .12)); town.add(g); houses.push({ x, z, r: k === 'castle' ? 16 : 7 });
    g.traverse(o => { if (o.isMesh) { o.receiveShadow = true; o.castShadow = Math.hypot(o.getWorldPosition(tv).x, tv.z) < 52 && k !== 'castle'; } });
  }
  town.updateMatrixWorld(true);
  chimneys.forEach(c => { c.wp = new THREE.Vector3(c.lx, c.ly, c.lz).applyMatrix4(c.g.matrixWorld); });
}
// ---- أشجار وأعشاب وورود (نسخ مُجمّعة للأداء) ----
{
  const free = (x, z, minHouse = 9) => {
    const r = Math.hypot(x, z); if (houses.some(h => Math.hypot(h.x - x, h.z - z) < (h.r > 10 ? 20 : minHouse))) return false;
    return !PATH_A.some(a => { const dx = Math.sin(a), dz = Math.cos(a), along = x * dx + z * dz, perp = Math.abs(x * dz - z * dx); return along > 28 && along < 60 && perp < 4; });
  };
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(), p = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), tc = new THREE.Color();
  const pineT = [], roundT = [];
  for (let tries = 0; tries < 700 && pineT.length + roundT.length < 130; tries++) {
    const a = rand(0, TAU), r = rand(35, 64), x = Math.sin(a) * r, z = Math.cos(a) * r; if (!free(x, z)) continue;
    (Math.random() < .6 ? pineT : roundT).push([x, z, rand(.8, 1.6)]);
  }
  const mkInst = (geo, matr, list, colFn, sh = false) => { const im = new THREE.InstancedMesh(geo, matr, Math.max(1, list.length)); list.forEach(([x, z, s], i) => { q.setFromAxisAngle(up, rand(0, TAU)); p.set(x, hillH(x, z), z); sc.setScalar(s); m.compose(p, q, sc); im.setMatrixAt(i, m); if (colFn) im.setColorAt(i, colFn()); }); im.count = list.length; im.castShadow = sh; im.receiveShadow = sh; town.add(im); return im; };
  const gm = c => new THREE.MeshLambertMaterial({ color: c, flatShading: true }), trunkM = gm(0x5a3a22), leafM = gm(0xffffff);
  const g1 = cyl(.25, .35, 2, 6), c1g = cone(1.9, 3.4, 7), c2g = cone(1.35, 2.8, 7); g1.translate(0, 1, 0); c1g.translate(0, 3.2, 0); c2g.translate(0, 5, 0);
  const pc = () => tc.setHSL(rand(.3, .4), rand(.45, .6), rand(.22, .34)).clone();
  mkInst(g1, trunkM, pineT, null, true); mkInst(c1g, leafM, pineT, pc, true); mkInst(c2g, leafM, pineT, pc, false);
  const g2 = cyl(.3, .4, 2.8, 6); g2.translate(0, 1.4, 0); const b1 = new THREE.IcosahedronGeometry(2, 0); b1.translate(0, 4.2, 0); const b2 = new THREE.IcosahedronGeometry(1.4, 0); b2.translate(1.1, 3.4, .5);
  const rc = () => tc.setHSL(pick([.25, .3, .08, .95]), rand(.5, .7), rand(.34, .5)).clone();
  mkInst(g2, trunkM, roundT, null, true); mkInst(b1, leafM, roundT, rc, true); mkInst(b2, leafM, roundT, rc, false);
  // ورود وعشب وفطر مضيء وصخور (مخفّفة للأداء)
  const fl = [], gr = [], mu = [], rk = [];
  for (let i = 0; i < 400 && (fl.length < 100 || gr.length < 80); i++) { const a = rand(0, TAU), r = rand(31, 56), x = Math.sin(a) * r, z = Math.cos(a) * r; if (!free(x, z, 6)) continue; (fl.length < 100 && Math.random() < .55 ? fl : gr).push([x, z, rand(.7, 1.4)]); }
  for (let i = 0; i < 120 && mu.length < 18; i++) { const a = rand(0, TAU), r = rand(36, 60), x = Math.sin(a) * r, z = Math.cos(a) * r; if (free(x, z, 6)) mu.push([x, z, rand(.8, 1.6)]); }
  for (let i = 0; i < 120 && rk.length < 24; i++) { const a = rand(0, TAU), r = rand(33, 62), x = Math.sin(a) * r, z = Math.cos(a) * r; if (free(x, z, 6)) rk.push([x, z, rand(.5, 1.8)]); }
  const fg = sph(.14, 5, 4); fg.translate(0, .3, 0); const stem = cyl(.02, .02, .3, 4); stem.translate(0, .15, 0);
  mkInst(fg, gm(0xffffff), fl, () => tc.set(pick([0xff5a8a, 0xffd23f, 0xff8a3a, 0xc06bff, 0xffffff, 0x6ad8ff])).clone()); mkInst(stem, gm(0x3a8a3a), fl);
  const tuft = cone(.18, .7, 4); tuft.translate(0, .35, 0); mkInst(tuft, gm(0xffffff), gr, () => tc.setHSL(rand(.25, .35), .6, rand(.3, .45)).clone());
  const cap_ = cone(.35, .3, 6); cap_.translate(0, .55, 0); const st_ = cyl(.08, .1, .5, 5); st_.translate(0, .25, 0);
  const mcol = () => tc.set(pick([0x6affd8, 0xc06bff, 0x6ab8ff])).clone();
  const mmat = new THREE.MeshLambertMaterial({ color: 0xffffff, emissive: 0xffffff, emissiveIntensity: .65, flatShading: true }); mkInst(cap_, mmat, mu, mcol); mkInst(st_, gm(0xe8e0d0), mu);
  mkInst(new THREE.DodecahedronGeometry(1, 0), gm(0x8a8498), rk, () => tc.setHSL(.72, .1, rand(.35, .55)).clone());
}
// ---- بركة وبط ----
{
  const px = Math.sin(4.35) * 38, pz = Math.cos(4.35) * 38, wm = mat(0x4ac8ff, { e: 0x2a98ff, ei: .9, tr: true, op: .85, r: .1 });
  const pond = M(cyl(6, 6, .2, 28), wm, px, .0, pz); pond.castShadow = false; town.add(pond); { const tr = M(new THREE.TorusGeometry(6.1, .45, 6, 28), foundation, px, .15, pz); tr.rotation.x = Math.PI / 2; town.add(tr); }
  for (let i = 0; i < 6; i++) { const a = rand(0, TAU), d = rand(1, 5), l = M(cyl(.5, .5, .04, 8), mat(0x3f9a4a, { r: 1 }), px + Math.sin(a) * d, .13, pz + Math.cos(a) * d); l.castShadow = false; town.add(l); }
  for (let i = 0; i < 3; i++) { const d = new THREE.Group(); const b = M(sph(.35, 8, 6), mat(0xffffff, { r: .8 }), 0, .25, 0); b.scale.set(1, .75, 1.35); d.add(b); d.add(M(sph(.2, 8, 6), mat(0x3a8a4a), 0, .65, .35)); const bk = M(cone(.08, .25, 5), mat(0xff9a1a), 0, .62, .6); bk.rotation.x = Math.PI / 2; d.add(bk); town.add(d); ducks.push({ d, px, pz, a: rand(0, TAU), r: rand(1.5, 4), sp: rand(.2, .4) * (i % 2 ? 1 : -1) }); }
  houses.push({ x: px, z: pz, r: 8 });
}
// ---- نقش سحري على الأرض وحجارة عائمة ----
const runeTex = canvasTex(512, 512, (x, w, h) => {
  x.translate(256, 256); x.strokeStyle = 'rgba(255,230,160,.9)'; x.fillStyle = 'rgba(255,230,160,.95)'; x.lineWidth = 3;
  for (const r of [240, 196, 120]) { x.beginPath(); x.arc(0, 0, r, 0, TAU); x.stroke(); }
  const rn = 'ᚠᚢᚦᚨᚱᚲᚷᚹᚺᚾᛁᛃᛇᛈᛉᛊᛏᛒᛖᛗᛚᛜᛞᛟ'; x.font = 'bold 34px serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
  for (let i = 0; i < 24; i++) { x.save(); x.rotate(i / 24 * TAU); x.fillText(rn[i], 0, -218); x.restore(); }
  x.beginPath(); for (let i = 0; i < 6; i++) { const a = i / 6 * TAU * 2.5 | 0; } for (let i = 0; i <= 5; i++) { const a = i * 2 * Math.PI * 2 / 5 - Math.PI / 2; x.lineTo(Math.cos(a) * 190, Math.sin(a) * 190); } x.stroke();
});
const runeDisc = new THREE.Mesh(new THREE.PlaneGeometry(30, 30), new THREE.MeshBasicMaterial({ map: runeTex, transparent: true, opacity: .55, blending: THREE.AdditiveBlending, depthWrite: false })); runeDisc.rotation.x = -Math.PI / 2; runeDisc.position.y = .05; town.add(runeDisc);
for (let i = 0; i < 6; i++) { const o = M(new THREE.OctahedronGeometry(.26), mat(0xffe08a, { e: 0xffc040, ei: 2 }), 0, 0, 0); o.castShadow = false; o.userData = { a: i / 6 * TAU, h: 2.4 + (i % 3) * .5, r: 6.3 }; town.add(o); runeOrbs.push(o); }
// فوانيس سماوية طافية (مخفّفة للأداء)
for (let i = 0; i < 6; i++) { const g = new THREE.Group(); g.add(M(new THREE.BoxGeometry(.35, .5, .35), mat(0xfff0b0, { e: 0xffc060, ei: 2 }), 0, 0, 0)); const s = glowSprite(0xffc060, 2.4, .45); g.add(s); g.userData = { a: rand(0, TAU), r: rand(12, 30), y: rand(4, 24), sp: rand(.25, .55), ph: rand(0, 6) }; town.add(g); lanterns.push(g); }
// فراشات
for (let i = 0; i < 4; i++) { const g = new THREE.Group(), col = pick([0xffd23f, 0xff8ac8, 0x8ac8ff]); for (const s of [-1, 1]) { const w = new THREE.Mesh(new THREE.PlaneGeometry(.35, .3), new THREE.MeshBasicMaterial({ color: col, side: THREE.DoubleSide })); w.position.x = s * .17; w.userData.s = s; g.add(w); } g.userData = { a: rand(0, TAU), r: rand(28, 38), sp: rand(.2, .45), ph: rand(0, 6), wing: g.children }; town.add(g); butterflies.push(g); }
// ---- قرويون ----
function buildVillager(i) {
  const g = new THREE.Group(), kid = i === 3, sk = mat(pick([0xd9a878, 0xc98a5c, 0xf0c8a0, 0x9a6a44]), { r: .7 }), cc = pick([0x2f7a72, 0x7a2f4a, 0x6a5a2a, 0x3a4a8a, 0x8a5a2a, 0x5a3a7a]), cl = mat(cc, { r: .85 }), pn = mat(0x2a2a33, { r: .8 });
  const legL = limb(.12, .5, pn, -.15, .95, 0), legR = limb(.12, .5, pn, .15, .95, 0); for (const l of [legL, legR]) l.add(M(sph(.15), mat(0x2a1a10), 0, -.72, .05)); g.add(legL, legR);
  const tor = M(cap(.28, .42), cl, 0, 1.35, 0); tor.scale.z = .85; g.add(tor);
  if (i % 2 === 0) g.add(M(cyl(.3, .5, 1.1, 12), cl, 0, .8, 0));
  const head = new THREE.Group(); head.position.set(0, 1.98, 0); g.add(head); head.add(M(sph(.25), sk));
  for (const s of [-1, 1]) head.add(M(sph(.03), mat(0x151515), s * .09, .03, .22));
  const hat = i % 3; if (hat === 0) { head.add(M(cone(.3, .35, 10), mat(pick([0xc0392b, 0x2f7a72, 0xc98a2a])), 0, .3, 0)); } else if (hat === 1) head.add(M(new THREE.SphereGeometry(.27, 12, 8, 0, TAU, 0, Math.PI * .5), mat(0x5a3a22), 0, .08, -.01)); else { head.add(M(new THREE.SphereGeometry(.27, 12, 8, 0, TAU, 0, Math.PI * .55), mat(pick([0x3a2a1a, 0xc98a3a, 0x8a8a8a])), 0, .06, -.02)); }
  const armL = limb(.09, .45, cl, -.4, 1.65, 0), armR = limb(.09, .45, cl, .4, 1.65, 0); for (const a of [armL, armR]) a.add(M(sph(.1), sk, 0, -.62, 0)); g.add(armL, armR);
  if (kid) g.scale.setScalar(.72); addBlobShadow(g, .55, .04); town.add(g);
  const line = ['مرحبًا يا بطل! الدنجن الثاني أصعب بكثير من الأول.', 'الحدّاد يطوّر الدروع أيضًا، لا تنسَ تطويرها!', 'قيل إن التنين الناري يحرس كنزًا لا يُقدّر بثمن...', 'ارمِ عملة في النافورة، فربما تتحقق أمنيتك ✨', 'خذ جرعات علاج كافية قبل أن تدخل الغابة.', 'تدحرج لحظة الهجوم وستتفادى أي ضربة!', 'لوحة المهام فيها مكافآت لمن يعمل بجد.', 'سمعت أن الصناديق في غرف الكنز تخبئ أسلحة نادرة.'][i % 8];
  const r = 9 + (i % 4) * 4.5, dir = i % 2 ? 1 : -1;
  const b = document.createElement('div'); b.className = 'lbl bubble'; b.textContent = line; document.body.appendChild(b); _extraDom.push(b);
  return { g, legL, legR, armL, armR, head, a: rand(0, TAU), r, dir, sp: rand(.05, .09), pause: 0, ph: rand(0, 6), b, bt: 0, kid };
}
for (let i = 0; i < 6; i++) villagers.push(buildVillager(i));
// حرّاس البوابات
// ---- دمية التدريب + أمنية النافورة + لوحة المهام ----
const trainDummy = LOB.dummy; let dummyWob = 0;
{
  const [bx, bz] = polar(-62, 12.5), g = new THREE.Group(); faceCenter(g, bx, bz);
  for (const s of [-1, 1]) g.add(M(cyl(.14, .17, 3.4, 8), timber, s * 1.5, 1.7, 0));
  g.add(M(new THREE.BoxGeometry(3.6, 2.4, .18), mat(0x7a4a22, { r: .9 }), 0, 2.2, 0));
  for (let k = 0; k < 6; k++) { const pp = M(new THREE.BoxGeometry(.8, 1, .03), mat(pick([0xe8d8b0, 0xf2e8c8, 0xd8c8a0]), { r: 1 }), -1.1 + (k % 3) * 1.1, 2.6 - Math.floor(k / 3) * 1.05, .12); pp.rotation.z = rand(-.07, .07); g.add(pp); }
  g.add(M(new THREE.BoxGeometry(3.9, .22, .4), timber, 0, 3.55, 0));
  const ex = new THREE.Sprite(new THREE.SpriteMaterial({ map: canvasTex(64, 64, (x) => { x.fillStyle = '#ffd23f'; x.beginPath(); x.arc(32, 32, 28, 0, TAU); x.fill(); x.fillStyle = '#2b1450'; x.font = 'bold 46px sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('!', 32, 36); }), transparent: true })); ex.scale.setScalar(1.4); ex.position.set(0, 4.6, 0); g.add(ex); g.userData.ex = ex; LOB.board = g;
  lobbyObs.push({ x: bx, z: bz, r: 2 });
  const [sx, sz] = frontOf(g, 3.2);
  addLabel(bx, 5.8, bz, '📜 لوحة المهام<small>مكافآت وأهداف</small>');
  addStation('quests', sx, sz, 3.4, '📜 لوحة المهام', () => openUI('quests'));
  const dm = trainDummy.position; addStation('train', dm.x + (dm.x > 0 ? -1 : 1) * 2.4, dm.z + 1.2, 3, '🎯 دمية التدريب (اختبر ضررك)', () => trainHit());
  addStation('wish', 0, 6.8, 3, '🪙 اطلب أمنية في النافورة', () => wishFountain());
}
function trainHit() {
  const d = trainDummy.position, crit = Math.random() < ST.crit, dmg = ST.dmg * (crit ? ST.critMul : 1) * rand(.92, 1.08);
  P.yaw = Math.atan2(d.x - P.x, d.z - P.z); P.swingT = .22; P.swingDur = .22; P.cmb = 1 + (S.stats.train || 0) % 3; S.stats.train = (S.stats.train || 0) + 1; dummyWob = .5;
  floatText(d.x, 3.4, d.z, fmt(dmg) + (crit ? '!' : ''), crit ? '#ff9a3a' : '#fff', crit ? 30 : 22); burst(d.x, 2, d.z, crit ? 16 : 8, wcol(), 5, .5); sfx.swing(); setTimeout(() => sfx.hit(), 90); trackQ('train', 1);
}
function wishFountain() {
  const cost = 20 * S.level + 30;
  if (S.gold < cost) { toast('تحتاج 🪙 ' + fmt(cost) + ' لطلب أمنية'); sfx.deny(); return; }
  S.gold -= cost; sfx.coin(); burst(0, 4, 0, 30, 0x7fe8ff, 6, 1); ringFx(0, 0, 1, 6, 0x7fe8ff, .8); trackQ('wish', 1);
  const r = Math.random(), d = Math.max(0, DUN.findIndex((_, i) => !isUnlocked(i)) - 1), top = d < 0 ? 2 : d;
  setTimeout(() => {
    if (r < .35) { S.pot.heal = Math.min(15, S.pot.heal + 1); notify('✨ تحققت أمنيتك: 🧪 جرعة علاج', '#7fe8ff'); }
    else if (r < .6) addMat(MATS[Math.min(top, 2)].k, 2 + top);
    else if (r < .85) { const g = Math.round(cost * 1.8); S.gold += g; notify('✨ النافورة ردّت لك 🪙 ' + fmt(g), '#ffd76a'); }
    else if (r < .97) giveItem(randItem(top, 1, 1));
    else { addMat('essence', 2); giveItem(randItem(top, 2, 4)); banner('🌟 أمنية نادرة!', '#ffd76a', 2200); }
    sfx.levelup(); save();
  }, 600);
}
// ---- تحديث البلدة ----
const _v3 = new THREE.Vector3();
function updateTown(dt, t) {
  winMat.emissiveIntensity = 1.4 + Math.sin(t * 2.3) * .15 + Math.sin(t * 7.1) * .06; winMatV.emissiveIntensity = 1.8 + Math.sin(t * 1.7) * .3;
  if (windmill) windmill.rotation.z += dt * .6;
  if (mageRing) { mageRing.rotation.z += dt * .5; mageRing.children.forEach(o => { const a = t * .9 + o.userData.orb * 2.1; o.position.set(Math.cos(a) * 4, Math.sin(a * 1.3) * .8, Math.sin(a) * 4); }); }
  worldAnim.forEach(b => { if (b.userData.sway) b.rotation.z = Math.sin(t * 2 + b.position.x) * .08 * b.userData.sway; });
  for (const c of chimneys) if (Math.random() < .04) emit(c.wp.x, c.wp.y, c.wp.z, rand(-.2, .3) + .5, rand(.8, 1.5), rand(-.2, .2), 0xb8a8b8, 2.0, -.3);
  runeDisc.rotation.z += dt * .06; runeDisc.material.opacity = .45 + Math.sin(t * 1.5) * .12;
  runeOrbs.forEach(o => { const u = o.userData, a = u.a + t * .5; o.position.set(Math.sin(a) * u.r, u.h + Math.sin(t * 1.6 + u.a) * .35, Math.cos(a) * u.r); o.rotation.y = t * 2; });
  lanterns.forEach(l => { const u = l.userData; u.y += u.sp * dt; if (u.y > 30) u.y = 2; l.position.set(Math.sin(u.a + t * .03) * u.r + Math.sin(t * .6 + u.ph) * 1.2, u.y, Math.cos(u.a + t * .03) * u.r); l.children[1].material.opacity = .5 + Math.sin(t * 3 + u.ph) * .15; });
  butterflies.forEach(b => { const u = b.userData; u.a += u.sp * dt * .3; b.position.set(Math.sin(u.a) * u.r + Math.sin(t * 1.3 + u.ph) * 2, 1.4 + Math.sin(t * 1.9 + u.ph) * .6, Math.cos(u.a) * u.r + Math.cos(t * 1.1 + u.ph) * 2); b.rotation.y = -u.a; const f = Math.sin(t * 22 + u.ph) * .9; u.wing.forEach(w => w.rotation.y = w.userData.s * f); });
  ducks.forEach(d => { d.a += d.sp * dt; d.d.position.set(d.px + Math.sin(d.a) * d.r, .22 + Math.sin(t * 2 + d.a) * .03, d.pz + Math.cos(d.a) * d.r); d.d.rotation.y = d.a + (d.sp > 0 ? Math.PI / 2 : -Math.PI / 2); });
  // قرويون
  for (const v of villagers) {
    let walking = true;
    if (v.pause > 0) { v.pause -= dt; walking = false; } else if (Math.random() < .002) v.pause = rand(2, 5);
    if (walking) v.a += v.dir * v.sp * dt;
    const x = Math.sin(v.a) * v.r, z = Math.cos(v.a) * v.r; const nx = x - v.g.position.x, nz = z - v.g.position.z;
    if (walking && (nx || nz)) v.g.rotation.y = turn(v.g.rotation.y, Math.atan2(nx, nz), Math.min(1, dt * 6));
    v.g.position.set(x, 0, z); const sw = walking ? Math.sin(t * 6 + v.ph) * .7 : 0;
    v.legL.rotation.x = sw; v.legR.rotation.x = -sw; v.armL.rotation.x = -sw * .8; v.armR.rotation.x = sw * .8;
    v.head.rotation.y = walking ? 0 : Math.sin(t * .8 + v.ph) * .5; v.g.position.y = walking ? Math.abs(Math.sin(t * 6 + v.ph)) * .05 : 0;
    const near = Math.hypot(P.x - x, P.z - z) < 7 && mode === 'lobby';
    if (near) { v.pause = Math.max(v.pause, .5); v.g.rotation.y = turn(v.g.rotation.y, Math.atan2(P.x - x, P.z - z), Math.min(1, dt * 5)); v.armR.rotation.x = -2.4 + Math.sin(t * 5) * .3; }
    v.bt = lerp(v.bt, near ? 1 : 0, Math.min(1, dt * 6));
    if (v.bt > .02 && mode === 'lobby') { _v3.set(x, (v.kid ? 3.2 : 4.1), z).project(camera); if (_v3.z < 1) { v.b.style.display = 'block'; v.b.style.opacity = v.bt; v.b.style.transform = `translate(${(_v3.x * .5 + .5) * innerWidth}px,${(-_v3.y * .5 + .5) * innerHeight}px) translate(-50%,-100%)`; } else v.b.style.display = 'none'; } else v.b.style.display = 'none';
  }
  // لوحة المهام: علامة تعجّب
  if (LOB.board) LOB.board.userData.ex.position.y = 4.6 + Math.sin(t * 3) * .18;
  if (dummyWob > 0) { dummyWob -= dt; trainDummy.rotation.z = Math.sin(dummyWob * 28) * dummyWob * .25; } else trainDummy.rotation.z = 0;
  // يراعات خفيفة
  if (Math.random() < .08) { const a = rand(0, TAU), r = rand(10, 36); emit(Math.sin(a) * r, rand(.5, 2.8), Math.cos(a) * r, rand(-.25, .25), rand(-.08, .3), rand(-.25, .25), 0xd8ff7a, rand(1.6, 2.6), 0); }
}

// تقليل الأحمال: المجسمات الصغيرة لا ترمي ظلالًا (توفير نداءات رسم في تمرير الظل)
lobby.updateMatrixWorld(true);
{ const _s = new THREE.Vector3(); lobby.traverse(o => { if (o.isMesh && !o.isInstancedMesh && o.castShadow) { if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere(); o.matrixWorld.decompose(new THREE.Vector3(), new THREE.Quaternion(), _s); if (o.geometry.boundingSphere.radius * Math.max(_s.x, _s.y, _s.z) < .75) o.castShadow = false; } }); }

// ===== دمج المجسمات الثابتة تلقائيًا (يقلل نداءات الرسم بشكل كبير) =====
// نرصد أي مجسم يتحرك خلال ~5 ثوان؛ الثابت فقط يُدمج حسب (الخامة × خلية مكانية).
let batchState = { t: 0, snaps: [], done: false, list: null };
function lobbyBatch(dt) {
  const B = batchState; if (B.done) return; B.t += dt;
  if (!B.list) { B.list = []; lobby.traverse(o => { if (o.isMesh && !o.isInstancedMesh && !o.isSkinnedMesh && !Array.isArray(o.material) && !o.material.transparent && o.geometry && o.geometry.attributes.position) B.list.push(o); }); }
  const marks = [.4, 1.1];
  if (B.snaps.length < marks.length && B.t >= marks[B.snaps.length]) { lobby.updateMatrixWorld(true); B.snaps.push(B.list.map(o => o.matrixWorld.elements.slice(0, 16).concat(o.visible ? 1 : 0))); return; }
  if (B.snaps.length < marks.length) return;
  B.done = true;
  const inv = new THREE.Matrix4().copy(lobby.matrixWorld).invert(), cells = new Map(), v = new THREE.Vector3();
  let merged = 0;
  B.list.forEach((o, i) => {
    for (let s = 1; s < B.snaps.length; s++) { const a = B.snaps[0][i], b = B.snaps[s][i]; for (let k = 0; k < 17; k++) if (Math.abs(a[k] - b[k]) > 1e-5) return; }
    if (!B.snaps[0][i][16]) return; let anc = o.parent; while (anc && anc !== lobby) { if (!anc.visible) return; anc = anc.parent; }
    o.getWorldPosition(v); for (const s of stations) if (Math.hypot(v.x - s.x, v.z - s.z) < s.r + 1.5) return;
    if (o.userData.keep) return;
    const g = o.geometry, names = Object.keys(g.attributes).sort().join(','), cx = Math.floor(v.x / 40), cz = Math.floor(v.z / 40), mt = o.material, plain = !(mt.emissive && mt.emissive.getHex() && mt.emissiveIntensity > 0), msig = plain ? [mt.type, mt.color.getHex(), mt.flatShading, mt.side, mt.map && mt.map.uuid, mt.vertexColors, mt.opacity].join('_') : mt.uuid, key = msig + '|' + names + '|' + (o.castShadow ? 1 : 0) + '|' + (o.receiveShadow ? 1 : 0) + '|' + cx + ',' + cz;
    let c = cells.get(key); if (!c) { c = { mat: o.material, cs: o.castShadow, rs: o.receiveShadow, items: [] }; cells.set(key, c); } c.items.push(o);
  });
  for (const c of cells.values()) {
    if (c.items.length < 2) continue;
    const parts = c.items.map(o => { let g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone(); g.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld)); return g; });
    const names = Object.keys(parts[0].attributes); let total = 0; parts.forEach(g => total += g.attributes.position.count);
    const G = new THREE.BufferGeometry();
    for (const n of names) { const isz = parts[0].attributes[n].itemSize, arr = new Float32Array(total * isz); let off = 0; parts.forEach(g => { arr.set(g.attributes[n].array, off); off += g.attributes[n].array.length; }); G.setAttribute(n, new THREE.BufferAttribute(arr, isz)); }
    G.computeBoundingSphere(); const m = new THREE.Mesh(G, c.mat); m.castShadow = c.cs; m.receiveShadow = c.rs; lobby.add(m);
    c.items.forEach(o => { o.visible = false; }); parts.forEach(g => g.dispose()); merged += c.items.length;
  }
}


// ================= حالة اللعبة =================
let mode = 'title', locked = false, shake = 0, bannerT = 0, settingsFrom = 'title';
const P = { x: 0, z: 0, yaw: 0, hp: 100, maxHp: 100, atkCd: 0, swingT: 0, swingHit: true, roll: 0, rollCd: 0, rdx: 0, rdz: 0, inv: 0, moving: 0, vx: 0, vz: 0, cmb: 1, swingDur: .28, pdT: 0, hits: 0, hitT: 0, st: 100, stDelay: 0, spCd: 0, dash: 0, ddx: 0, ddz: 0, spin: 0, spinTick: 0, potCd: 0, scroll: 0, elixir: 0, hzT: 0, dashHit: null, hurtT: 0 };
let combo = 0, comboT = 0, hitStop = 0, slowT = 0;
let enemies = [], projs = [], pprojs = [], HERO = null, roomR = 25, OBS = lobbyObs;
let camYaw = 0, camPitch = .35, camDist = 10, atkHeld = false;
const camT = { x: 0, z: 0 };
const keys = {};
let run = null;
const sched = [];
const later = (t, fn) => sched.push({ t, fn });
function updateSched(dt) { for (let i = sched.length - 1; i >= 0; i--) { const s = sched[i]; if (!s) continue; s.t -= dt; if (s.t <= 0) { sched.splice(i, 1); try { s.fn(); } catch (e) { console.error(e); } } } }

// ================= العناصر والمعدات =================
const DM = DUN.map(d => d.mult);
const itemById = id => S.inv.find(i => i.id === id) || null;
const curItem = (k = 'weapon') => itemById(S.equip[k]);
const wcol = () => { const w = curItem(); return RAR[w ? w.r : 0].col; };
const weaponDmg = it => WT[it.type].base * RAR[it.r].mul * DM[it.d] * (1 + .12 * it.lv);
const armorHp = it => Math.round(30 * RAR[it.r].mul * DM[it.d] * (1 + .1 * it.lv));
const armorDef = it => .02 * (it.r + 1) * (1 + .04 * it.lv);
const sellVal = it => Math.max(5, Math.round(15 * RAR[it.r].mul * RAR[it.r].mul * DM[it.d] * (1 + it.lv * .6)));
function fixSave() {
  if (!S.inv.length) S.inv.push({ id: S.nid++, kind: 'weapon', type: 'sword', d: 0, r: 0, lv: 0, name: 'سيف المبتدئ', aff: [] });
  if (!itemById(S.equip.weapon)) S.equip.weapon = (S.inv.find(i => i.kind === 'weapon') || S.inv[0]).id;
  for (const k of ['armor', 'amulet', 'boots']) if (S.equip[k] && !itemById(S.equip[k])) S.equip[k] = null;
}
fixSave();
function rollRarity(floor = 0, boost = 0) {
  const w = RAR.map((r, i) => r.w * (i >= 2 ? 1 + boost : 1)), tot = w.reduce((a, b) => a + b, 0);
  let x = Math.random() * tot, r = 0; for (; r < 4; r++) { x -= w[r]; if (x < 0) break; }
  return Math.max(r, floor);
}
function makeItem(kind, d, r, type) {
  if (kind === 'weapon' && !type) type = pick(Object.keys(WT));
  const L = NAMES[type || kind], nm = pick(L);
  const it = { id: S.nid++, kind, type: type || null, d, r, lv: 0, aff: [], name: kind === 'weapon' ? WT[type].name + ' ' + nm : nm };
  if (kind === 'weapon') { const n = r >= 4 ? 2 : r >= 2 ? 1 : 0; it.aff = shuffle(Object.keys(AFX)).slice(0, n); }
  return it;
}
function randItem(d, floor = 0, boost = 0, kind) {
  kind = kind || pick(['weapon', 'weapon', 'armor', 'armor', 'amulet', 'boots']);
  return makeItem(kind, d, rollRarity(floor, boost));
}
function notify(txt, color = '#fff') {
  const f = $('feed'), d = document.createElement('div'); d.className = 'fd'; d.style.borderColor = color; d.innerHTML = txt; f.appendChild(d);
  while (f.children.length > 6) f.firstChild.remove();
  setTimeout(() => { d.style.opacity = 0; setTimeout(() => d.remove(), 650); }, 4200);
}
function giveItem(it) {
  if (S.inv.length >= 60) { const g = sellVal(it); S.gold += g; notify('📦 المخزن ممتلئ — بيع تلقائي +' + fmt(g) + ' 🪙', '#ffd76a'); return false; }
  S.inv.push(it); S.stats.items++; if (it.r >= 2) trackQ('rare', 1); if (run) run.loot.push(it);
  notify((it.kind === 'weapon' ? WT[it.type].icon : KIND_ICON[it.kind]) + ' <b style="color:' + RAR[it.r].hex + '">' + it.name + '</b> • ' + RAR[it.r].n, RAR[it.r].hex);
  if (it.r >= 3) { sfx.levelup(); banner('✨ غنيمة ' + RAR[it.r].n + ': ' + it.name, RAR[it.r].hex, 2600); }
  else sfx.card();
  return true;
}
function addMat(k, n) {
  if (n <= 0) return; S.mats[k] += n; if (run) run.mats[k] += n;
  const m = MATS.find(x => x.k === k); notify(m.ic + ' ' + m.n + ' ×' + n, '#9ad7ff');
}

// ================= الإحصائيات =================
const zeroMods = () => ({ dmg: 0, as: 0, spd: 0, hp: 0, def: 0, crit: 0, critDmg: 0, ls: 0, regen: 0, gold: 0, stam: 0, burn: 0, shock: 0, reach: 0, xp: 0, fin: 0, rollCd: 0 });
const ST = {};
function recalc() {
  const m = run ? run.mods : zeroMods(), w = curItem('weapon'), ar = curItem('armor'), am = curItem('amulet'), bo = curItem('boots'), W = WT[w.type], lvl = S.level;
  let gearHp = 0, gdef = 0, gdmg = 0, gcrit = 0, gspd = 0, gstam = 0;
  if (ar) { gearHp += armorHp(ar); gdef += armorDef(ar); }
  if (am) { gdmg += .04 * (am.r + 1); gcrit += .02 * (am.r + 1); }
  if (bo) { gspd += .02 * (bo.r + 1); gstam += 6 * (bo.r + 1); }
  let wcrit = W.crit || 0, was = 0; if (w.lv >= 5) wcrit += .05; if (w.lv >= 10) { wcrit += .10; was += .10; }
  const af = k => w.aff.includes(k), oldMax = ST.maxHp || 0;
  ST.w = w; ST.W = W;
  ST.dmg = weaponDmg(w) * (1 + .03 * (lvl - 1)) * (1 + m.dmg + gdmg) * (P.scroll > 0 ? 1.35 : 1);
  ST.rate = W.rate / (1 + m.as + was);
  ST.reach = W.reach + m.reach;
  ST.crit = clamp(.05 + wcrit + m.crit + gcrit + (af('crit') ? .1 : 0), 0, .9);
  ST.critMul = 2 + m.critDmg;
  ST.maxHp = Math.round((100 + 12 * (lvl - 1) + gearHp) * (1 + m.hp));
  ST.def = clamp(1 - (1 - gdef) * (1 - m.def), 0, .75);
  ST.speed = 8 * (1 + m.spd + gspd);
  ST.regen = m.regen; ST.ls = m.ls + (af('ls') ? .04 : 0); ST.burn = m.burn + (af('burn') ? .3 : 0); ST.shock = m.shock + (af('shock') ? .15 : 0); ST.frost = af('frost');
  ST.goldM = 1 + m.gold; ST.xpM = 1 + m.xp; ST.maxSt = 100 + m.stam + gstam; ST.rollCd = .85 * (1 - m.rollCd); ST.fin = 1 + m.fin;
  P.maxHp = ST.maxHp; if (ST.maxHp > oldMax && oldMax) P.hp += ST.maxHp - oldMax; P.hp = Math.min(P.hp, P.maxHp);
  return ST;
}
const xpNeed = l => Math.floor(30 * Math.pow(l, 1.35));
function giveXP(n) {
  n = Math.round(n * ST.xpM); S.xp += n; if (run) run.xp += n;
  let up = false; while (S.xp >= xpNeed(S.level) && S.level < 60) { S.xp -= xpNeed(S.level); S.level++; up = true; }
  if (up) {
    recalc(); P.hp = Math.min(P.maxHp, P.hp + P.maxHp * .35); sfx.levelup(); banner('⭐ ارتفع مستواك إلى ' + S.level + '!', '#ffd76a', 1800);
    ringFx(P.x, P.z, .5, 5, 0xffd76a, .7, .9); burst(P.x, 1.2, P.z, 40, 0xffd76a, 8, 1); floatText(P.x, 3, P.z, 'LEVEL UP!', '#ffd76a', 30);
  }
}
const scaleFor = s => ({ hp: Math.pow(1.12, s - 1), dmg: Math.pow(1.085, s - 1), gold: Math.pow(1.11, s - 1), xp: Math.pow(1.09, s - 1) });

function rebuildHero() {
  if (HERO) {
    scene.remove(HERO.root);
    if (HERO.trail) {
      scene.remove(HERO.trail.mesh);
      HERO.trail.mesh.geometry?.dispose();
      HERO.trail.mesh.material?.dispose();
    }
  }
  HERO = buildHero(S.look, curItem('weapon'), S.dun.filter(d => d.cleared).length);
  addBlobShadow(HERO.root, .72, .05);
  scene.add(HERO.root); HERO.root.position.set(P.x, 0, P.z); HERO.root.rotation.y = P.yaw;
}
const bossAlive = () => enemies.some(e => e.boss);
function toast(t) { const e = $('toast'); e.textContent = t; e.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => e.classList.remove('on'), 2400); }
function banner(txt, color = '#fff', ms = 2400) { const b = $('banner'); b.textContent = txt; b.style.color = color; b.classList.add('on'); clearTimeout(bannerT); bannerT = setTimeout(() => b.classList.remove('on'), ms); }

// أصوات إضافية
sfx.clang = (v = 1) => { tone(1400, .09, 'square', .05 * v, 700); tone(2300, .05, 'triangle', .04 * v); };
sfx.levelup = () => [523, 659, 784, 1047, 1319].forEach((f, i) => setTimeout(() => tone(f, .25, 'triangle', .1), i * 80));
sfx.card = () => { tone(700, .1, 'triangle', .08); setTimeout(() => tone(1100, .15, 'triangle', .08), 70); };
sfx.portal = () => tone(150, .9, 'sine', .14, 800);
sfx.deny = () => tone(120, .15, 'square', .06, 80);
sfx.zap = () => { tone(1200, .12, 'sawtooth', .06, 200); tone(300, .2, 'square', .04, 80); };

// تأثير صاعقة
function lightningFx(x1, y1, z1, x2, y2, z2, col = 0xbfe8ff) {
  const pts = [], n = 7;
  for (let i = 0; i <= n; i++) { const k = i / n, j = i === 0 || i === n ? 0 : .5; pts.push(new THREE.Vector3(lerp(x1, x2, k) + rand(-j, j), lerp(y1, y2, k) + rand(-j, j) * .5, lerp(z1, z2, k) + rand(-j, j))); }
  const g = new THREE.BufferGeometry().setFromPoints(pts), m = new THREE.LineBasicMaterial({ color: col, transparent: true, opacity: 1, blending: THREE.AdditiveBlending });
  addTimed(new THREE.Line(g, m), m, .22, 1);
}
function slashFx(fin) {
  const W = ST.W, col = wcol(), isSpear = W === WT.spear;
  if (isSpear) {
    const L = ST.reach * (fin ? 1.4 : 1) + 1, g = new THREE.PlaneGeometry(fin ? 1.1 : .55, L); g.translate(0, L / 2, 0);
    const m = new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: .85, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending });
    const me = new THREE.Mesh(g, m); me.rotation.x = -Math.PI / 2;
    const grp = new THREE.Group(); grp.add(me); grp.position.set(P.x, 1.1, P.z); grp.rotation.y = P.yaw + Math.PI; addTimed(grp, m, .22, .85); return;
  }
  const len = (W === WT.dagger ? .6 : W === WT.axe ? 1.3 : fin ? 1.15 : .8) * Math.PI, out = ST.reach + (fin ? .8 : .3);
  const g = new THREE.RingGeometry(1.2, out, 32, 1, -len / 2, len);
  const m = new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: .8, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending });
  const me = new THREE.Mesh(g, m); me.rotation.x = -Math.PI / 2;
  const grp = new THREE.Group(); grp.add(me); grp.position.set(P.x, 1.0 + (P.cmb === 2 ? .25 : 0), P.z); grp.rotation.y = P.yaw - Math.PI / 2;
  addTimed(grp, m, fin ? .32 : .2, .8, { grow: .15 });
}

// ================= العوائق =================
function collideObs(o, r) {
  for (const b of OBS) { const dx = o.x - b.x, dz = o.z - b.z, d = Math.hypot(dx, dz), m = b.r + r; if (d < m && d > .0001) { o.x = b.x + dx / d * m; o.z = b.z + dz / d * m; } }
}
function inObs(x, z, r = 0) { for (const b of OBS) if (Math.hypot(x - b.x, z - b.z) < b.r + r) return true; return false; }


// ================= تحريك الشخصية وتأثيرات القتال =================
const dying = [], sprFx = [];
const turnDiff = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b));
function sprite(x, y, z, col, size, life, tex = dotTex, op = .9) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, color: col, transparent: true, opacity: op, blending: THREE.AdditiveBlending, depthWrite: false }));
  s.position.set(x, y, z); s.scale.setScalar(size); scene.add(s); sprFx.push({ s, t: 0, life, size, op });
  if (sprFx.length > 36) { const o = sprFx.shift(); scene.remove(o.s); o.s.material.dispose(); }
}
function updateSprFx(dt) {
  for (let i = sprFx.length - 1; i >= 0; i--) { const f = sprFx[i]; f.t += dt; const k = f.t / f.life; if (k >= 1) { scene.remove(f.s); f.s.material.dispose(); sprFx.splice(i, 1); continue; } f.s.scale.setScalar(f.size * (.6 + k * 1.1)); f.s.material.opacity = f.op * (1 - k) * (1 - k); }
}
function hitFx(e, crit, o = {}) {
  const y = e.y + 1.4 + (e.boss ? 1.2 : 0);
  sprite(e.x, y, e.z, crit ? 0xffe08a : 0xffffff, crit ? 4.2 : 2.2, crit ? .3 : .17, crit ? starTex : dotTex);
  burst(e.x, y, e.z, crit ? 10 : 5, 0xfff2c0, 10, .25, 10);
  if (crit) { ringFx(e.x, e.z, .4, 2.8, 0xffb040, .3, .8); hitStop = Math.max(hitStop, .03); }
}
function dyingAdd(e) {
  dying.push({ w: e.w, fm: e.fm, t: 0, dur: e.boss ? 1.5 : .55, y: e.y, boss: e.boss, x: e.x, z: e.z, tilt: rand(-.7, .7), s0: e.w.scale.x, bt: 0 });
  burst(e.x, e.y + 1.2, e.z, e.boss ? 40 : 12, 0xfff2c0, 4, 1.1, -2);
}
function updateDying(dt) {
  for (let i = dying.length - 1; i >= 0; i--) {
    const d = dying[i]; d.t += dt; const k = d.t / d.dur;
    if (k >= 1) { scene.remove(d.w); dying.splice(i, 1); continue; }
    d.w.scale.setScalar(d.s0 * (1 - k * k * (d.boss ? .6 : 1))); d.w.position.y = d.y - k * (d.boss ? 1.2 : .5); d.w.rotation.x += dt * d.tilt * 3; d.w.rotation.z += dt * d.tilt * 2;
    d.fm.forEach(m => { if (m.emissive) m.emissive.setRGB(k * 1.2, k * .8, k * .5); });
    if (d.boss) { d.bt -= dt; if (d.bt <= 0) { d.bt = .18; burst(d.x + rand(-2, 2), d.y + rand(.5, 4), d.z + rand(-2, 2), 14, pick([0xffd76a, 0xff6a3a, 0xffffff]), 7, .7); shake = Math.max(shake, .3); } }
    else if (Math.random() < .5) emit(d.x + rand(-.4, .4), d.y + 1 + k * 2, d.z + rand(-.4, .4), 0, 2, 0, 0xe0d0ff, .6, 0);
  }
}
function clearFx2() { dying.forEach(d => scene.remove(d.w)); dying.length = 0; sprFx.forEach(f => { scene.remove(f.s); f.s.material.dispose(); }); sprFx.length = 0; }

// ---- أثر السلاح ----
const TRAIL_N = 12;
function ensureTrail() {
  if (HERO.trail) return HERO.trail;
  const geo = new THREE.BufferGeometry(), pos = new Float32Array(TRAIL_N * 6), col = new Float32Array(TRAIL_N * 6), idx = [];
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  for (let i = 0; i < TRAIL_N - 1; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } geo.setIndex(idx);
  const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
  mesh.frustumCulled = false; scene.add(mesh); return HERO.trail = { mesh, pos, col, hist: [] };
}
const _tA = new THREE.Vector3(), _tB = new THREE.Vector3(), _tc = new THREE.Color();
function updateTrail(dt, active) {
  const tr = ensureTrail(), h = HERO;
  if (active) { h.tip.getWorldPosition(_tA); h.armR.getWorldPosition(_tB); _tB.lerp(_tA, .5); tr.hist.unshift([_tA.x, _tA.y, _tA.z, _tB.x, _tB.y, _tB.z]); if (tr.hist.length > TRAIL_N) tr.hist.pop(); }
  else if (tr.hist.length) { tr.hist.pop(); if (tr.hist.length) tr.hist.pop(); }
  tr.mesh.visible = tr.hist.length > 1; if (!tr.mesh.visible) return;
  _tc.setHex(wcol());
  for (let i = 0; i < TRAIL_N; i++) {
    const hh = tr.hist[Math.min(i, tr.hist.length - 1)], a = Math.pow(1 - i / TRAIL_N, 1.6) * (i < tr.hist.length ? .9 : 0);
    tr.pos.set(hh, i * 6); tr.col[i * 6] = tr.col[i * 6 + 3] = _tc.r * a; tr.col[i * 6 + 1] = tr.col[i * 6 + 4] = _tc.g * a; tr.col[i * 6 + 2] = tr.col[i * 6 + 5] = _tc.b * a;
  }
  tr.mesh.geometry.attributes.position.needsUpdate = true; tr.mesh.geometry.attributes.color.needsUpdate = true;
}

// ---- الحركة ----
const AN = { lean: 0, turn: 0, lastYaw: 0, dead: 0, sgn: 1, hurtK: 0, sq: 0 };
const SW = { // مفاتيح الضربات: [رفع، نهاية، التفاف بداية، التفاف نهاية، ميلان]
  sword: [[-3.0, -.4, .6, -.6, .25], [-.2, -2.7, -.6, .7, .2], [-3.5, .6, 0, 0, .45]],
  dagger: [[-2.2, -.5, .4, -.5, .2], [-.3, -2.2, -.5, .6, .2], [-2.6, .2, 0, 0, .4]],
  axe: [[-3.1, -.3, .7, -.7, .3], [-.1, -2.9, -.7, .8, .25], [-3.5, .5, 0, 0, .5]],
  spear: [[-.9, -1.6, 0, 0, .1], [-.9, -1.6, .2, -.2, .1], [-.7, -1.7, 0, 0, .2]],
  hammer: [[-3.4, -.1, 0, 0, .45], [-3.4, -.1, .3, -.3, .45], [-3.6, .2, 0, 0, .6]]
};
function stepFx(side) {
  const surf = lobby.visible && Math.hypot(P.x, P.z) > 30.5 ? 'grass' : 'stone';
  const fx = Math.cos(P.yaw) * side * .18, fz = -Math.sin(P.yaw) * side * .18;
  burst(P.x + fx, .1, P.z + fz, 3, surf === 'grass' ? 0x6fc060 : 0xcfc8d8, 1.6, .35, 3);
  sfx.step(surf);
}
function animHero(dt, t, moveAmt, running) {
  const h = HERO; if (!h) return;
  if (mode === 'dead') {
    AN.dead = Math.min(1, AN.dead + dt * 1.8); const k = easeOut(AN.dead);
    h.body.rotation.x = lerp(0, -1.5, k); h.body.position.y = lerp(1, .5, k); h.armL.rotation.x = lerp(0, -2.7, k); h.armR.rotation.x = lerp(0, -2.1, k); h.legL.rotation.x = lerp(0, .3, k); h.legR.rotation.x = lerp(0, -.2, k); updateTrail(dt, false); return;
  } else if (AN.dead > 0) { AN.dead = 0; h.body.position.set(0, 1, 0); h.body.rotation.set(0, 0, 0); }
  const sp = moveAmt, f = running ? 13 : 9.5, ph = t * f, idle = 1 - Math.min(1, sp * 1.5);
  AN.lean = lerp(AN.lean, sp * (running ? .36 : .17), Math.min(1, dt * 9));
  const yd = turnDiff(P.yaw, AN.lastYaw) / Math.max(dt, .001); AN.lastYaw = P.yaw; AN.turn = lerp(AN.turn, clamp(yd * .035, -.3, .3), Math.min(1, dt * 7));
  const sw = Math.sin(ph) * sp * 1;
  h.legL.rotation.x = sw; h.legR.rotation.x = -sw;
  h.legL.position.y = .98 + Math.max(0, Math.cos(ph)) * .07 * sp; h.legR.position.y = .98 + Math.max(0, -Math.cos(ph)) * .07 * sp;
  h.armL.rotation.x = -sw * .85 + Math.sin(t * 2 + 1) * .04 * idle; h.armL.rotation.z = -.1 - idle * .04;
  h.armR.rotation.x = sw * .7 - .28 + Math.sin(t * 2) * .04 * idle; h.armR.rotation.z = .12;
  h.body.scale.y = 1 + Math.sin(t * 2) * .01 * idle + AN.sq; AN.sq = lerp(AN.sq, 0, Math.min(1, dt * 12));
  h.body.rotation.set(AN.lean, -sw * .11, AN.turn); h.body.position.set(0, 1 + Math.abs(Math.sin(ph)) * .06 * sp, 0);
  if (h.head) { h.head.rotation.set(-AN.lean * .65 + Math.sin(ph * 2) * .02 * sp, Math.sin(t * .7) * .22 * idle + sw * .08, -AN.turn * .4); }
  h.aura.rotation.y = t * 1.4;
  // قدم: خطوات
  const sg = Math.sign(Math.sin(ph)); if (sp > .3 && sg !== AN.sgn && mode !== 'ui') { AN.sgn = sg; stepFx(sg); } else if (sp <= .3) AN.sgn = sg;
  // هجوم
  let trail = false; const W = ST.W, wt = ST.w ? ST.w.type : 'sword';
  if (P.spin > 0) { h.body.rotation.y = t * 22; h.armR.rotation.x = -1.55; h.armR.rotation.z = -.9; h.armL.rotation.z = .9; h.body.rotation.x = .12; trail = true; }
  else if (P.dash > 0) { h.body.rotation.x = .75; h.armR.rotation.x = -1.4; h.armL.rotation.x = -1.4; trail = true; }
  else if (P.roll > 0) {
    const k = 1 - P.roll / .42; h.body.rotation.x = k * TAU; h.body.position.y = 1 + .3 * Math.sin(k * Math.PI) - .15; h.body.scale.y = 1 - .18 * Math.sin(k * Math.PI);
    h.armL.rotation.x = -1.3; h.armR.rotation.x = -1.3; h.legL.rotation.x = -1; h.legR.rotation.x = -1;
  } else if (P.swingT > 0) {
    const k = clamp(1 - P.swingT / P.swingDur, 0, 1), key = (SW[wt] || SW.sword)[P.cmb - 1], wu = .3, st = .62;
    let ang, tw, ln;
    if (k < wu) { const u = easeOut(k / wu); ang = lerp(-.15, key[0], u); tw = lerp(0, key[2], u); ln = lerp(0, -.12, u); h.legL.rotation.x = -.35 * u; h.legR.rotation.x = .35 * u; }
    else if (k < st) { const u = (k - wu) / (st - wu), e = 1 - Math.pow(1 - u, 3); ang = lerp(key[0], key[1], e); tw = lerp(key[2], key[3], e); ln = lerp(-.12, key[4], e); h.legL.rotation.x = lerp(-.35, .5, e); h.legR.rotation.x = lerp(.35, -.45, e); trail = true; }
    else { const u = easeOut((k - st) / (1 - st)); ang = lerp(key[1], -.15, u); tw = key[3] * (1 - u); ln = key[4] * (1 - u); h.legL.rotation.x = .5 * (1 - u); h.legR.rotation.x = -.45 * (1 - u); trail = u < .4; }
    h.armR.rotation.x = ang; h.body.rotation.y = tw; h.body.rotation.x = ln; h.armL.rotation.x = -ang * .35;
    if (wt === 'spear' && k >= wu && k < st) h.body.position.z = .35 * Math.sin((k - wu) / (st - wu) * Math.PI);
    if (P.cmb === 3 && wt !== 'spear') h.body.position.y += Math.sin(k * Math.PI) * (wt === 'hammer' ? -.05 : .25);
    if (wt === 'hammer' && k > st - .03 && k < st + .05) AN.sq = .05;
  }
  if (P.hurtT > 0) { P.hurtT -= dt; const k = P.hurtT / .35; h.body.rotation.x -= .4 * k; h.body.position.z -= .18 * k; h.head && (h.head.rotation.x -= .3 * k); h.armL.rotation.x -= 1 * k; h.armR.rotation.x -= .7 * k; }
  const r = ST.w ? ST.w.r : 0;
  if (r >= 3 && h.tip) {
    h.tip.getWorldPosition(tv);
    if (r === 4) { for (let i = 0; i < 2; i++) emit(tv.x + rand(-.1, .1), tv.y + rand(-.1, .1), tv.z + rand(-.1, .1), rand(-.5, .5), rand(1, 2.5), rand(-.5, .5), Math.random() < .5 ? 0xff5a1a : 0xffb02a, .5, -1); }
    else if (Math.random() < .4) emit(tv.x, tv.y, tv.z, rand(-.3, .3), rand(.2, 1), rand(-.3, .3), 0xffe27a, .5, 0);
  }
  updateTrail(dt, trail && mode !== 'ui' && mode !== 'paused');
}

// ================= الأعداء =================
const XPB = { spider: 6, wolf: 9, skeleton: 8, zombie: 14 };
function spawnEnemy(type, x, z, o = {}) {
  const def = ET[type], b = def.build(), st = o.stage || 1, sc = scaleFor(st), info = o.final || null;
  const w = new THREE.Group(); w.rotation.order = 'YXZ'; w.add(b.g); scene.add(w);
  const fm = []; b.g.traverse(m => { if (m.isMesh && m.material.userData.flash !== false && !fm.includes(m.material)) fm.push(m.material); });
  let hp = def.hp * sc.hp, dmg = def.dmg * sc.dmg, gold = def.gold * sc.gold, r = def.r, xp = (XPB[type] || 10) * sc.xp, name = '';
  if (info) { hp = info.hp; dmg = info.dmg; gold = info.gold; r = info.r; xp = 400 * sc.xp; name = info.name; }
  else if (o.elite) { hp = 900 * sc.hp; dmg = 22 * sc.dmg; gold = 70 * sc.gold; r = 2.9; xp = 60 * sc.xp; name = '⭐ حارس النخبة'; }
  const e = {
    type, def, w, anim: b.anim, x, z, y: 0, hp, dmg, spd: def.spd * (1 + Math.min(st, 30) * .004), r, gold, xp,
    t: rand(0, 6), cd: rand(.3, 1), state: 'chase', st: 0, flash: 0, kx: 0, kz: 0, mvx: 0, mvz: 0, moving: 0, face: 0, boss: !!def.boss, name,
    age: 0, fm, sdir: Math.random() < .5 ? 1 : -1, sdT: rand(1, 3), fireT: 2, diveT: 6, chT: 5, slamT: 4, rockT: 6, orbT: 2.5, sumT: 8, orb: rand(0, TAU), od: Math.random() < .5 ? 1 : -1, hit: false, stun: 0, flinch: 0, tilt: 0, phase: 1, trans: 0, chained: false, teleT: 6,
    final: !!info, mini: !!o.elite, sz: o.elite ? .75 : 1, stage: st, burnT: 0, burnD: 0, slowT: 0, metT: 3
  };
  e.maxHp = e.hp; if (e.boss && type === 'dragon') e.y = 3.4;
  addBlobShadow(w, Math.max(.55, r * .92), .05);
  e.face = Math.atan2(P.x - x, P.z - z);
  enemies.push(e);
  if (e.boss && !e.mini) { sfx.roar(); shake = 1; } else if (e.mini) { sfx.roar(); shake = .4; }
  return e;
}
function spawnRing(type, o = {}) {
  let x = 0, z = 0;
  for (let k = 0; k < 10; k++) { const a = rand(0, TAU), d = roomR - 3 - rand(0, 2); x = Math.sin(a) * d; z = Math.cos(a) * d; if (Math.hypot(x - P.x, z - P.z) > 12 && !inObs(x, z, 1.5)) break; }
  ringFx(x, z, .5, 2.4, 0xb08aff, .5, .7);
  return spawnEnemy(type, x, z, o);
}

function shoot(o) {
  const col = o.col, m = o.arrow ? M(cyl(.03, .03, .8, 6), mat(0xe8e4d4, { e: 0x998877 }), 0, 0, 0) : M(sph(o.size || .3, 10, 8), mat(col, { e: col, ei: 2.5 }), 0, 0, 0);
  m.castShadow = false; m.position.set(o.x, o.y, o.z);
  const d = new THREE.Vector3(o.vx, o.vy, o.vz).normalize();
  if (o.arrow) m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d);
  scene.add(m); projs.push({ m, vx: o.vx, vy: o.vy, vz: o.vz, dmg: o.dmg, life: o.life || 4, col, size: o.size || .3 });
}
function aimShoot(e, y, ang, spd, dmg, col, size, extra = {}) {
  const dx = P.x - e.x, dz = P.z - e.z, d = Math.hypot(dx, dz) || 1, base = Math.atan2(dx, dz) + ang, dy = (1.2 - y) / d * .5;
  shoot({ x: e.x + Math.sin(base) * 1.2, y, z: e.z + Math.cos(base) * 1.2, vx: Math.sin(base) * spd, vy: dy * spd, vz: Math.cos(base) * spd, dmg, col, size, ...extra });
}
function updateProjs(dt) {
  for (let i = projs.length - 1; i >= 0; i--) {
    const p = projs[i]; p.m.position.x += p.vx * dt; p.m.position.y += p.vy * dt; p.m.position.z += p.vz * dt; p.life -= dt;
    if (Math.random() < .5) emit(p.m.position.x, p.m.position.y, p.m.position.z, 0, 0, 0, p.col, .3, 0);
    const dx = p.m.position.x - P.x, dz = p.m.position.z - P.z, dy = p.m.position.y - 1.1;
    let dead = false;
    if (Math.hypot(dx, dz) < .8 + p.size && Math.abs(dy) < 1.5) { hurtPlayer(p.dmg); dead = true; burst(p.m.position.x, p.m.position.y, p.m.position.z, 8, p.col, 3, .4); }
    if (p.life <= 0 || p.m.position.y < .1 || Math.hypot(p.m.position.x, p.m.position.z) > roomR + 8 || (p.m.position.y < 2.4 && inObs(p.m.position.x, p.m.position.z, p.size * .6))) dead = true;
    if (dead) { scene.remove(p.m); p.m.geometry.dispose(); p.m.material?.dispose?.(); projs.splice(i, 1); }
  }
}

function hurtPlayer(d) {
  if (mode !== 'play') return;
  if (P.roll > 0) {
    if (P.pdT <= 0) { P.pdT = 1.5; slowT = .7; P.atkCd = 0; P.spCd = Math.max(0, P.spCd - 2); P.st = Math.min(ST.maxSt, P.st + 30); floatText(P.x, 2.7, P.z, 'تفادي مثالي! ✨', '#9ad7ff', 26); burst(P.x, 1.1, P.z, 24, 0x9ad7ff, 6, .6); ringFx(P.x, P.z, .5, 3.2, 0x9ad7ff, .5); sfx.buy(); }
    return;
  }
  if (P.inv > 0 || P.dash > 0) return;
  d *= (1 - ST.def);
  P.hp -= d; P.hurtT = .35; P.inv = .35; shake = Math.max(shake, .35); sfx.hurt();
  const f = $('flash'); f.style.opacity = 1; setTimeout(() => f.style.opacity = 0, 150);
  floatText(P.x, 2.3, P.z, '-' + fmt(d), '#ff5470', 22);
  if (P.hp <= 0) playerDown();
}

function meleeAI(e, dt, c) {
  if (e.state === 'wind') { e.st -= dt; if (e.st <= 0) { if (c.dist < e.def.reach + e.r + .5) hurtPlayer(e.dmg); e.state = 'chase'; } return; }
  if (c.dist > e.def.reach) { e.mvx = c.nx * e.spd; e.mvz = c.nz * e.spd; e.moving = 1; }
  else if (e.cd <= 0) { e.state = 'wind'; e.st = .35; e.cd = e.def.atkCd; }
}
function strafeAI(e, dt, c, near, far) {
  e.sdT -= dt; if (e.sdT <= 0) { e.sdir *= -1; e.sdT = rand(1.5, 3.5); }
  if (c.dist > far) { e.mvx = c.nx * e.spd; e.mvz = c.nz * e.spd; }
  else if (c.dist < near) { e.mvx = -c.nx * e.spd; e.mvz = -c.nz * e.spd; }
  else { e.mvx = -c.nz * e.sdir * e.spd * .8; e.mvz = c.nx * e.sdir * e.spd * .8; }
  e.moving = 1;
}
function meteorTick(e, dt) {
  if (e.phase < 2) return; e.metT -= dt; if (e.metT > 0) return; e.metT = 3.8 - .6 * e.phase;
  const n = 2 + e.phase;
  for (let i = 0; i < n; i++) {
    const a = rand(0, TAU), d = i === 0 ? 0 : rand(2, 9), tx = clamp(P.x + Math.cos(a) * d, -roomR + 3, roomR - 3), tz = clamp(P.z + Math.sin(a) * d, -roomR + 3, roomR - 3), dm = e.dmg * .9;
    ringFx(tx, tz, 3.4, 3.4, 0xff5a1a, 1.1, .85);
    later(1.1, () => { burst(tx, .5, tz, 30, 0xff8a2a, 8, .8); ringFx(tx, tz, .5, 3.6, 0xffb040, .4); shake = Math.max(shake, .5); if (mode === 'play' && Math.hypot(P.x - tx, P.z - tz) < 3.4) hurtPlayer(dm); });
  }
}
function bossPhase(e, ph) {
  e.phase = ph; e.trans = 1.15; e.state = e.type === 'dragon' ? 'fly' : 'chase'; e.spd *= 1.16; e.cd = 1.2;
  e.fireT = 1.5; e.diveT = 5; e.chT = 4; e.slamT = 3; e.rockT = 4; e.orbT = 2; e.sumT = 4; e.chained = false; e.metT = 2.5;
  sfx.roar(); shake = 1.3;
  banner(e.name + ' — ' + (ph === 2 ? '🔥 المرحلة الثانية' : '💢 المرحلة الأخيرة'), ph === 2 ? '#ffb35a' : '#ff4d5e', 2600);
  const col = ph === 2 ? 0xff8a2a : 0xff2a3a;
  ringFx(e.x, e.z, 1, 14, col, .8, .9); burst(e.x, e.y + 2, e.z, 60, col, 11, 1);
  if (!e.light) { const pl = new PL(0xff3020, 2.5, 20); pl.position.y = 3; e.w.add(pl); e.light = pl; }
  e.light.intensity = ph === 2 ? 2.5 : 5;
  if (e.type === 'dino' && enemies.length < 12) for (let i = 0; i < 1 + ph; i++) spawnRing('wolf', { stage: e.stage });
  if (ph === 3) toast('⚠️ الزعيم غاضب! يهاجم أسرع');
}

const AI = {
  spider: meleeAI, wolf: meleeAI, zombie: meleeAI,
  skeleton(e, dt, c) {
    strafeAI(e, dt, c, 6, 11);
    if (e.cd <= 0 && c.dist < 22) { e.cd = e.def.atkCd + rand(0, 1); e.state = 'wind'; e.st = .3; aimShoot(e, 1.6, 0, 15, e.dmg, 0xe8e4d4, .3, { arrow: true, life: 3 }); }
    if (e.state === 'wind') { e.st -= dt; if (e.st <= 0) e.state = 'chase'; }
  },
  dragon(e, dt, c) {
    const target = e.state === 'dive' ? 1.0 : e.state === 'dwind' ? 4.6 : 3.4;
    e.y = lerp(e.y, target, Math.min(1, dt * 3));
    if (e.state === 'fly') {
      e.orb += dt * .45 * e.od; const tx = P.x + Math.cos(e.orb) * 11, tz = P.z + Math.sin(e.orb) * 11, dx = tx - e.x, dz = tz - e.z, d = Math.hypot(dx, dz) || 1;
      e.mvx = dx / d * Math.min(e.spd * 1.6, d * 2); e.mvz = dz / d * Math.min(e.spd * 1.6, d * 2); e.moving = 1;
      e.fireT -= dt; if (e.fireT <= 0) { e.fireT = 2.4 - .35 * (e.phase - 1); sfx.fire(); const fan = e.phase === 1 ? [-.28, 0, .28] : e.phase === 2 ? [-.5, -.25, 0, .25, .5] : [-.7, -.47, -.23, 0, .23, .47, .7]; for (const a of fan) aimShoot(e, e.y + 1.5, a, 13 + e.phase, e.dmg * .6, 0xff7a1a, .45); }
      meteorTick(e, dt); e.diveT -= dt; if (e.diveT <= 0) { e.state = 'dwind'; e.st = .9; e.diveT = 7 / e.phase + rand(0, 2); e.tx = P.x; e.tz = P.z; lineFx(e.x, e.z, e.tx - e.x, e.tz - e.z, Math.hypot(e.tx - e.x, e.tz - e.z) + 3, 3, .9, 0xff5500); ringFx(e.tx, e.tz, 3.2, 3.2, 0xff5500, .9, .9); sfx.roar(); }
    } else if (e.state === 'dwind') { e.st -= dt; if (e.st <= 0) { e.state = 'dive'; e.st = .85; e.hit = false; } }
    else if (e.state === 'dive') {
      const dx = e.tx - e.x, dz = e.tz - e.z, d = Math.hypot(dx, dz) || 1; e.mvx = dx / d * 26; e.mvz = dz / d * 26; e.moving = 1;
      if (c.dist < 3.4 && !e.hit) { e.hit = true; hurtPlayer(e.dmg * 1.4); }
      e.st -= dt; if (e.st <= 0 || d < 1.5) e.state = 'fly';
    }
  },
  dino(e, dt, c) {
    if (e.state === 'chase') {
      e.mvx = c.nx * e.spd; e.mvz = c.nz * e.spd; e.moving = 1;
      e.chT -= dt; if (e.chT <= 0 && c.dist > 7) { e.state = 'cwind'; e.st = .9; e.chT = (7 + rand(0, 3)) / (1 + .25 * (e.phase - 1)); e.cdx = c.nx; e.cdz = c.nz; lineFx(e.x, e.z, c.nx, c.nz, 26, 2.6, .9, 0xff3b1a); sfx.roar(); }
      else if (c.dist < 5.8 && e.cd <= 0) { e.state = 'swind'; e.st = .55; e.cd = 3.5; ringFx(e.x, e.z, 7.5, 7.5, 0xff3b1a, .55, .8); }
    } else if (e.state === 'cwind') { e.st -= dt; if (e.st <= 0) { e.state = 'charge'; e.st = .9; e.hit = false; } }
    else if (e.state === 'charge') {
      e.mvx = e.cdx * e.spd * 5.2; e.mvz = e.cdz * e.spd * 5.2; e.moving = 1;
      if (c.dist < e.r + .8 && !e.hit) { e.hit = true; hurtPlayer(e.dmg * 1.6); }
      e.st -= dt; if (e.st <= 0) { if (e.phase >= 2 && !e.chained) { e.chained = true; e.state = 'cwind'; e.st = .55; e.cdx = c.nx; e.cdz = c.nz; lineFx(e.x, e.z, c.nx, c.nz, 26, 2.6, .55, 0xff3b1a); } else { e.chained = false; e.state = 'stun'; e.st = 1.3 - .25 * (e.phase - 1); } }
    } else if (e.state === 'stun') { e.st -= dt; if (e.st <= 0) e.state = 'chase'; }
    else if (e.state === 'swind') { e.st -= dt; if (e.st <= 0) { ringFx(e.x, e.z, 1, 7.5, 0xcc8844, .5); burst(e.x, .3, e.z, 25, 0xaa8855, 7, .7); shake = .6; if (c.dist < 7.5) hurtPlayer(e.dmg * .8); e.state = 'chase'; } }
  },
  golem(e, dt, c) {
    if (e.state === 'chase') {
      if (c.dist > 5) { e.mvx = c.nx * e.spd; e.mvz = c.nz * e.spd; e.moving = 1; }
      e.slamT -= dt; if (e.slamT <= 0 && c.dist < 13) { e.state = 'gwind'; e.st = 1.1; ringFx(e.x, e.z, 8.3, 8.3, 0xff3b1a, 1.1, .9); ringFx(e.x, e.z, .5, 8.3, 0xffaa33, 1.1, .6); }
      e.rockT -= dt; if (e.rockT <= 0 && c.dist > 6) { e.rockT = 6.5; sfx.fire(); const fan = e.phase === 1 ? [-.3, 0, .3] : [-.55, -.3, 0, .3, .55]; for (const a of fan) aimShoot(e, 4.5, a, 10, e.dmg * .7, 0x9a94a8, .55); }
    } else if (e.state === 'gwind') { e.st -= dt; if (e.st <= 0) { burst(e.x, .3, e.z, 40, 0xff9a40, 9, .8); shake = .9; if (c.dist < 8.6) hurtPlayer(e.dmg * 1.2); if (e.phase >= 3) for (let i = 0; i < 10; i++) { const a = i / 10 * TAU; shoot({ x: e.x, y: .9, z: e.z, vx: Math.sin(a) * 10, vy: 0, vz: Math.cos(a) * 10, dmg: e.dmg * .6, col: 0xff8a2a, size: .45, life: 2.5 }); } e.state = 'chase'; e.slamT = 4.5 - e.phase * .5; } }
  },
  king(e, dt, c) {
    if (e.state === 'wind') { e.st -= dt; if (e.st <= 0) { ringFx(e.x, e.z, 1, 5.5, 0xb04dff, .35); if (c.dist < 5.8) hurtPlayer(e.dmg * 1.2); e.state = 'chase'; } return; }
    strafeAI(e, dt, c, 7, 11);
    e.orbT -= dt; if (e.orbT <= 0) { e.orbT = 3.2; sfx.fire(); const n = 2 + e.phase; for (let i = -n; i <= n; i++) aimShoot(e, 3.2, i * (.5 / n), 11, e.dmg * .5, 0xb04dff, .4); }
    e.sumT -= dt; if (e.sumT <= 0) { e.sumT = 11 - 2.5 * (e.phase - 1); if (enemies.length < 22) { banner('💀 استدعاء الجنود!', '#d9a8ff', 1500); for (let i = 0; i < 2 + e.phase; i++) spawnEnemy('skeleton', e.x + rand(-5, 5), e.z + rand(-5, 5)); } }
    if (e.phase >= 3) { e.teleT -= dt; if (e.teleT <= 0) { e.teleT = 6; const a = rand(0, TAU), tx = P.x + Math.sin(a) * 7, tz = P.z + Math.cos(a) * 7; ringFx(tx, tz, 3, 3, 0xb04dff, .8, .9); burst(e.x, 2, e.z, 30, 0xb04dff, 6, .6); setTimeout(() => { if (enemies.includes(e)) { e.x = tx; e.z = tz; burst(tx, 2, tz, 30, 0xb04dff, 6, .6); } }, 800); } }
    if (c.dist < 5 && e.cd <= 0) { e.state = 'wind'; e.st = .5; e.cd = 1.8; ringFx(e.x, e.z, 5.5, 5.5, 0xb04dff, .5, .8); }
  }
};

function updateEnemy(e, dt) {
  e.t += dt; e.cd -= dt; e.age += dt;
  const dx = P.x - e.x, dz = P.z - e.z, dist = Math.hypot(dx, dz) || .001, c = { dx, dz, dist, nx: dx / dist, nz: dz / dist };
  e.mvx = 0; e.mvz = 0; e.moving = 0;
  if (e.boss && !e.mini) { const rt = e.hp / e.maxHp, ph = rt < .33 ? 3 : rt < .66 ? 2 : 1; if (ph > e.phase) bossPhase(e, ph); }
  if (e.trans > 0) { e.trans -= dt; if (Math.random() < .6) emit(e.x + rand(-2, 2), e.y + rand(0, 3), e.z + rand(-2, 2), 0, rand(2, 5), 0, 0xff4a2a, .6, 0); }
  else if (e.stun > 0) { e.stun -= dt; }
  else AI[e.type](e, dt, c);
  if (e.slowT > 0) { e.slowT -= dt; e.mvx *= .55; e.mvz *= .55; }
  if (e.burnT > 0) { e.burnT -= dt; e.hp -= e.burnD * dt; if (Math.random() < .3) emit(e.x + rand(-.5, .5), e.y + rand(.5, 2), e.z + rand(-.5, .5), 0, 2, 0, 0xff7a1a, .5, -1); if (e.hp <= 0) { killEnemy(e); return; } }
  if (e.boss && e.phase >= 2 && Math.random() < .35) emit(e.x + rand(-.8, .8) * e.r, e.y + rand(.5, 3.5), e.z + rand(-.8, .8) * e.r, 0, rand(1, 3), 0, e.phase === 3 ? 0xff2a2a : 0xff8a2a, .5, -1);
  e.x += (e.mvx + e.kx) * dt; e.z += (e.mvz + e.kz) * dt;
  const kd = Math.max(0, 1 - dt * 8); e.kx *= kd; e.kz *= kd;
  for (const o of enemies) {
    if (o === e) continue;
    const ox = e.x - o.x, oz = e.z - o.z, d = Math.hypot(ox, oz), m = (e.r + o.r) * .8;
    if (d < m && d > .001) { const k = (m - d) * .5 * Math.min(1, dt * 8) * (o.boss ? 1 : .6); e.x += ox / d * k; e.z += oz / d * k; }
  }
  if (e.type !== 'dragon') collideObs(e, e.r * .7);
  const rr = Math.hypot(e.x, e.z), mx = roomR - 1.2 + (e.type === 'dragon' ? 3 : 0);
  if (rr > mx) { e.x *= mx / rr; e.z *= mx / rr; }
  if (e.state === 'cwind') e.face = turn(e.face, Math.atan2(e.cdx, e.cdz), Math.min(1, dt * 10));
  else if (e.state !== 'charge' && e.state !== 'dive') e.face = turn(e.face, Math.atan2(c.nx, c.nz), Math.min(1, dt * 6));
  else e.face = turn(e.face, Math.atan2(e.mvx, e.mvz), Math.min(1, dt * 10));
  const sc = Math.min(1, e.age * 3), bs = (1 + .07 * (e.phase - 1)) * (e.sz || 1);
  e.flinch = Math.max(0, e.flinch - dt); const q = e.flinch / .12, base = (.2 + .8 * sc) * bs;
  e.tilt = lerp(e.tilt, e.stun > 0 ? -.45 : 0, Math.min(1, dt * 12));
  e.w.position.set(e.x, e.y, e.z); e.w.rotation.y = e.face; e.w.rotation.x = e.tilt;
  e.w.scale.set(base * (1 + q * .14), base * (1 - q * .14), base * (1 + q * .14));
  e.anim(e, e.t, dt);
  if (e.flash > 0) { e.flash -= dt; const f = Math.max(0, e.flash / .15); for (const m of e.fm) m.emissive.setRGB(f * .8, f * .05, f * .05); }
}

function killEnemy(e) {
  const i = enemies.indexOf(e); if (i < 0) return; enemies.splice(i, 1);
  const g = Math.round(e.gold * ST.goldM); S.gold += g; S.stats.goldEarned += g; S.stats.kills++; trackQ('kill', 1);
  if (run) { run.gold += g; run.kills++; }
  sfx.coin(); giveXP(e.xp);
  burst(e.x, e.y + 1.2, e.z, e.boss ? 80 : 24, e.def.col, e.boss ? 10 : 6, .9);
  floatText(e.x, e.y + 2.4, e.z, '+' + fmt(g) + ' 🪙', '#ffd76a', e.boss ? 28 : 18);
  dyingAdd(e);
  const d = run ? run.d : 0;
  if (e.final) { bossDefeated(e); return; }
  if (e.mini) {
    shake = .6; sfx.wave(); banner('⭐ سقط حارس النخبة!', '#ffd76a', 1800);
    giveItem(randItem(d, 1, 1.5)); addMat(MATS[d].k, 2 + d); addMat('essence', 1 + (Math.random() < .5 ? 1 : 0)); return;
  }
  const r = Math.random();
  if (r < .10) addMat(r < .02 && d > 0 ? MATS[d - 1].k : MATS[d].k, 1);
  else if (r < .13) giveItem(randItem(d, 0, 0 + d * .3));
  else if (r < .17) { S.pot.heal = Math.min(15, S.pot.heal + 1); notify('🧪 جرعة علاج', '#ff9aa8'); }
}



// ================= جدار الغرفة والعوائق والمخاطر =================
const wall = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 3.6, 72, 1, true), new THREE.MeshBasicMaterial({ color: 0x8b6cff, transparent: true, opacity: .16, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false }));
wall.position.y = 1.8; scene.add(wall);
function setRoomR(r) { roomR = r; wall.visible = !lobby.visible; wall.scale.set(r + .6, 1, r + .6); wall.material.color.setHex(BIOMES[curBiome >= 0 ? curBiome : 0].ring); }
let roomG = null, hazards = [], chests = [], exitP = null;
const mulberry = a => () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const OBM = [
  { a: mat(0x9a94b8, { r: .9 }), b: mat(0x6a6488, { r: 1, flat: true }) },
  { a: mat(0x4a2e1a, { r: .95 }), b: mat(0x1f6a3a, { r: .9, flat: true }), c: mat(0x2f8a4a, { r: .9, flat: true }) },
  { a: mat(0x2a2024, { r: .9, flat: true }), b: mat(0xff5a1a, { e: 0xff4a10, ei: 1.8 }) }
];
function makeObs(d, x, z, r) {
  const g = new THREE.Group(), M_ = OBM[d]; g.position.set(x, 0, z);
  if (d === 0) { const h = 3.5 + r * 1.5; g.add(M(cyl(r * .75, r * .9, h, 12), M_.a, 0, h / 2, 0)); g.add(M(cyl(r, r, .5, 12), M_.a, 0, .25, 0)); if (r > 1.3) g.add(M(cyl(r * .95, r * .8, .5, 12), M_.a, 0, h + .2, 0)); else { const c = M(cyl(r * .6, r * .7, 1.2, 8), M_.b, r * 1.3, .5, 0); c.rotation.z = 1.3; g.add(c); } }
  else if (d === 1) { const h = 3 + r * 1.2; g.add(M(cyl(r * .35, r * .5, h, 8), M_.a, 0, h / 2, 0)); g.add(M(cone(r * 1.5, h * .9, 8), M_.b, 0, h + .6, 0)); g.add(M(cone(r * 1.2, h * .7, 8), M_.c, 0, h + h * .55, 0)); }
  else { const rk = M(new THREE.DodecahedronGeometry(r * 1.15), M_.a, 0, r * .8, 0); rk.scale.y = 1.4; rk.rotation.set(rand(0, 3), rand(0, 3), 0); g.add(rk); g.add(M(new THREE.OctahedronGeometry(r * .35), M_.b, r * .5, r * 1.4, 0)); }
  return g;
}
function clearRoomObjs() {
  if (roomG) { scene.remove(roomG); roomG.traverse(o => { if (o.geometry && !o.userData.keep) o.geometry.dispose(); }); roomG = null; }
  hazards = []; OBS = []; exitP = null;
}
function genLayout(d, r, type) {
  clearRoomObjs(); roomG = new THREE.Group(); scene.add(roomG);
  const radii = [26, 28, 30, 24, 30, 26, 28, 22, 30, 30]; setRoomR(type === 'boss' ? 30 : radii[r - 1]);
  const rnd = mulberry(d * 131 + r * 17 + 5), R_ = roomR, sx = 0, sz = R_ - 5;
  const kind = type === 'boss' ? 'bossring' : type === 'rest' ? 'none' : (r * 7 + d * 3) % 5;
  const spots = [];
  const ring = (n, rad, off, sz_) => { for (let i = 0; i < n; i++) { const a = off + i / n * TAU; spots.push([Math.sin(a) * rad, Math.cos(a) * rad, sz_]); } };
  const scatter = (n, sz_) => { for (let i = 0; i < n; i++) { const a = rnd() * TAU, dd = 6 + rnd() * (R_ - 11); spots.push([Math.sin(a) * dd, Math.cos(a) * dd, sz_ * (.8 + rnd() * .5)]); } };
  if (kind === 0) scatter(5, 1.1); else if (kind === 1) ring(6, R_ * .5, rnd(), 1.2); else if (kind === 2) scatter(9, 1);
  else if (kind === 3) { ring(4, R_ * .38, Math.PI / 4, 1.6); ring(4, R_ * .7, 0, 1); }
  else if (kind === 4) { for (const sxx of [-8, 8]) for (const zz of [-12, -4, 4, 12]) spots.push([sxx, zz, 1.1]); }
  else if (kind === 'bossring') ring(6, R_ * .6, Math.PI / 6, 1.5);
  for (const [x, z, s] of spots) {
    if (Math.hypot(x - sx, z - sz) < 6 || Math.hypot(x, z) < 3.5 || Math.hypot(x, z) > R_ - 3) continue;
    if (OBS.some(o => Math.hypot(o.x - x, o.z - z) < o.r + s + 2)) continue;
    roomG.add(makeObs(d, x, z, s)); OBS.push({ x, z, r: s * .95 });
  }
  const D = DUN[d];
  if (D.hazard && !['boss', 'rest', 'treasure'].includes(type)) {
    const n = d === 1 ? Math.floor(r / 3) + 1 : Math.min(6, 1 + Math.floor(r / 2)) + (type === 'gauntlet' ? 2 : 0);
    const col = D.hazard === 'poison' ? 0x4aff6a : 0xff5a1a;
    for (let k = 0, tries = 0; k < n && tries < 60; tries++) {
      const a = rnd() * TAU, dd = 4 + rnd() * (R_ - 9), x = Math.sin(a) * dd, z = Math.cos(a) * dd, hr = 2.2 + rnd() * 1.6;
      if (Math.hypot(x - sx, z - sz) < hr + 5 || Math.hypot(x, z) < hr + 3 || OBS.some(o => Math.hypot(o.x - x, o.z - z) < o.r + hr)) continue;
      if (hazards.some(h => Math.hypot(h.x - x, h.z - z) < h.r + hr)) continue;
      const m = new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: .7, depthWrite: false, blending: THREE.AdditiveBlending });
      const disc = new THREE.Mesh(new THREE.CircleGeometry(hr, 28), m); disc.rotation.x = -Math.PI / 2; disc.position.set(x, .06, z); roomG.add(disc);
      const rim = new THREE.Mesh(new THREE.RingGeometry(hr - .1, hr + .15, 28), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: .35, side: THREE.DoubleSide, blending: THREE.AdditiveBlending })); rim.rotation.x = -Math.PI / 2; rim.position.set(x, .07, z); roomG.add(rim);
      hazards.push({ x, z, r: hr, m, kind: D.hazard, ph: rand(0, 6) }); k++;
    }
  }
  if (type === 'rest') { // نافورة الشفاء
    const f = new THREE.Group(); f.add(M(cyl(2.6, 2.8, .8, 24), mat(0x8a84a8, { r: .9 }), 0, .4, 0)); f.add(M(cyl(2.2, 2.2, .1, 24), mat(0x3ab8ff, { e: 0x1a88ff, ei: 1.3, tr: true, op: .85 }), 0, .78, 0));
    f.add(M(sph(.5, 16, 12), mat(0x9affc8, { e: 0x4aff9a, ei: 2.2 }), 0, 2.4, 0)); const pl = new PL(0x7affc8, 2.5, 20); pl.position.y = 3; f.add(pl); roomG.add(f); OBS.push({ x: 0, z: 0, r: 2.9 });
  }
}
function updateHazards(dt, t) {
  for (const h of hazards) {
    h.m.opacity = .55 + Math.sin(t * 3 + h.ph) * .15;
    if (Math.random() < .3) emit(h.x + rand(-h.r, h.r) * .8, .2, h.z + rand(-h.r, h.r) * .8, 0, rand(.8, 2), 0, h.kind === 'lava' ? 0xff8a2a : 0x7aff8a, .8, 0);
  }
  if (mode !== 'play' || P.roll > 0 || P.dash > 0) { P.hzT = 0; return; }
  const inH = hazards.find(h => Math.hypot(P.x - h.x, P.z - h.z) < h.r);
  if (inH) {
    P.hzT -= dt; if (inH.kind === 'poison') { P.vx *= .94; P.vz *= .94; }
    if (P.hzT <= 0) {
      P.hzT = .5; const d = P.maxHp * (inH.kind === 'lava' ? .05 : .03); P.hp -= d; floatText(P.x, 2.4, P.z, '-' + fmt(d), inH.kind === 'lava' ? '#ff9a3a' : '#7aff8a', 18); sfx.hurt();
      if (P.hp <= 0) playerDown();
    }
  } else P.hzT = 0;
}

// ================= القتال =================
function chainLightning(from, dmg) {
  const near = enemies.filter(o => o !== from && Math.hypot(o.x - from.x, o.z - from.z) < 9).sort((a, b) => Math.hypot(a.x - from.x, a.z - from.z) - Math.hypot(b.x - from.x, b.z - from.z)).slice(0, 3);
  let prev = from; sfx.zap();
  for (const o of near) { lightningFx(prev.x, prev.y + 1.5, prev.z, o.x, o.y + 1.5, o.z); dealDamage(o, dmg, { noAff: true, crit: false, col: '#bfe8ff', kb: 0 }); prev = o; }
}
function dealDamage(e, dmg, o = {}) {
  if (!enemies.includes(e)) return;
  const crit = o.crit !== undefined ? o.crit : Math.random() < ST.crit; if (crit) { dmg *= ST.critMul; if (!o.noAff) sfx.crit(); }
  dmg *= rand(.92, 1.08); e.hp -= dmg; e.flash = .15; e.flinch = .12;
  const dx = e.x - P.x, dz = e.z - P.z, d = Math.hypot(dx, dz) || 1;
  if (!e.boss || e.mini) { const kb = o.kb ?? 9; e.kx += dx / d * kb; e.kz += dz / d * kb; if (o.stun) { e.stun = Math.max(e.stun, o.stun); e.state = 'chase'; } }
  floatText(e.x + rand(-.4, .4), e.y + 2.2, e.z, fmt(dmg) + (crit ? '!' : ''), o.col || (crit ? '#ff9a3a' : '#ffffff'), crit || o.big ? 28 : 20);
  burst(e.x - dx / d * e.r * .5, e.y + 1.3, e.z - dz / d * e.r * .5, crit || o.big ? 14 : 8, o.fx || wcol(), 5, .45); hitFx(e, crit, o);
  if (!o.noAff) {
    if (ST.ls > 0) P.hp = Math.min(P.maxHp, P.hp + dmg * ST.ls);
    if (ST.burn > 0 && Math.random() < .5) { e.burnT = 3; e.burnD = Math.max(e.burnD, dmg * ST.burn / 3); }
    if (ST.shock > 0 && Math.random() < ST.shock) chainLightning(e, dmg * .5);
    if (ST.frost && Math.random() < .35) e.slowT = 2.5;
  }
  if (e.hp <= 0) killEnemy(e);
  return crit;
}
function doSwing() {
  if (P.atkCd > 0 || P.swingT > 0 || P.roll > 0 || P.dash > 0 || P.spin > 0) return;
  if (comboT <= 0) combo = 0;
  combo = (combo % 3) + 1; comboT = .9 + ST.rate; P.cmb = combo;
  const fin = combo === 3;
  P.swingDur = Math.max(.16, ST.rate * (fin ? .95 : .62)); P.swingT = P.swingDur; P.swingHit = false; P.atkCd = ST.rate * (fin ? 1.4 : 1);
  P.yaw = aimYaw(); sfx.swing(); if (fin) tone(110, .25, 'sawtooth', .1, 60);
  slashFx(fin); return true;
}
function applyHits() {
  const W = ST.W, fin = P.cmb === 3, cm = W.combo[P.cmb - 1] * (fin ? ST.fin : 1);
  const fx = Math.sin(P.yaw), fz = Math.cos(P.yaw), col = wcol(), line = W === WT.spear;
  const reach = ST.reach * (fin && line ? 1.4 : 1), aoeR = fin ? (W.fin === 'quake' ? 6.2 : W.fin === 'ring' ? reach + 1.3 : 0) : 0;
  let hit = false;
  for (const e of enemies.slice()) {
    const dx = e.x - P.x, dz = e.z - P.z, d = Math.hypot(dx, dz) || .001, dot = (dx * fx + dz * fz) / d;
    let ok;
    if (aoeR) ok = d <= aoeR + e.r;
    else if (line) ok = dot > 0 && Math.abs(dx * fz - dz * fx) < 1.0 + e.r * .6 && d <= reach + e.r;
    else ok = d <= reach + e.r && (dot >= W.dot || d < e.r + 1);
    if (!ok) continue;
    dealDamage(e, ST.dmg * cm, { kb: fin ? (W.fin === 'quake' ? 26 : 20) : 9, stun: fin ? (W.fin === 'quake' ? 1.2 : .7) : .25, crit: fin && W.fin === 'none' ? true : undefined, big: fin });
    hit = true;
  }
  if (fin) {
    if (W.fin === 'quake') { ringFx(P.x, P.z, .8, 6.2, col, .45, .8); burst(P.x + fx * 2, .3, P.z + fz * 2, 26, 0xaa8855, 8, .7); shake = Math.max(shake, .55); }
    else if (aoeR) { ringFx(P.x, P.z, .8, aoeR, col, .35, .7); burst(P.x + fx * 2, .4, P.z + fz * 2, 16, col, 6, .5); }
    else if (line) { burst(P.x + fx * reach, 1.1, P.z + fz * reach, 14, col, 6, .5); lightningFx(P.x, 1.2, P.z, P.x + fx * reach, 1.2, P.z + fz * reach, col); }
  }
  if (hit) { P.hits++; P.hitT = 2; hitStop = Math.max(hitStop, fin ? .11 : .04); sfx.hit(); if (W === WT.hammer || W === WT.axe) sfx.clang(.6); shake = Math.max(shake, fin ? .35 : .12); }
}
function tryRoll() {
  if (mode !== 'play' && mode !== 'lobby') return false; if (P.rollCd > 0 || P.roll > 0) return false;
  if (P.elixir <= 0) { if (P.st < 22) { sfx.deny(); return false; } P.st -= 22; P.stDelay = .7; }
  const k = S.set.keys, ix = (keys[k.right] ? 1 : 0) - (keys[k.left] ? 1 : 0), iz = (keys[k.fwd] ? 1 : 0) - (keys[k.back] ? 1 : 0);
  let mx = Math.sin(P.yaw), mz = Math.cos(P.yaw);
  if (ix || iz) { const fx = -Math.sin(camYaw), fz = -Math.cos(camYaw), rx = Math.cos(camYaw), rz = -Math.sin(camYaw); mx = fx * iz + rx * ix; mz = fz * iz + rz * ix; const l = Math.hypot(mx, mz); mx /= l; mz /= l; }
  P.roll = .42; P.rollCd = ST.rollCd; P.inv = .5; P.rdx = mx; P.rdz = mz; P.yaw = Math.atan2(mx, mz); P.swingT = 0; P.spin = 0; sfx.roll(); return true;
}
function useSpecial() {
  if (mode !== 'play' || P.spCd > 0 || P.roll > 0 || P.dash > 0 || P.spin > 0) return;
  const t = ST.w.type, W = ST.W, col = wcol(); P.yaw = camYaw + Math.PI; const fx = Math.sin(P.yaw), fz = Math.cos(P.yaw);
  P.spCd = W.sp.cd; P.swingT = 0; shake = Math.max(shake, .3);
  if (t === 'sword') {
    const g = new THREE.RingGeometry(1.0, 2.4, 24, 1, -.7, 1.4), m = new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: .9, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending });
    const me = new THREE.Mesh(g, m); me.rotation.x = -Math.PI / 2; const grp = new THREE.Group(); grp.add(me); grp.rotation.y = P.yaw - Math.PI / 2; grp.position.set(P.x + fx, 1, P.z + fz); scene.add(grp);
    pprojs.push({ m: grp, mat: m, x: P.x + fx, z: P.z + fz, vx: fx * 26, vz: fz * 26, life: .65, dmg: ST.dmg * 2.6, hit: new Set(), col }); sfx.swing(); tone(500, .3, 'sawtooth', .08, 150);
  } else if (t === 'dagger') {
    P.dash = .24; P.ddx = fx; P.ddz = fz; P.inv = .5; P.dashHit = new Set(); sfx.roll(); tone(900, .15, 'sine', .06, 200);
  } else if (t === 'axe') {
    P.spin = 1.3; P.spinTick = 0; sfx.roar(); ringFx(P.x, P.z, .5, ST.reach + 1.5, col, .5, .8);
  } else if (t === 'spear') {
    const L = 13; lightningFx(P.x, 1.2, P.z, P.x + fx * L, 1.2, P.z + fz * L, 0xbfe8ff); lightningFx(P.x, 1.4, P.z, P.x + fx * L, 1.4, P.z + fz * L, col); lineFx(P.x, P.z, fx, fz, L, 2, .3, col); sfx.zap();
    for (const e of enemies.slice()) { const dx = e.x - P.x, dz = e.z - P.z; if (dx * fx + dz * fz > 0 && Math.abs(dx * fz - dz * fx) < 1.5 + e.r && Math.hypot(dx, dz) < L + e.r) { dealDamage(e, ST.dmg * 3.2, { kb: 12, stun: .6, big: true, fx: 0xbfe8ff }); burst(e.x, 1.5, e.z, 14, 0xbfe8ff, 7, .5); } }
  } else if (t === 'hammer') {
    ringFx(P.x, P.z, .8, 8, col, .5, .9); ringFx(P.x, P.z, .5, 5, 0xaa8855, .4, .8); burst(P.x, .3, P.z, 50, 0xaa8855, 10, .8); shake = 1; sfx.clang(1); sfx.roar();
    for (const e of enemies.slice()) if (Math.hypot(e.x - P.x, e.z - P.z) < 8 + e.r) dealDamage(e, ST.dmg * 3, { kb: 22, stun: 1.6, big: true, fx: 0xaa8855 });
  }
  hitStop = Math.max(hitStop, .05);
}
function updatePProjs(dt) {
  for (let i = pprojs.length - 1; i >= 0; i--) {
    const p = pprojs[i]; p.x += p.vx * dt; p.z += p.vz * dt; p.life -= dt; p.m.position.x = p.x; p.m.position.z = p.z; p.mat.opacity = Math.min(.9, p.life * 2.2);
    emit(p.x, 1, p.z, rand(-1, 1), rand(0, 1), rand(-1, 1), p.col, .3, 0);
    for (const e of enemies.slice()) if (!p.hit.has(e) && Math.hypot(e.x - p.x, e.z - p.z) < e.r + 1.7) { p.hit.add(e); dealDamage(e, p.dmg, { kb: 14, stun: .35, big: true }); }
    if (p.life <= 0 || Math.hypot(p.x, p.z) > roomR + 2 || inObs(p.x, p.z, 0)) { scene.remove(p.m); p.m.traverse(o => o.geometry && o.geometry.dispose()); p.mat.dispose(); pprojs.splice(i, 1); }
  }
}
function usePotion() {
  if (mode !== 'play' || P.potCd > 0) return;
  if (S.pot.heal <= 0) { toast('ما عندك جرعات علاج — اشترِ من التاجر'); sfx.deny(); return; }
  if (P.hp >= P.maxHp) return;
  S.pot.heal--; P.potCd = 1.2; P.hp = Math.min(P.maxHp, P.hp + P.maxHp * .45); floatText(P.x, 2.6, P.z, '+ علاج 🧪', '#7dffa0', 22); burst(P.x, 1, P.z, 20, 0x7dffa0, 5, .7); sfx.buy();
}
function useScroll() { if (mode !== 'play') return; if (S.pot.scroll <= 0) { sfx.deny(); return; } S.pot.scroll--; P.scroll = 45; recalc(); toast('📜 لفافة القوة: +35٪ ضرر لمدة 45 ثانية'); sfx.levelup(); }
function useElixir() { if (mode !== 'play') return; if (S.pot.stam <= 0) { sfx.deny(); return; } S.pot.stam--; P.elixir = 15; P.st = ST.maxSt; toast('⚡ إكسير الطاقة: تدحرج وجري بلا حدود 15 ثانية'); sfx.buy(); }

// ================= الغرف والتقدم =================
const ringProps = arena.children.filter(o => { const r = Math.hypot(o.position.x, o.position.z); return r > 24 && r < 31 && !o.isLight && o !== floor; });
function showRing(v) { ringProps.forEach(o => o.visible = v); }
function newRun(d, mods) {
  run = { d, room: 1, mods, cards: [], loot: [], gold: 0, xp: 0, kills: 0, mats: { iron: 0, crystal: 0, ember: 0, essence: 0 }, t0: performance.now() / 1000, state: 'idle', queue: [], cap: 6, spT: 0, wave: 0, waves: 1, timer: 0, hold: false, rtype: 'combat', deaths: 0, transit: false, boss: null };
  S.stats.runs++; S.stock = []; recalc();
}
function clearWorld() {
  clearFx2();
  enemies.forEach(e => scene.remove(e.w)); enemies = [];
  projs.forEach(p => { scene.remove(p.m); p.m.geometry.dispose(); p.m.material?.dispose?.(); }); projs = [];
  pprojs.forEach(p => { scene.remove(p.m); p.m.traverse?.(o => o.geometry?.dispose?.()); p.mat?.dispose?.(); }); pprojs = [];
  chests.forEach(removeChest); chests = []; sched.length = 0;
  if (exitP) { scene.remove(exitP.g); exitP.g.traverse(o => { o.geometry?.dispose?.(); o.material?.dispose?.(); }); exitP = null; }
  $('bossbar').classList.add('hidden'); $('timer').classList.add('hidden');
}
const primaryMat = d => MATS[d].k;
function pickTypes(d, r, n, base) {
  const L = DUN[d].enemies, cnt = Math.min(L.length, 1 + Math.floor(r / 2) + (d > 0 ? 1 : 0)), pool = L.slice(0, cnt), out = [];
  for (let i = 0; i < n; i++) out.push({ t: pick(pool) });
  return out;
}
function planRoom(d, r, type) {
  const stage = d * 10 + r; run.stage = stage; run.queue = []; run.hold = false; run.wave = 0; run.waves = 1; run.spT = .6; run.timer = 0;
  run.cap = Math.min(5 + d + Math.floor(r / 3), 10);
  const base = 5 + r + d * 2;
  if (type === 'combat') run.queue = pickTypes(d, r, base);
  else if (type === 'elite') { run.queue = [{ t: 'golem', elite: true }, ...pickTypes(d, r, 4 + d * 2)]; run.cap = 6 + d; }
  else if (type === 'treasure') { run.queue = pickTypes(d, r, 4 + d * 2); run.hold = true; for (let i = 0; i < 3; i++) { const a = i / 3 * TAU + .6, dd = roomR * .45; spawnChest(Math.sin(a) * dd, Math.cos(a) * dd); } }
  else if (type === 'survive') { run.timer = 35 + d * 5; run.cap = 6 + d; $('timer').classList.remove('hidden'); }
  else if (type === 'gauntlet') { run.waves = 3; run.wave = 1; run.queue = pickTypes(d, r, 6 + d * 2); run.cap = 7 + d; }
  else if (type === 'boss') run.queue = [];
  else if (type === 'rest') { run.state = 'rest'; later(.9, () => { if (mode === 'play' && run && run.rtype === 'rest' && run.state === 'rest') openUI('rest'); }); }
}
function startRoom(d, r) {
  const type = ROOM_TYPES[r - 1], D = DUN[d];
  run.d = d; run.room = r; run.rtype = type; run.state = 'fight'; run.transit = false; run.boss = null;
  clearWorld(); applyBiome(D.biome); lobby.visible = false; showRing(false); $('hud').classList.remove('lobby');
  genLayout(d, r, type);
  P.x = 0; P.z = roomR - 5; P.yaw = Math.PI; camYaw = 0; camPitch = .35; camT.x = P.x; camT.z = P.z; P.vx = P.vz = 0; P.inv = 1.5; P.roll = 0; P.dash = 0; P.spin = 0; P.swingT = 0; P.atkCd = 0; comboT = 0; P.hits = 0;
  P.st = ST.maxSt; HERO.root.position.set(P.x, 0, P.z); HERO.root.rotation.y = P.yaw;
  planRoom(d, r, type);
  S.dun[d].best = Math.max(S.dun[d].best, r - 1 < S.dun[d].best ? S.dun[d].best : r); save();
  if (type === 'boss') bossIntro(d);
  else { mode = 'play'; banner(D.icon + ' ' + D.name + ' — غرفة ' + r + '/10', D.col, 2300); toast(ROOM_NAME[type] + (type === 'treasure' ? ' • افتح الصناديق' : type === 'survive' ? ' • اصمد حتى ينتهي الوقت' : '')); }
  sfx.portal();
}
function bossIntro(d) {
  const info = DUN[d].boss, e = spawnEnemy(info.type, 0, -(roomR - 11), { stage: d * 10 + 10, final: info });
  e.trans = 4.4; run.boss = e; mode = 'intro'; run.introT = 0; P.inv = 9;
  $('cineSub').textContent = DUN[d].icon + ' ' + DUN[d].name; $('cineName').textContent = info.name; $('cineTitle').textContent = info.title;
  const c = $('cine'); c.classList.remove('hidden'); c.querySelectorAll('.bar,#cineText').forEach(x => { x.style.animation = 'none'; x.offsetHeight; x.style.animation = ''; });
  $('hud').style.visibility = 'hidden'; setTimeout(() => { if (mode === 'intro') sfx.roar(); }, 1800);
}
function endIntro() { $('cine').classList.add('hidden'); $('hud').style.visibility = ''; mode = 'play'; P.inv = 1; shake = .6; banner('⚔️ ' + run.boss.name, '#ff6b9d', 2000); }
function updateRoom(dt) {
  if (run.state === 'exitwait') return;
  updateChests(dt);
  if (exitP) {
    exitP.t += dt; exitP.g.rotation.y += dt; exitP.disc.material.opacity = .65 + Math.sin(exitP.t * 4) * .15;
    if (Math.random() < .5) emit(exitP.x + rand(-1.5, 1.5), rand(.3, 4), exitP.z + rand(-1.5, 1.5), 0, rand(1, 3), 0, DUN[run.d].pcol, .8, 0);
    if (Math.hypot(P.x - exitP.x, P.z - exitP.z) < 2.3) nextRoom();
  }
  if (run.state !== 'fight') return;
  const type = run.rtype;
  if (type === 'survive') { run.timer -= dt; $('timer').textContent = '⏱️ ' + Math.max(0, Math.ceil(run.timer)); if (run.timer <= 0) { enemies.slice().forEach(e => { burst(e.x, 1, e.z, 14, e.def.col, 6, .6); scene.remove(e.w); }); enemies = []; $('timer').classList.add('hidden'); roomClear(); return; } if (!run.queue.length) run.queue.push(...pickTypes(run.d, run.room, 4)); }
  if (!run.hold) {
    run.spT -= dt;
    if (run.queue.length && run.spT <= 0 && enemies.length < run.cap) {
      const q = run.queue.shift(); spawnRing(q.t, { stage: run.stage + (q.elite ? 1 : 0), elite: q.elite }); run.spT = .5;
    }
  }
  if (type === 'boss') { if (run.boss && !enemies.includes(run.boss) && run.state === 'fight') { /* handled in bossDefeated */ } return; }
  if (type !== 'survive' && !run.hold && !run.queue.length && enemies.length === 0) {
    if (type === 'gauntlet' && run.wave < run.waves) {
      run.wave++; run.queue = pickTypes(run.d, run.room, 6 + run.d * 2 + run.wave * 2); if (run.wave === 3) run.queue.unshift({ t: 'golem', elite: true });
      banner('🔥 الموجة ' + run.wave + ' / ' + run.waves, '#ff9a5a', 1800); sfx.wave(); P.hp = Math.min(P.maxHp, P.hp + P.maxHp * .1); return;
    }
    roomClear();
  }
}
function roomClear() {
  if (run.state === 'clear') return; run.state = 'clear'; const type = run.rtype, sc = scaleFor(run.stage), d = run.d;
  const mult = { elite: 2.5, gauntlet: 2.2, treasure: 1.5, survive: 1.8, boss: 3 }[type] || 1;
  const gold = Math.round(25 * sc.gold * mult * ST.goldM); S.gold += gold; run.gold += gold; S.stats.goldEarned += gold;
  floatText(P.x, 3, P.z, '+' + fmt(gold) + ' 🪙', '#ffd76a', 26); giveXP(14 * sc.xp * mult);
  addMat(primaryMat(d), 1 + Math.floor(run.room / 4) + (type === 'elite' || type === 'gauntlet' ? 1 : 0));
  if (d === 0 && run.room >= 5) addMat('crystal', 1);
  if (type === 'gauntlet') { giveItem(randItem(d, 1, 1)); addMat('essence', 1); }
  S.stats.rooms++; trackQ('rooms', 1); P.hp = Math.min(P.maxHp, P.hp + P.maxHp * .15);
  banner('✅ اكتملت الغرفة ' + run.room + '!', '#7dffa0', 1800); sfx.wave(); save();
  if (type === 'boss') { later(3, completeDungeon); return; }
  if (CARD_ROOMS.includes(run.room)) later(1.4, () => { if (mode === 'play' && run && run.state === 'clear' && !exitP) openCards('upgrade'); });
  else spawnExit();
}
function spawnExit() {
  if (exitP) return; const g = new THREE.Group(), z = run.rtype === 'rest' ? -9 : 0, col = DUN[run.d].pcol;
  const m = new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: .75, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false });
  const disc = new THREE.Mesh(new THREE.CircleGeometry(1.9, 32), m); disc.rotation.x = -Math.PI / 2; disc.position.y = .1; g.add(disc);
  const beam = new THREE.Mesh(cyl(1.6, 1.6, 12, 20, 1), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: .14, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false })); beam.position.y = 6; g.add(beam);
  const pl = new PL(col, 2.5, 14); pl.position.y = 2; g.add(pl); g.position.set(0, 0, z); scene.add(g);
  exitP = { g, disc, x: 0, z, t: 0 }; run.state = 'clear'; sfx.portal();
  toast(run.room < 10 ? '🌀 البوابة مفتوحة — ادخلها للغرفة التالية' : '');
}
function nextRoom() {
  if (run.state !== 'clear' || run.transit || mode !== 'play') return; run.transit = true;
  fadeTo(() => { startRoom(run.d, run.room + 1); }, '⚔️ الغرفة ' + (run.room + 1));
}
let fadeBusy = false;
function fadeTo(fn, txt = '') {
  if (fadeBusy) return; fadeBusy = true; mode = 'trans'; atkHeld = false; const f = $('fade'); f.textContent = txt; f.style.opacity = 1;
  setTimeout(() => { try { fn(); } catch (e) { console.error(e); mode = mode === 'trans' ? 'lobby' : mode; } fadeBusy = false; setTimeout(() => { f.style.opacity = 0; f.textContent = ''; }, 150); }, 560);
}

// الصناديق
function spawnChest(x, z) {
  const g = new THREE.Group(), wood = mat(0x7a4a22, { r: .8 }), gold = mat(0xffd23f, { m: .8, r: .3, e: 0x664400, ei: .6 });
  g.add(M(new THREE.BoxGeometry(1.2, .7, .8), wood, 0, .35, 0)); g.add(M(new THREE.BoxGeometry(1.25, .3, .85), wood, 0, .85, 0)); g.add(M(new THREE.BoxGeometry(1.3, .12, .9), gold, 0, .7, 0)); g.add(M(sph(.1), gold, 0, .75, .45));
  const beamM = new THREE.MeshBasicMaterial({ color: 0xffd76a, transparent: true, opacity: .25, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
  const beam = new THREE.Mesh(cyl(.35, .35, 14, 12), beamM); beam.position.y = 7; g.add(beam);
  const pl = new PL(0xffd76a, 1.6, 9); pl.position.y = 1.5; g.add(pl); addBlobShadow(g, .95, .04); g.position.set(x, 0, z); scene.add(g);
  chests.push({ g, beamM, x, z, t: rand(0, 6) });
}
function removeChest(c) { scene.remove(c.g); c.g.traverse(o => { if (o.geometry) o.geometry.dispose(); }); c.beamM.dispose(); }
function updateChests(dt) {
  for (let i = chests.length - 1; i >= 0; i--) {
    const c = chests[i]; c.t += dt; c.g.rotation.y += dt * .6; c.beamM.opacity = .2 + Math.sin(c.t * 3) * .08;
    if (Math.random() < .3) emit(c.x + rand(-.6, .6), .8, c.z + rand(-.4, .4), 0, rand(1, 2.5), 0, 0xffd76a, .8, 0);
    if (Math.hypot(P.x - c.x, P.z - c.z) < 1.9) {
      const sc = scaleFor(run.stage), gold = Math.round(40 * sc.gold * ST.goldM); S.gold += gold; run.gold += gold; S.stats.goldEarned += gold; S.stats.chests++; trackQ('chests', 1);
      burst(c.x, 1, c.z, 40, 0xffd76a, 8, 1); ringFx(c.x, c.z, .5, 4, 0xffd76a, .6); floatText(c.x, 2, c.z, '+' + fmt(gold) + ' 🪙', '#ffd76a', 28); sfx.coin(); sfx.buy();
      addMat(primaryMat(run.d), 2);
      if (Math.random() < .6) giveItem(randItem(run.d, 0, 1.2)); if (Math.random() < .25) { S.pot.heal = Math.min(15, S.pot.heal + 1); notify('🧪 جرعة علاج', '#ff9aa8'); }
      removeChest(c); chests.splice(i, 1); run.hold = false; save();
      if (run.rtype === 'treasure' && run.queue.length) banner('⚠️ كمين!', '#ff6b6b', 1500);
    }
  }
}

// الزعيم والاكتمال
function bossDefeated(e) {
  if (mode === 'dead' || !run) return;
  const d = run.d, info = DUN[d].boss; run.boss = null; slowT = 1.4; shake = 1.3; sfx.wave(); S.stats.bosses++; trackQ('boss', 1);
  banner('🏆 هزمت ' + info.name + '!', '#ffd76a', 3400);
  enemies.slice().forEach(o => { burst(o.x, 1, o.z, 16, o.def.col, 7, .7); scene.remove(o.w); }); enemies = [];
  ringFx(e.x, e.z, 1, 16, 0xffd76a, 1, .9); burst(e.x, e.y + 2, e.z, 90, 0xffd76a, 12, 1.4);
  addMat(primaryMat(d), 6 + d * 2); addMat('essence', 2 + d); if (d < 2) addMat(MATS[d + 1].k, 2 + d);
  const w = makeItem('weapon', d, rollRarity(2, 6 + d * 2)), a = makeItem(pick(['armor', 'armor', 'amulet', 'boots']), d, rollRarity(2, 5));
  giveItem(w); giveItem(a); if (Math.random() < .45) giveItem(randItem(d, 2, 4));
  S.pot.heal = Math.min(15, S.pot.heal + 2); run.state = 'fight'; // roomClear سيعالج الاكتمال
  later(.2, roomClear);
}
function completeDungeon() {
  const d = run.d; S.dun[d].cleared = true; S.dun[d].best = 10; S.stats.cleared++; run.state = 'done'; save();
  document.exitPointerLock(); mode = 'ui'; ui = { name: 'complete', prev: 'play', closable: false }; renderUI(); showScreen('uiScreen'); sfx.levelup();
}
function playerDown() {
  if (mode !== 'play') return;
  if (S.pot.rev > 0) { S.pot.rev--; P.hp = P.maxHp * .5; P.inv = 2.5; burst(P.x, 1, P.z, 60, 0xffe08a, 9, 1); ringFx(P.x, P.z, .5, 7, 0xffe08a, .8, .9); banner('💫 تعويذة الإحياء أنقذتك!', '#ffe08a', 2200); sfx.levelup(); return; }
  die();
}
function die() {
  mode = 'dead'; sfx.die(); document.exitPointerLock(); atkHeld = false; S.stats.deaths++; run.deaths++; save();
  ui = { name: 'dead', prev: 'play', closable: false }; renderUI(); showScreen('uiScreen');
}

// ================= الردهة والتنقل =================
function startLobby(first) {
  clearWorld(); clearRoomObjs(); run = null; $('cine').classList.add('hidden'); $('hud').style.visibility = '';
  lobby.visible = true; showRing(false); applyBiome(4); OBS = lobbyObs; setRoomR(33); recalc(); P.hp = P.maxHp; P.st = ST.maxSt;
  P.x = 0; P.z = 12; P.yaw = Math.PI; camYaw = 0; camPitch = .3; camT.x = P.x; camT.z = P.z; P.vx = P.vz = 0; P.inv = 0; P.roll = 0; P.dash = 0; P.spin = 0; P.swingT = 0; P.scroll = 0; P.elixir = 0;
  refreshPortals(); rebuildHero(); $('hud').classList.add('lobby'); save();
}
function enterLobby(first) {
  startLobby(); mode = 'lobby'; showScreen(null); lockGame();
  if (first) toast('🏰 مرحبًا بك في ردهة الأبطال — ادخل البوابات، طوّر سلاحك عند الحدّاد، وتسوّق عند التاجر');
}
function toLobbyFade(msg) { fadeTo(() => { startLobby(); mode = 'lobby'; showScreen(null); lockGame(); }, msg || '🏰 الردهة'); }
function beginDungeon(d) {
  if (!isUnlocked(d)) { toast('🔒 أكمل الدنجن السابق أولًا'); return; }
  document.querySelectorAll('.confirm').forEach(x => x.remove());
  newRun(d, zeroMods()); openCards('class');
}
function launchRun() { const d = run.d; fadeTo(() => { P.hp = P.maxHp; showScreen(null); startRoom(d, 1); lockGame(); }, DUN[d].icon + ' ' + DUN[d].name); }
function continueNext() {
  const d = run.d + 1; if (d > 2) return; run.d = d; run.room = 1; document.exitPointerLock(); openCards('blessing');
}

// ================= الواجهات =================
let ui = null;
const SMITH_D = [1, 2.5, 6];
const itemIcon = it => it.kind === 'weapon' ? WT[it.type].icon : KIND_ICON[it.kind];
function itemMain(it) {
  if (it.kind === 'weapon') return 'ضرر ' + fmt(weaponDmg(it));
  if (it.kind === 'armor') return 'صحة +' + fmt(armorHp(it)) + ' • دفاع ' + Math.round(armorDef(it) * 100) + '٪';
  if (it.kind === 'amulet') return 'ضرر +' + (4 * (it.r + 1)) + '٪ • حرج +' + (2 * (it.r + 1)) + '٪';
  return 'سرعة +' + (2 * (it.r + 1)) + '٪ • طاقة +' + (6 * (it.r + 1));
}
const rarSpan = it => `<span class="${RAR[it.r].cls}">${it.name}${it.lv ? ' +' + it.lv : ''}</span>`;
function itemDetail(it) {
  let h = `<div style="font-size:19px;font-weight:bold">${itemIcon(it)} ${rarSpan(it)}</div><div class="muted">${KIND_NAME[it.kind]}${it.kind === 'weapon' ? ' • ' + WT[it.type].name : ''} • <span class="${RAR[it.r].cls}">${RAR[it.r].n}</span> • من ${DUN[it.d].icon} ${DUN[it.d].name}</div>`;
  h += `<div class="stat"><span>${itemMain(it)}</span></div>`;
  if (it.kind === 'weapon') {
    const W = WT[it.type];
    h += `<div class="stat"><span>سرعة الضرب</span><b>${(1 / W.rate).toFixed(1)}/ث</b></div><div class="stat"><span>المدى</span><b>${W.reach}</b></div>`;
    h += `<div class="muted" style="margin:6px 0">${W.desc}</div><div class="need ok"><span>✨ قدرة (Q): <b>${W.sp.name}</b></span><span>${W.sp.cd}ث</span></div><div class="muted">${W.sp.desc}</div>`;
    it.aff.forEach(a => h += `<div class="need ok"><span>${AFX[a].n}</span><span>${AFX[a].d}</span></div>`);
    if (it.lv >= 5) h += `<div class="muted">🌟 مستوى 5: +5٪ حرج${it.lv >= 10 ? ' • مستوى 10: +10٪ حرج و+10٪ سرعة' : ''}</div>`;
  }
  return h + `<div class="muted" style="margin-top:6px">💰 قيمة البيع: ${fmt(sellVal(it))}</div>`;
}
const cell = (it, sel) => `<div class="itm r${it.r}${sel ? ' sel' : ''}${S.equip[it.kind] === it.id ? ' eq' : ''}" data-act="sel" data-id="${it.id}"><span class="lv">${it.lv ? '+' + it.lv : ''}</span><span class="ic">${itemIcon(it)}</span><span class="${RAR[it.r].cls}">${it.name}</span><br><small>${itemMain(it).split('•')[0]}</small></div>`;
const resHTML = () => `<div class="res"><span>🪙 ${fmt(S.gold)}</span>${MATS.map(m => `<span title="${m.n}">${m.ic} ${S.mats[m.k]}</span>`).join('')}<span>🧪 ${S.pot.heal}</span></div>`;
const topBar = (title, close = true) => `<div class="top"><h2>${title}</h2>${resHTML()}${close ? '<button class="x" data-act="close">✕ إغلاق</button>' : ''}</div>`;
const pipsHTML = (best, cleared) => '<div class="pips">' + Array.from({ length: 10 }, (_, i) => `<i class="${i < best - (cleared ? 0 : 1) + (cleared ? 0 : 0) && i < best ? 'done' : ''}"></i>`).join('') + '</div>';

function openUI(name, o = {}) {
  if (mode === 'ui') return;
  const prev = mode; mode = 'ui'; ui = Object.assign({ name, prev, closable: true, sel: null, tab: 'weapon' }, o);
  document.exitPointerLock(); atkHeld = false; renderUI(); showScreen('uiScreen');
}
function closeUI() {
  if (!ui || !ui.closable) return; document.querySelectorAll('.confirm').forEach(x => x.remove());
  const p = ui.prev; ui = null; showScreen(null); mode = p === 'play' ? 'play' : 'lobby'; lockGame();
  if (mode === 'lobby') { recalc(); }
}
function confirmBox(html, yes) {
  const c = document.createElement('div'); c.className = 'confirm';
  c.innerHTML = `<div>${html}<div style="display:flex;gap:10px;justify-content:center;margin-top:14px"><button class="btn green sm" data-y>✔ تأكيد</button><button class="btn dark sm" data-n>إلغاء</button></div></div>`;
  c.querySelector('[data-y]').onclick = () => { c.remove(); yes(); }; c.querySelector('[data-n]').onclick = () => c.remove();
  document.body.appendChild(c);
}
function renderUI() {
  const P_ = $('uiPanel'); if (!ui) return; const fn = UIS[ui.name]; P_.className = 'panel' + (ui.name === 'dead' || ui.name === 'rest' ? '' : ' wide'); P_.innerHTML = fn();
}
const UIS = {
  portals() {
    let h = topBar('🌀 بوابات الدنجن');
    h += `<div class="npc"><span class="av">🗺️</span><div>أكمل كل دنجن (10 غرف) بهزيمة زعيمه لفتح الدنجن التالي. بعد إكماله تقدر تكمل مباشرة للدنجن التالي دون الرجوع للردهة. مستواك الحالي: <b>${S.level}</b></div></div><div class="dgrid">`;
    DUN.forEach((D, i) => {
      const un = isUnlocked(i), dd = S.dun[i], B = D.boss;
      h += `<div class="dcard${un ? '' : ' locked'}" style="border-color:${un ? D.col : '#3d3170'}"><div class="big">${un ? D.icon : '🔒'}</div><h3 style="color:${D.col}">${D.name}</h3>
      <div class="muted">${D.desc}</div>
      <div class="pips">${Array.from({ length: 10 }, (_, k) => `<i class="${k < dd.best && dd.cleared ? 'done' : k < dd.best - 1 ? 'done' : k === dd.best - 1 ? 'now' : ''}"></i>`).join('')}</div>
      <div class="stat"><span>الحالة</span><b>${!un ? '🔒 مقفل' : dd.cleared ? '✅ مكتمل' : '🔓 مفتوح'}</b></div>
      <div class="stat"><span>مستوى موصى</span><b class="${S.level < D.rec ? 'dn' : 'up'}">${D.rec}+</b></div>
      <div class="stat"><span>الأعداء</span><b>${D.enemies.map(t => ({ skeleton: '💀', zombie: '🧟', spider: '🕷️', wolf: '🐺' })[t]).join(' ')}</b></div>
      <div class="stat"><span>الزعيم</span><b>${B.name}</b></div>
      <div class="stat"><span>المكافآت</span><b>${MATS[i].ic} ${MATS[i].n} • ${i < 2 ? MATS[i + 1].ic : '✨'} • سلاح ${RAR[2].n}+</b></div>
      ${un ? `<button class="btn${S.level < D.rec ? '' : ' green'}" data-act="enter" data-i="${i}" style="margin-top:6px">${dd.cleared ? '🔁 إعادة الدخول' : '⚔️ دخول'}</button>` : `<button class="btn dark" disabled>أكمل ${DUN[i - 1].name}</button>`}</div>`;
    });
    return h + '</div>';
  },
  inv() {
    const sel = itemById(ui.sel), slots = ['weapon', 'armor', 'amulet', 'boots'];
    let h = topBar('🎒 الجرد والمعدات');
    h += '<div class="slots">' + slots.map(k => { const it = curItem(k); return it ? `<div class="slot full r${it.r}" style="border-color:${RAR[it.r].hex}" data-act="sel" data-id="${it.id}"><div style="font-size:24px">${itemIcon(it)}</div>${rarSpan(it)}<br><small>${itemMain(it).split('•')[0]}</small></div>` : `<div class="slot">${KIND_ICON[k]}<br>${KIND_NAME[k]}<br>فارغ</div>`; }).join('') + '</div>';
    h += '<div class="tabs">' + [['all', 'الكل'], ['weapon', '⚔️ أسلحة'], ['armor', '🛡️ دروع'], ['amulet', '📿 تمائم'], ['boots', '👢 أحذية']].map(([k, n]) => `<button class="tab${(ui.filter || 'all') === k ? ' on' : ''}" data-act="filter" data-k="${k}">${n}</button>`).join('') + '</div><div class="cols"><div class="box"><div class="igrid">';
    const f = ui.filter || 'all', list = S.inv.filter(i => f === 'all' || i.kind === f).sort((a, b) => b.r - a.r || b.d - a.d || b.lv - a.lv);
    h += list.map(i => cell(i, i.id === ui.sel)).join('') + `</div><div class="muted" style="margin-top:6px">${S.inv.length}/60 عنصر</div></div><div class="box">`;
    if (sel) {
      h += itemDetail(sel);
      const eq = S.equip[sel.kind] === sel.id, cur = curItem(sel.kind);
      if (!eq && cur) {
        if (sel.kind === 'weapon') { const a = weaponDmg(sel), b = weaponDmg(cur); h += `<div class="stat"><span>مقارنة بالحالي</span><b class="${a >= b ? 'up' : 'dn'}">${a >= b ? '▲' : '▼'} ${Math.abs(Math.round((a / b - 1) * 100))}٪ ضرر</b></div>`; }
        else if (sel.kind === 'armor') { const dh = armorHp(sel) - armorHp(cur), dd = Math.round((armorDef(sel) - armorDef(cur)) * 100); h += `<div class="stat"><span>مقارنة بالحالي</span><b class="${dh >= 0 ? 'up' : 'dn'}">${dh >= 0 ? '▲ +' : '▼ '}${fmt(dh)} صحة • ${dd >= 0 ? '+' : ''}${dd}٪ دفاع</b></div>`; }
        else if (sel.kind === 'amulet') { const dr = (sel.r - cur.r) * 4; h += `<div class="stat"><span>مقارنة بالحالي</span><b class="${dr >= 0 ? 'up' : 'dn'}">${dr >= 0 ? '▲ +' : '▼ '}${dr}٪ ضرر • ${(sel.r - cur.r) * 2 >= 0 ? '+' : ''}${(sel.r - cur.r) * 2}٪ حرج</b></div>`; }
        else if (sel.kind === 'boots') { const ds = (sel.r - cur.r) * 2; h += `<div class="stat"><span>مقارنة بالحالي</span><b class="${ds >= 0 ? 'up' : 'dn'}">${ds >= 0 ? '▲ +' : '▼ '}${ds}٪ سرعة • ${(sel.r - cur.r) * 6 >= 0 ? '+' : ''}${(sel.r - cur.r) * 6} طاقة</b></div>`; }
      }
      h += `<div style="display:flex;gap:8px;margin-top:10px;flex-wrap:wrap">${eq ? '<button class="btn green sm" disabled>✔ مجهّز</button>' : '<button class="btn green sm" data-act="equip" data-id="' + sel.id + '">🧷 تجهيز</button>'}${eq ? '' : '<button class="btn red sm" data-act="sell" data-id="' + sel.id + '">💰 بيع ' + fmt(sellVal(sel)) + '</button>'}</div>`;
    } else h += '<div class="muted">اختر عنصرًا لعرض تفاصيله وتجهيزه.</div>';
    h += `</div></div><div style="margin-top:10px"><button class="btn dark sm" data-act="sellwhite">🧹 بيع كل العناصر العادية (البيضاء) غير المجهّزة</button></div>`;
    return h;
  },
  smith() {
    const ups = S.inv.filter(i => i.kind === 'weapon' || i.kind === 'armor').sort((a, b) => (S.equip[b.kind] === b.id) - (S.equip[a.kind] === a.id) || b.r - a.r || b.d - a.d);
    if (!ui.sel || !itemById(ui.sel) || !['weapon', 'armor'].includes(itemById(ui.sel).kind)) ui.sel = (curItem('weapon') || ups[0]).id;
    const it = itemById(ui.sel), cost = upgradeCost(it);
    let h = topBar('🔨 الحدّاد — ورشة التطوير');
    h += `<div class="npc"><span class="av">🧔</span><div>"أهلًا يا بطل! أجلب لي الحديد والبلورات والجمر من الدنجنات، وأخلي سلاحك يلمع. كل مستوى أعلى يكلّف أكثر."</div></div><div class="cols"><div class="box"><div class="igrid">`;
    h += ups.map(i => cell(i, i.id === it.id)).join('') + '</div></div><div class="box" id="smithBox">' + itemDetail(it);
    h += `<h3 style="margin-top:10px">مستوى التطوير ${it.lv} / 10</h3><div class="pbar"><i style="width:${it.lv * 10}%"></i></div>`;
    if (!cost) h += '<div class="need ok" style="margin-top:8px"><span>🌟 وصلت لأقصى مستوى!</span></div>';
    else {
      const now = it.kind === 'weapon' ? weaponDmg(it) : armorHp(it), nxt = it.kind === 'weapon' ? weaponDmg({ ...it, lv: it.lv + 1 }) : armorHp({ ...it, lv: it.lv + 1 });
      h += `<div class="stat"><span>${it.kind === 'weapon' ? 'الضرر' : 'الصحة'}</span><b>${fmt(now)} ➜ <span class="up">${fmt(nxt)}</span></b></div>`;
      if (it.lv + 1 === 5 || it.lv + 1 === 10) h += `<div class="muted">🌟 مكافأة المستوى ${it.lv + 1}: ${it.kind === 'weapon' ? (it.lv + 1 === 5 ? '+5٪ حرج' : '+10٪ حرج و+10٪ سرعة ضرب') : 'دفاع أعلى'}</div>`;
      h += `<div class="need ${S.gold >= cost.gold ? 'ok' : 'bad'}"><span>🪙 ذهب</span><span>${fmt(S.gold)} / ${fmt(cost.gold)}</span></div>`;
      for (const k in cost.m) { const m = MATS.find(x => x.k === k); h += `<div class="need ${S.mats[k] >= cost.m[k] ? 'ok' : 'bad'}"><span>${m.ic} ${m.n}</span><span>${S.mats[k]} / ${cost.m[k]}</span></div>`; }
      const can = canUpgrade(it);
      h += `<button class="btn${can ? ' green' : ''}" style="width:100%;margin-top:10px" data-act="upg" ${can ? '' : 'disabled'}>${can ? '🔨 تطوير إلى +' + (it.lv + 1) : '❌ الموارد غير كافية'}</button>`;
    }
    return h + '</div></div>';
  },
  shop() {
    const lv = S.level, items = [
      { k: 'heal', ic: '🧪', n: 'جرعة علاج', d: 'تعالج 45٪ من صحتك (R)', p: 40 + 8 * lv, have: S.pot.heal, max: 15 },
      { k: 'stam', ic: '⚡', n: 'إكسير الطاقة', d: 'تدحرج وجري بلا حدود 15ث (F)', p: 60 + 10 * lv, have: S.pot.stam, max: 10 },
      { k: 'scroll', ic: '📜', n: 'لفافة القوة', d: '+35٪ ضرر لمدة 45ث (T)', p: 90 + 15 * lv, have: S.pot.scroll, max: 10 },
      { k: 'rev', ic: '💫', n: 'تعويذة الإحياء', d: 'تنقذك تلقائيًا من الموت مرة واحدة', p: 400 + 80 * lv, have: S.pot.rev, max: 3 }
    ];
    if (!S.stock.length) { const mx = Math.max(0, DUN.findIndex((_, i) => !isUnlocked(i)) - 1); const top = S.dun[2].cleared || isUnlocked(2) ? 2 : isUnlocked(1) ? 1 : 0; S.stock = Array.from({ length: 4 }, () => { const it = makeItem(pick(['weapon', 'weapon', 'armor', 'amulet', 'boots']), top, Math.min(2, rollRarity(0, 0))); return it; }); }
    let h = topBar('🛒 التاجر');
    h += `<div class="npc"><span class="av">🧕</span><div>"أحسن البضاعة بأحسن الأسعار! والمخزون يتجدد بعد كل جولة دنجن."</div></div><h3>مستلزمات</h3><div class="shopgrid">`;
    h += items.map(i => `<div class="shopi"><b>${i.ic} ${i.n}</b><span class="muted">${i.d}</span><span>عندك: <b>${i.have}</b> / ${i.max}</span><button class="btn" data-act="buy" data-k="${i.k}" ${S.gold < i.p || i.have >= i.max ? 'disabled' : ''}>🪙 ${fmt(i.p)}</button></div>`).join('');
    const gp = 250 + 40 * lv;
    h += `<div class="shopi" style="border-color:#c06bff"><b>🎁 صندوق الحظ</b><span class="muted">سلاح أو معدة عشوائية، فرصة لندرة عالية</span><button class="btn" data-act="gamble" ${S.gold < gp ? 'disabled' : ''}>🪙 ${fmt(gp)}</button></div></div>`;
    h += `<h3 style="margin-top:14px">معروضات اليوم</h3><div class="shopgrid">`;
    h += S.stock.map((it, i) => { const p = Math.max(100, sellVal(it) * 5); return `<div class="shopi" style="border-color:${RAR[it.r].hex}"><b>${itemIcon(it)} ${rarSpan(it)}</b><span class="muted">${RAR[it.r].n} • ${itemMain(it)}${it.kind === 'weapon' ? ' • ' + WT[it.type].sp.name : ''}</span><button class="btn" data-act="buyitem" data-i="${i}" ${S.gold < p ? 'disabled' : ''}>🪙 ${fmt(p)}</button></div>`; }).join('');
    return h + `</div><div style="margin-top:12px"><button class="btn dark sm" data-act="refresh" ${S.gold < 150 ? 'disabled' : ''}>🔄 تجديد المعروضات 🪙 150</button></div>`;
  },
  stats() {
    const s = S.stats, need = xpNeed(S.level); recalc();
    let h = topBar('📊 لوحة البطل');
    h += `<div class="cols"><div class="box"><h3>⭐ المستوى ${S.level}</h3><div class="pbar"><i style="width:${S.xp / need * 100}%"></i></div><div class="muted">${fmt(S.xp)} / ${fmt(need)} خبرة</div>
    <h3 style="margin-top:12px">⚔️ القوة الحالية</h3>
    <div class="stat"><span>الضرر</span><b>${fmt(ST.dmg)}</b></div><div class="stat"><span>الصحة القصوى</span><b>${fmt(ST.maxHp)}</b></div><div class="stat"><span>الدفاع</span><b>${Math.round(ST.def * 100)}٪</b></div><div class="stat"><span>الحرج</span><b>${Math.round(ST.crit * 100)}٪</b></div><div class="stat"><span>سرعة الحركة</span><b>${ST.speed.toFixed(1)}</b></div><div class="stat"><span>الطاقة</span><b>${ST.maxSt}</b></div>
    <h3 style="margin-top:12px">🗺️ التقدم</h3>${DUN.map((D, i) => `<div class="stat"><span>${D.icon} ${D.name}</span><b>${!isUnlocked(i) ? '🔒' : S.dun[i].cleared ? '✅ مكتمل' : 'غرفة ' + S.dun[i].best + '/10'}</b></div>`).join('')}</div>
    <div class="box"><h3>📜 الإحصائيات</h3>${[['👹 الأعداء المهزومين', s.kills], ['👑 الزعماء', s.bosses], ['🚪 غرف مكتملة', s.rooms], ['🏰 دنجنات مكتملة', s.cleared], ['💀 مرات الموت', s.deaths], ['🎒 غنائم', s.items], ['🎁 صناديق', s.chests], ['🪙 ذهب مكتسب', fmt(s.goldEarned)], ['🔁 المحاولات', s.runs], ['⏱️ وقت اللعب', Math.floor(s.time / 60) + ' دقيقة']].map(([a, b]) => `<div class="stat"><span>${a}</span><b>${b}</b></div>`).join('')}
    <h3 style="margin-top:12px">⌨️ التحكم</h3><div class="muted">WASD حركة • ماوس نظر • كليك ضرب (كومبو ×3) • Space تدحرج • Shift جري<br>Q قدرة السلاح • R علاج • T لفافة • F إكسير • E تفاعل • I جرد</div></div></div>`;
    return h;
  },
  cards() {
    const t = ui.kind;
    let h = `<h1>${t === 'class' ? '⚔️ اختر فئتك' : t === 'blessing' ? '🌟 بركة الدنجن الجديد' : '🃏 اختر ترقية'}</h1><div class="sub">${t === 'class' ? 'اختر بطاقة واحدة فقط — تحدد أسلوب لعبك في هذا الدنجن' : t === 'blessing' ? 'دخلت دنجنًا جديدًا! اختر بركة نادرة واحدة' : 'اختر ترقية واحدة تقوّي شخصيتك'} (اضغط 1 / 2 / 3)</div><div class="cards3">`;
    h += ui.cards.map((c, i) => t === 'class'
      ? `<div class="ucard c2" data-act="pick" data-i="${i}"><span class="kbd">${i + 1}</span><span class="big">${c.icon}</span><h3 style="color:#ffd76a">${c.name}</h3><p>${c.desc.split(' • ').join('<br>')}</p></div>`
      : `<div class="ucard c${c.tier}" data-act="pick" data-i="${i}"><span class="kbd">${i + 1}</span><span class="big">${c.icon}</span><h3>${c.name}</h3><div class="muted">${CARD_RN[c.tier]}</div><p style="font-size:16px;color:#ffd76a">${c.text}</p></div>`).join('');
    h += '</div>';
    if (run && run.cards.length) h += `<div class="muted" style="margin-top:12px;text-align:center">ترقياتك: ${run.cards.map(c => c.icon).join(' ')}</div>`;
    return h;
  },
  rest() {
    return `<h1>💧 واحة الراحة</h1><div class="sub">استرح قليلًا واختر مكافأة واحدة</div><div class="menu"><button class="btn green" data-act="rest" data-k="heal">❤️ شفاء كامل للصحة</button><button class="btn" data-act="rest" data-k="card">🃏 اختر بطاقة ترقية</button><button class="btn dark" data-act="rest" data-k="stone">🪨 حجر الشحذ: +12٪ ضرر لبقية الجولة</button></div>`;
  },
  complete() {
    const d = run.d, D = DUN[d], secs = performance.now() / 1000 - run.t0;
    let h = `<h1>🏆 اكتمل ${D.name}!</h1><div class="sub">هزمت ${D.boss.name}</div><div class="cols"><div class="box"><h3>📦 غنائم الجولة</h3>
    <div class="lootline">🪙 ذهب <b style="margin-right:auto">${fmt(run.gold)}</b></div><div class="lootline">⭐ خبرة <b style="margin-right:auto">${fmt(run.xp)}</b></div>
    ${MATS.filter(m => run.mats[m.k]).map(m => `<div class="lootline">${m.ic} ${m.n} <b style="margin-right:auto">×${run.mats[m.k]}</b></div>`).join('')}
    <div class="lootline">👹 أعداء <b style="margin-right:auto">${run.kills}</b></div><div class="lootline">⏱️ الوقت <b style="margin-right:auto">${Math.floor(secs / 60)}:${String(Math.floor(secs % 60)).padStart(2, '0')}</b></div></div>
    <div class="box"><h3>🎁 معدات حصلت عليها (${run.loot.length})</h3><div style="max-height:230px;overflow:auto">${run.loot.map(it => `<div class="lootline" style="border:1px solid ${RAR[it.r].hex}66;background:${RAR[it.r].hex}14">${itemIcon(it)} ${rarSpan(it)}<small style="margin-right:auto">${itemMain(it)}</small></div>`).join('') || '<div class="muted">—</div>'}</div></div></div><div class="menu">`;
    h += d < 2 ? `<button class="btn green" data-act="next">▶️ الدنجن التالي: ${DUN[d + 1].icon} ${DUN[d + 1].name} (يستمر بدون عودة)</button>` : `<div class="sub">🌟 أنهيت كل الدنجنات! أعد اللعب بأسلحة أقوى لرفع التحدي.</div>`;
    return h + `<button class="btn dark" data-act="tolobby">🏰 العودة إلى الردهة (جهّز معداتك وطوّر)</button></div>`;
  },
  dead() {
    return `<h1 style="background:linear-gradient(90deg,#ff6b6b,#a01030);-webkit-background-clip:text;background-clip:text">💀 سقطت!</h1><div class="sub">${DUN[run.d].icon} ${DUN[run.d].name} — الغرفة ${run.room}/10<br>غنائمك محفوظة. إعادة الغرفة تكلفك 10٪ من ذهبك.</div><div class="menu"><button class="btn green" data-act="retry">🔁 إعادة الغرفة ${run.room}</button><button class="btn dark" data-act="tolobby">🏰 الردهة (جهّز معداتك)</button></div>`;
  }
};

// --- التطوير ---
function upgradeCost(it) {
  const lv = it.lv; if (lv >= 10) return null;
  const gold = Math.round(50 * Math.pow(1.5, lv) * SMITH_D[it.d] * RAR[it.r].mul), m = {};
  if (lv < 3) m.iron = 3 + 2 * lv; else if (lv < 6) { m.iron = 6; m.crystal = 2 + (lv - 3); } else if (lv < 9) { m.crystal = 4 + (lv - 6); m.ember = 2 + (lv - 6); } else { m.ember = 6; m.essence = 3; }
  return { gold, m };
}
function canUpgrade(it) { const c = upgradeCost(it); return !!c && S.gold >= c.gold && Object.keys(c.m).every(k => S.mats[k] >= c.m[k]); }
function doUpgrade(it) {
  const c = upgradeCost(it); if (!canUpgrade(it)) return;
  S.gold -= c.gold; for (const k in c.m) S.mats[k] -= c.m[k]; it.lv++; trackQ('upgrade', 1); recalc(); save(); sfx.clang(1); setTimeout(() => sfx.clang(.8), 160); setTimeout(() => { sfx.levelup(); }, 330);
  LOB.anvilG.updateMatrixWorld(); lobbyTmp.copy(LOB.anvilLocal).applyMatrix4(LOB.anvilG.matrixWorld); burst(lobbyTmp.x, lobbyTmp.y + .3, lobbyTmp.z, 70, 0xffd76a, 9, 1); ringFx(lobbyTmp.x, lobbyTmp.z, .5, 4, 0xffd76a, .7, .9);
  renderUI(); const b = $('smithBox'); if (b) { b.classList.remove('flashup'); void b.offsetWidth; b.classList.add('flashup'); }
  toast('🔨 تم تطوير ' + it.name + ' إلى +' + it.lv + '!');
}

// --- البطاقات ---
function tierRoll(blessing) { const d = run ? run.d : 0; if (blessing) return Math.random() < .4 ? 2 : 1; const r = Math.random(); return r < .05 + .05 * d ? 2 : r < .3 + .06 * d ? 1 : 0; }
function openCards(kind) {
  document.exitPointerLock(); atkHeld = false; const prev = mode === 'ui' && ui ? ui.prev : mode; mode = 'ui';
  let cards;
  if (kind === 'class') cards = CLASSES.map(c => ({ ...c }));
  else cards = shuffle(CARDS.slice()).slice(0, 3).map(c => { const tier = tierRoll(kind === 'blessing'); return { ...c, tier, text: c.t(c.v[tier]) }; });
  ui = { name: 'cards', kind, cards, prev: kind === 'upgrade' ? 'play' : prev, closable: false }; renderUI(); showScreen('uiScreen'); sfx.card();
}
function pickCard(i) {
  const c = ui.cards[i]; if (!c) return; const kind = ui.kind;
  if (kind === 'class') { for (const k in c.mods) run.mods[k] += c.mods[k]; run.cls = c.id; run.cards.push({ icon: c.icon, name: c.name, tier: 2 }); }
  else if (c.k === null) { P.hp = Math.min(P.maxHp, P.hp + P.maxHp * c.v[c.tier]); run.cards.push({ icon: c.icon, name: c.name, tier: c.tier }); }
  else { run.mods[c.k] += c.v[c.tier]; run.cards.push({ icon: c.icon, name: c.name, tier: c.tier }); }
  recalc(); sfx.levelup(); ui = null;
  if (kind === 'class') launchRun();
  else if (kind === 'blessing') { const d = run.d; fadeTo(() => { showScreen(null); P.hp = Math.min(P.maxHp, P.hp + P.maxHp * .5); startRoom(d, 1); lockGame(); }, DUN[d].icon + ' ' + DUN[d].name); }
  else { showScreen(null); mode = 'play'; lockGame(); spawnExit(); }
}

// --- أحداث الواجهة ---
$('uiPanel').onclick = null;
_on($('uiPanel'), 'click', e => {
  const b = e.target.closest('[data-act]'); if (!b || b.disabled || !ui) return; const a = b.dataset.act, id = +b.dataset.id;
  switch (a) {
    case 'close': closeUI(); break;
    case 'sel': ui.sel = id; renderUI(); break;
    case 'filter': ui.filter = b.dataset.k; renderUI(); break;
    case 'equip': { const it = itemById(id); S.equip[it.kind] = id; recalc(); if (it.kind === 'weapon') rebuildHero(); sfx.buy(); save(); renderUI(); break; }
    case 'sell': { const it = itemById(id); if (S.equip[it.kind] === id) return; S.gold += sellVal(it); S.inv.splice(S.inv.indexOf(it), 1); ui.sel = null; sfx.coin(); save(); renderUI(); break; }
    case 'sellwhite': { const eq = new Set(Object.values(S.equip)), w = S.inv.filter(i => i.r === 0 && !eq.has(i.id)); if (!w.length) { toast('لا توجد عناصر عادية للبيع'); break; } const tot = w.reduce((s, i) => s + sellVal(i), 0); confirmBox(`بيع ${w.length} عنصر مقابل 🪙 ${fmt(tot)}؟`, () => { S.inv = S.inv.filter(i => !w.includes(i)); S.gold += tot; sfx.coin(); save(); renderUI(); }); break; }
    case 'enter': { const i = +b.dataset.i; const D = DUN[i]; if (S.level < D.rec) confirmBox(`⚠️ مستواك ${S.level} أقل من الموصى (${D.rec}). الدنجن سيكون صعبًا جدًا. تكمل؟`, () => { ui = null; beginDungeon(i); }); else { ui = null; beginDungeon(i); } break; }
    case 'pick': pickCard(+b.dataset.i); break;
    case 'upg': { const it = itemById(ui.sel), c = upgradeCost(it); confirmBox(`تطوير <b>${it.name}</b> إلى +${it.lv + 1}؟<br>سيُخصم 🪙 ${fmt(c.gold)} و${Object.keys(c.m).map(k => MATS.find(x => x.k === k).ic + c.m[k]).join(' ')}`, () => doUpgrade(it)); break; }
    case 'buy': { const k = b.dataset.k, lv = S.level, P_ = { heal: 40 + 8 * lv, stam: 60 + 10 * lv, scroll: 90 + 15 * lv, rev: 400 + 80 * lv }[k], mx = { heal: 15, stam: 10, scroll: 10, rev: 3 }[k]; if (S.gold < P_ || S.pot[k] >= mx) return; S.gold -= P_; S.pot[k]++; sfx.buy(); save(); renderUI(); break; }
    case 'gamble': { const gp = 250 + 40 * S.level; if (S.gold < gp) return; S.gold -= gp; const top = isUnlocked(2) ? 2 : isUnlocked(1) ? 1 : 0, it = randItem(top, 0, 1.5); giveItem(it); toast('🎁 حصلت على ' + it.name + ' (' + RAR[it.r].n + ')'); save(); renderUI(); break; }
    case 'buyitem': { const it = S.stock[+b.dataset.i], p = Math.max(100, sellVal(it) * 5); if (!it || S.gold < p) return; S.gold -= p; S.stock.splice(+b.dataset.i, 1); giveItem(it); sfx.buy(); save(); renderUI(); break; }
    case 'refresh': if (S.gold >= 150) { S.gold -= 150; S.stock = []; sfx.buy(); renderUI(); } break;
    case 'rest': { const k = b.dataset.k; S.stats.rooms++; trackQ('rooms', 1); if (k === 'heal') { P.hp = P.maxHp; ui = null; showScreen(null); mode = 'play'; lockGame(); spawnExit(); sfx.buy(); } else if (k === 'stone') { run.mods.dmg += .12; recalc(); ui = null; showScreen(null); mode = 'play'; lockGame(); spawnExit(); sfx.clang(1); toast('🪨 +12٪ ضرر'); } else openCards('upgrade'); break; }
    case 'next': ui = null; continueNext(); break;
    case 'tolobby': ui = null; toLobbyFade(); break;
    case 'retry': { S.gold = Math.floor(S.gold * .9); ui = null; fadeTo(() => { P.hp = P.maxHp; showScreen(null); startRoom(run.d, run.room); lockGame(); }, '🔁 إعادة المحاولة'); break; }
  }
});

// ================= المهام =================
const QT = [
  { t: 'kill', n: [20, 30, 45], name: n => `اقضِ على ${n} وحش`, ic: '👹' },
  { t: 'rooms', n: [3, 5, 8], name: n => `أكمل ${n} غرف دنجن`, ic: '🚪' },
  { t: 'boss', n: [1], name: () => 'اهزم زعيم دنجن', ic: '👑' },
  { t: 'chests', n: [2, 3], name: n => `افتح ${n} صناديق كنز`, ic: '🎁' },
  { t: 'upgrade', n: [1, 2], name: n => `طوّر عند الحدّاد ${n} مرة`, ic: '🔨' },
  { t: 'rare', n: [1, 2], name: n => `احصل على ${n} غنيمة نادرة (أزرق فأعلى)`, ic: '💎' },
  { t: 'wish', n: [1], name: () => 'اطلب أمنية عند النافورة', ic: '⛲' },
  { t: 'train', n: [10, 15], name: n => `اضرب دمية التدريب ${n} مرة`, ic: '🎯' }
];
const MAIN_Q = [{ d: 0, name: 'طهّر المعبد المهجور', ic: '🏛️' }, { d: 1, name: 'طهّر الغابة الملعونة', ic: '🌲' }, { d: 2, name: 'اهزم تنين جحيم البركان', ic: '🌋' }];
function topDun() { let t = 0; for (let i = 0; i < 3; i++) if (isUnlocked(i)) t = i; return t; }
function makeQuest() {
  const have = new Set(S.quests.map(q => q.t)), pool = QT.filter(q => !have.has(q.t)), tpl = pick(pool.length ? pool : QT), n = pick(tpl.n), d = topDun();
  const k = 1 + tpl.n.indexOf(n) * .35;
  return { id: S.qid++, t: tpl.t, need: n, have: 0, gold: Math.round((60 + 25 * S.level) * k * (1 + d * .6)), mat: d, matN: 1 + Math.floor(k * 2), done: false };
}
function ensureQuests() {
  if (!Array.isArray(S.quests)) S.quests = []; if (!S.qid) S.qid = 1; if (!S.mainClaimed) S.mainClaimed = [false, false, false];
  while (S.quests.length < 4) S.quests.push(makeQuest());
}
ensureQuests();
function trackQ(type, n = 1) {
  let hit = false; for (const q of S.quests) if (q.t === type && !q.done) { q.have = Math.min(q.need, q.have + n); if (q.have >= q.need) { q.done = true; hit = true; notify('📜 اكتملت مهمة! اذهب للوحة المهام', '#ffd76a'); sfx.card(); } }
  return hit;
}
function questText(q) { const tpl = QT.find(x => x.t === q.t); return tpl.ic + ' ' + tpl.name(q.need); }
function claimQuest(id) {
  const q = S.quests.find(x => x.id === id); if (!q || !q.done) return;
  S.gold += q.gold; addMat(MATS[q.mat].k, q.matN); giveXP(20 * S.level); S.quests.splice(S.quests.indexOf(q), 1); S.quests.push(makeQuest()); sfx.buy(); save(); toast('🎉 استلمت 🪙 ' + fmt(q.gold));
}
function claimMain(d) {
  if (!S.dun[d].cleared || S.mainClaimed[d]) return; S.mainClaimed[d] = true; const g = 400 * Math.pow(3, d); S.gold += g; addMat('essence', 2 + d);
  giveItem(makeItem(pick(['weapon', 'armor']), d, rollRarity(2, 4))); sfx.levelup(); banner('🏆 مكافأة رئيسية: 🪙 ' + fmt(g), '#ffd76a', 2400); save();
}
UIS.quests = function () {
  ensureQuests();
  let h = topBar('📜 لوحة المهام');
  h += `<div class="npc"><span class="av">📜</span><div>أنجز المهام لتحصل على ذهب ومواد وخبرة. تتجدد المهمة فور استلامها.</div></div><div class="cols"><div class="box"><h3>⚔️ مهام يومية</h3>`;
  h += S.quests.map(q => `<div class="qrow${q.done ? ' done' : ''}"><div>${questText(q)}</div><div class="pbar"><i style="width:${q.have / q.need * 100}%"></i></div><div class="stat"><span>${q.have} / ${q.need}</span><b>🪙 ${fmt(q.gold)} • ${MATS[q.mat].ic}×${q.matN}</b></div><button class="btn${q.done ? ' green' : ' dark'} sm" data-act="claimq" data-id="${q.id}" ${q.done ? '' : 'disabled'}>${q.done ? '🎁 استلام' : '⏳ قيد التنفيذ'}</button></div>`).join('');
  h += '</div><div class="box"><h3>🏆 مهام رئيسية</h3>';
  h += MAIN_Q.map(m => { const ok = S.dun[m.d].cleared, cl = S.mainClaimed[m.d]; return `<div class="qrow${ok && !cl ? ' done' : ''}"><div>${m.ic} ${m.name}</div><div class="stat"><span>${ok ? 'مكتملة' : 'غير مكتملة'}</span><b>🪙 ${fmt(400 * Math.pow(3, m.d))} + معدة ${RAR[2].n}+</b></div><button class="btn${ok && !cl ? ' green' : ' dark'} sm" data-act="claimm" data-d="${m.d}" ${ok && !cl ? '' : 'disabled'}>${cl ? '✔ تم الاستلام' : ok ? '🎁 استلام' : '🔒'}</button></div>`; }).join('');
  return h + '</div></div>';
};
_on($('uiPanel'), 'click', e => {
  const b = e.target.closest('[data-act]'); if (!b || b.disabled || !ui) return;
  if (b.dataset.act === 'claimq') { claimQuest(+b.dataset.id); renderUI(); } else if (b.dataset.act === 'claimm') { claimMain(+b.dataset.d); renderUI(); }
});

// ================= خريطة مصغرة ومتتبع المهام =================
const mm = $('minimap'), mmx = mm.getContext('2d'); let mmT = 0, qtT = 0;
const STC = { portal0: '#ffd76a', portal1: '#5cffb0', portal2: '#ff7a3a', smith: '#ff9a3a', shop: '#4ad8ff', stats: '#c06bff', stash: '#ffffff', quests: '#ffd23f', wish: '#7fe8ff', train: '#aaaaaa' };
function drawMinimap(dt) {
  const _n = performance.now(); if (_n < mmT || !HERO) return; mmT = _n + 60;
  const W = 150, c = W / 2, Rr = roomR + 2, sc = (c - 6) / Rr, co = Math.cos(camYaw), si = Math.sin(camYaw), X = (x, z) => [c + (x * co - z * si) * sc, c + (x * si + z * co) * sc];
  mmx.clearRect(0, 0, W, W); mmx.save(); mmx.beginPath(); mmx.arc(c, c, c - 2, 0, TAU); mmx.clip(); mmx.fillStyle = 'rgba(14,10,36,.74)'; mmx.fillRect(0, 0, W, W);
  mmx.strokeStyle = lobby.visible ? 'rgba(255,215,106,.55)' : 'rgba(139,108,255,.7)'; mmx.lineWidth = 2; mmx.beginPath(); mmx.arc(c, c, roomR * sc, 0, TAU); mmx.stroke();
  const dot = (x, z, r, col) => { const [a, b] = X(x, z); mmx.fillStyle = col; mmx.beginPath(); mmx.arc(a, b, r, 0, TAU); mmx.fill(); };
  for (const o of OBS) dot(o.x, o.z, Math.max(1.5, o.r * sc), 'rgba(160,152,190,.55)');
  if (lobby.visible) {
    for (const s of stations) dot(s.x, s.z, 3.5, STC[s.id] || '#fff');
    for (const v of villagers) dot(v.g.position.x, v.g.position.z, 1.8, 'rgba(255,255,255,.7)');
  } else {
    for (const h of hazards) dot(h.x, h.z, h.r * sc, h.kind === 'lava' ? 'rgba(255,90,26,.55)' : 'rgba(74,255,106,.45)');
    for (const ch of chests) dot(ch.x, ch.z, 3, '#ffd76a');
    if (exitP) { dot(exitP.x, exitP.z, 4.5, '#4ad8ff'); }
    for (const e of enemies) dot(e.x, e.z, e.boss ? 5 : 2.4, e.boss ? '#ff4d8d' : '#ff5a5a');
  }
  const [px, py] = X(P.x, P.z); mmx.save(); mmx.translate(px, py); mmx.rotate(Math.PI - (P.yaw - camYaw)); mmx.fillStyle = '#7dffa0'; mmx.strokeStyle = '#0a2a14'; mmx.lineWidth = 1; mmx.beginPath(); mmx.moveTo(0, -6); mmx.lineTo(4.5, 5); mmx.lineTo(0, 2.5); mmx.lineTo(-4.5, 5); mmx.closePath(); mmx.fill(); mmx.stroke(); mmx.restore();
  const [nx, ny] = X(0, -(Rr - 8)); mmx.fillStyle = '#ffd76a'; mmx.font = 'bold 11px sans-serif'; mmx.textAlign = 'center'; mmx.textBaseline = 'middle'; mmx.fillText('N', nx, ny);
  mmx.restore();
}
function updateQTrack(dt) {
  const _n = performance.now(); if (_n < qtT) return; qtT = _n + 500; const el = $('qtrack'); if (!S.quests) return;
  const list = [...S.quests].sort((a, b) => b.done - a.done).slice(0, 3);
  el.innerHTML = list.map(q => `<div class="${q.done ? 'qd' : ''}">${q.done ? '✅' : '▫️'} ${questText(q)} <b>${q.have}/${q.need}</b></div>`).join('');
}

// ================= صوت محيطي وموسيقى ومؤثرات أغنى =================
let ambG = null, noiseBuf = null, windF = null, windGain = null;
function startAmbient() {
  ambG = AC.createGain(); ambG.connect(AC.destination);
  const len = AC.sampleRate * 2; noiseBuf = AC.createBuffer(1, len, AC.sampleRate); const d = noiseBuf.getChannelData(0); let l = 0;
  for (let i = 0; i < len; i++) { const w = Math.random() * 2 - 1; l = (l + .04 * w) / 1.04; d[i] = (Math.random() < .5 ? w * .5 : 0) + l * 3; }
  const src = AC.createBufferSource(); src.buffer = noiseBuf; src.loop = true; windF = AC.createBiquadFilter(); windF.type = 'bandpass'; windF.frequency.value = 500; windF.Q.value = .6;
  windGain = AC.createGain(); windGain.gain.value = 0; src.connect(windF); windF.connect(windGain); windGain.connect(ambG); src.start(); applyVol();
}
function noiseHit(dur, f0, f1, vol, type = 'bandpass', Q = 1, dest = null) {
  if (!AC || AC.state !== 'running' || !noiseBuf) return;
  const s = AC.createBufferSource(), f = AC.createBiquadFilter(), g = AC.createGain(), t = AC.currentTime; s.buffer = noiseBuf; f.type = type; f.Q.value = Q;
  f.frequency.setValueAtTime(f0, t); if (f1) f.frequency.exponentialRampToValueAtTime(f1, t + dur); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.0001, t + dur);
  s.connect(f); f.connect(g); g.connect(dest || sfxG); s.start(t, Math.random()); s.stop(t + dur + .02);
}
const SWM = { sword: [2000, 500, .15, .12], dagger: [3400, 1300, .09, .09], axe: [1000, 300, .22, .15], spear: [2400, 700, .2, .1], hammer: [600, 160, .3, .17] };
sfx.swing = () => { const t = ST.w ? ST.w.type : 'sword', m = SWM[t], fin = P.cmb === 3; noiseHit(m[2] * (fin ? 1.4 : 1), m[0], m[1], m[3] * (fin ? 1.3 : 1), 'bandpass', 1.4); };
sfx.hit = () => {
  const t = ST.w ? ST.w.type : 'sword';
  if (t === 'hammer' || t === 'axe') { tone(95, .25, 'sine', .22, 38); noiseHit(.16, 900, 200, .2, 'lowpass'); tone(260, .08, 'square', .05, 120); }
  else { noiseHit(.12, 3200, 900, .14, 'bandpass', 2); tone(190, .1, 'square', .06, 70); tone(1500 + rand(0, 500), .14, 'triangle', .04); }
};
sfx.crit = () => { tone(1568, .16, 'triangle', .06, 2400); setTimeout(() => tone(2093, .2, 'triangle', .05), 60); };
sfx.step = surf => noiseHit(.07, surf === 'grass' ? 800 : 1700, 450, .05 * rand(.7, 1.2), 'bandpass', 1.2);
sfx.uiHover = () => tone(880, .035, 'sine', .025);
sfx.uiClick = () => { tone(520, .06, 'square', .035, 320); };
sfx.roar = () => { tone(75, .9, 'sawtooth', .18, 40); noiseHit(.9, 500, 80, .12, 'lowpass', .8); };
sfx.hurt = () => { tone(130, .3, 'sawtooth', .14, 50); noiseHit(.15, 1200, 300, .1, 'bandpass'); };
_on(document, 'mouseover', e => { if (e.target.closest && e.target.closest('.btn,.itm,.ucard,.tab,.opt,.slot,.shopi,.swatch,.qbtn,.potbtn')) { const el = e.target.closest('.btn,.itm,.ucard,.tab,.opt,.slot,.shopi,.swatch,.qbtn,.potbtn'); if (el !== sfx._last) { sfx._last = el; sfx.uiHover(); } } });
_on(document, 'click', e => { if (e.target.closest && e.target.closest('.btn,.itm,.ucard,.tab,.opt,.slot,.swatch,.qbtn,.potbtn')) sfx.uiClick(); }, true);

const SCALES = { lobby: [261.6, 293.7, 329.6, 392, 440, 523.3, 587.3], d0: [220, 246.9, 261.6, 329.6, 392, 440, 523.3], d1: [196, 220, 246.9, 293.7, 329.6, 392, 440], d2: [164.8, 174.6, 220, 233.1, 261.6, 329.6, 349.2], boss: [146.8, 155.6, 196, 220, 233.1, 293.7, 311.1] };
function musicTick() {
  if (!AC || AC.state !== 'running') return;
  const boss = bossAlive(), lob = lobby.visible, key = boss ? 'boss' : lob ? 'lobby' : 'd' + (run ? run.d : 0), sc = SCALES[key];
  if (lob && mstep % 2) { mstep++; return; }
  const n = PAT[mstep % PAT.length];
  tone(sc[n % 7], lob ? .7 : .3, lob ? 'sine' : 'triangle', lob ? .38 : .5, 0, musicG);
  if (mstep % 4 === 0) { tone(sc[0] * .5, lob ? 1.6 : .9, 'sine', .8, 0, musicG); if (lob) tone(sc[2] * .5, 1.6, 'sine', .35, 0, musicG); }
  if (lob && mstep % 8 === 2) tone(sc[(n + 4) % 7] * 2, .8, 'sine', .14, 0, musicG);
  if (!lob && mstep % 4 === 2) noiseHit(.09, 220, 70, boss ? .9 : .5, 'lowpass', 1, musicG);
  if (boss) { if (mstep % 2 === 0) { tone(sc[(n + 2) % 7] * .5, .2, 'sawtooth', .15, 0, musicG); noiseHit(.07, 160, 60, .9, 'lowpass', 1, musicG); } if (mstep % 8 === 6) tone(sc[(n + 4) % 7], .5, 'sawtooth', .12, 0, musicG); }
  else if (!lob && mstep % 8 === 5) tone(sc[(n + 3) % 7] * 2, .5, 'sine', .12, 0, musicG);
  mstep++;
}
function bird() { const f = rand(2400, 3800); tone(f, .07, 'sine', .022, f * 1.3); setTimeout(() => tone(f * 1.2, .08, 'sine', .018, f * .9), 90); if (Math.random() < .5) setTimeout(() => tone(f * 1.1, .07, 'sine', .015, f * 1.4), 190); }
function ambTick() {
  if (!AC || AC.state !== 'running' || !windGain) return; const t = AC.currentTime, lob = lobby.visible, d = run ? run.d : 0;
  const base = lob ? .05 + .03 * Math.sin(t * .3) : [.035, .07, .11][d];
  windF.frequency.setTargetAtTime(lob ? 420 + 200 * Math.sin(t * .2) : [300, 700, 180][d], t, .5);
  windGain.gain.setTargetAtTime(mode === 'ui' ? base * .5 : base, t, .4);
  if (mode === 'title' || mode === 'custom') return;
  if (lob) {
    if (Math.random() < .12) bird();
    const df = Math.hypot(P.x, P.z); if (df < 14) noiseHit(.3, 3500, 5800, .03 * (1 - df / 14), 'highpass', .5);
    if (Math.hypot(P.x - 18.2, P.z - 3.2) < 14 && Math.random() < .5) noiseHit(.05, 2500, 4200, .05, 'highpass');
  } else {
    if (d === 0 && Math.random() < .1) tone(rand(900, 1400), .1, 'sine', .02, 300);
    if (d === 1) { if (Math.random() < .5) tone(4200, .04, 'square', .006); if (Math.random() < .02) tone(380, .5, 'sine', .04, 300); }
    if (d === 2 && Math.random() < .35) noiseHit(.06, 1500, 3000, .05, 'highpass');
  }
}

// ================= تحكم محسّن: قفل الهدف، مساعدة تصويب، تخزين مؤقت للأوامر، يد تحكم، أسهم =================
const GP = { x: 0, y: 0, on: false, prev: [] };
let lockTgt = null, atkBuf = 0, rollBuf = 0, hintT = 0, hintShown = false;
const lockRing = new THREE.Mesh(new THREE.RingGeometry(.88, 1.04, 40), new THREE.MeshBasicMaterial({ color: 0xffd76a, transparent: true, opacity: .9, side: THREE.DoubleSide, depthTest: false }));
lockRing.rotation.x = -Math.PI / 2; lockRing.renderOrder = 20; lockRing.visible = false; scene.add(lockRing);
const wrapPi = a => { while (a > Math.PI) a -= TAU; while (a < -Math.PI) a += TAU; return a; };
const setOpt = (k, d) => (S.set[k] === undefined ? d : S.set[k]);
function enemyList() { return enemies.filter(e => e && !e.dead && e.hp > 0); }
function cycleLock() {
  const L = enemyList().filter(e => Math.hypot(e.x - P.x, e.z - P.z) < 32).sort((a, b) => Math.hypot(a.x - P.x, a.z - P.z) - Math.hypot(b.x - P.x, b.z - P.z));
  if (!L.length) { lockTgt = null; toast('🎯 لا يوجد هدف قريب'); return; }
  const i = lockTgt ? L.indexOf(lockTgt) : -1;
  if (i >= 0 && i + 1 >= L.length) { lockTgt = null; toast('🎯 إلغاء القفل'); } else { lockTgt = L[i + 1]; sfx.uiClick(); }
}
function aimYaw() {
  const base = camYaw + Math.PI;
  const tgt = lockTgt && enemies.includes(lockTgt) ? lockTgt : null;
  if (tgt) return Math.atan2(tgt.x - P.x, tgt.z - P.z);
  if (!setOpt('assist', 1)) return base;
  let best = null, bs = 1e9; const reach = (ST.reach || 3) + 3.5;
  for (const e of enemies) { if (!e || e.dead) continue; const dx = e.x - P.x, dz = e.z - P.z, d = Math.hypot(dx, dz) - (e.r || 0); if (d > reach) continue; const df = Math.abs(wrapPi(Math.atan2(dx, dz) - base)); if (df > .95) continue; const sc = d + df * 4; if (sc < bs) { bs = sc; best = e; } }
  return best ? Math.atan2(best.x - P.x, best.z - P.z) : base;
}
function gpPoll(dt) {
  const pads = navigator.getGamepads ? navigator.getGamepads() : []; let g = null; for (const p of pads) if (p && p.connected) { g = p; break; }
  if (!g) { GP.x = GP.y = 0; GP.on = false; return; }
  GP.on = true; const dz = v => Math.abs(v) < .2 ? 0 : (v - Math.sign(v) * .2) / .8, b = i => !!(g.buttons[i] && g.buttons[i].pressed), pv = GP.prev;
  GP.x = dz(g.axes[0] || 0); GP.y = dz(g.axes[1] || 0);
  const rx = dz(g.axes[2] || 0), ry = dz(g.axes[3] || 0), sens = (S.set.sens || 5) / 5;
  if (mode === 'play' || mode === 'lobby') { camYaw -= rx * dt * 2.8 * sens; camPitch = clamp(camPitch + ry * dt * 1.8 * sens * (setOpt('invY', 0) ? -1 : 1), -.05, 1.2); }
  const edge = i => b(i) && !pv[i], k = S.set.keys;
  if (mode === 'play') {
    atkHeld = b(7) || b(2) || b(5);
    if (atkHeld) doSwing();
    if (edge(0)) { if (!tryRoll() && (P.rollCd > 0 || P.roll > 0)) rollBuf = .2; }
    if (edge(3)) useSpecial(); if (edge(1)) usePotion(); if (edge(11)) cycleLock(); if (edge(8)) openUI('inv', { filter: 'all' });
  } else if (mode === 'lobby') {
    if (edge(0)) { const s = nearStation(); if (s) s.act(); else tryRoll(); }
    if (edge(8) || edge(3)) openUI('inv', { filter: 'all' });
  }
  if (edge(9) && (mode === 'play' || mode === 'lobby')) { try { document.exitPointerLock(); } catch (e) { } }
  GP.run = b(10) || b(6); for (let i = 0; i < 16; i++) pv[i] = b(i);
}
function showHint(txt, t) { const el = $('ctrlHint'); el.innerHTML = txt; el.style.opacity = 1; hintT = t; }
const HINT = () => { const k = S.set.keys, n = keyName; return `${n(k.fwd)}${n(k.left)}${n(k.back)}${n(k.right)} حركة &nbsp;•&nbsp; ماوس: كاميرا &nbsp;•&nbsp; كليك: ضرب &nbsp;•&nbsp; ${n(k.roll)} تدحرج &nbsp;•&nbsp; ${n(k.run)} ركض &nbsp;•&nbsp; ${n(k.special)} قدرة &nbsp;•&nbsp; ${n(k.potion)} جرعة &nbsp;•&nbsp; <b>Tab</b> قفل هدف &nbsp;•&nbsp; <b>H</b> إخفاء/إظهار`; };
function controlsTick(dt) {
  gpPoll(dt);
  const playing = mode === 'play' || mode === 'lobby';
  if (playing) {
    const ar = (keys.ArrowRight ? 1 : 0) - (keys.ArrowLeft ? 1 : 0), au = (keys.ArrowUp ? 1 : 0) - (keys.ArrowDown ? 1 : 0);
    if (ar) camYaw -= ar * dt * 2.2 * ((S.set.sens || 5) / 5);
    if (au) camPitch = clamp(camPitch - au * dt * 1.4, -.05, 1.2);
    if (!hintShown) { hintShown = true; showHint(HINT(), 12); }
  }
  if (hintT > 0) { hintT -= dt; if (hintT <= 0) $('ctrlHint').style.opacity = 0; }
  // قفل الهدف
  if (lockTgt && (mode !== 'play' || !enemies.includes(lockTgt) || lockTgt.dead || lockTgt.hp <= 0 || Math.hypot(lockTgt.x - P.x, lockTgt.z - P.z) > 36)) lockTgt = null;
  if (lockTgt) {
    const want = Math.atan2(-(lockTgt.x - P.x), -(lockTgt.z - P.z)); camYaw += wrapPi(want - camYaw) * Math.min(1, dt * 5);
    const d = Math.hypot(lockTgt.x - P.x, lockTgt.z - P.z); camPitch = lerp(camPitch, clamp(.28 + d * .006, .25, .5), Math.min(1, dt * 2));
    lockRing.visible = true; lockRing.position.set(lockTgt.x, .1, lockTgt.z); const sc = (lockTgt.r || 1) * 1.25 + .45 + Math.sin(gt * 6) * .06; lockRing.scale.set(sc, sc, sc); lockRing.rotation.z += dt * 1.5;
  } else lockRing.visible = false;
}

// ================= الشاشات والإعدادات =================
function updateTitleMeta() {
  const el = $('titleMeta'); if (!el) return;
  const clr = S.dun.filter(d => d.cleared).length;
  el.textContent = (S.level > 1 || S.gold > 0 || clr > 0)
    ? `المستوى ${S.level}  •  🪙 ${fmt(S.gold)}  •  الدنجنات المكتملة ${clr}/3`
    : 'ابدأ رحلتك عبر المعبد المهجور والغابة الملعونة وجحيم البركان';
}
function showScreen(id) {
  document.querySelectorAll('.screen').forEach(s => s.classList.add('hidden'));
  if (id) $(id).classList.remove('hidden');
  if (id === 'mainScreen') updateTitleMeta();
  $('hud').classList.toggle('hidden', mode === 'title' || mode === 'custom' || (mode === 'settings' && settingsFrom === 'title'));
  const tp = $('touchPad'); if (tp) tp.classList.toggle('active', mode === 'play' || mode === 'lobby');
}
const lockGame = () => { try { const r = renderer.domElement.requestPointerLock(); if (r && r.catch) r.catch(() => {}); } catch (e) {} };
function enterPlay() { mode = run ? 'play' : 'lobby'; showScreen(null); }
function buildOpts(id, list, key, isColor) {
  const c = $(id); c.innerHTML = '';
  list.forEach((v, i) => {
    const b = document.createElement('button');
    if (isColor) { b.className = 'swatch' + (S.look[key] === i ? ' on' : ''); b.style.background = '#' + v.toString(16).padStart(6, '0'); }
    else { b.className = 'opt' + (S.look[key] === i ? ' on' : ''); b.textContent = v; }
    b.onclick = () => { S.look[key] = i; buildCustom(); rebuildHero(); save(); };
    c.appendChild(b);
  });
}
function buildCustom() { buildOpts('optHair', HAIR, 'hair'); buildOpts('optHairColor', HAIRC, 'hairColor', true); buildOpts('optSkin', SKIN, 'skin', true); buildOpts('optCloth', CLOTH, 'cloth'); buildOpts('optCape', CAPEC, 'cape', true); $('optHeight').value = S.look.height; }
_on($('optHeight'), 'input', e => { S.look.height = +e.target.value; HERO.root.scale.setScalar(S.look.height / 100); save(); });
const ACTS = [['fwd', 'أمام'], ['back', 'خلف'], ['left', 'يسار'], ['right', 'يمين'], ['roll', 'تدحرج'], ['run', 'جري'], ['use', 'تفاعل'], ['special', 'قدرة السلاح'], ['potion', 'جرعة علاج'], ['inv', 'الجرد']];
let rebinding = null;
const keyName = c => ({ Space: 'مسافة', ShiftLeft: 'Shift', ShiftRight: 'Shift', ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→' })[c] || c.replace('Key', '').replace('Digit', '');
function buildKeyRows() {
  const c = $('keyRows'); c.innerHTML = '';
  ACTS.forEach(([a, n]) => {
    const r = document.createElement('div'); r.className = 'row'; const l = document.createElement('label'); l.textContent = n;
    const b = document.createElement('button'); b.className = 'opt' + (rebinding === a ? ' on' : ''); b.textContent = rebinding === a ? 'اضغط مفتاح...' : keyName(S.set.keys[a]);
    b.onclick = () => { rebinding = a; buildKeyRows(); }; r.append(l, b); c.appendChild(r);
  });
}
function buildToggles() {
  for (const [id, key, def] of [['optInv', 'invY', 0], ['optAssist', 'assist', 1]]) {
    const c = $(id); c.innerHTML = ''; [['لا', 0], ['نعم', 1]].forEach(([n, v]) => { const b = document.createElement('button'); b.className = 'opt' + (setOpt(key, def) === v ? ' on' : ''); b.textContent = n; b.onclick = () => { S.set[key] = v; save(); buildToggles(); }; c.appendChild(b); });
  }
}
function buildQuality() { const c = $('optQuality'); c.innerHTML = ''; QUALITY.forEach((n, i) => { const b = document.createElement('button'); b.className = 'opt' + (S.set.quality === i ? ' on' : ''); b.textContent = n; b.onclick = () => { S.set.quality = i; applyQuality(); buildQuality(); save(); }; c.appendChild(b); }); }
function loadSettingsUI() { $('setMusic').value = S.set.music; $('setSfx').value = S.set.sfx; $('setSens').value = S.set.sens; buildKeyRows(); buildQuality(); buildToggles(); }
$('setMusic').oninput = e => { S.set.music = +e.target.value; applyVol(); save(); };
$('setSfx').oninput = e => { S.set.sfx = +e.target.value; applyVol(); save(); };
$('setSens').oninput = e => { S.set.sens = +e.target.value; save(); };

$('btnPlay').onclick = () => { initAudio(); enterLobby(true); };
$('btnCustom').onclick = () => { initAudio(); mode = 'custom'; buildCustom(); showScreen('customScreen'); };
$('btnCustomDone').onclick = () => { mode = 'title'; showScreen('mainScreen'); save(); };
$('btnSettings').onclick = () => { initAudio(); settingsFrom = 'title'; mode = 'settings'; loadSettingsUI(); $('btnToLobby').classList.add('hidden'); $('btnToTitle').classList.add('hidden'); $('btnSettingsDone').textContent = 'رجوع'; showScreen('settingsScreen'); };
$('btnSettingsDone').onclick = () => { rebinding = null; save(); if (settingsFrom === 'pause') enterPlay(); else { mode = 'title'; showScreen('mainScreen'); } };
$('btnToLobby').onclick = () => confirmBox('الانسحاب من الدنجن والعودة للردهة؟<br>تحتفظ بكل الذهب والمواد والمعدات، لكن تفقد ترقيات هذه الجولة.', () => { toLobbyFade('🏰 الردهة'); });
$('btnToTitle').onclick = () => { save(); clearWorld(); mode = 'title'; showScreen('mainScreen'); };
$('btnWipe').onclick = () => confirmBox('تمسح كل تقدمك نهائيًا؟', () => { localStorage.removeItem(SAVE_KEY); localStorage.removeItem('arenaSave'); loadSave(); fixSave(); run = null; recalc(); rebuildHero(); applyVol(); refreshPortals(); toast('تم مسح التقدم'); });
function openPause() {
  mode = 'paused'; settingsFrom = 'pause'; loadSettingsUI(); $('btnToLobby').classList.toggle('hidden', !run); $('btnToTitle').classList.remove('hidden'); $('btnSettingsDone').textContent = 'متابعة'; showScreen('settingsScreen');
}
let wasLocked = false;
_on(document, 'pointerlockchange', () => {
  locked = document.pointerLockElement === renderer.domElement;
  if (wasLocked && !locked && (mode === 'play' || mode === 'lobby')) { atkHeld = false; openPause(); }
  wasLocked = locked;
});

// ================= التحكم السريع واللمس =================
const wireBtn = (id, fn) => { const el = $(id); if (el) _on(el, 'click', e => { e.stopPropagation(); fn(); }); };
wireBtn('qBtnInv', () => { if (mode === 'play' || mode === 'lobby') openUI('inv', { filter: 'all' }); });
wireBtn('qBtnQuests', () => { if (mode === 'play' || mode === 'lobby') openUI('quests'); });
wireBtn('qBtnMute', toggleMute);
wireBtn('qBtnPause', () => { if (mode === 'play' || mode === 'lobby') openPause(); });
wireBtn('prompt', () => { if (mode === 'lobby') { const s = nearStation(); if (s) s.act(); } });
_on($('weaponbox'), 'click', e => {
  const b = e.target.closest?.('.potbtn'); if (!b) return;
  const p = b.dataset.pot;
  if (p === 'heal') usePotion(); else if (p === 'scroll') useScroll(); else if (p === 'stam') useElixir();
});

// عصا التحكم الافتراضية للموبايل
(() => {
  const base = $('joyBase'), knob = $('joyKnob');
  if (!base || !knob) return;
  let tid = null;
  const moveJoy = (cx, cy) => {
    const r = base.getBoundingClientRect(), mx = r.left + r.width / 2, my = r.top + r.height / 2, max = r.width * .36;
    const dx = cx - mx, dy = cy - my, d = Math.hypot(dx, dy) || 1, k = Math.min(max, d) / d;
    const lx = dx * k, ly = dy * k;
    knob.style.transform = `translate(${lx}px, ${ly}px)`;
    GP.x = lx / max; GP.y = ly / max;
  };
  const endJoy = () => { tid = null; GP.x = 0; GP.y = 0; knob.style.transform = ''; };
  _on(base, 'touchstart', e => { e.preventDefault(); const t = e.changedTouches[0]; tid = t.identifier; moveJoy(t.clientX, t.clientY); }, { passive: false });
  _on(base, 'touchmove', e => { e.preventDefault(); for (const t of e.changedTouches) if (t.identifier === tid) moveJoy(t.clientX, t.clientY); }, { passive: false });
  _on(base, 'touchend', e => { for (const t of e.changedTouches) if (t.identifier === tid) endJoy(); });
  _on(base, 'touchcancel', endJoy);
  const tBtn = (id, down, up) => {
    const el = $(id); if (!el) return;
    _on(el, 'touchstart', e => { e.preventDefault(); e.stopPropagation(); down(); }, { passive: false });
    if (up) _on(el, 'touchend', e => { e.preventDefault(); up(); });
  };
  tBtn('tBtnAtk', () => {
    if (mode === 'play') { atkHeld = true; if (!doSwing()) atkBuf = .28; }
    else if (mode === 'lobby') { const d = trainDummy.position; if (Math.hypot(P.x - d.x, P.z - d.z) < 6) trainHit(); }
  }, () => { atkHeld = false; });
  tBtn('tBtnRoll', () => { if (!tryRoll() && (P.rollCd > 0 || P.roll > 0)) rollBuf = .2; });
  tBtn('tBtnSpec', () => useSpecial());
  tBtn('tBtnPot', () => usePotion());
  tBtn('tBtnUse', () => { if (mode === 'lobby') { const s = nearStation(); if (s) s.act(); } });
  tBtn('tBtnLock', () => { if (mode === 'play') cycleLock(); });
})();

// ================= التحكم =================
_on(window, 'keydown', e => {
  if (rebinding) { e.preventDefault(); if (e.code !== 'Escape') { S.set.keys[rebinding] = e.code; save(); } rebinding = null; buildKeyRows(); return; }
  keys[e.code] = true; if (e.code === 'Space' || e.code === 'Tab' || e.code.startsWith('Arrow')) e.preventDefault();
  const k = S.set.keys;
  if (e.code === 'KeyM') { toggleMute(); return; }
  if (mode === 'ui' && ui) {
    if (ui.name === 'cards') { const n = { Digit1: 0, Digit2: 1, Digit3: 2, Numpad1: 0, Numpad2: 1, Numpad3: 2 }[e.code]; if (n !== undefined) pickCard(n); return; }
    if (e.code === 'Escape' || (e.code === k.inv && ui.name === 'inv') || (e.code === 'KeyJ' && ui.name === 'quests')) closeUI(); return;
  }
  if (mode === 'play') {
    if (e.code === 'Escape') openPause();
    else if (e.code === 'Tab') { e.preventDefault(); cycleLock(); } else if (e.code === 'KeyH') { const el = $('ctrlHint'); if (+el.style.opacity > 0) { el.style.opacity = 0; hintT = 0; } else showHint(HINT(), 15); } else if (e.code === k.roll) { if (!tryRoll() && (P.rollCd > 0 || P.roll > 0)) rollBuf = .2; } else if (e.code === k.special) useSpecial(); else if (e.code === k.potion) usePotion(); else if (e.code === 'KeyT') useScroll(); else if (e.code === 'KeyF') useElixir();
    else if (e.code === k.inv) openUI('inv', { filter: 'all' });
    else if (e.code === 'KeyJ') openUI('quests');
  } else if (mode === 'lobby') {
    if (e.code === 'Escape') openPause();
    else if (e.code === k.roll) tryRoll(); else if (e.code === k.use) { const s = nearStation(); if (s) s.act(); } else if (e.code === k.inv) openUI('inv', { filter: 'all' });
    else if (e.code === 'KeyJ') openUI('quests');
  } else if (mode === 'paused' && e.code === 'Escape') {
    enterPlay();
  }
});
_on(window, 'keyup', e => { keys[e.code] = false; });
_on(window, 'blur', () => { for (const k in keys) keys[k] = false; atkHeld = false; });

let dragLook = false, dragBtn = -1, dragX = 0, dragY = 0, dragDist = 0, touchCamId = null, touchCamX = 0, touchCamY = 0;
let customDrag = false, customDragX = 0;
_on(renderer.domElement, 'mousedown', e => {
  initAudio();
  if (mode === 'custom') { customDrag = true; customDragX = e.clientX; return; }
  if (mode !== 'play' && mode !== 'lobby') return;
  dragLook = true; dragBtn = e.button; dragX = e.clientX; dragY = e.clientY; dragDist = 0;
  if (e.button === 0 && mode === 'play') { atkHeld = true; if (!doSwing()) atkBuf = .28; }
  else if (e.button === 0 && mode === 'lobby') {
    const d = trainDummy.position;
    if (Math.hypot(P.x - d.x, P.z - d.z) < 6) trainHit();
  }
  else if (e.button === 1 && mode === 'play') { e.preventDefault(); cycleLock(); }
  else if (e.button === 2 && mode === 'play') useSpecial();
});
_on(window, 'mouseup', e => {
  if (e.button === 0) atkHeld = false;
  dragLook = false; dragBtn = -1; customDrag = false;
});
_on(window, 'mousemove', e => {
  if (mode === 'custom' && customDrag && HERO) {
    HERO.root.rotation.y += (e.clientX - customDragX) * .012;
    customDragX = e.clientX;
    return;
  }
  if (mode !== 'play' && mode !== 'lobby') return;
  const s = S.set.sens * .0005, inv = setOpt('invY', 0) ? -1 : 1;
  if (locked) {
    camYaw -= e.movementX * s * (lockTgt ? .25 : 1);
    camPitch = clamp(camPitch + e.movementY * s * inv, -.05, 1.2);
  } else if (dragLook) {
    const dx = e.clientX - dragX, dy = e.clientY - dragY;
    dragX = e.clientX; dragY = e.clientY; dragDist += Math.hypot(dx, dy);
    if (dragDist > 4) {
      camYaw -= dx * s * 2.2 * (lockTgt ? .25 : 1);
      camPitch = clamp(camPitch + dy * s * 2.2 * inv, -.05, 1.2);
    }
  }
});
_on(renderer.domElement, 'touchstart', e => {
  initAudio();
  if (mode === 'custom') { customDrag = true; customDragX = e.touches[0].clientX; return; }
  if (mode !== 'play' && mode !== 'lobby') return;
  const t = e.changedTouches[0];
  touchCamId = t.identifier; touchCamX = t.clientX; touchCamY = t.clientY;
}, { passive: true });
_on(renderer.domElement, 'touchmove', e => {
  if (mode === 'custom' && customDrag && HERO) {
    HERO.root.rotation.y += (e.touches[0].clientX - customDragX) * .012;
    customDragX = e.touches[0].clientX; return;
  }
  for (const t of e.changedTouches) {
    if (t.identifier === touchCamId && (mode === 'play' || mode === 'lobby')) {
      const s = S.set.sens * .0012, inv = setOpt('invY', 0) ? -1 : 1;
      camYaw -= (t.clientX - touchCamX) * s * (lockTgt ? .25 : 1);
      camPitch = clamp(camPitch + (t.clientY - touchCamY) * s * inv, -.05, 1.2);
      touchCamX = t.clientX; touchCamY = t.clientY;
    }
  }
}, { passive: true });
_on(renderer.domElement, 'touchend', e => { for (const t of e.changedTouches) if (t.identifier === touchCamId) touchCamId = null; customDrag = false; });
_on(window, 'wheel', e => { if (mode === 'play' || mode === 'lobby') camDist = clamp(camDist + e.deltaY * .005, 5, 14); }, { passive: true });
_on(renderer.domElement, 'contextmenu', e => e.preventDefault());
const nearStation = () => { let b = null, bd = 1e9; for (const s of stations) { const d = Math.hypot(P.x - s.x, P.z - s.z); if (d < s.r && d < bd) { b = s; bd = d; } } return b; };

// ================= التحديث =================
// حركة اللاعب المشتركة (ردهة + دنجن)
function movePlayer(dt, inDungeon) {
  const k = S.set.keys;
  const ix = clamp((keys[k.right] ? 1 : 0) - (keys[k.left] ? 1 : 0) + GP.x, -1, 1), iz = clamp((keys[k.fwd] ? 1 : 0) - (keys[k.back] ? 1 : 0) - GP.y, -1, 1);
  const fx = -Math.sin(camYaw), fz = -Math.cos(camYaw), rx = Math.cos(camYaw), rz = -Math.sin(camYaw);
  let mx = fx * iz + rx * ix, mz = fz * iz + rz * ix; const len = Math.hypot(mx, mz); if (len > 0) { mx /= len; mz /= len; }
  const free = P.elixir > 0 || !inDungeon;
  let running = (!!keys[k.run] || GP.run) && len > 0 && (free || P.st > 4);
  if (running && !free) P.st -= 14 * dt;
  if (P.dash > 0) {
    P.dash -= dt; P.x += P.ddx * 34 * dt; P.z += P.ddz * 34 * dt; P.moving = 1; emit(P.x, 1, P.z, rand(-1, 1), rand(0, 1), rand(-1, 1), 0x6a4aff, .5, 0);
    for (const e of enemies.slice()) if (!P.dashHit.has(e) && Math.hypot(e.x - P.x, e.z - P.z) < e.r + 1.4) { P.dashHit.add(e); dealDamage(e, ST.dmg * 2.2, { kb: 12, stun: .5, big: true }); hitStop = Math.max(hitStop, .05); }
  } else if (P.roll > 0) { P.roll -= dt; P.x += P.rdx * 15 * dt; P.z += P.rdz * 15 * dt; P.moving = 1; P.vx = P.rdx * 6; P.vz = P.rdz * 6; emit(P.x, .25, P.z, rand(-1, 1), rand(.3, 1.2), rand(-1, 1), 0xbfb2ff, .5, 0); }
  else {
    const sp = ST.speed * (running ? 1.45 : 1) * (P.swingT > 0 ? .4 : 1) * (P.spin > 0 ? .55 : 1);
    const kk = 1 - Math.exp(-dt * (len > 0 ? 14 : 11));
    P.vx = lerp(P.vx, mx * sp, kk); P.vz = lerp(P.vz, mz * sp, kk); P.x += P.vx * dt; P.z += P.vz * dt; P.moving = len > 0 ? (running ? 1 : .8) : 0;
    if (P.swingT > 0) P.yaw = turn(P.yaw, camYaw + Math.PI, Math.min(1, dt * 20)); else if (len > 0 && P.spin <= 0) P.yaw = turn(P.yaw, Math.atan2(mx, mz), Math.min(1, dt * 14));
  }
  if (inDungeon) { if (running) P.stDelay = Math.max(P.stDelay, .4); }
  collideObs(P, .6);
  const rr = Math.hypot(P.x, P.z); if (rr > roomR - 1.5) { P.x *= (roomR - 1.5) / rr; P.z *= (roomR - 1.5) / rr; }
  HERO.root.position.set(P.x, 0, P.z); HERO.root.rotation.y = P.yaw;
  animHero(dt, gt, P.moving, running);
}
let last = 0, gt = 0, saveT = 0;
function updatePlay(dt) {
  recalc(); S.stats.time += dt; $('prompt').classList.add('hidden');
  P.atkCd -= dt; P.rollCd -= dt; P.inv -= dt; P.pdT -= dt; comboT -= dt; P.hitT -= dt; P.spCd -= dt; P.potCd -= dt; P.stDelay -= dt; if (P.hitT <= 0) P.hits = 0;
  if (P.scroll > 0) P.scroll -= dt; if (P.elixir > 0) { P.elixir -= dt; P.st = ST.maxSt; }
  P.hp = Math.min(P.maxHp, P.hp + ST.regen * P.maxHp * dt);
  if (P.stDelay <= 0) P.st = Math.min(ST.maxSt, P.st + 26 * dt);
  atkBuf -= dt; if (atkHeld || atkBuf > 0) { if (doSwing()) atkBuf = 0; }
  if (rollBuf > 0) { rollBuf -= dt; if (P.rollCd <= 0 && P.roll <= 0) { rollBuf = 0; tryRoll(); } }
  movePlayer(dt, true);
  if (P.swingT > 0) { P.swingT -= dt; if (P.cmb === 3 && P.swingT > P.swingDur - .16) { P.x += Math.sin(P.yaw) * 10 * dt; P.z += Math.cos(P.yaw) * 10 * dt; } if (!P.swingHit && P.swingT < P.swingDur * .65) { P.swingHit = true; applyHits(); } }
  if (P.spin > 0) { P.spin -= dt; P.spinTick -= dt; if (P.spinTick <= 0) { P.spinTick = .22; ringFx(P.x, P.z, 1, ST.reach + 1.3, wcol(), .25, .6); for (const e of enemies.slice()) if (Math.hypot(e.x - P.x, e.z - P.z) < ST.reach + 1.3 + e.r) dealDamage(e, ST.dmg * .9, { kb: 6, stun: .15 }); sfx.swing(); } }
  collideObs(P, .6);
  updateWorld(dt);
  updateHazards(dt, gt); updateRoom(dt);
  saveT += dt; if (saveT > 6) { saveT = 0; save(); }
}
function updateWorld(dt) {
  for (let i = enemies.length - 1; i >= 0; i--) if (enemies[i]) updateEnemy(enemies[i], dt);
  updateProjs(dt); updatePProjs(dt); updateSched(dt);
}
function updateLobbyMode(dt) {
  recalc(); P.atkCd -= dt; P.rollCd -= dt; P.inv -= dt; P.hp = P.maxHp; P.st = ST.maxSt;
  movePlayer(dt, false);
  updateSched(dt);
  const s = nearStation(), pr = $('prompt');
  if (s) { pr.classList.remove('hidden'); pr.textContent = '[' + keyName(S.set.keys.use) + '] ' + s.label; } else pr.classList.add('hidden');
}
let _hudT = 0; const _hudCache = {};
const _setTxt = (id, v) => { if (_hudCache[id] !== v) { _hudCache[id] = v; $(id).textContent = v; } };
const _setHtml = (id, v) => { if (_hudCache[id] !== v) { _hudCache[id] = v; $(id).innerHTML = v; } };
function updateHUD() {
  const _pl = mode === 'play' || mode === 'paused' || mode === 'ui' || mode === 'intro'; $('mmWrap').classList.toggle('hidden', !_pl); if (_pl) { drawMinimap(.07); updateQTrack(.5); }
  $('vig').style.opacity = (run && P.hp / P.maxHp < .35 && mode === 'play') ? (.5 + .5 * Math.sin(performance.now() / 160)) : 0;
  $('hpfill').style.width = clamp(P.hp / P.maxHp * 100, 0, 100) + '%';
  $('stfill').style.width = clamp(P.st / ST.maxSt * 100, 0, 100) + '%';
  const cb = $('combo'); if (P.hits > 1) { _setTxt('combo', '🔥 ' + P.hits + ' ضربة'); cb.style.opacity = 1; cb.style.transform = 'scale(' + (1 + Math.min(.5, P.hits * .02)) + ')'; } else cb.style.opacity = 0;
  const b = enemies.find(e => e.boss), bb = $('bossbar');
  if (b && mode !== 'intro') { bb.classList.remove('hidden'); _setTxt('bossname', b.name + (b.final ? '  •  المرحلة ' + b.phase + '/3' : '')); $('bossfill').style.width = clamp(b.hp / b.maxHp * 100, 0, 100) + '%'; } else bb.classList.add('hidden');
  const now = performance.now();
  if (now < _hudT) return;
  _hudT = now + 100;
  const D = run ? DUN[run.d] : null;
  _setTxt('lvlBadge', String(S.level));
  const need = xpNeed(S.level);
  $('xpfill').style.width = clamp(S.xp / need * 100, 0, 100) + '%';
  _setTxt('xptxt', 'خبرة ' + fmt(S.xp) + ' / ' + fmt(need));
  _setTxt('gold', fmt(S.gold));
  _setHtml('matrow', MATS.map(m => m.ic + ' ' + S.mats[m.k]).join(' &nbsp; '));
  if (run) {
    _setTxt('dname', D.icon + ' ' + D.name); $('dname').style.color = D.col;
    _setHtml('pips', Array.from({ length: 10 }, (_, i) => `<i class="${i + 1 < run.room || (i + 1 === run.room && run.state === 'clear') ? 'done' : i + 1 === run.room ? 'now' : ''}${i === 9 ? ' boss' : ''}"></i>`).join(''));
    _setTxt('rtype', 'غرفة ' + run.room + '/10 • ' + ROOM_NAME[run.rtype] + (run.rtype === 'gauntlet' ? ' • موجة ' + run.wave + '/3' : '') + (run.rtype === 'combat' || run.rtype === 'elite' ? ' • متبقي ' + (enemies.length + run.queue.length) : ''));
    _setHtml('buffs', run.cards.map(c => `<b title="${c.name}">${c.icon}</b>`).join('') + (P.scroll > 0 ? '<b>📜</b>' : '') + (P.elixir > 0 ? '<b>⚡</b>' : ''));
  }
  _setTxt('hptext', fmt(Math.max(0, Math.ceil(P.hp))) + ' / ' + fmt(P.maxHp));
  const w = ST.w, wb = $('weaponbox'), W = ST.W; if (w) {
    wb.style.borderColor = RAR[w.r].hex; wb.style.color = RAR[w.r].hex;
    _setHtml('weaponbox', `${W.icon} ${w.name}${w.lv ? ' +' + w.lv : ''} • ضرر ${fmt(ST.dmg)}<div class="sp">[${keyName(S.set.keys.special)}] ${W.sp.name} ${P.spCd > 0 ? Math.ceil(P.spCd) + 'ث' : '✅ جاهزة'}<div class="cdbar"><i style="width:${clamp(1 - P.spCd / W.sp.cd, 0, 1) * 100}%"></i></div></div><div class="sp"><button type="button" class="potbtn" data-pot="heal">🧪 ×${S.pot.heal} [R]</button>${S.pot.scroll ? `<button type="button" class="potbtn" data-pot="scroll">📜 ×${S.pot.scroll} [T]</button>` : ''}${S.pot.stam ? `<button type="button" class="potbtn" data-pot="stam">⚡ ×${S.pot.stam} [F]</button>` : ''}${S.pot.rev ? `<span class="potbtn">💫 ×${S.pot.rev}</span>` : ''}</div>`);
  }
  _setTxt('hint', run ? 'ضرب: كليك • كاميرا: اسحب الماوس أو الأسهم • تدحرج: Space • قدرة: Q • جرد: I • مهام: J' : 'تحرك نحو البوابات والحدّاد والتاجر واضغط E أو الزر • جرد: I • مهام: J');
}
let camEff = 10, camFov = 62;
function followCam(dt) {
  camT.x = lerp(camT.x, P.x, 1 - Math.exp(-dt * 12)); camT.z = lerp(camT.z, P.z, 1 - Math.exp(-dt * 12));
  const tx = camT.x, ty = 1.6, tz = camT.z, sh = shake > 0 ? shake : 0;
  let cd = camDist; const ux = Math.sin(camYaw) * Math.cos(camPitch), uz = Math.cos(camYaw) * Math.cos(camPitch);
  for (let k = 2; k <= 12; k++) { const tt = k / 12 * camDist; if (inObs(tx + ux * tt, tz + uz * tt, .7)) { cd = Math.max(2.2, tt - 1.2); break; } }
  while (cd > 2.5 && Math.hypot(tx + ux * cd, tz + uz * cd) > (lobby.visible ? 38 : 40)) cd -= .4;
  camEff = lerp(camEff, cd, cd < camEff ? 1 : Math.min(1, dt * 4));
  camera.position.set(tx + ux * camEff + rand(-sh, sh) * .3, Math.max(.85, ty + Math.sin(camPitch) * camEff + rand(-sh, sh) * .3), tz + uz * camEff);
  const fv = 62 + (P.dash > 0 ? 12 : P.roll > 0 ? 7 : (Math.hypot(P.vx, P.vz) > ST.speed * 1.2 ? 5 : 0)) + (hitStop > 0 ? -2 : 0); camFov = lerp(camFov, fv, Math.min(1, dt * 8)); if (Math.abs(camera.fov - camFov) > .05) { camera.fov = camFov; camera.updateProjectionMatrix(); }
  camera.lookAt(tx, ty, tz); shake = Math.max(0, shake - dt * 2);
}
function loop(ms) {
  if (!_mounted) return;
  if (_contextLost) { _rafId = requestAnimationFrame(loop); return; }
  const t = ms / 1000, dt = Math.min(.05, t - last || .016); last = t; gt = t;
  let gdt = dt; if (hitStop > 0) { hitStop -= dt; gdt = dt * .06; } else if (slowT > 0) gdt = dt * .35; if (slowT > 0) slowT -= dt;
  crystals.forEach(c => { if (c.visible) { c.rotation.y += dt * .6; c.position.y = c.userData.y0 + Math.sin(t + c.userData.p) * .8; } });
  flames.forEach((f, i) => { const s = 1 + Math.sin(t * 10 + i) * .12; f.scale.set(s, s * 1.05, s); });
  if (torchLights.length && !lobby.visible) torchLights.forEach((l, i) => { if (l.visible) l.intensity = 1.5 + Math.sin(t * 9 + i * 2) * .3; });
  if (curBiome >= 0 && curBiome !== 4 && Math.random() < .12) { const B = BIOMES[curBiome]; emit(P.x + rand(-22, 22), B.moteVy < 0 ? rand(9, 14) : rand(0, 3.5), P.z + rand(-22, 22), rand(-.4, .4), B.moteVy, rand(-.4, .4), B.mote, 2.5, 0); }
  if (lobby.visible) { updateLobbyAnim(dt, t); updateTown(dt, t); lobbyBatch(dt); }
  controlsTick(dt); lightBudget(dt); updateWorld2(dt, t);
  if (sun.castShadow) { sun.position.set(P.x + 25, 45, P.z + 15); sun.target.position.set(P.x, 0, P.z); }
  if (mode === 'play') {
    updatePlay(gdt); updateHUD(); followCam(dt);
  } else if (mode === 'lobby') {
    updateLobbyMode(gdt); updateHUD(); followCam(dt);
  } else if (mode === 'intro') {
    run.introT += dt; const e = run.boss; updateWorld(gdt); if (HERO) animHero(dt, t, 0, false);
    const k = run.introT / 4.4, a = e.face + Math.PI * .5 - k * 1.1, dist = lerp(20, 12 + e.r, easeOut(clamp(k * 1.3, 0, 1)));
    camera.position.set(e.x + Math.sin(a) * dist, 8 + e.r * .5 + k * 2, e.z + Math.cos(a) * dist); camera.lookAt(e.x, e.y + 2.6 + e.r * .3, e.z);
    if (run.introT >= 4.4) endIntro();
  } else if (mode === 'ui' || mode === 'paused' || mode === 'dead' || mode === 'trans') {
    if (HERO) animHero(dt, t, 0, false);
  } else if (HERO) {
    if (mode === 'custom' && !customDrag) HERO.root.rotation.y += dt * .45;
    animHero(dt, t, 0, false); P.swingT = 0; P.roll = 0;
    if (mode === 'custom') { camera.position.set(P.x, 1.85, P.z + 4.4); camera.lookAt(P.x + 1.3, 1.25, P.z); }
    else { camera.position.set(Math.sin(t * .1) * 31, 9 + Math.sin(t * .2), Math.cos(t * .1) * 31); camera.lookAt(0, 5, 0); }
  }
  updateParticles(dt); updateSprFx(dt); updateDying(dt); updateFx(dt); updateTimed(dt); updateFloatTexts(dt); updateEnemyBars(); updateLabels();
  renderer.render(scene, camera);
  _rafId = requestAnimationFrame(loop);
}

// ================= البداية =================
applyQuality(); applyVol(); applyBiome(4); lobby.visible = true; showRing(false); OBS = lobbyObs; setRoomR(33);
recalc(); P.hp = P.maxHp; P.st = ST.maxSt; P.x = 0; P.z = 12; P.yaw = Math.PI;
rebuildHero(); buildCustom(); loadSettingsUI(); refreshPortals(); updateTitleMeta();
showScreen('mainScreen');
if ($('loading')) $('loading').classList.add('hidden');
_rafId = requestAnimationFrame(loop);

  return () => {
    _mounted = false;
    if (_rafId) cancelAnimationFrame(_rafId);
    _intervals.forEach(clearInterval);
    _timeouts.forEach(clearTimeout);
    _listeners.forEach(([t, e, fn, opts]) => t.removeEventListener(e, fn, opts));
    _extraDom.forEach(el => { if (el.parentNode) el.parentNode.removeChild(el); });
    document.querySelectorAll('.confirm').forEach(el => el.remove());
    try { _shadowTex.dispose(); _shadowGeo.dispose(); _shadowMat.dispose(); } catch {}
    try { if (AC && AC.close) AC.close(); } catch {}
    try { if (renderer) { renderer.dispose(); if (renderer.domElement?.parentNode) renderer.domElement.parentNode.removeChild(renderer.domElement); } } catch {}
    try { document.exitPointerLock?.(); } catch {}
  };
}
