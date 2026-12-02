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
  // 第 23 輪：新店試營運（只開新遊戲；舊存檔不受影響）
  // 階段 1：只有店況／建造，客人一次兩組、鏡頭跟著客人；賺到 earn → 階段 2：建造亮紅點；點過建造 → 階段 3：開放員工／招募；招募一次 → 全部開放
  G.TUT = { batch: 2, gap: 2.5, rest: 1.5, earn: 150, zoom: 1.9, zoomM: 1.45 };   // zoomM：手機鏡頭（畫面本來就比較大）
  G.MAX_STAFF = 16;      // 第 13 輪：12 → 16
  G.MAX_CUSTS = 18;
  G.REROLL_COST = 30;
  G.FREE_ROLL_MAX = 7;   // 第 9 輪：每天打烊送 1 次免費換一批，最多存 7 次
  G.OWNER_MAX = 8;
  G.shopTitle = S => (S && S.owner ? `${S.owner} 的吸貓擼狗店` : '喵汪星人吸貓擼狗店');
  G.DONATE_URL = 'https://www.paypal.com/paypalme/doge9687';
  G.OTHER_GAMES = '<div class="ogames"><div class="oglabel">🎮 作者其他遊戲</div><div class="oglist"><a class="oglink" href="https://meowoof-knights.vercel.app" target="_blank" rel="noopener noreferrer">🛡️ 貓狗裝盔甲</a><a class="oglink" href="https://star-freight-game.vercel.app" target="_blank" rel="noopener noreferrer">🚀 星際貨運</a><a class="oglink" href="https://maldives-before-i-die.vercel.app" target="_blank" rel="noopener noreferrer">🏝️ 死前去一趟馬爾地夫</a><a class="oglink" href="https://zombie-king.vercel.app" target="_blank" rel="noopener noreferrer">🧟 殭屍之王</a><a class="oglink" href="https://sky-rift-idle.vercel.app" target="_blank" rel="noopener noreferrer">☁️ 天空裂洞物語</a><a class="oglink" href="https://floating-kingdom.vercel.app" target="_blank" rel="noopener noreferrer">🚢 浮空國度</a></div></div>';   // 作者其他遊戲（設定＋點店名的斗內視窗）   // 斗內連結（清空＝隱藏斗內區，上架商店版用）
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
  // 第 17 輪：家具風格（功能一樣、樣子不同、比較貴）
  G.FURN_STYLES = {
    nordic: { name: '灰黑北歐簡約', short: '北歐', mult: 1.8, desc: '灰黑配淺木，乾淨俐落' },
    steam: { name: '蒸氣龐克', short: '蒸氣', mult: 2.2, desc: '黃銅、齒輪、鉚釘和深色木頭' },
    tech: { name: '未來科技', short: '科技', mult: 2.6, desc: '亮白外殼配青色霓虹光條' },
    royal: { name: '歐洲古典華麗', short: '古典', mult: 3, desc: '紅絲絨、金邊、雕花腳' },
  };
  G.FURN_STYLE_ORDER = ['nordic', 'steam', 'tech', 'royal'];
  G.furnCost = (type, st) => Math.round(G.FURN[type].cost * (st && G.FURN_STYLES[st] ? G.FURN_STYLES[st].mult : 1));
  // 第 17 輪：店面裝潢（建構模式中可以改；第 19 輪起每次換收一點錢）
  const PAL = (...a) => a.map(([id, name, c, cap]) => ({ id, name, c, cap }));
  G.DECO = {
    floorMat: { name: '地板材質', list: PAL(['tile', '方格磁磚'], ['wood', '木地板'], ['marble', '大理石'], ['carpet', '地毯'], ['metal', '金屬板']) },
    floorCol: { name: '地板顏色', list: PAL(['cream', '奶油', '#f1e2c8'], ['white', '白', '#f2f0ea'], ['gray', '灰', '#a9a9b2'], ['black', '黑', '#44444c'], ['wood', '原木', '#c89a64'],
      ['walnut', '胡桃', '#7a5236'], ['pink', '粉', '#f3c4d4'], ['blue', '藍', '#a9c8ea'], ['green', '綠', '#b5dcb0'], ['purple', '紫', '#c9b6ec'], ['red', '酒紅', '#9b3040']) },
    wallMat: { name: '牆壁材質', list: PAL(['paint', '油漆'], ['brick', '磚牆'], ['wood', '木板'], ['stone', '石牆'], ['metal', '金屬板']) },
    wallCol: { name: '牆壁顏色', list: PAL(['lilac', '淡紫', '#efe6ff', '#9c8ad6'], ['white', '白', '#f6f4ef', '#b8b4ac'], ['cream', '奶油', '#f5e6c8', '#c9a46a'], ['pink', '粉', '#fadbe4', '#d98aa4'],
      ['mint', '薄荷', '#d6f2e4', '#6fb894'], ['sky', '天藍', '#d7e8fa', '#6f98c8'], ['gray', '灰', '#b9bac0', '#6c6d75'], ['dark', '炭黑', '#4a4a52', '#2a2a30'],
      ['brick', '磚紅', '#c8664a', '#7d3424'], ['navy', '深藍', '#2f3f6e', '#1b2444'], ['green', '墨綠', '#3f6b52', '#24402f']) },
    wallPat: { name: '牆壁圖案', list: PAL(['rainbow', '彩虹條'], ['none', '素面'], ['stripe', '直條紋'], ['dots', '圓點'], ['diamond', '菱格'], ['stars', '星星']) },
    win: { name: '窗框樣式', list: PAL(['cross', '白框十字'], ['grid', '格子窗'], ['arch', '拱形窗'], ['round', '圓舷窗'], ['wide', '黑框全景']) },
    hallMat: { name: '走廊材質', list: PAL(['tile', '石磚'], ['wood', '木棧道'], ['carpet', '地毯'], ['metal', '金屬網格'], ['cobble', '鵝卵石']) },
    hallCol: { name: '走廊顏色', list: PAL(['lilac', '灰紫', '#b9b4c9'], ['gray', '灰', '#a4a6ac'], ['sand', '沙色', '#d8c8a4'], ['wood', '原木', '#b98a58'], ['red', '紅', '#b8404c'],
      ['dark', '炭黑', '#4c4c54'], ['blue', '藍', '#7d9cc8'], ['green', '綠', '#86b47c']) },
    railCol: { name: '柵欄金屬', list: PAL(['lilac', '淡紫', '#d9cdf5'], ['silver', '銀', '#c8ccd4'], ['gold', '金', '#e3c15a'], ['copper', '銅', '#c07a45'], ['black', '黑', '#3a3a40'], ['white', '白', '#f4f4f4'], ['cyan', '霓虹青', '#3ef0ff']) },
    glassCol: { name: '玻璃顏色', list: PAL(['ice', '冰藍', '#bee6ff'], ['clear', '透明', '#f2f6fa'], ['tea', '茶色', '#c9a26a'], ['green', '綠', '#9fe0b8'], ['pink', '粉', '#ffb8d4'], ['purple', '紫', '#c8a8ff'], ['smoke', '煙灰', '#7c7f8a']) },
  };
  // 第 19 輪：改裝潢要收一點錢；第 20 輪再降價：顏色 $1、圖案／窗框 $3、材質 $5、恢復預設 $5
  ['floorMat', 'wallMat', 'hallMat'].forEach(k => { G.DECO[k].cost = 5; });
  ['wallPat', 'win'].forEach(k => { G.DECO[k].cost = 3; });
  ['floorCol', 'wallCol', 'hallCol', 'railCol', 'glassCol'].forEach(k => { G.DECO[k].cost = 1; });
  G.DECO_RESET = 5;
  G.DECO_ORDER = [['地板', ['floorMat', 'floorCol']], ['牆壁', ['wallMat', 'wallCol', 'wallPat']], ['窗戶', ['win']], ['走廊', ['hallMat', 'hallCol']], ['玻璃柵欄', ['railCol', 'glassCol']]];
  G.DECO_DEF = { floorMat: 'tile', floorCol: 'cream', wallMat: 'paint', wallCol: 'lilac', wallPat: 'rainbow', win: 'cross', hallMat: 'tile', hallCol: 'lilac', railCol: 'lilac', glassCol: 'ice' };
  G.deco = (S, k) => { const L = G.DECO[k].list; return L.find(o => o.id === (S.deco && S.deco[k])) || L.find(o => o.id === G.DECO_DEF[k]); };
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
    { b: '#f4f1ea', vn: '#f0a050', cid: 'orange', pat: 'mous' },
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
  G.hireCost = p => (p.free ? 0 : p.wage * 3);   // 第 28 輪：神秘模式員工招募費 0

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
    heal: { name: '療癒系', color: '#4fd07a', role: '輔助・治療' },
    claw: { name: '爪系', color: '#ff5a4f', role: '攻擊・流血' },
    fang: { name: '牙系', color: '#ff9f43', role: '攻擊・撕裂' },
    shadow: { name: '影子系', color: '#a070ff', role: '打後排・標記' },
    belly: { name: '肉肚系', color: '#ffb3c7', role: '防禦・護盾' },
    roll: { name: '翻滾系', color: '#5ab8ff', role: '衝撞・擊暈' },
  };
  G.EL_ORDER = ['bone', 'heal', 'claw', 'fang', 'shadow', 'belly', 'roll'];   // 第 13 輪：拿掉叫聲系
  G.EL_BASE = {
    bone: { hp: 125, atk: 19, def: 13 }, heal: { hp: 105, atk: 15, def: 9 },
    claw: { hp: 108, atk: 20, def: 8 }, fang: { hp: 112, atk: 23, def: 8 }, shadow: { hp: 90, atk: 24, def: 6 },
    belly: { hp: 130, atk: 12, def: 15 }, roll: { hp: 115, atk: 18, def: 11 },
  };
  // 技能 id＝屬性_種族。area：
  //   front 面前最近一隻／row 面前那一橫排（前後兩格）／frontCol 敵方整個前列／back 後列一隻／backCol 敵方整個後列／all 全體
  //   heal1 治療血最少／healAll 治療全體／guardSelf 自己護盾＋嘲諷／guardAlly 給血最少的隊友護盾
  // st：命中後附加的狀態；chance：附加機率（沒寫＝必定）；hits：連擊次數
  G.SKILLS = {
    bone_cat: { name: '骨頭敲敲', area: 'front', pow: 1.65, st: 'broken', desc: '打面前最近的，附加破甲' },
    bone_dog: { name: '啃骨猛擊', area: 'front', pow: 1.7, st: 'broken', desc: '打面前最近的，附加破甲' },
    heal_cat: { name: '呼嚕治癒', area: 'heal1', pow: 1.8, desc: '治療血最少的隊友，並解除流血' },
    heal_dog: { name: '舔舔光環', area: 'healAll', pow: 0.7, desc: '治療全體隊友' },
    claw_cat: { name: '貓爪連抓', area: 'front', pow: 0.75, hits: 2, st: 'bleed', desc: '對面前最近的抓 2 下，附加流血' },
    claw_dog: { name: '刨地爪擊', area: 'row', pow: 0.85, st: 'bleed', desc: '打面前那一橫排（前後兩格），附加流血' },
    fang_cat: { name: '尖牙咬', area: 'front', pow: 1.7, desc: '打面前最近的；咬流血目標傷害 ×2' },
    fang_dog: { name: '狂犬撕咬', area: 'front', pow: 1.7, desc: '打面前最近的；咬流血目標傷害 ×2' },
    shadow_cat: { name: '影襲', area: 'back', pow: 1.45, st: 'mark', desc: '繞到後列打一隻，附加標記' },
    shadow_dog: { name: '暗影潛伏', area: 'backCol', pow: 0.75, st: 'mark', desc: '打敵方整個後列，附加標記' },
    belly_cat: { name: '軟肚肚', area: 'guardSelf', pow: 0.35, desc: '自己得到護盾（最大 HP 35%）並嘲諷 2 回合' },
    belly_dog: { name: '肉墊守護', area: 'guardAlly', pow: 0.18, desc: '給血最少的隊友護盾（自己最大 HP 18%）' },
    // 第 13 輪：翻滾貓狗都能穩定擊暈（貓單體機率高、狗打整排機率低一點）
    roll_cat: { name: '毛球翻滾', area: 'front', pow: 1.2, st: 'stun', chance: 0.6, desc: '打面前最近的，60% 擊暈' },
    roll_dog: { name: '翻肚衝撞', area: 'row', pow: 0.85, st: 'stun', chance: 0.3, desc: '打面前那一橫排，30% 擊暈' },
  };
  G.AREA_NAME = { front: '面前單體', row: '橫排', frontCol: '敵方前列', back: '後列單體', backCol: '敵方後列', all: '全體', heal1: '治療單體', healAll: '治療全體', guardSelf: '自身護盾', guardAlly: '隊友護盾' };
  // 狀態（t＝持續幾次自己的行動）
  G.STATUS = {
    bleed: { name: '流血', color: '#ff4d4d', t: 3, desc: '每次行動前損失 HP' },
    broken: { name: '破甲', color: '#f4efe0', t: 2, desc: '防禦減半' },
    stun: { name: '暈眩', color: '#5ab8ff', t: 1, desc: '下次行動跳過' },
    shave: { name: '剃骨', color: '#d8c7a0', t: 2, desc: '攻擊 -30%（骨系敲暈眩目標造成）' },
    mark: { name: '標記', color: '#a070ff', t: 3, desc: '下一次受到的傷害 +40%' },
    shield: { name: '護盾', color: '#ffb3c7', desc: '先扣護盾；被打時反彈 25%' },
    decay: { name: '衰老', color: '#9a8c6a', t: 5, desc: '傷害 -20%、受到傷害 +15%（地牢靈氣卡）' },
    taunt: { name: '嘲諷', color: '#ff9f43', t: 2, desc: '敵人的單體攻擊都打牠' },
  };
  G.BLEED_RATE = 0.35;   // 流血每次＝施加者攻擊 × 0.35
  G.SHAVE = 0.7;         // 剃骨：攻擊 ×0.7
  // 組合技：攻方屬性 × 目標狀態
  G.COMBOS = [
    { el: 'fang', st: 'bleed', mul: 2, name: '撕裂', desc: '牙系打流血中的目標，傷害 ×2' },
    { el: 'roll', st: 'broken', mul: 1.8, name: '輾壓', desc: '翻滾系打破甲的目標，傷害 ×1.8' },
    { el: 'bone', st: 'stun', mul: 1.6, name: '剃骨', desc: '骨系打暈眩的目標，傷害 ×1.6，並附加剃骨（攻擊 -30%）' },
    { el: 'shadow', st: 'shave', mul: 1.8, name: '趁虛而入', desc: '影子系打剃骨中的目標，傷害 ×1.8' },
    { el: 'claw', st: 'mark', mul: 1, name: '影爪', desc: '爪系打被標記的目標，流血加倍' },
  ];
  // 種族天賦（每隻隨機一種）
  G.TALENTS = {
    // 第 13 輪改版
    nine: { sp: 'cat', name: '九命', desc: '受到傷害 -15%' },
    agile: { sp: 'cat', name: '輕巧', desc: '15% 閃避攻擊' },
    hunter: { sp: 'cat', name: '獵手', desc: '打 HP 低於一半的目標，傷害 +35%' },
    loyal: { sp: 'dog', name: '忠犬', desc: '攻擊 +15%' },
    pack: { sp: 'dog', name: '群狗', desc: '打 HP 高於一半的目標，傷害 +30%' },
    tough: { sp: 'dog', name: '皮厚', desc: '受到傷害 -15%' },
  };
  G.SP_TALENTS = { cat: ['nine', 'agile', 'hunter'], dog: ['loyal', 'pack', 'tough'] };
  // 第 14 輪：改變種族時天賦換成對應的（減傷↔減傷、打殘血↔打滿血、閃避↔加攻）
  G.TALENT_SWAP = { nine: 'tough', tough: 'nine', hunter: 'pack', pack: 'hunter', agile: 'loyal', loyal: 'agile' };
  // 第 8 輪：貓狗改造畫面的「組合建議」（els＝建議的 5 隻屬性）
  G.TEAM_TIPS = [
    { name: '流血撕裂隊', els: ['claw', 'fang', 'fang', 'belly', 'heal'], how: '爪系放「前列上」最先出手上流血，牙系接著咬 → 撕裂 ×2。肉肚系擋前排，療癒系躲後列補血。' },
    { name: '擊暈剃骨隊', els: ['roll', 'roll', 'bone', 'belly', 'heal'], how: '翻滾系排前面順位先撞暈 → 骨系敲暈眩目標「剃骨」×1.6，對方攻擊 -30%；骨系的破甲又讓翻滾下一輪「輾壓」×1.8，兩招互相觸發。' },
    { name: '剃骨收割隊', els: ['roll', 'bone', 'shadow', 'shadow', 'heal'], how: '翻滾擊暈 → 骨系剃骨 → 影子系打剃骨目標「趁虛而入」×1.8。狗的翻肚衝撞打整排，連後列也能暈，影子更好接。' },
    { name: '影爪標記隊', els: ['shadow', 'claw', 'fang', 'belly', 'heal'], how: '影子系標記 → 爪系打被標記的目標流血加倍（影爪）→ 牙系撕裂收尾。對手後列有人時，狗的刨地爪擊（打整排）更好接。' },
  ];
  G.TEAM_HINTS = [
    '出手順序：前列上→中→下，再後列上→中→下。負責上狀態的（翻滾、爪、影子標記）放前面順位，收割的（骨、牙、影子）放後面。',
    '肉肚系貓的「軟肚肚」會嘲諷，敵方單體攻擊都打牠，放前列最划算；狗的「肉墊守護」幫血最少的隊友上盾。',
    '影子系無視前排，專打敵方後列的療癒和輸出；療癒、影子自己也放後列比較安全。',
    '天賦：九命貓、皮厚狗受傷 -15%，適合放前列；獵手貓專收殘血、群狗專打血多的，兩種搭在一起前後期都有加成；忠犬攻擊 +15% 最穩。',
  ];
  // 第 13 輪拿掉的舊屬性：舊存檔換屬性時照比例換算基礎能力
  G.LEGACY_EL_BASE = { voice: { hp: 100, atk: 16, def: 9 } };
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

  // ---- 第 8 輪：世界地圖（經緯度，畫面上用程式畫；輪廓是大略手描）----
  G.WORLD = {
    land: [
      // 北美
      [[-168, 66], [-162, 70], [-140, 70], [-125, 72], [-95, 72], [-82, 68], [-80, 63], [-90, 58], [-82, 52], [-78, 55], [-77, 60], [-70, 60], [-64, 59], [-60, 55], [-56, 52], [-60, 47], [-66, 45], [-70, 42], [-74, 40.5], [-76, 37], [-76, 35], [-81, 31], [-80, 26], [-81, 25], [-83, 29], [-90, 30], [-97, 28], [-97, 22], [-92, 19], [-87, 21], [-88, 16], [-83, 10], [-79, 9], [-77, 8], [-80, 7], [-86, 12], [-92, 15], [-105, 20], [-110, 24], [-115, 30], [-118, 34], [-124, 40], [-124, 48], [-130, 55], [-140, 60], [-152, 60], [-165, 62]],
      // 南美
      [[-77, 8], [-72, 12], [-63, 10], [-55, 6], [-50, 1], [-44, -2], [-35, -5], [-35, -9], [-39, -15], [-41, -22], [-48, -26], [-53, -33], [-58, -38], [-62, -39], [-65, -45], [-68, -50], [-70, -55], [-74, -50], [-74, -42], [-71, -30], [-70, -18], [-76, -14], [-80, -6], [-80, -1], [-78, 3]],
      // 格陵蘭、冰島、英國、愛爾蘭、古巴
      [[-55, 60], [-43, 60], [-35, 66], [-22, 70], [-18, 77], [-30, 83], [-60, 82], [-70, 78], [-58, 75], [-53, 68]],
      [[-24, 65.5], [-22, 66.4], [-16, 66.5], [-13.5, 65], [-18, 63.4], [-22.5, 63.8]],
      [[-5.7, 50], [1.4, 51.2], [1.7, 52.7], [0, 53.5], [-1.6, 55.6], [-2, 57.7], [-4, 58.6], [-5, 58.6], [-6.2, 57], [-5, 55], [-3, 54.7], [-3, 53.4], [-4.5, 52.8], [-5, 51.7], [-3, 51.4]],
      [[-10, 51.6], [-6, 52.2], [-6, 54], [-7.5, 55.3], [-10, 54.2]],
      [[-85, 21.9], [-80, 23.2], [-74.1, 20.2], [-77.7, 19.9], [-81, 21.6]],
      // 歐亞大陸（地中海、黑海、裡海、波羅的海另外挖掉）
      [[-9, 37], [-9, 43], [-2, 43.5], [-1, 46], [-4.5, 48], [2, 51], [5, 53], [8, 54], [8, 57], [10.5, 57.7], [12, 56], [11, 59], [5, 59], [5, 62], [11, 64], [15, 68], [20, 70], [28, 71], [40, 67], [44, 68], [60, 69], [70, 73], [80, 73], [100, 77], [115, 74], [130, 71], [140, 72], [160, 70], [175, 68], [180, 66], [180, 62], [163, 60], [156, 57], [162, 55], [156, 51], [142, 53], [141, 47], [135, 43], [130, 42], [129, 38], [129.5, 35.5], [127.5, 34.8], [126, 35], [126.5, 37.7], [124, 40], [121.5, 39], [118, 39], [122, 37], [119.5, 35], [121.5, 32], [122, 30], [120, 26], [117, 23.5], [113.5, 22.2], [110, 21], [109, 19], [106, 20.5], [106.5, 17], [109, 12], [107, 10.5], [104.5, 8.7], [103, 11], [101, 12.7], [100, 13.5], [99.2, 10.5], [100.3, 7], [101.3, 6.8], [103.4, 4.5], [104.2, 1.5], [103.5, 1.3], [101.3, 2.8], [100.3, 5.5], [98.3, 8.5], [98.5, 10], [97.7, 16], [94.3, 16], [94, 19], [92, 21], [90, 22], [88, 21.5], [86.5, 20], [85, 19.5], [82, 16.5], [80.2, 13], [80, 10], [77.5, 8], [76.5, 9.5], [74, 15], [72.7, 21], [69, 22.5], [67, 24.8], [61.5, 25.2], [57, 25.7], [56.3, 27], [52, 27.5], [50, 30], [48, 30], [48.5, 28], [51, 24.5], [56, 26], [56.4, 24.5], [59.8, 22.5], [57, 18.8], [52, 16], [45, 13], [43.3, 12.8], [42.5, 16], [39, 21], [35, 28], [34.3, 28], [32.6, 30], [34.5, 31.5], [36, 36.5], [26, 36], [15, 36.5], [-5.6, 36]],
      // 非洲、馬達加斯加
      [[-17, 21], [-13, 27.5], [-10, 30], [-9.5, 33], [-6, 35.8], [-2, 35.1], [3, 36.8], [10, 37.3], [11, 33], [20, 30.5], [25, 31.6], [32, 31.2], [32.5, 30], [33.5, 28], [35.5, 24], [37.5, 18], [39, 15.5], [43.3, 12.5], [45, 10.5], [51.2, 11.8], [51, 10], [48, 5], [42, -1], [40, -4], [39.5, -7], [40.5, -10.5], [40.5, -15], [35, -20], [35.5, -24], [32.6, -26], [32.4, -29], [28, -33], [22, -34.5], [18.4, -34.2], [17.8, -31], [15, -27], [14.5, -22.5], [11.8, -17], [13.5, -12], [13, -8], [12, -5], [9, -1], [9.8, 3], [8.5, 4.5], [6, 4.3], [3, 6.3], [-2, 4.8], [-7.5, 4.4], [-12, 7.5], [-15, 11], [-17, 14.5], [-16.5, 19]],
      [[44, -25], [47, -25], [50.5, -15.5], [49.5, -12], [47, -14], [44, -17]],
      // 斯里蘭卡、海南、日本、菲律賓、東南亞群島、紐澳
      [[79.8, 9.8], [81.9, 7.5], [81, 6], [80, 6.5]],
      [[108.6, 19.2], [110.5, 20.1], [111, 19.6], [109.5, 18.2]],
      [[130, 31], [131.5, 31.5], [132, 33.8], [135, 33.5], [137, 34.6], [139.8, 35], [140.8, 36], [141, 38.3], [142, 39.6], [141.4, 41.4], [140, 40.5], [139.8, 39], [138.5, 37.5], [136.8, 37.2], [136, 35.6], [133, 35.5], [131, 34.3], [129.7, 33.3]],
      [[140, 41.5], [141, 41.8], [143.3, 42], [145.5, 43.3], [144, 44.2], [141.8, 45.4], [141.3, 43.2]],
      [[120, 18.5], [122.3, 18.5], [122, 16], [121.6, 14], [124, 13], [124, 12.4], [122, 13.6], [120.6, 13.8], [120, 16]],
      [[122, 7], [124, 8.5], [126.5, 9], [126.2, 6.3], [125, 5.6], [124, 7]],
      [[123, 11], [125, 11.5], [125, 10], [123.5, 9.5]],
      [[109, 1.5], [111, 2.8], [113, 3.2], [115.5, 5], [117, 7], [119, 5], [118, 1], [117.5, -1], [116, -4], [110.5, -3], [109.6, -0.5]],
      [[95.3, 5.6], [97.5, 5.2], [100.4, 2.2], [104, -1], [106, -3.5], [106, -5.9], [104.5, -5.9], [101, -2.5], [98, 1.7]],
      [[105.2, -6.8], [106.5, -6], [110, -6.9], [114.5, -7.7], [114.4, -8.7], [110, -8.2], [106.5, -7.5]],
      [[119, -5.5], [120.5, -5.5], [121, -2.5], [123, -1], [125, 1.4], [124, 0.5], [121, 0.8], [119.8, 0], [119, -3]],
      [[131, -1], [134, -0.8], [138, -1.5], [141, -2.6], [145, -4], [147.5, -6], [150, -10.5], [146, -8.5], [143, -9], [141, -9.1], [138, -8.3], [137.7, -5], [133, -4], [132, -2.5]],
      [[114, -22], [114, -26], [115, -34], [118, -35], [123.5, -34], [129, -31.6], [131, -31.5], [135.5, -34.8], [138, -35], [137.5, -33], [140, -38], [144, -38.3], [146.5, -39], [150, -37.5], [151.2, -33.9], [153.5, -28], [153, -25], [150.5, -22.5], [146, -19], [145.3, -15], [143.5, -14], [142.5, -10.8], [141.5, -13], [141.5, -17], [139.5, -17.4], [136.5, -15.5], [137, -12.2], [133, -11.5], [130.5, -12.3], [129.5, -15], [126, -14], [122.2, -17], [121, -19.5], [117, -20.6]],
      [[144.6, -40.7], [148.3, -40.9], [148, -43.2], [146, -43.6], [145, -42]],
      [[172.6, -34.4], [174.5, -36], [175.9, -37.5], [178.5, -37.7], [177, -39.3], [175, -41.5], [174.6, -39.5], [173.8, -39.2]],
      [[172.7, -40.5], [174.3, -41.5], [173, -43.5], [171, -44.5], [169, -46.6], [166.5, -46], [168.3, -44], [171.5, -41.8]],
      // 夏威夷（第 13 輪）
      [[-158.4, 21.7], [-157.5, 21.8], [-156, 20.9], [-154.8, 19.6], [-155.6, 18.9], [-156.1, 19.8], [-157.8, 21.1]],
    ],
    // 第 16 輪：南極大陸（冰原，另外畫；之後要放關卡）
    ice: [
      [[-180, -78], [-160, -78.5], [-150, -77], [-140, -75], [-120, -74], [-100, -73], [-85, -72.5], [-75, -71], [-68, -67], [-63, -64], [-57, -63],
        [-58, -65], [-61, -68], [-62, -72], [-58, -75], [-48, -78], [-35, -78], [-25, -75], [-15, -72], [0, -70], [20, -69.5], [40, -69], [55, -67],
        [68, -68], [72, -70], [78, -69], [90, -66.5], [110, -66], [130, -66.5], [145, -67], [160, -70], [168, -72], [166, -77], [180, -78], [180, -90], [-180, -90]],
    ],
    // 內海（畫完陸地再挖回海的顏色）
    sea: [
      [[-5.5, 35.9], [-2, 35.1], [3, 36.8], [10, 37.3], [11, 35.5], [10, 33.8], [11.5, 33], [15, 32.2], [19, 30.3], [20, 32], [23, 32.7], [25, 31.6], [29, 30.9], [32, 31.2], [34.5, 31.6], [35.9, 34.6], [36, 36.6], [32, 36.2], [29, 36.6], [27.3, 37.5], [26.3, 39.5], [24, 40.8], [23, 39.5], [22.6, 36.4], [21.2, 37], [21.1, 38.5], [19.5, 40.2], [19.4, 41.8], [16, 43.5], [13.6, 45.7], [12.3, 45.2], [12.4, 44], [14, 42.5], [16.1, 41.4], [18.5, 40.2], [17, 39.1], [16.5, 38.4], [15.6, 38], [15.6, 40], [14, 40.8], [12, 41.8], [10.5, 42.9], [10, 44], [8.5, 44.4], [7.5, 43.8], [5, 43.3], [3.2, 43.1], [3.2, 41.9], [0.9, 41], [0, 39.5], [-0.5, 38.3], [-2.1, 36.7], [-4.5, 36.7]],
      [[28, 41.2], [28, 44], [30, 46], [33, 46], [36, 45.3], [39, 47], [38, 45], [41.5, 41.6], [36, 41.5], [32, 41.8]],
      [[47, 45.5], [50, 46.8], [53, 46], [51, 44], [53, 41.5], [53.5, 38], [51, 36.8], [49, 37.5], [49.5, 40.5], [47.5, 42]],
      [[10.5, 54.5], [14, 54], [19, 54.5], [21, 57], [24, 57], [23.5, 59.5], [30, 60], [25, 60.5], [21.5, 61], [21.5, 63], [25, 65], [22, 65.8], [18, 62.5], [17, 61], [19, 59.8], [16.5, 57], [14, 55.5], [12.5, 56]],
    ],
  };
  // 台灣（世界地圖上很小，但要看得到本店）
  G.TAIWAN = [[121.54, 25.30], [121.9, 25.0], [121.6, 24.0], [121.4, 23.1], [120.85, 21.9], [120.27, 22.62], [120.1, 23.0], [120.2, 23.7], [120.7, 24.55], [121.05, 25.05]];
  G.HOME = { city: '台北', name: '本店', lon: 121.56, lat: 25.04 };
  // 對手店家：lvl＝戰鬥員等級、cash＝存款（打到 0 就收購）
  // id 沿用第 4 輪的台灣店家（kl＝第 1 家…ph＝最後一家），舊存檔的收購進度依難度順序直接對應到世界城市
  G.RIVALS = [
    { id: 'kl', city: '那霸', name: '琉球海風喵屋', lon: 127.68, lat: 26.21, lab: 'r', fac: 'meow', lvl: 1, cash: 180 },
    { id: 'ts', city: '香港', name: '維港汪汪茶餐廳', lon: 114.17, lat: 22.32, lab: 'l', fac: 'woof', lvl: 1, cash: 240 },
    { id: 'ty', city: '馬尼拉', name: '馬尼拉毛孩咖啡', lon: 120.98, lat: 14.6, lab: 'r', fac: 'mix', lvl: 2, cash: 300 },
    { id: 'il', city: '上海', name: '外灘貓舍', lon: 121.47, lat: 31.23, lab: 'l', fac: 'meow', lvl: 2, cash: 360 },
    { id: 'hc', city: '首爾', name: '首爾珍島犬館', lon: 126.98, lat: 37.57, lab: 'l', fac: 'woof', lvl: 3, cash: 480 },
    { id: 'ml', city: '東京', name: '東京招財貓本舖', lon: 139.69, lat: 35.69, lab: 'r', fac: 'meow', lvl: 3, cash: 540 },
    { id: 'tc', city: '曼谷', name: '曼谷嘟嘟狗', lon: 100.5, lat: 13.75, lab: 'l', fac: 'woof', lvl: 4, cash: 720 },
    { id: 'lk', city: '新加坡', name: '獅城貓咖', lon: 103.82, lat: 1.35, fac: 'meow', lvl: 4, cash: 780 },
    { id: 'nt', city: '雪梨', name: '雪梨袋鼠毛球屋', lon: 151.21, lat: -33.87, lab: 'l', fac: 'mix', lvl: 5, cash: 900 },
    { id: 'yl', city: '新德里', name: '德里咖哩狗', lon: 77.21, lat: 28.61, fac: 'woof', lvl: 5, cash: 960 },
    { id: 'hl', city: '杜拜', name: '杜拜黃金汪', lon: 55.27, lat: 25.2, fac: 'woof', lvl: 6, cash: 1140 },
    { id: 'cy', city: '莫斯科', name: '莫斯科雪貓', lon: 37.62, lat: 55.75, fac: 'meow', lvl: 6, cash: 1200 },
    { id: 'tn', city: '開羅', name: '金字塔貓神殿', lon: 31.24, lat: 30.04, fac: 'meow', lvl: 7, cash: 1440 },
    { id: 'tt', city: '巴黎', name: '巴黎浪漫毛球', lon: 2.35, lat: 48.86, lab: 'r', fac: 'mix', lvl: 8, cash: 1680 },
    { id: 'ks', city: '倫敦', name: '倫敦紳士犬俱樂部', lon: -0.13, lat: 51.51, lab: 'l', fac: 'woof', lvl: 8, cash: 1800 },
    { id: 'kt', city: '紐約', name: '紐約喵街', lon: -74.0, lat: 40.71, lab: 'r', fac: 'meow', lvl: 9, cash: 2100 },
    { id: 'ph', city: '里約', name: '里約森巴貓狗王', lon: -43.2, lat: -22.9, lab: 'r', fac: 'mix', lvl: 10, cash: 3000 },
    // 第 13 輪：再加 8 國，敵方能力值逐家微幅上升（G.rivalBoost）
    { id: 'ct', city: '開普敦', name: '好望角企鵝喵', lon: 18.42, lat: -33.92, lab: 'r', fac: 'meow', lvl: 11, cash: 3300 },
    { id: 'ist', city: '伊斯坦堡', name: '博斯普魯斯街貓', lon: 28.98, lat: 41.01, lab: 'r', fac: 'meow', lvl: 12, cash: 3600 },
    { id: 'rom', city: '羅馬', name: '羅馬競技場狼犬', lon: 12.5, lat: 41.9, fac: 'woof', lvl: 13, cash: 4000 },
    { id: 'ber', city: '柏林', name: '柏林臘腸犬啤酒屋', lon: 13.4, lat: 52.52, lab: 'r', fac: 'woof', lvl: 14, cash: 4400 },
    { id: 'mex', city: '墨西哥城', name: '吉娃娃亡靈節', lon: -99.13, lat: 19.43, lab: 'l', fac: 'woof', lvl: 15, cash: 4800 },
    { id: 'van', city: '溫哥華', name: '楓葉雪橇犬', lon: -123.12, lat: 49.28, lab: 'l', fac: 'mix', lvl: 16, cash: 5300 },
    { id: 'hnl', city: '檀香山', name: '威基基衝浪貓', lon: -157.86, lat: 21.31, lab: 'r', fac: 'meow', lvl: 17, cash: 5800 },
    { id: 'vegas', city: '拉斯維加斯', name: '賭城貓狗大財團', lon: -115.14, lat: 36.17, lab: 'r', fac: 'mix', lvl: 18, cash: 6600 },
    // 第 18 輪：再加 5 關（非洲、西伯利亞、南美）
    { id: 'mdg', seed: 'mdg3', city: '馬達加斯加', name: '狐猴森林喵舍', lon: 47.51, lat: -18.88, lab: 'r', fac: 'meow', lvl: 19, cash: 7400 },
    { id: 'kili', seed: 'kili16', city: '吉力馬札羅山', name: '雪頂獵豹犬舍', lon: 37.35, lat: -3.07, lab: 'r', fac: 'woof', lvl: 20, cash: 8200 },
    { id: 'baikal', seed: 'baikal10', city: '貝加爾湖', name: '冰湖海豹雪橇屋', lon: 108.0, lat: 53.5, lab: 'r', fac: 'mix', lvl: 21, cash: 9100 },
    { id: 'col', seed: 'col5', city: '哥倫比亞', name: '咖啡山脈貓狗莊園', lon: -74.07, lat: 4.71, lab: 'l', fac: 'mix', lvl: 22, cash: 10000 },
    { id: 'amz', seed: 'amz79', city: '亞馬遜河域', name: '雨林美洲豹部落', lon: -60.02, lat: -3.12, lab: 'r', fac: 'mix', lvl: 23, cash: 11000 },
  ];
  // 第 13 輪：後面的對手能力值略微升級（第 11 家起每家 +4% HP／攻／防，最後一家 +32%）
  G.rivalBoost = r => 1 + Math.max(0, r.lvl - 10) * 0.04;
  // 第 11 輪：存款整體 ×0.6；每場賭注＝存款 ÷ 收購場數 → Lv1~2 一場、Lv3~4 兩場…最後一家五場
  G.winsNeed = r => (r.lvl <= 2 ? 1 : r.lvl <= 4 ? 2 : r.lvl <= 6 ? 3 : r.lvl <= 8 ? 4 : r.lvl <= 14 ? 5 : 6);
  G.stake = r => Math.max(50, Math.ceil(r.cash / G.winsNeed(r)));   // 贏了從對方存款拿，輸了付給對方
  G.branchIncome = r => Math.round(r.cash * 0.1);              // 收購後每天分店收入（存款降了，比例調高，日收跟以前差不多）
  G.SPAR_PCT = 0.1;                                            // 第 13 輪：已收購分店「重複切磋」打贏＝該店日收的 10%
  G.sparReward = r => Math.max(1, Math.round(G.branchIncome(r) * G.SPAR_PCT));

  // ================= 第 27 輪：南極深淵（地牢即時戰）=================
  // 地圖上南極大陸的城堡；我方 5 隻 vs 怪物 5 隻，在 11×9 的斜向格子自由走動，只能打十字方向相鄰的格子。
  // 怪物：el＝屬性（決定特效與組合技）、spd 每秒走幾格、cd 幾秒出手一次、pow 攻擊倍率、st/chance 附加狀態、hits 連擊、
  //      all＝打身邊十字所有敵人、guard＝每 3 次出手給自己護盾（最大 HP 比例）＋嘲諷、drain＝打到吸血比例、from＝第幾層起出現
  G.ABYSS = { pos: { lon: -28, lat: -76 }, name: '南極深淵', castle: '冰封古堡' };
  G.MONSTERS = {
    slime: { name: '史萊姆', el: 'roll', hp: 100, atk: 14, def: 7, spd: 1.6, cd: 1.3, pow: 1.0, st: 'stun', chance: 0.2, from: 1 },
    pot: { name: '花盆怪', el: 'claw', hp: 112, atk: 15, def: 9, spd: 1.0, cd: 1.35, pow: 0.7, hits: 2, st: 'bleed', from: 1 },
    spider: { name: '蜘蛛怪', el: 'fang', hp: 86, atk: 18, def: 5, spd: 2.4, cd: 1.0, pow: 1.15, st: 'bleed', chance: 0.35, from: 2 },
    bat: { name: '蝙蝠怪', el: 'shadow', hp: 72, atk: 18, def: 4, spd: 2.8, cd: 1.0, pow: 1.0, st: 'mark', from: 3 },
    turtle: { name: '烏龜怪', el: 'belly', hp: 150, atk: 12, def: 18, spd: 0.8, cd: 1.6, pow: 1.1, guard: 0.25, from: 4 },
    skull: { name: '骷髏兵', el: 'bone', hp: 108, atk: 17, def: 10, spd: 1.3, cd: 1.3, pow: 1.3, st: 'broken', from: 4 },
  };
  // Boss（每 5 層一隻，體積 2×2 格，可以被四面八方圍毆）；輪流出現，第二輪之後更強
  G.BOSSES = {
    kingslime: { name: '史萊姆王', el: 'roll', hp: 820, atk: 21, def: 10, spd: 0.8, cd: 1.7, pow: 1.0, all: true, st: 'stun', chance: 0.3, size: 2, desc: '跳起來壓扁身邊所有人，30% 擊暈' },
    queen: { name: '蜘蛛女王', el: 'fang', hp: 760, atk: 24, def: 8, spd: 1.2, cd: 1.5, pow: 0.9, all: true, st: 'bleed', size: 2, desc: '八隻腳同時亂咬，身邊全部流血' },
    iceturtle: { name: '冰甲巨龜', el: 'bone', hp: 1050, atk: 20, def: 22, spd: 0.6, cd: 1.8, pow: 1.4, st: 'broken', guard: 0.2, size: 2, desc: '冰甲超硬、會上護盾嘲諷；重擊破甲' },
    flower: { name: '深淵花妖', el: 'claw', hp: 900, atk: 23, def: 12, spd: 0.9, cd: 1.5, pow: 0.75, all: true, hits: 2, st: 'bleed', drain: 0.3, size: 2, desc: '藤蔓連抽身邊所有人並吸血' },
  };
  G.BOSS_ORDER = ['kingslime', 'queen', 'iceturtle', 'flower'];
  G.abyssMul = f => G.LV_MUL(1 + (f - 1) * 1.2) * (1 + 0.04 * (f - 1));           // 怪物能力倍率（第 1 層≈Lv1）
  G.abyssReward = f => Math.round((30 + 25 * f) * (1 + 0.08 * f) * (f % 5 === 0 ? 3 : 1));   // 每層獎金，Boss 層 ×3
  G.abyssXp = f => Math.round((18 + f * 9) * (f % 5 === 0 ? 2 : 1));
  G.ABYSS_REST = 0.15;   // 過一層：活著的隊員回 15% 最大 HP（倒下的這趟不能再上）
  // 第 28 輪：地牢卡牌——每收購一家店得到一張（卡牌效果依店家順序輪流），出戰前選最多 10 張帶進去；
  // 每層開打前從帶的牌隨機抽 3 張選 1 張，效果一直生效到離開地牢（同種可疊加）
  G.DECK_MAX = 10;
  G.CARD_FX = {
    heal:   { name: '療癒溫泉', icon: '♨', desc: '全體每通過一層，回復 33% 最大 HP', v: 0.33 },
    revive: { name: '九命不死', icon: '✚', desc: '全體每通過一層，倒下的隊員復活 1 次（回 30% HP）', v: 0.3 },
    atk:    { name: '利爪強化', icon: '⚔', desc: '全體攻擊傷害 +15%', v: 0.15 },
    dodge:  { name: '貓步輕盈', icon: '💨', desc: '全體閃避率 +8%', v: 0.08 },
    cd:     { name: '急速連擊', icon: '⏱', desc: '全體技能冷卻 -20%', v: 0.2 },
    def:    { name: '厚毛護甲', icon: '🛡', desc: '全體防禦 +20%', v: 0.2 },
    hp:     { name: '罐罐補給', icon: '❤', desc: '全體最大 HP +15%', v: 0.15 },
    shield: { name: '肚肚護盾', icon: '◈', desc: '每層開場全體獲得護盾（20% 最大 HP）', v: 0.2 },
    gold:   { name: '招財貓爪', icon: '$', desc: '每層獎金 +30%', v: 0.3 },
    xp:     { name: '修行肉球', icon: '★', desc: '每層經驗 +50%', v: 0.5 },
  };
  // 第 31 輪：30 張卡全部不同功能。kind：normal 一般（紫）／mech 機制（藍）／aura 靈氣（橘）／power 強力（紅）
  // 「1 個行動」＝我方標準出手間隔 1.25 秒（G.ABYSS_TICK）；狀態持續「N 個行動」＝中招者自己行動 N 次
  Object.keys(G.CARD_FX).forEach(k => { G.CARD_FX[k].kind = 'normal'; });
  Object.assign(G.CARD_FX, {
    mMark:    { kind: 'mech', tag: '機制 A', name: '暗影印記', icon: '◉', desc: '每 3 個行動，敵人全體掛上「標記」（下一次受到的傷害 +40%）' },
    mBleed:   { kind: 'mech', tag: '機制 B', name: '血之詛咒', icon: '🩸', desc: '每 3 個行動，敵人全體掛上「流血」（每跳＝我方平均攻擊 35%）' },
    mBreak:   { kind: 'mech', tag: '機制 C', name: '碎甲震波', icon: '⚒', desc: '每 3 個行動，敵人全體掛上「破甲」（防禦減半）' },
    mKill:    { kind: 'mech', tag: '機制 D', name: '嗜血狂熱', icon: '☠', desc: '每打倒 1 個敵人：全隊傷害 +3%、防禦 +2%，並回復 5% 最大 HP（該層有效，最多 5 層）' },
    mGrief:   { kind: 'mech', tag: '機制 E', name: '悲憤之力', icon: '💢', desc: '每有 1 位隊友倒下，全隊暴擊傷害 +250%（最多 4 位＝+1000%；要有強力卡 D 才會暴擊）' },
    mSac:     { kind: 'mech', tag: '機制 F', name: '獻祭儀式', icon: '⚱', desc: '每層開場 7 個行動後，隨機獻祭 1 位隊友（立刻倒下），全隊獲得「死者最大 HP」的護盾' },
    mRise:    { kind: 'mech', tag: '機制 G', name: '不死軍團', icon: '⚰', desc: '每層開場復活倒下的隊友（50% HP）；但全隊傷害 +15%、防禦 -15%、受到治療 -25%' },
    mNoHeal:  { kind: 'mech', tag: '機制 H', name: '鐵壁之軀', icon: '⬢', desc: '全隊無法受到治療；但獲得的護盾變 3 倍' },
    mLast:    { kind: 'mech', tag: '機制 I', name: '最後倖存者', icon: '♛', desc: '只剩 1 位隊員時：受到傷害 -50%、傷害 +30%、閃避 +10%、防禦 +20%，並立刻獲得 50% 最大 HP 護盾' },
    mBerserk: { kind: 'mech', tag: '機制 J', name: '背水一戰', icon: '⚡', desc: '每層開場全隊現有 HP -50%；但傷害 +77%' },
    aRally:   { kind: 'aura', tag: '靈氣 A', name: '集結靈氣', icon: '✦', desc: '每位隊員周圍 5×5 內每有 1 位隊友，傷害 +3%（可疊加）' },
    aRegen:   { kind: 'aura', tag: '靈氣 B', name: '治癒靈氣', icon: '✿', desc: '每位隊員周圍 5×5：每個行動回復範圍內隊友 5 HP（範圍重疊可疊加）；範圍內敵人防禦 -15%（不疊加）' },
    aBurn:    { kind: 'aura', tag: '靈氣 C', name: '烈焰靈氣', icon: '🔥', desc: '每位隊員周圍 3×3：每個行動灼燒範圍內敵人，傷害＝自己傷害的 25%（火焰傷害，無視防禦）' },
    aDecay:   { kind: 'aura', tag: '靈氣 D', name: '衰老靈氣', icon: '⌛', desc: '每位隊員周圍 3×3：每個行動給範圍內敵人掛「衰老」5 個行動——傷害 -20%、受到傷害 +15%' },
    aWard:    { kind: 'aura', tag: '靈氣 E', name: '淨化靈氣', icon: '❂', desc: '每位隊員周圍 5×5 內的隊友不會被掛上負面狀態（流血、暈眩、破甲、剃骨、標記）' },
    pDef:     { kind: 'power', tag: '強力 A', name: '鋼鐵意志', icon: '🛡', desc: '全隊防禦 +30%、最大 HP +15%' },
    pAtk:     { kind: 'power', tag: '強力 B', name: '狂戰之魂', icon: '⚔', desc: '全隊傷害 +30%、最大 HP +15%' },
    pDodge:   { kind: 'power', tag: '強力 C', name: '幻影步伐', icon: '👣', desc: '全隊閃避 +30%、最大 HP +15%' },
    pCrit:    { kind: 'power', tag: '強力 D', name: '致命一擊', icon: '✸', desc: '我方可以暴擊：暴擊率 5%、暴擊傷害 2 倍' },
    pBoom:    { kind: 'power', tag: '強力 E', name: '殉爆之心', icon: '💥', desc: '隊員倒下時爆炸：周圍 5×5 的敵人受到「死者最大 HP」的傷害，範圍內隊友回復 100% HP' },
  });
  G.CARD_KIND = { normal: { name: '一般卡', color: '#a070ff' }, mech: { name: '機制卡', color: '#4aa3ff' }, aura: { name: '靈氣卡', color: '#ff9f43' }, power: { name: '強力卡', color: '#ff4d4d' } };
  G.ABYSS_TICK = 1.25;
  // 收購順序對應：第 1～10 家一般卡、11～20 家機制卡、21～25 家靈氣卡、26～30 家強力卡（30 張全部不同）
  G.CARD_ORDER = ['heal', 'revive', 'atk', 'dodge', 'cd', 'def', 'hp', 'shield', 'gold', 'xp',
    'mMark', 'mBleed', 'mBreak', 'mKill', 'mGrief', 'mSac', 'mRise', 'mNoHeal', 'mLast', 'mBerserk',
    'aRally', 'aRegen', 'aBurn', 'aDecay', 'aWard', 'pDef', 'pAtk', 'pDodge', 'pCrit', 'pBoom'];
  G.cardOf = rid => { const i = G.RIVALS.findIndex(r => r.id === rid), r = G.RIVALS[i]; return { id: rid, fx: G.CARD_ORDER[i % G.CARD_ORDER.length], shop: r.name, city: r.city }; };

  // 第 28 輪：神秘模式（設定裡輸入密碼）
  G.SECRET = {
    code: '7777777', money: 1000000,
    pets: [['黃仁勳', 'dog'], ['基金經理人', 'dog'], ['不夜城大V', 'dog'], ['芒果果', 'cat'], ['哄成胚胎', 'cat']],
  };
})();

