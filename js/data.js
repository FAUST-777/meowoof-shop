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
  ];
  G.DOG_COATS = [
    { b: '#e39a4f', p: '#fbefdc' }, { b: '#8a5a3a', p: '#d9b48a' }, { b: '#f4f1ea' }, { b: '#2f2f36', p: '#c8874a' },
    { b: '#e8c07a', p: '#f8e6c0' }, { b: '#f4f1ea', sp: '#2f2f36' }, { b: '#b5b9c0', p: '#f0f0f0' },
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
      stats, trait, wage, fatigue: 0, bt: G.makeBattle(Math.random, o.lvl || 1),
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

  // 屬性與相剋：骨 → 物理 → 療癒 → 影子 → 聲波 → 骨（箭頭＝剋制，傷害 ×1.5；被剋 ×0.7）
  G.ELEMENTS = {
    bone: { name: '骨系', color: '#f4efe0', beats: 'phys', why: '硬骨頭擋得住肉搏' },
    phys: { name: '物理系', color: '#ff5a4f', beats: 'heal', why: '直接打斷治療' },
    heal: { name: '療癒系', color: '#4fd07a', beats: 'shadow', why: '溫暖驅散黑暗' },
    shadow: { name: '影子系', color: '#a070ff', beats: 'sonic', why: '影子吞掉聲音' },
    sonic: { name: '聲波系', color: '#ffd34d', beats: 'bone', why: '音波震碎骨頭' },
  };
  G.EL_ORDER = ['bone', 'phys', 'heal', 'shadow', 'sonic'];
  G.EL_ADV = 1.5; G.EL_DIS = 0.7;
  G.EL_BASE = {
    bone: { hp: 120, atk: 16, def: 14 }, phys: { hp: 130, atk: 20, def: 8 }, heal: { hp: 105, atk: 16, def: 9 },
    shadow: { hp: 90, atk: 24, def: 6 }, sonic: { hp: 95, atk: 18, def: 8 },
  };
  // area：single 前排一格／back 後排一格／row 前排整排（橫排）／col 一整條直排／all 全體／heal1 治療一隻／healAll 治療全體
  G.SKILLS = {
    crush: { name: '骨頭重擊', area: 'single', pow: 1.4, desc: '打最前排一格' },
    domino: { name: '骨牌連擊', area: 'row', pow: 0.8, desc: '打最前排整排（橫排）' },
    pounce: { name: '飛撲', area: 'single', pow: 1.5, desc: '打最前排一格' },
    sweep: { name: '甩尾橫掃', area: 'row', pow: 0.85, desc: '打最前排整排（橫排）' },
    ambush: { name: '影襲', area: 'back', pow: 1.35, desc: '繞到最後排打一格' },
    pierce: { name: '暗影貫穿', area: 'col', pow: 0.9, desc: '打一整條直排' },
    lick: { name: '舔舔治療', area: 'heal1', pow: 1.6, desc: '治療血最少的隊友（沒人受傷就輕拍一格）' },
    purr: { name: '呼嚕光環', area: 'healAll', pow: 0.6, desc: '治療全體隊友（沒人受傷就輕拍一格）' },
    howl: { name: '震天吼', area: 'all', pow: 0.55, desc: '打敵方全體' },
    echo: { name: '回音穿透', area: 'col', pow: 0.85, desc: '打一整條直排' },
  };
  G.EL_SKILLS = { bone: ['crush', 'domino'], phys: ['pounce', 'sweep'], heal: ['lick', 'purr'], shadow: ['ambush', 'pierce'], sonic: ['howl', 'echo'] };
  G.AREA_NAME = { single: '單格', back: '後排單格', row: '橫排', col: '直排', all: '全體', heal1: '治療單體', healAll: '治療全體' };

  // 陣型：cells = [排, 路]，排 0＝前排、2＝後排；路 0~2＝左到右
  G.FORMATIONS = {
    arrow: { name: '鋒矢陣', cells: [[0, 1], [1, 0], [1, 2], [2, 0], [2, 2]], desc: '全隊攻擊 +15%' },
    square: { name: '方圓陣', cells: [[0, 0], [0, 2], [1, 1], [2, 0], [2, 2]], desc: '全隊防禦 +30%' },
    cross: { name: '十字陣', cells: [[0, 1], [1, 0], [1, 1], [1, 2], [2, 1]], desc: '全隊 HP +15%' },
    wall: { name: '鐵壁陣', cells: [[0, 0], [0, 1], [0, 2], [2, 0], [2, 2]], desc: '前排受到傷害 -25%' },
    crescent: { name: '偃月陣', cells: [[1, 0], [1, 2], [2, 0], [2, 1], [2, 2]], desc: '後排攻擊、治療 +25%' },
  };
  G.ROW_NAME = ['前排', '中排', '後排']; G.LANE_NAME = ['左', '中', '右'];
  G.LV_MUL = lvl => 1 + 0.12 * (lvl - 1);
  G.expNeed = lvl => 60 + lvl * 40;
  G.MAX_LV = 30;

  G.makeBattle = function (rand, lvl) {
    rand = rand || Math.random;
    const el = G.EL_ORDER[Math.floor(rand() * 5)], b = G.EL_BASE[el];
    const v = () => 0.85 + rand() * 0.3;
    return { el, skill: G.EL_SKILLS[el][Math.floor(rand() * 2)], hp: Math.round(b.hp * v()), atk: Math.round(b.atk * v()), def: Math.round(b.def * v()), lvl: lvl || 1, exp: 0 };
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
