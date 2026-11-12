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
      stats, trait, wage, fatigue: 0,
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