// ================= 第 6 輪：行銷投放、貓狗改造（付費）=================
(function () {
  const G = window.G;

  // ---- 廣告 ----
  // days：投放天數（買下當天算第 1 天，同一檔再買＝延長）
  // traffic 來客 / spend 客單 / patience 耐心：都是加成比例，不同廣告可疊加
  // rep：買下時評價一次加減
  // 第 40 輪：rv 效果全部減半（startHp 少掉的部分減半：0.5 → 0.75）
  // 第 32 輪 rv：投放期間「全部未收購店家」的收購戰鬥貓狗——healCut 受到治療 -%、hpCut 最大 HP -%、dmgCut 傷害 -%、defCut 防禦 -%、dodgeCut 閃避 -%、startHp 開場 HP 剩幾成
  // risk：買下時被抓包機率（扣 riskRep 評價）
  G.ADS = {
    seo: { name: 'SEO 廣告', cost: 180, days: 3, traffic: 0.2, desc: '搜尋「台北 吸貓」排第一，穩穩帶客。' },
    geo: { name: 'GEO 廣告', cost: 320, days: 3, traffic: 0.25, patience: 0.15, desc: '讓 AI 助理推薦你的店，客人慕名而來、比較有耐心。' },
    net: { name: '聯播網廣告', cost: 280, days: 2, traffic: 0.35, rv: { healCut: 0.1 }, desc: '橫幅廣告洗遍全網，客人一波一波來；對手的貓狗被比下去，療傷都沒心情。' },
    ott: { name: 'OTT 廣告', cost: 600, days: 3, traffic: 0.45, spend: 0.1, rep: 0.2, rv: { hpCut: 0.075 }, desc: '串流平台片頭廣告，品牌感大增，客人更捨得花。' },
    jensen: { name: '黃仁燻代言廣告', cost: 1500, days: 4, traffic: 0.8, spend: 0.25, rep: 0.4, rv: { dmgCut: 0.1 }, desc: '穿皮衣的大老闆抱著貓說「The more you pet, the more you save」，全世界瘋搶。' },
    troll: { name: '網軍', cost: 450, days: 3, traffic: 0.1, rv: { defCut: 0.125, dodgeCut: 0.1, startHp: 0.75 }, risk: 0.2, riskRep: 0.5, desc: '對所有未收購的對手狂刷負評，對方員工士氣崩盤；20% 機率被抓包，評價 -0.5。' },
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
    trait: 200,                                  // 第 13 輪：換經營特性（選「無特性」也算一次）
    element: lvl => 250 + lvl * 30,              // 換屬性（技能跟著換）
    species: lvl => 400 + lvl * 40,              // 第 14 輪：改變種族（貓↔狗）
    train: n => 80 + n * 60,                     // 第 n+1 次訓練同一項
    TRAIN_MAX: 10,                               // 每項最多訓練幾次
    TRAIN_GAIN: { hp: 10, atk: 2, def: 2 },      // 每次訓練加多少（不吃等級加成）
    NAME_MAX: 8,
  };
  G.TRAIN_NAME = { hp: 'HP', atk: '攻擊', def: '防禦' };
  // 第 30 輪：地牢光環——每隻貓狗可裝 1 個，南極深淵與收購戰鬥都有效；同一隊重複裝同一個不會疊加
  G.MOD.aura = lvl => 200 + lvl * 20;
  G.AURAS = {
    hp:      { tag: 'A', name: '生命光環', desc: '全體最大 HP +15%' },
    rage:    { tag: 'B', name: '怒氣光環', desc: '自己被攻擊時，全體傷害 +2%（最多疊 5 層）' },
    hex:     { tag: 'C', name: '詛咒光環', desc: '場上敵人每有 1 個負面狀態，全體防禦 +2%（無上限）' },
    focus:   { tag: 'D', name: '專注光環', desc: '全體無法閃避，原本的閃避率轉成傷害 +%' },
    ghost:   { tag: 'E', name: '幽影光環', desc: '全體受到療癒無效（不回血），但每次受到療癒閃避 +1%（最多 +50%）' },
    berserk: { tag: 'F', name: '狂暴光環', desc: '全體最大 HP -5%，但傷害 +15%' },
    martyr:  { tag: 'G', name: '獻祭光環', desc: '自己最大 HP -12%；全體閃避 +10%、技能冷卻 -15%' },
    fort:    { tag: 'H', name: '堡壘光環', desc: '全體防禦 +25%，但自己技能傷害 -10%' },
    unity:   { tag: 'I', name: '團結光環', desc: '每有 1 位活著的隊友，全隊攻擊 +2%、防禦 +2%、技能冷卻 -3%' },
    haste:   { tag: 'J', name: '疾風光環', desc: '全體技能冷卻 -20%，但自己防禦 -10%' },
    bulwark: { tag: 'K', name: '壁壘光環', desc: '全體閃避不再閃躲，改成：獲得的護盾 +閃避%、防禦 +閃避的一半%；並且開場獲得 20% 最大 HP 護盾（可跟卡牌疊加）。不影響專注光環' },
  };
  G.AURA_ORDER = Object.keys(G.AURAS);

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
    { id: 'spots', name: '斑點' }, { id: 'tabby', name: '虎斑' }, { id: 'calico', name: '三花' }, { id: 'mous', name: '拉莫鬍' },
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
    // 第 26 輪：拉莫鬍（白底＋選的顏色當頭罩/耳朵/背斑/尾巴/嘴邊鬍子，額頭留白線；選白色就用橘）
    if (co.pat === 'mous') { co.b = '#f4f1ea'; co.vn = col.id === 'white' ? '#f0a050' : col.b; }
    return co;
  };
  // 舊 coat 推回選項（給改造畫面預選）
  G.coatSel = function (species, co) {
    const exact = G.COAT_COLORS.find(c => c.id === co.cid) || G.COAT_COLORS.find(c => c.b === co.b);
    const pat = co.pat || (co.vn ? 'mous' : co.tb ? 'tabby' : co.sp && co.p2 ? 'calico' : co.sp ? 'spots' : co.p2 ? 'cap' : co.p ? 'belly' : 'solid');
    return { cid: exact ? exact.id : G.COAT_COLORS[0].id, pat, st: co.st || G.PET_STYLES[species][0].id };
  };
})();
