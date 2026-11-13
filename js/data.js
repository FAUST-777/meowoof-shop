// 喵汪星人吸貓擼狗店 — 數值與資料表（平衡都調這裡）
window.G = window.G || {};
(function () {
  const G = window.G;

  // ---- 小工具 ----
  const rnd = (a, b) => a + Math.random() * (b - a);
  const ri = (a, b) => Math.floor(rnd(a, b + 1));
  const pick = a => a[Math.floor(Math.random() * a.length)];
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  G.util = { rnd, ri, pick, clamp };

  // 簡單事件
  const handlers = {};
  G.on = (ev, fn) => (handlers[ev] = handlers[ev] || []).push(fn);
  G.emit = (ev, ...a) => (handlers[ev] || []).forEach(fn => fn(...a));

  // ---- 場地 ----
  G.COLS = 11;           // 店內網格寬
  G.ROWS = 9;            // 店內網格高
  G.DOOR = { x: 5, y: 8 }; // 門口那格（不能放家具）
  G.DAY_LEN = 90;        // 一天幾秒（1 倍速）
  G.START_MONEY = 600;
  G.MAX_STAFF = 12;
  G.MAX_CUSTS = 18;
  G.REROLL_COST = 30;
  G.BASE_PRICE = 25;     // 一組客人基本消費
  G.PATIENCE = 45;       // 客人耐心（秒）
  G.TIRED = 100;         // 疲勞到這裡就要去休息
  G.RESTED = 15;         // 休息到這裡回去上班

  // ---- 陣營 ----
  G.FACTIONS = {
    meow: {
      name: '喵星聯邦', icon: '🐱', species: ['cat'],
      desc: '只聘貓星人。貓咪摸摸力 +15%。愛貓的客人比較多。',
      prefs: { cat: 0.55, dog: 0.1, any: 0.35 },
    },
    woof: {
      name: '汪星帝國', icon: '🐶', species: ['dog'],
      desc: '只聘狗星人。結帳速度 +15%、疲勞累積 -10%。愛狗的客人比較多。',
      prefs: { cat: 0.1, dog: 0.55, any: 0.35 },
    },
    mix: {
      name: '毛球同盟', icon: '🐾', species: ['cat', 'dog'],
      desc: '貓狗都能聘。客人耐心 +20%，但貓跳台和狗狗睡墊都要準備。',
      prefs: { cat: 0.35, dog: 0.35, any: 0.3 },
    },
  };

  // ---- 家具 ----
  // kind: station 摸摸台 / counter 櫃檯 / chair 等待椅 / rest 休息 / decor 裝飾
  G.FURN = {
    station: { name: '吸貓擼狗台', cost: 120, kind: 'station', desc: '服務的貓狗坐上去，客人站旁邊摸摸' },
    counter: { name: '結帳櫃檯', cost: 150, kind: 'counter', desc: '結帳的貓狗坐上去收錢，客人在旁邊排隊' },
    chair: { name: '等待椅', cost: 30, kind: 'chair', desc: '客人沒台子時坐著等，耐心掉一半' },
    bowl: { name: '飼料碗', cost: 40, kind: 'rest', species: ['cat', 'dog'], act: 'eat', rate: 10, desc: '貓狗都能吃，休息第一站' },
    tower: { name: '貓跳台', cost: 90, kind: 'rest', species: ['cat'], act: 'play', rate: 14, desc: '貓咪玩耍、睡覺恢復疲勞' },
    dogbed: { name: '狗狗睡墊', cost: 80, kind: 'rest', species: ['dog'], act: 'sleep', rate: 14, desc: '狗狗玩耍、睡覺恢復疲勞' },
    plant: { name: '盆栽', cost: 25, kind: 'decor', desc: '旁邊一圈等待中的客人耐心掉慢 25%' },
  };
  G.BUILD_ORDER = ['station', 'counter', 'chair', 'bowl', 'tower', 'dogbed', 'plant'];
  G.FLOOR_REST = 3; // 沒休息家具時趴地上的恢復速度

  // 開店預設擺設 [type, x, y]
  const base = [['station', 2, 3], ['station', 5, 3], ['counter', 8, 6], ['chair', 1, 7], ['chair', 2, 7], ['bowl', 9, 1], ['plant', 0, 0]];
  G.START_LAYOUT = {
    meow: base.concat([['tower', 8, 1]]),
    woof: base.concat([['dogbed', 8, 1]]),
    mix: base.concat([['tower', 8, 1], ['dogbed', 10, 1]]),
  };
  // 開店員工 [species, role]
  G.START_STAFF = {
    meow: [['cat', 'service'], ['cat', 'service'], ['cat', 'cashier']],
    woof: [['dog', 'service'], ['dog', 'service'], ['dog', 'cashier']],
    mix: [['cat', 'service'], ['dog', 'service'], [null, 'cashier']],
  };

  // ---- 能力 ----
  G.STATS = [
    { id: 'pet', name: '摸摸力', desc: '客人滿意度漲多快' },
    { id: 'cash', name: '結帳', desc: '收銀速度' },
    { id: 'stam', name: '體力', desc: '疲勞累積多慢' },
    { id: 'rec', name: '恢復', desc: '休息恢復多快' },
  ];
  G.TRAITS = {
    fastpet: { name: '快速給摸', desc: '摸摸速度 +25%' },
    healing: { name: '療癒系', desc: '客人滿意 +10%（收入、評價）' },
    cashier: { name: '收銀達人', desc: '結帳速度 +20%' },
    iron: { name: '鐵打的', desc: '疲勞累積 -20%' },
    sleepy: { name: '秒睡', desc: '休息恢復 +30%' },
    swift: { name: '飛毛腿', desc: '走路速度 +40%' },
    charm: { name: '萬人迷', desc: '摸完小費 +20%' },
    lazy: { name: '懶骨頭', desc: '疲勞累積 +25%，但薪水 -30%' },
  };

  G.CAT_NAMES = ['咪咪', '小橘', '麻糬', '布丁', '奶茶', '黑糖', '胖虎', '雪球', '芝麻', '可可', '湯圓', '喵吉拉', '阿肥', '豆花', '米香', '星星'];
  G.DOG_NAMES = ['旺財', '柴柴', '阿福', '小黑', '毛毛', '皮蛋', '饅頭', '球球', '來福', '拉拉', '花生', '肉圓', '大白', '貝果', '寶弟', '月餅'];
  // b 主色、p 肚子/口鼻、p2 頭上花斑、sp 斑點
  G.CAT_COATS = [
    { b: '#f0a050', p: '#f9dcb0' }, { b: '#f4f1ea', p: '#ffffff', p2: '#f0a050' }, { b: '#34343c' },
    { b: '#9aa3ad', p: '#e4e7ea' }, { b: '#f3dfb8' }, { b: '#2f2f36', p: '#f4f1ea' }, { b: '#c7a27c', p: '#efe2cf', p2: '#5b4636' },
    { b: '#f4f1ea', cid: 'white', pat: 'solid', st: 'persian' }, { b: '#f3dfb8', cid: 'cream', pat: 'solid', st: 'siamese' },
  ];
  G.DOG_COATS = [
    { b: '#e39a4f', p: '#fbefdc' }, { b: '#8a5a3a', p: '#d9b48a' }, { b: '#f4f1ea' }, { b: '#2f2f36', p: '#c8874a' },
    { b: '#e8c07a', p: '#f8e6c0' }, { b: '#f4f1ea', sp: '#2f2f36' }, { b: '#b5b9c0', p: '#f0f0f0' },
    { b: '#e39a4f', cid: 'tan', pat: 'solid', st: 'shiba' }, { b: '#34343c', cid: 'black', pat: 'solid', st: 'collie' }, { b: '#9aa3ad', cid: 'gray', pat: 'solid', st: 'husky' },
  ];

  G.makePet = function (species, o = {}) {
    const lo = o.lo || 1, hi = o.hi || 5;
    const stats = { pet: ri(lo, hi), cash: ri(lo, hi), stam: ri(lo, hi), rec: ri(lo, hi) };
    const trait = Math.random() < (o.traitChance == null ? 0.65 : o.traitChance) ? pick(Object.keys(G.TRAITS)) : null;
    const sum = stats.pet + stats.cash + stats.stam + stats.rec;
    let wage = 10 + sum * 3 + (trait && trait !== 'lazy' ? 8 : 0);
    if (trait === 'lazy') wage = Math.round(wage * 0.7);
    return {
      name: pick(species === 'cat' ? G.CAT_NAMES : G.DOG_NAMES),
      species, coat: pick(species === 'cat' ? G.CAT_COATS : G.DOG_COATS),
      stats, trait, wage, fatigue: 0, bt: G.makeBattle(Math.random, o.lvl || 1, species),
      role: o.role || (stats.cash > stats.pet ? 'cashier' : 'service'),
    };
  };
  G.hireCost = p => p.wage * 3;

  // ---- 客人外觀 ----
  const SKINS = ['#f6d7b8', '#eec39a', '#d9a47a', '#b97d55', '#8d5a3b'];
  const HAIRS = ['#2b2222', '#4a3022', '#7a4a2a', '#c58b4a', '#e8c66a', '#9a9aa8', '#d4587a', '#4a5fc1'];
  const SHIRTS = ['#e85d75', '#5aa9e6', '#7bc96f', '#f4a259', '#9b7ede', '#3ec1b8', '#f2c94c', '#ef7f4c', '#6c8ebf'];
  G.makeCustLook = () => ({ skin: pick(SKINS), hair: pick(HAIRS), shirt: pick(SHIRTS), long: Math.random() < 0.45 });
})();

// ================= 戰鬥（收購對手店家）=================
(function () {
  const G = window.G;

  // 可重現的亂數（對手隊伍每次都一樣）
  G.rng = function (seed) {
    let a = seed >>> 0;
    return function () { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  };
  G.hashStr = s => { let h = 2166136261; for (const ch of s) h = Math.imul(h ^ ch.charCodeAt(0), 16777619); return h >>> 0; };

  // ---- 第 5 輪：屬性不再相剋，改成「狀態 × 組合技」----
  // 每隻貓狗一個屬性、一個技能（屬性 + 種族決定）。療癒系＝輔助、肉肚系＝防禦、影子系＝打後排，其餘打面前最近的。
  G.ELEMENTS = {
    bone: { name: '骨系', color: '#f4efe0', role: '攻擊・破甲' },
    voice: { name: '叫聲系', color: '#ffd34d', role: '範圍・驚嚇' },
    heal: { name: '療癒系', color: '#4fd07a', role: '輔助・治療' },
    claw: { name: '爪系', color: '#ff5a4f', role: '攻擊・流血' },
    fang: { name: '牙系', color: '#ff9f43', role: '攻擊・撕裂' },
    shadow: { name: '影子系', color: '#a070ff', role: '打後排・標記' },
    belly: { name: '肉肚系', color: '#ffb3c7', role: '防禦・護盾' },
    roll: { name: '翻滾系', color: '#5ab8ff', role: '衝撞・暈眩' },
  };
  G.EL_ORDER = ['bone', 'voice', 'heal', 'claw', 'fang', 'shadow', 'belly', 'roll'];
  G.EL_BASE = {
    bone: { hp: 120, atk: 17, def: 13 }, voice: { hp: 100, atk: 16, def: 9 }, heal: { hp: 105, atk: 15, def: 9 },
    claw: { hp: 105, atk: 19, def: 8 }, fang: { hp: 110, atk: 21, def: 8 }, shadow: { hp: 88, atk: 23, def: 6 },
    belly: { hp: 150, atk: 12, def: 16 }, roll: { hp: 115, atk: 18, def: 11 },
  };
  // 技能 id＝屬性_種族。area：
  //   front 面前最近一隻／row 面前那一橫排（前後兩格）／frontCol 敵方整個前列／back 後列一隻／backCol 敵方整個後列／all 全體
  //   heal1 治療血最少／healAll 治療全體／guardSelf 自己護盾＋嘲諷／guardAlly 給血最少的隊友護盾
  // st：命中後附加的狀態；chance：附加機率（沒寫＝必定）；hits：連擊次數
  G.SKILLS = {
    bone_cat: { name: '骨頭敲敲', area: 'front', pow: 1.3, st: 'broken', desc: '打面前最近的，附加破甲' },
    bone_dog: { name: '啃骨猛擊', area: 'front', pow: 1.5, st: 'broken', desc: '打面前最近的，附加破甲' },
    voice_cat: { name: '喵嗚尖叫', area: 'all', pow: 0.45, st: 'fear', desc: '打敵方全體，附加驚嚇' },
    voice_dog: { name: '汪汪咆哮', area: 'frontCol', pow: 0.65, st: 'fear', desc: '打敵方整個前列，附加驚嚇' },
    heal_cat: { name: '呼嚕治癒', area: 'heal1', pow: 1.8, desc: '治療血最少的隊友，並解除流血' },
    heal_dog: { name: '舔舔光環', area: 'healAll', pow: 0.7, desc: '治療全體隊友' },
    claw_cat: { name: '貓爪連抓', area: 'front', pow: 0.7, hits: 2, st: 'bleed', desc: '對面前最近的抓 2 下，附加流血' },
    claw_dog: { name: '刨地爪擊', area: 'row', pow: 0.85, st: 'bleed', desc: '打面前那一橫排（前後兩格），附加流血' },
    fang_cat: { name: '尖牙咬', area: 'front', pow: 1.5, desc: '打面前最近的；咬流血目標傷害 ×2' },
    fang_dog: { name: '狂犬撕咬', area: 'front', pow: 1.7, desc: '打面前最近的；咬流血目標傷害 ×2' },
    shadow_cat: { name: '影襲', area: 'back', pow: 1.3, st: 'mark', desc: '繞到後列打一隻，附加標記' },
    shadow_dog: { name: '暗影潛伏', area: 'backCol', pow: 0.75, st: 'mark', desc: '打敵方整個後列，附加標記' },
    belly_cat: { name: '軟肚肚', area: 'guardSelf', pow: 0.35, desc: '自己得到護盾（最大 HP 35%）並嘲諷 2 回合' },
    belly_dog: { name: '肉墊守護', area: 'guardAlly', pow: 0.3, desc: '給血最少的隊友護盾（自己最大 HP 30%）' },
    roll_cat: { name: '毛球翻滾', area: 'front', pow: 1.2, st: 'stun', chance: 0.4, desc: '打面前最近的，40% 暈眩' },
    roll_dog: { name: '翻肚衝撞', area: 'row', pow: 0.9, st: 'stun', chance: 0.25, desc: '打面前那一橫排，25% 暈眩' },
  };
  G.AREA_NAME = { front: '面前單體', row: '橫排', frontCol: '敵方前列', back: '後列單體', backCol: '敵方後列', all: '全體', heal1: '治療單體', healAll: '治療全體', guardSelf: '自身護盾', guardAlly: '隊友護盾' };
  // 狀態（t＝持續幾次自己的行動）
  G.STATUS = {
    bleed: { name: '流血', color: '#ff4d4d', t: 3, desc: '每次行動前損失 HP' },
    broken: { name: '破甲', color: '#f4efe0', t: 2, desc: '防禦減半' },
    fear: { name: '驚嚇', color: '#ffd34d', t: 2, desc: '攻擊 -30%' },
    stun: { name: '暈眩', color: '#5ab8ff', t: 1, desc: '下次行動跳過' },
    mark: { name: '標記', color: '#a070ff', t: 3, desc: '下一次受到的傷害 +40%' },
    shield: { name: '護盾', color: '#ffb3c7', desc: '先扣護盾；被打時反彈 25%' },
    taunt: { name: '嘲諷', color: '#ff9f43', t: 2, desc: '敵人的單體攻擊都打牠' },
  };
  G.BLEED_RATE = 0.35;
  G.NINE = { hp: 0.75, def: 1.5 };   // 九命：HP 低於 75% 時防禦 ×1.5（第 8 輪改）   // 流血每次＝施加者攻擊 × 0.35
  // 組合技：攻方屬性 × 目標狀態
  G.COMBOS = [
    { el: 'fang', st: 'bleed', mul: 2, name: '撕裂', desc: '牙系打流血中的目標，傷害 ×2' },
    { el: 'roll', st: 'broken', mul: 1.8, name: '輾壓', desc: '翻滾系打破甲的目標，傷害 ×1.8' },
    { el: 'bone', st: 'stun', mul: 1.8, name: '敲頭', desc: '骨系打暈眩的目標，傷害 ×1.8' },
    { el: 'shadow', st: 'fear', mul: 2, name: '恐懼吞噬', desc: '影子系打驚嚇中的目標，傷害 ×2' },
    { el: 'claw', st: 'mark', mul: 1, name: '影爪', desc: '爪系打被標記的目標，流血加倍' },
    { el: 'voice', st: 'mark', mul: 1, name: '震懾', desc: '叫聲系打被標記的目標，直接暈眩' },
  ];
  // 種族天賦（每隻隨機一種）
  G.TALENTS = {
    nine: { sp: 'cat', name: '九命', desc: 'HP 75% 以下時，防禦 +50%' },
    agile: { sp: 'cat', name: '輕巧', desc: '15% 閃避攻擊' },
    hunter: { sp: 'cat', name: '獵手', desc: '打 HP 低於一半的目標，傷害 +35%' },
    loyal: { sp: 'dog', name: '忠犬', desc: '每有一隻隊友倒下，攻擊 +20%' },
    pack: { sp: 'dog', name: '群狗', desc: '每有一隻其他狗隊友，攻擊 +8%' },
    tough: { sp: 'dog', name: '皮厚', desc: '受到傷害 -15%' },
  };
  G.SP_TALENTS = { cat: ['nine', 'agile', 'hunter'], dog: ['loyal', 'pack', 'tough'] };
  // 戰場：每邊 2 列 × 3 排＝6 格，最多上場 5 隻。格子編號 cell＝列×3＋排（列 0＝前列靠近敵人、排 0＝上）
  G.TEAM_MAX = 5;
  G.COL_NAME = ['前列', '後列']; G.ROW_NAME = ['上', '中', '下'];
  G.LV_MUL = lvl => 1 + 0.12 * (lvl - 1);
  G.expNeed = lvl => 60 + lvl * 40;
  G.MAX_LV = 30;

  G.makeBattle = function (rand, lvl, species) {
    rand = rand || Math.random; species = species === 'dog' ? 'dog' : 'cat';
    const el = G.EL_ORDER[Math.floor(rand() * G.EL_ORDER.length)], b = G.EL_BASE[el];
    const v = () => 0.85 + rand() * 0.3, tl = G.SP_TALENTS[species];
    return { el, skill: el + '_' + species, talent: tl[Math.floor(rand() * tl.length)], hp: Math.round(b.hp * v()), atk: Math.round(b.atk * v()), def: Math.round(b.def * v()), lvl: lvl || 1, exp: 0 };
  };

  // ---- 台灣地圖（經緯度，畫面上用程式畫）----
  G.TAIWAN = [[121.54, 25.30], [121.75, 25.15], [122.0, 25.01], [121.85, 24.85], [121.83, 24.6], [121.87, 24.45], [121.65, 24.15], [121.62, 23.98],
    [121.52, 23.55], [121.4, 23.1], [121.15, 22.75], [120.9, 22.35], [120.85, 21.9], [120.72, 21.93], [120.58, 22.37], [120.45, 22.47], [120.27, 22.62],
    [120.1, 23.0], [120.08, 23.2], [120.15, 23.38], [120.2, 23.7], [120.4, 24.05], [120.5, 24.25], [120.7, 24.55], [120.9, 24.82], [121.05, 25.05], [121.4, 25.18]];
  G.PENGHU = [[119.52, 23.68], [119.66, 23.66], [119.7, 23.55], [119.6, 23.5], [119.5, 23.55]];
  G.HOME = { city: '台北', name: '本店', lon: 121.56, lat: 25.04 };
  // 對手店家：lvl＝戰鬥員等級、cash＝存款（打到 0 就收購）
  G.RIVALS = [
    { id: 'kl', city: '基隆', name: '基隆港喵喵屋', lon: 121.74, lat: 25.13, lab: 'r', fac: 'meow', lvl: 1, cash: 300 },
    { id: 'ts', city: '淡水', name: '淡水夕陽汪', lon: 121.42, lat: 25.2, lab: 'l', fac: 'woof', lvl: 1, cash: 400 },
    { id: 'ty', city: '桃園', name: '桃園毛孩所', lon: 121.22, lat: 24.95, lab: 'l', fac: 'mix', lvl: 2, cash: 500 },
    { id: 'il', city: '宜蘭', name: '三星蔥貓舍', lon: 121.75, lat: 24.75, fac: 'meow', lvl: 2, cash: 600 },
    { id: 'hc', city: '新竹', name: '風城柴柴館', lon: 120.97, lat: 24.8, fac: 'woof', lvl: 3, cash: 800 },
    { id: 'ml', city: '苗栗', name: '山城貓亭', lon: 120.82, lat: 24.56, fac: 'meow', lvl: 3, cash: 900 },
    { id: 'tc', city: '台中', name: '台中黑狗會', lon: 120.68, lat: 24.15, fac: 'woof', lvl: 4, cash: 1200 },
    { id: 'lk', city: '鹿港', name: '鹿港喵廟口', lon: 120.43, lat: 24.06, fac: 'meow', lvl: 4, cash: 1300 },
    { id: 'nt', city: '日月潭', name: '日月潭毛球屋', lon: 120.91, lat: 23.86, fac: 'mix', lvl: 5, cash: 1500 },
    { id: 'yl', city: '雲林', name: '雲林土狗莊', lon: 120.43, lat: 23.71, fac: 'woof', lvl: 5, cash: 1600 },
    { id: 'hl', city: '花蓮', name: '太魯閣汪汪谷', lon: 121.6, lat: 23.98, fac: 'woof', lvl: 6, cash: 1900 },
    { id: 'cy', city: '嘉義', name: '阿里山雲貓', lon: 120.45, lat: 23.48, fac: 'meow', lvl: 6, cash: 2000 },
    { id: 'tn', city: '台南', name: '府城老貓舖', lon: 120.21, lat: 22.99, fac: 'meow', lvl: 7, cash: 2400 },
    { id: 'tt', city: '台東', name: '台東衝浪狗', lon: 121.14, lat: 22.76, fac: 'mix', lvl: 8, cash: 2800 },
    { id: 'ks', city: '高雄', name: '港都鬥犬場', lon: 120.3, lat: 22.63, fac: 'woof', lvl: 8, cash: 3000 },
    { id: 'kt', city: '墾丁', name: '墾丁度假喵', lon: 120.8, lat: 21.97, fac: 'meow', lvl: 9, cash: 3500 },
    { id: 'ph', city: '澎湖', name: '澎湖海貓大王', lon: 119.58, lat: 23.57, fac: 'mix', lvl: 10, cash: 5000 },
  ];
  G.stake = r => Math.max(50, Math.round(r.cash * 0.25));      // 每場賭注：贏了從對方存款拿，輸了付給對方
  G.branchIncome = r => Math.round(r.cash * 0.06);             // 收購後每天分店收入
})();

// ================= 第 6 輪：行銷投放、貓狗改造（付費）=================
(function () {
  const G = window.G;

  // ---- 廣告 ----
  // days：投放天數（買下當天算第 1 天，同一檔再買＝延長）
  // traffic 來客 / spend 客單 / patience 耐心：都是加成比例，不同廣告可疊加
  // rep：買下時評價一次加減；rival：每天打烊扣對手存款比例（all＝全部未收購對手、one＝指定一家）
  // risk：買下時被抓包機率（扣 riskRep 評價）
  G.ADS = {
    seo: { name: 'SEO 廣告', cost: 180, days: 3, traffic: 0.2, desc: '搜尋「台北 吸貓」排第一，穩穩帶客。' },
    geo: { name: 'GEO 廣告', cost: 320, days: 3, traffic: 0.25, patience: 0.15, desc: '讓 AI 助理推薦你的店，客人慕名而來、比較有耐心。' },
    net: { name: '聯播網廣告', cost: 280, days: 2, traffic: 0.35, rival: 'all', rivalPct: 0.02, desc: '橫幅廣告洗遍全網，順便搶走對手一點生意。' },
    ott: { name: 'OTT 廣告', cost: 600, days: 3, traffic: 0.45, spend: 0.1, rep: 0.2, rival: 'all', rivalPct: 0.03, desc: '串流平台片頭廣告，品牌感大增，客人更捨得花。' },
    jensen: { name: '黃仁燻代言廣告', cost: 1500, days: 4, traffic: 0.8, spend: 0.25, rep: 0.4, rival: 'all', rivalPct: 0.05, desc: '穿皮衣的大老闆抱著貓說「The more you pet, the more you save」，全台瘋搶。' },
    troll: { name: '網軍', cost: 450, days: 3, traffic: 0.1, rival: 'one', rivalPct: 0.12, risk: 0.2, riskRep: 0.5, desc: '指定一家對手狂刷負評，對方存款每天大失血；20% 機率被抓包，評價 -0.5。' },
  };
  G.AD_ORDER = ['seo', 'geo', 'net', 'ott', 'jensen', 'troll'];
  // 第 8 輪：投放天數可選，價格依天數等比（cost／days＝每天單價）
  G.AD_DAYS = [3, 5, 10];
  G.adPrice = (id, d) => Math.round(G.ADS[id].cost / G.ADS[id].days * d);
  G.AD_ICON = { seo: 'chart', geo: 'star', net: 'flag', ott: 'shop', jensen: 'coin', troll: 'anger' };

  // ---- 改造價格（數值都在這）----
  G.MOD = {
    rename: 50,                                  // 改名
    look: 80,                                    // 外觀（樣式＋顏色＋花紋，一次付）
    talent: lvl => 150 + lvl * 20,               // 換天賦
    element: lvl => 250 + lvl * 30,              // 換屬性（技能跟著換）
    train: n => 80 + n * 60,                     // 第 n+1 次訓練同一項
    TRAIN_MAX: 10,                               // 每項最多訓練幾次
    TRAIN_GAIN: { hp: 10, atk: 2, def: 2 },      // 每次訓練加多少（不吃等級加成）
    NAME_MAX: 8,
  };
  G.TRAIN_NAME = { hp: 'HP', atk: '攻擊', def: '防禦' };

  // ---- 外觀選項 ----
  G.PET_STYLES = {
    // 第 8 輪：品種（cid＝選品種時預設的毛色，花紋由品種本身畫）
    cat: [{ id: 'std', name: '尖耳' }, { id: 'fold', name: '折耳' }, { id: 'fluffy', name: '長毛' },
      { id: 'persian', name: '波斯貓', cid: 'white', breed: true }, { id: 'siamese', name: '暹羅貓', cid: 'cream', breed: true }],
    dog: [{ id: 'flop', name: '垂耳' }, { id: 'prick', name: '立耳' }, { id: 'curl', name: '捲尾' },
      { id: 'shiba', name: '柴犬', cid: 'tan', breed: true }, { id: 'collie', name: '邊境牧羊', cid: 'black', breed: true }, { id: 'husky', name: '哈士奇', cid: 'gray', breed: true }],
  };
  G.COAT_COLORS = [
    { id: 'orange', name: '橘', b: '#f0a050' }, { id: 'white', name: '白', b: '#f4f1ea' }, { id: 'black', name: '黑', b: '#34343c' },
    { id: 'gray', name: '灰', b: '#9aa3ad' }, { id: 'cream', name: '奶油', b: '#f3dfb8' }, { id: 'brown', name: '咖啡', b: '#8a5a3a' },
    { id: 'gold', name: '金', b: '#e8c07a' }, { id: 'tan', name: '柴色', b: '#e39a4f' },
    { id: 'pink', name: '星雲粉', b: '#f39ac0' }, { id: 'blue', name: '宇宙藍', b: '#7fa8e8' }, { id: 'mint', name: '外星綠', b: '#8fd8b0' },
  ];
  G.PATTERNS = [
    { id: 'solid', name: '純色' }, { id: 'belly', name: '白肚' }, { id: 'cap', name: '頭斑' },
    { id: 'spots', name: '斑點' }, { id: 'tabby', name: '虎斑' }, { id: 'calico', name: '三花' },
  ];
  const lum = hex => { const n = parseInt(hex.slice(1), 16); return (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255; };
  const darker = (hex, a) => { const n = parseInt(hex.slice(1), 16); const f = v => Math.round(v * (1 - a)).toString(16).padStart(2, '0'); return '#' + f(n >> 16) + f((n >> 8) & 255) + f(n & 255); };
  // 依選項組出 coat（draw.js 認得的欄位：b 主色、p 肚子、p2 頭斑、sp 斑點、tb 虎斑條紋、st 樣式）
  G.makeCoat = function (species, sel) {
    const col = G.COAT_COLORS.find(c => c.id === sel.cid) || G.COAT_COLORS[0];
    const b = col.b, light = lum(b) > 0.75, accent = light ? '#3a3236' : '#f6f1e8';
    const co = { b, cid: col.id, pat: sel.pat || 'solid', st: sel.st || G.PET_STYLES[species][0].id };
    if (co.pat === 'belly') co.p = light ? '#e8d6b8' : '#fbf6ee';
    if (co.pat === 'cap') co.p2 = accent;
    if (co.pat === 'spots') co.sp = accent;
    if (co.pat === 'tabby') co.tb = darker(b, 0.5);
    if (co.pat === 'calico') { co.p = '#fbf6ee'; co.p2 = col.id === 'orange' ? '#34343c' : '#f0a050'; co.sp = '#34343c'; }
    return co;
  };
  // 舊 coat 推回選項（給改造畫面預選）
  G.coatSel = function (species, co) {
    const exact = G.COAT_COLORS.find(c => c.id === co.cid) || G.COAT_COLORS.find(c => c.b === co.b);
    const pat = co.pat || (co.tb ? 'tabby' : co.sp && co.p2 ? 'calico' : co.sp ? 'spots' : co.p2 ? 'cap' : co.p ? 'belly' : 'solid');
    return { cid: exact ? exact.id : G.COAT_COLORS[0].id, pat, st: co.st || G.PET_STYLES[species][0].id };
  };
})();
