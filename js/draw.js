// 畫面：2D 等角像素風。
// 全部先畫在低解析度的「像素畫布」，每個物件畫完再量化成少數顏色、去掉半透明邊（pixelize），
// 最後整數倍放大、不做平滑，得到銳利的像素點。不用任何外部圖片。
(function () {
  const G = window.G;
  const D = G.DRAW = {};
  const trCanvas = value => window.MeowI18n?.t(value) ?? value;
  const HW = 20;                                   // 半格寬（像素）：一格 40×20
  let V = { hw: HW, hh: HW / 2, zu: HW * 1.2, ox: 0, oy: 0 };
  const T = HW * 1.4;                              // 角色尺寸基準
  const WH = 2.2, CAP = 0.25, GLASS_H = 0.42;      // 牆高、牆厚、前方玻璃牆高
  const OUT = '#3b2a35', EYE = '#1a1020';
  const FONT = '"PingFang TC","Noto Sans TC","Microsoft JhengHei",sans-serif';
  let cv, vctx, buf, bctx, ctx, AW = 0, AH = 0, K = 2;
  let roomC = null, roomKey = '', stars = [], signs = [];
  let SHADOW = false;
  D.hover = null; // { x, y, type, ok }

  // ---------------- 小工具 ----------------
  const mk = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
  const R = Math.round;
  function shade(hex, amt) {
    const n = parseInt(hex.slice(1), 16);
    let r = n >> 16, g = (n >> 8) & 255, b = n & 255;
    const t = amt < 0 ? 0 : 255, k = Math.abs(amt);
    r = R(r + (t - r) * k); g = R(g + (t - g) * k); b = R(b + (t - b) * k);
    return '#' + ((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1);
  }
  const hexRgb = h => { const n = parseInt(h.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; };
  function rr(c, x, y, w, h, r) {
    c.beginPath();
    c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r);
    c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath();
  }
  function ell(c, x, y, rx, ry, rot) { c.beginPath(); c.ellipse(x, y, Math.max(0.1, rx), Math.max(0.1, ry), rot || 0, 0, Math.PI * 2); }
  function fs(c, fill, lw) { c.fillStyle = fill; c.fill(); if (lw) { c.lineWidth = lw; c.strokeStyle = OUT; c.stroke(); } }

  // 像素化：透明度二值化、顏色量化成畫面裡最常見的 k 色（加上 keep 指定色）、可選外框
  function pixelize(c, o) {
    o = o || {};
    const x = c.getContext('2d'), w = c.width, h = c.height;
    const im = x.getImageData(0, 0, w, h), d = im.data;
    const bins = new Map();
    for (let i = 0; i < d.length; i += 4) {
      let a = d[i + 3];
      a = o.soft ? (a < 40 ? 0 : a < 200 ? 130 : 255) : (a < 110 ? 0 : 255);
      d[i + 3] = a;
      if (!a) continue;
      const k = ((d[i] >> 3) << 10) | ((d[i + 1] >> 3) << 5) | (d[i + 2] >> 3);
      const b = bins.get(k);
      if (b) { b[0] += d[i]; b[1] += d[i + 1]; b[2] += d[i + 2]; b[3]++; } else bins.set(k, [d[i], d[i + 1], d[i + 2], 1]);
    }
    const pal = [...bins.values()].sort((a, b) => b[3] - a[3]).slice(0, o.k || 12).map(b => [b[0] / b[3], b[1] / b[3], b[2] / b[3]].map(R));
    (o.keep || []).forEach(hx => pal.push(hexRgb(hx)));
    const memo = new Map();
    for (let i = 0; i < d.length; i += 4) {
      if (!d[i + 3]) continue;
      const k = (d[i] << 16) | (d[i + 1] << 8) | d[i + 2];
      let best = memo.get(k);
      if (!best) {
        let bd = 1e9;
        for (const p of pal) { const e = (p[0] - d[i]) ** 2 * 2 + (p[1] - d[i + 1]) ** 2 * 3 + (p[2] - d[i + 2]) ** 2; if (e < bd) { bd = e; best = p; } }
        memo.set(k, best);
      }
      d[i] = best[0]; d[i + 1] = best[1]; d[i + 2] = best[2];
    }
    if (o.outline) {
      const A = new Uint8Array(w * h), oc = hexRgb(o.outline === true ? OUT : o.outline);
      for (let i = 0; i < w * h; i++) A[i] = d[i * 4 + 3];
      for (let y = 0; y < h; y++) for (let x2 = 0; x2 < w; x2++) {
        const i = y * w + x2;
        if (A[i]) continue;
        if ((x2 > 0 && A[i - 1]) || (x2 < w - 1 && A[i + 1]) || (y > 0 && A[i - w]) || (y < h - 1 && A[i + w])) {
          d[i * 4] = oc[0]; d[i * 4 + 1] = oc[1]; d[i * 4 + 2] = oc[2]; d[i * 4 + 3] = 255;
        }
      }
    }
    x.putImageData(im, 0, 0);
    return c;
  }
  // 裁掉透明邊再放大（給 HTML 圖示用）
  function cropScale(c, s) {
    const x = c.getContext('2d'), d = x.getImageData(0, 0, c.width, c.height).data;
    let x0 = c.width, y0 = c.height, x1 = -1, y1 = -1;
    for (let y = 0; y < c.height; y++) for (let i = 0; i < c.width; i++) if (d[(y * c.width + i) * 4 + 3]) { x0 = Math.min(x0, i); x1 = Math.max(x1, i); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    if (x1 < 0) return c.toDataURL();
    const w = x1 - x0 + 1, h = y1 - y0 + 1, o = mk(w * s, h * s), ox = o.getContext('2d');
    ox.imageSmoothingEnabled = false; ox.drawImage(c, x0, y0, w, h, 0, 0, w * s, h * s);
    return o.toDataURL();
  }

  // ---------------- 等角投影 ----------------
  const P = (x, y, z) => [V.ox + (x - y) * V.hw, V.oy + (x + y) * V.hh - (z || 0) * V.zu];
  const at = (x, y, z) => P(x + 0.5, y + 0.5, z); // sim 座標（整數＝格子中心）
  function withV(ox, oy, fn) { const keep = V; V = Object.assign({}, V, { ox, oy }); try { fn(); } finally { V = keep; } }
  function poly(c, pts) { c.beginPath(); pts.forEach((p, i) => (i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1]))); c.closePath(); }
  function face(c, pts, fill, edge) { poly(c, pts); c.fillStyle = fill; c.fill(); if (edge !== false) { c.lineWidth = 1; c.strokeStyle = edge || shade(fill, -0.35); c.stroke(); } }
  function box(c, x, y, w, d, z, h, top, left, right) {
    left = left || shade(top, -0.14); right = right || shade(top, -0.28);
    face(c, [P(x, y + d, z + h), P(x + w, y + d, z + h), P(x + w, y + d, z), P(x, y + d, z)], left);
    face(c, [P(x + w, y, z + h), P(x + w, y + d, z + h), P(x + w, y + d, z), P(x + w, y, z)], right);
    face(c, [P(x, y, z + h), P(x + w, y, z + h), P(x + w, y + d, z + h), P(x, y + d, z + h)], top);
  }
  function disc(c, cx, cy, z, r, fill, edge) {
    const [sx, sy] = P(cx, cy, z);
    ell(c, sx, sy, r * V.hw * Math.SQRT2, r * V.hh * Math.SQRT2);
    c.fillStyle = fill; c.fill();
    if (edge !== false) { c.lineWidth = 1; c.strokeStyle = edge || shade(fill, -0.35); c.stroke(); }
  }
  function cyl(c, cx, cy, z, h, r, top, side) {
    const [x0, y0] = P(cx, cy, z), [, y1] = P(cx, cy, z + h);
    const rx = r * V.hw * Math.SQRT2, ry = r * V.hh * Math.SQRT2;
    c.beginPath(); c.ellipse(x0, y0, rx, ry, 0, 0, Math.PI); c.lineTo(x0 - rx, y1); c.ellipse(x0, y1, rx, ry, 0, Math.PI, 0, true); c.closePath();
    c.fillStyle = side; c.fill(); c.lineWidth = 1; c.strokeStyle = shade(side, -0.35); c.stroke();
    ell(c, x0, y1, rx, ry); c.fillStyle = top; c.fill(); c.stroke();
  }

  // ---------------- 像素圖示（7×7 左右，自動加外框）----------------
  const ICONS = {
    heart: { p: { r: '#ff6f9f', w: '#ffd6e5' }, m: ['.rr.rr.', 'rwrrrrr', 'rrrrrrr', '.rrrrr.', '..rrr..', '...r...'] },
    zzz: { p: { w: '#d8e8ff' }, m: ['www....', '..w....', '.w.....', 'www.www', '.....w.', '....w..', '....www'] },
    food: { p: { b: '#c8743a', B: '#e8a060', w: '#ffffff' }, m: ['...bbb.', '..bBBbb', '..bBbbb', '...bbb.', '..w....', '.ww....', 'w......'] },
    yarn: { p: { p: '#ff8fb0', P: '#c9507a' }, m: ['.pppp.', 'pPpppp', 'ppPppp', 'pppPpp', 'ppppPp', '.pppp.'] },
    card: { p: { g: '#5ad17a', k: '#2f6e45', w: '#ffffff' }, m: ['ggggggg', 'kkkkkkk', 'ggggggg', 'gwwgggg', 'ggggggg'] },
    cat: { p: { o: '#f0a050', k: EYE, p: '#ff7aa8' }, m: ['o.....o', 'oo...oo', 'ooooooo', 'okoooko', 'ooopooo', '.ooooo.'] },
    dog: { p: { b: '#8a5a3a', t: '#e8c07a', k: EYE }, m: ['bb...bb', 'btttttb', 'btktktb', '.ttktt.', '.ttttt.', '..ttt..'] },
    anger: { p: { r: '#ff4d4d' }, m: ['.r...r.', 'rr...rr', '.......', '.......', 'rr...rr', '.r...r.'] },
    sweat: { p: { b: '#7cc7ff', w: '#ffffff' }, m: ['.b..', '.bb.', 'bbbb', 'bbwb', 'bbbb', '.bb.'] },
    coin: { p: { y: '#ffd34d', Y: '#c98f00' }, m: ['..yyy..', '.yYYYy.', 'yYyyyYy', 'yYyyyYy', 'yYyyyYy', '.yYYYy.', '..yyy..'] },
    star: { p: { y: '#ffd34d' }, m: ['...y...', '...y...', 'yyyyyyy', '.yyyyy.', '..yyy..', '.yy.yy.', '.y...y.'] },
    paw: { p: { p: '#ff8fb0' }, m: ['.p.p.p.', '.p.p.p.', '.......', '..ppp..', '.ppppp.', '.ppppp.', '..ppp..'] },
    box: { p: { b: '#d9a066', B: '#9c6532' }, m: ['bbbbbbb', 'bBBBBBb', 'bbbbbbb', 'b.....b', 'b.....b', 'bbbbbbb'] },
    chart: { p: { g: '#5ad17a', w: '#ffffff' }, m: ['......g', '.....gg', '..g.g.g', '.gggg..', 'gg.....', 'wwwwwww'] },
    shop: { p: { r: '#ff8fb0', w: '#ffffff', b: '#7d6bb5' }, m: ['rwrwrwr', 'rwrwrwr', 'bbbbbbb', 'bwwbwwb', 'bwwbwwb', 'bbbbbbb'] },
    sword: { p: { w: '#e8eef5', b: '#8a5a3a', y: '#ffd34d' }, m: ['......w', '.....w.', '....w..', 'y..w...', '.yw....', '.by....', 'b..y...'] },
    flag: { p: { r: '#ff6b6b', b: '#8a5a3a' }, m: ['brrrr', 'brrrr', 'brrr.', 'b....', 'b....', 'b....'] },
    // 第 6 輪：行銷、改造
    mega: { p: { r: '#ff6b6b', w: '#ffffff', y: '#ffd34d' }, m: ['....r..', '..rrr..', 'rrrrr.y', 'rwrrr..', 'rrrrr.y', '..rrr..', '....r..'] },
    search: { p: { b: '#7d6bb5', w: '#d8e8ff', k: '#8a5a3a' }, m: ['.bbb..', 'bwwwb.', 'bwwwb.', 'bwwwb.', '.bbbk.', '....kk'] },
    bot: { p: { g: '#4fd07a', w: '#ffffff', y: '#ffd34d', k: '#2f6e45' }, m: ['...y...', '.ggggg.', 'gwgggwg', 'ggggggg', '.gkkkg.', '.ggggg.'] },
    tv: { p: { b: '#5b4a8a', w: '#9be7ff', a: '#8a7bc0' }, m: ['a.....a', '.a...a.', 'bbbbbbb', 'bwwwwwb', 'bwwwwwb', 'bbbbbbb', '.b...b.'] },
    jacket: { p: { k: '#4a4a56', w: '#ffffff', s: '#f6d7b8' }, m: ['..sss..', '..sss..', 'kkkwkkk', 'kkwwwkk', 'kkkwkkk', 'k.kwk.k', 'k.kkk.k'] },
    troll: { p: { g: '#9aa3ad', w: '#ffffff', r: '#ff4d4d' }, m: ['...r...', '..rrr..', 'ggggggg', 'gwgwgwg', 'ggggggg', 'gwwwwwg', 'ggggggg'] },
    brush: { p: { p: '#ff8fb0', b: '#8a5a3a' }, m: ['....pp', '...ppp', '..ppp.', '.bb...', 'bbb...', 'bb....'] },
    dumbbell: { p: { k: '#7f7290', w: '#c8c0d8' }, m: ['k.....k', 'kk...kk', 'kkwwwkk', 'kk...kk', 'k.....k'] },
    // 屬性
    el_bone: { p: { w: '#f4efe0' }, m: ['.w...w.', 'wwwwwww', 'wwwwwww', '.w...w.'] },
    el_heal: { p: { g: '#4fd07a' }, m: ['..gg..', '..gg..', 'gggggg', 'gggggg', '..gg..', '..gg..'] },
    el_shadow: { p: { p: '#a070ff' }, m: ['..ppp.', '.pp...', 'pp....', 'pp....', '.pp...', '..ppp.'] },
    el_voice: { p: { y: '#ffd34d' }, m: ['.y..y..', '..y..y.', '..y..y.', '..y..y.', '..y..y.', '.y..y..'] },
    el_claw: { p: { r: '#ff5a4f' }, m: ['r.r.r..', 'r.r.r..', '.r.r.r.', '.r.r.r.', '..r.r.r', '..r.r.r'] },
    el_fang: { p: { o: '#ff9f43', w: '#fffaf2' }, m: ['oooooo', 'w.ww.w', 'w.ww.w', '......', '.w..w.', 'oooooo'] },
    el_belly: { p: { p: '#ffb3c7', P: '#ff7aa8' }, m: ['.pppp.', 'pppppp', 'ppPPpp', 'ppPPpp', 'pppppp', '.pppp.'] },
    el_roll: { p: { b: '#5ab8ff', w: '#e8f6ff' }, m: ['.bbbb.', 'bw...b', 'b..b.b', 'b.bb.b', 'b....b', '.bbbb.'] },
    gear: { p: { g: '#e8eef5', k: '#8a93a6' }, m: ['..g.g..', '.ggggg.', 'ggk.kgg', '.g...g.', 'ggk.kgg', '.ggggg.', '..g.g..'] },
    // 戰鬥狀態（小圖示）
    st_bleed: { p: { r: '#ff4d4d' }, m: ['.r.', 'rrr', 'rrr', '.r.'] },
    st_broken: { p: { w: '#f4efe0', k: '#6b5638' }, m: ['www', 'wkw', 'kww', 'www'] },
    st_shave: { p: { w: '#d8c7a0', r: '#ff6b6b' }, m: ['w.w', 'www', '.r.', 'rrr', '.r.'] },   // 第 13 輪：剃骨（骨頭＋向下箭頭）
    st_stun: { p: { b: '#5ab8ff' }, m: ['b.b', '.b.', 'b.b'] },
    st_mark: { p: { p: '#a070ff' }, m: ['ppp', 'p.p', 'ppp'] },
    st_shield: { p: { p: '#ffb3c7' }, m: ['ppp', 'ppp', 'ppp', '.p.'] },
    st_taunt: { p: { o: '#ff9f43' }, m: ['o.o', 'ooo', '.o.'] },
    st_decay: { p: { y: '#c9b98a', k: '#6b5f45' }, m: ['yyy', '.k.', 'yyy'] },   // 第 31 輪：衰老（沙漏）
  };
  // 地圖上的店（屋頂顏色：紅＝對手、金＝已收購、紫＝本店）
  [['houseR', '#e85d5d'], ['houseG', '#ffc93c'], ['houseH', '#9b7ede']].forEach(([k, roof]) => {
    ICONS[k] = { p: { r: roof, w: '#fffaf2', b: '#7cc7ff', d: '#8a5a3a' }, m: ['....r....', '...rrr...', '..rrrrr..', '.rrrrrrr.', 'rrrrrrrrr', '.wwwwwww.', '.wbwwwbw.', '.wwwddww.', '.wwwddww.'] };
  });
  const iconCache = {};
  function iconSprite(name) {
    if (iconCache[name]) return iconCache[name];
    const ic = ICONS[name], h = ic.m.length, w = Math.max(...ic.m.map(r => r.length));
    const c = mk(w + 2, h + 2), x = c.getContext('2d');
    ic.m.forEach((row, y) => [...row].forEach((ch, i) => { if (ic.p[ch]) { x.fillStyle = ic.p[ch]; x.fillRect(i + 1, y + 1, 1, 1); } }));
    return (iconCache[name] = pixelize(c, { k: 8, keep: Object.values(ic.p), outline: true }));
  }
  const urlCache = {};
  D.iconURL = (name, s) => urlCache[name + s] || (urlCache[name + s] = cropScale(iconSprite(name), s || 3));

  // 3×5 像素數字字型（飄字用）
  const GLYPH = {
    0: ['111', '101', '101', '101', '111'], 1: ['010', '110', '010', '010', '111'], 2: ['111', '001', '111', '100', '111'],
    3: ['111', '001', '111', '001', '111'], 4: ['101', '101', '111', '001', '001'], 5: ['111', '100', '111', '001', '111'],
    6: ['111', '100', '111', '101', '111'], 7: ['111', '001', '010', '010', '010'], 8: ['111', '101', '111', '101', '111'],
    9: ['111', '101', '111', '001', '111'], '+': ['000', '010', '111', '010', '000'], '-': ['000', '000', '111', '000', '000'],
    $: ['011', '110', '010', '011', '110'],
    M: ['101', '111', '111', '101', '101'], I: ['111', '010', '010', '010', '111'], S: ['111', '100', '111', '001', '111'],
  };
  const textCache = {};
  function textSprite(str, color) {
    const k = str + color;
    if (textCache[k]) return textCache[k];
    const chars = [...str].filter(ch => GLYPH[ch]);
    const c = mk(chars.length * 4 + 1, 7), x = c.getContext('2d');
    x.fillStyle = color;
    chars.forEach((ch, n) => GLYPH[ch].forEach((row, y) => [...row].forEach((b, i) => { if (b === '1') x.fillRect(1 + n * 4 + i, 1 + y, 1, 1); })));
    return (textCache[k] = pixelize(c, { k: 2, keep: [color], outline: true }));
  }

  // ---------------- 房間（整張快取）----------------
  // 第 17 輪：店面裝潢（地板／牆壁／窗框／走廊可換）。牆面、地面用「平面座標」畫（矩陣把 (u,v) 投到等角畫面）
  const wallM = onX => (onX ? [V.hw, V.hh, 0, -V.zu, V.ox, V.oy] : [-V.hw, V.hh, 0, -V.zu, V.ox, V.oy]);   // 牆：u＝沿牆、v＝高度
  const floorM = () => [V.hw, V.hh, -V.hw, V.hh, V.ox, V.oy];                                            // 地：u＝x、v＝y
  function inPlane(m, fn) { ctx.save(); ctx.transform(...m); try { fn(); } finally { ctx.restore(); } }
  const WIN_FRAME = { cross: '#ffffff', grid: '#ffffff', arch: '#f4e6c8', round: '#b8bcc6', wide: '#2e2e36' };
  function winShape(c, st, a, b, z0, z1, t) {   // 平面座標；t＝往外擴（畫外框用）
    const cx = (a + b) / 2;
    if (st === 'arch') {
      const rx = (b - a) / 2 + t, ry = 0.32 + t * 0.8;
      c.moveTo(a - t, z0 - t); c.lineTo(b + t, z0 - t); c.lineTo(b + t, z1 - 0.32); c.ellipse(cx, z1 - 0.32, rx, ry, 0, 0, Math.PI, false); c.closePath();
    } else if (st === 'round') {
      const n = Math.max(2, R((b - a) / 0.95)), cy = (z0 + z1) / 2;
      for (let k = 0; k < n; k++) { const x = a + (b - a) * (k + 0.5) / n; c.moveTo(x + 0.36 + t, cy); c.ellipse(x, cy, 0.36 + t, 0.31 + t, 0, 0, Math.PI * 2); }
    } else c.rect(a - t, z0 - t, b - a + 2 * t, z1 - z0 + 2 * t);
  }
  function wallWin(onX, a, b, z0, z1, deco) {
    const st = G.S.deco.win;
    ctx.save();
    inPlane(wallM(onX), () => { ctx.beginPath(); winShape(ctx, st, a, b, z0, z1, 0); });
    ctx.fillStyle = '#1d1840'; ctx.fill();
    // 星星位置（畫面每幀閃爍；只留在玻璃裡的）
    for (let n = 0; n < 9; n++) {
      const u = ((n * 37) % 23) / 23 * 0.9 + 0.05, v = ((n * 53) % 19) / 19 * 0.8 + 0.1;
      const p = onX ? P(a + (b - a) * u, 0, z0 + (z1 - z0) * v) : P(0, a + (b - a) * u, z0 + (z1 - z0) * v);
      if (ctx.isPointInPath(p[0], p[1])) stars.push([R(p[0]), R(p[1]), n * 1.7 + a]);
    }
    ctx.clip();
    if (deco === 'planet') {
      const [px, py] = onX ? P(a + (b - a) * 0.65, 0, (z0 + z1) / 2) : P(0, a + (b - a) * 0.35, (z0 + z1) / 2);
      ell(ctx, px, py, V.hw * 0.4, V.hw * 0.4); ctx.fillStyle = '#ffb86b'; ctx.fill();
      ell(ctx, px - V.hw * 0.1, py - V.hw * 0.1, V.hw * 0.15, V.hw * 0.12); ctx.fillStyle = '#ffd59e'; ctx.fill();
      ell(ctx, px, py, V.hw * 0.72, V.hw * 0.14, -0.35); ctx.strokeStyle = '#ffe2b0'; ctx.lineWidth = 1.5; ctx.stroke();
    } else if (deco === 'ufo') {
      const [ux, uy] = onX ? P(a + (b - a) * 0.4, 0, (z0 + z1) / 2) : P(0, a + (b - a) * 0.55, (z0 + z1) / 2);
      ell(ctx, ux, uy - V.hw * 0.12, V.hw * 0.22, V.hw * 0.18); ctx.fillStyle = '#9be7ff'; ctx.fill();
      ell(ctx, ux, uy, V.hw * 0.5, V.hw * 0.15); ctx.fillStyle = '#c9c9d9'; ctx.fill();
      ctx.fillStyle = '#ffd34d'; [-0.25, 0, 0.25].forEach(k => ctx.fillRect(R(ux + k * V.hw), R(uy), 1, 1));
    }
    ctx.restore();
    // 窗框（外框扣掉玻璃＝框）＋窗櫺
    const fc = WIN_FRAME[st] || '#ffffff', ft = st === 'wide' ? 0.05 : 0.08;
    inPlane(wallM(onX), () => {
      ctx.beginPath(); winShape(ctx, st, a, b, z0, z1, ft); winShape(ctx, st, a, b, z0, z1, 0);
      ctx.fillStyle = fc; ctx.fill('evenodd');
      const m = (a + b) / 2, bar = (u0, v0, w, h) => ctx.fillRect(u0, v0, w, h);
      if (st === 'cross') bar(m - 0.04, z0, 0.08, z1 - z0);
      if (st === 'grid') { [0.25, 0.5, 0.75].forEach(k => bar(a + (b - a) * k - 0.03, z0, 0.06, z1 - z0)); bar(a, (z0 + z1) / 2 - 0.03, b - a, 0.06); }
      if (st === 'arch') { bar(m - 0.04, z0, 0.08, z1 - z0); bar(a, z1 - 0.35, b - a, 0.06); }
      if (st === 'round') { ctx.fillStyle = '#7d828e'; const n = Math.max(2, R((b - a) / 0.95)), cy = (z0 + z1) / 2; for (let k = 0; k < n; k++) { const x = a + (b - a) * (k + 0.5) / n; [0, 1, 2, 3, 4, 5].forEach(q => { const an = q / 6 * Math.PI * 2; ctx.fillRect(x + Math.cos(an) * 0.4 - 0.025, cy + Math.sin(an) * 0.35 - 0.025, 0.05, 0.05); }); } }
      if (st === 'wide') { ctx.fillStyle = 'rgba(255,255,255,.18)'; ctx.beginPath(); ctx.moveTo(a + 0.3, z1); ctx.lineTo(a + 0.55, z1); ctx.lineTo(a + 0.25, z0); ctx.lineTo(a, z0); ctx.closePath(); ctx.fill(); }
    });
  }
  function signBoard(onX, along, z, w, size, bg) {
    const [x, y] = onX ? P(along, 0, z) : P(0, along, z);
    ctx.save(); ctx.translate(x, y); ctx.transform(1, onX ? 0.5 : -0.5, 0, 1, 0, 0);
    rr(ctx, -w / 2, -size * 0.9, w, size * 1.8, 3); ctx.fillStyle = bg; ctx.fill(); ctx.lineWidth = 1.5; ctx.strokeStyle = OUT; ctx.stroke();
    ctx.restore();
  }
  const hash = (a, b) => { const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return v - Math.floor(v); };
  // 地板一格
  function floorTile(x, y, mat, col) {
    const q = [P(x, y, 0), P(x + 1, y, 0), P(x + 1, y + 1, 0), P(x, y + 1, 0)];
    if (mat === 'tile') { face(ctx, q, (x + y) % 2 ? col : shade(col, 0.45), shade(col, -0.08)); return; }
    if (mat === 'carpet') { face(ctx, q, col, false); return; }
    if (mat === 'marble') face(ctx, q, (x + y) % 2 ? col : shade(col, 0.2), shade(col, -0.12));
    else if (mat === 'metal') face(ctx, q, shade(col, (x + y) % 2 ? 0 : -0.06), shade(col, -0.32));
    else face(ctx, q, shade(col, (hash(x, y) - 0.5) * 0.1), false);
    inPlane(floorM(), () => {
      if (mat === 'wood') {
        ctx.fillStyle = shade(col, -0.24);
        for (let k = 0; k < 3; k++) { ctx.fillRect(x, y + k / 3, 1, 0.035); ctx.fillRect(x + hash(x + k, y * 3 + k), y + k / 3, 0.05, 1 / 3); }
      } else if (mat === 'marble') {
        ctx.strokeStyle = shade(col, -0.2); ctx.lineWidth = 0.035; ctx.beginPath();
        const h1 = hash(x, y), h2 = hash(y, x);
        ctx.moveTo(x + h1 * 0.6, y); ctx.quadraticCurveTo(x + 0.5, y + 0.5, x + 0.4 + h2 * 0.6, y + 1); ctx.stroke();
      } else if (mat === 'metal') {
        ctx.fillStyle = shade(col, 0.35); [[0.12, 0.12], [0.84, 0.12], [0.12, 0.84], [0.84, 0.84]].forEach(([u, v]) => ctx.fillRect(x + u, y + v, 0.06, 0.06));
        ctx.fillStyle = shade(col, -0.18); [0.3, 0.5, 0.7].forEach(k => ctx.fillRect(x + k - 0.1, y + k - 0.02, 0.2, 0.04));
      }
    });
  }
  // 牆面材質＋圖案（平面座標，L＝牆長）
  function wallSurface(onX, L, wc, cap, mat, pat) {
    inPlane(wallM(onX), () => {
      ctx.fillStyle = wc; ctx.fillRect(0, 0, L, WH);
      const mort = shade(wc, -0.22);
      if (mat === 'brick') {
        for (let r = 0; r * 0.18 < WH; r++) for (let u = -0.25 * (r % 2); u < L; u += 0.5) { ctx.fillStyle = shade(wc, (hash(u * 4, r) - 0.5) * 0.08); ctx.fillRect(u, r * 0.18, 0.5, 0.18); ctx.fillStyle = mort; ctx.fillRect(u, r * 0.18, 0.04, 0.18); }
        ctx.fillStyle = mort; for (let r = 0; r * 0.18 < WH; r++) ctx.fillRect(0, r * 0.18, L, 0.035);
      } else if (mat === 'wood') {
        for (let u = 0; u < L; u += 0.36) { ctx.fillStyle = shade(wc, (hash(u * 5, onX ? 1 : 2) - 0.5) * 0.08); ctx.fillRect(u, 0, 0.36, WH); ctx.fillStyle = mort; ctx.fillRect(u, 0, 0.04, WH); }
      } else if (mat === 'stone') {
        let v = 0, r = 0;
        while (v < WH) { const h = 0.24 + hash(r, 7) * 0.12; let u = -hash(r, 3) * 0.4; while (u < L) { const w = 0.45 + hash(u * 3, r) * 0.45; ctx.fillStyle = shade(wc, (hash(u, r * 2) - 0.5) * 0.12); ctx.fillRect(u, v, w, h); ctx.fillStyle = mort; ctx.fillRect(u, v, 0.045, h); u += w; } ctx.fillStyle = mort; ctx.fillRect(0, v, L, 0.04); v += h; r++; }
      } else if (mat === 'metal') {
        ctx.fillStyle = mort; for (let u = 0; u < L; u += 1.1) ctx.fillRect(u, 0, 0.05, WH); ctx.fillRect(0, 1.1, L, 0.05);
        ctx.fillStyle = shade(wc, 0.4); for (let u = 0; u < L; u += 1.1) [0.12, 0.98, 1.22, 2.0].forEach(v => { ctx.fillRect(u + 0.12, v, 0.06, 0.05); ctx.fillRect(u + 0.92, v, 0.06, 0.05); });
      }
      const top = WH - 0.42, low = 0.16;
      if (pat === 'stripe') { ctx.fillStyle = shade(cap, 0.25); ctx.globalAlpha = 0.28; for (let u = 0.1; u < L; u += 0.5) ctx.fillRect(u, low, 0.22, top - low); ctx.globalAlpha = 1; }
      if (pat === 'dots') { ctx.fillStyle = cap; ctx.globalAlpha = 0.4; for (let r = 0; low + 0.15 + r * 0.3 < top; r++) for (let u = 0.2 + (r % 2) * 0.25; u < L; u += 0.5) { ctx.beginPath(); ctx.ellipse(u, low + 0.15 + r * 0.3, 0.07, 0.06, 0, 0, Math.PI * 2); ctx.fill(); } ctx.globalAlpha = 1; }
      if (pat === 'diamond') { ctx.save(); ctx.beginPath(); ctx.rect(0, low, L, top - low); ctx.clip(); ctx.strokeStyle = cap; ctx.globalAlpha = 0.35; ctx.lineWidth = 0.035; ctx.beginPath(); for (let u = -3; u < L + 3; u += 0.6) { ctx.moveTo(u, low); ctx.lineTo(u + (top - low), top); ctx.moveTo(u, top); ctx.lineTo(u + (top - low), low); } ctx.stroke(); ctx.restore(); }
      if (pat === 'stars') { for (let k = 0; k < L * 3; k++) { const u = hash(k, 1) * L, v = low + 0.1 + hash(k, 2) * (top - low - 0.2); ctx.fillStyle = k % 3 ? '#ffffff' : '#ffd166'; ctx.globalAlpha = 0.75; ctx.fillRect(u - 0.025, v - 0.07, 0.05, 0.14); ctx.fillRect(u - 0.06, v - 0.025, 0.12, 0.05); } ctx.globalAlpha = 1; }
      // 踢腳板＋頂邊（彩虹條＝原本那組）
      ctx.fillStyle = pat === 'rainbow' ? '#9c8ad6' : cap; ctx.fillRect(0, 0, L, low);
      if (pat === 'rainbow') [[WH - 0.42, WH - 0.3, '#ff8fb0'], [WH - 0.3, WH - 0.2, '#ffd166'], [WH - 0.2, WH - 0.1, '#7bc96f']].forEach(([z0, z1, col]) => { ctx.fillStyle = col; ctx.fillRect(0, z0, L, z1 - z0); });
      else { ctx.fillStyle = cap; ctx.fillRect(0, WH - 0.2, L, 0.1); }
    });
    if (!onX) { ctx.save(); poly(ctx, [P(0, 0, 0), P(0, L, 0), P(0, L, WH), P(0, 0, WH)]); ctx.fillStyle = 'rgba(40,20,60,.07)'; ctx.fill(); ctx.restore(); }   // 側牆暗一點
  }
  // 走廊（店門口外面那條）
  function hallway(C, Rw) {
    const hc = G.deco(G.S, 'hallCol').c, mat = G.S.deco.hallMat, x0 = -1.6, x1 = C + 1.2, y0 = Rw, y1 = Rw + 1.4;
    face(ctx, [P(x0, y0, 0), P(x1, y0, 0), P(x1, y1, 0), P(x0, y1, 0)], hc, false);
    inPlane(floorM(), () => {
      ctx.save(); ctx.beginPath(); ctx.rect(x0, y0, x1 - x0, y1 - y0); ctx.clip();
      const ln = shade(hc, -0.14);
      if (mat === 'tile') { ctx.fillStyle = ln; for (let i = -1; i <= C; i++) ctx.fillRect(i, y0, 0.04, 1.4); ctx.fillRect(x0, y0 + 0.7, x1 - x0, 0.035); }
      else if (mat === 'wood') { for (let k = 0; k < 5; k++) { ctx.fillStyle = shade(hc, -0.22); ctx.fillRect(x0, y0 + k * 0.28, x1 - x0, 0.03); for (let u = x0 + hash(k, 9) * 1.4; u < x1; u += 1.4) ctx.fillRect(u, y0 + k * 0.28, 0.04, 0.28); } }
      else if (mat === 'carpet') { ctx.fillStyle = shade(hc, 0.4); ctx.fillRect(x0, y0 + 0.1, x1 - x0, 0.07); ctx.fillRect(x0, y1 - 0.17, x1 - x0, 0.07); ctx.fillStyle = shade(hc, -0.12); for (let u = x0; u < x1; u += 0.5) ctx.fillRect(u, y0 + 0.66, 0.08, 0.08); }
      else if (mat === 'metal') { ctx.fillStyle = shade(hc, -0.28); for (let u = x0; u < x1; u += 0.22) ctx.fillRect(u, y0, 0.035, 1.4); for (let v = y0; v < y1; v += 0.22) ctx.fillRect(x0, v, x1 - x0, 0.035); }
      else if (mat === 'cobble') { for (let v = y0 + 0.1, r = 0; v < y1; v += 0.2, r++) for (let u = x0 + (r % 2) * 0.12; u < x1; u += 0.25) { ctx.beginPath(); ctx.ellipse(u, v, 0.1, 0.08, 0, 0, Math.PI * 2); ctx.fillStyle = shade(hc, (hash(u, v) - 0.5) * 0.2); ctx.fill(); ctx.lineWidth = 0.03; ctx.strokeStyle = shade(hc, -0.28); ctx.stroke(); } }
      ctx.restore();
    });
  }
  // 入口：門口地毯延伸到走廊，畫往內的箭頭
  function doorMat() {
    const d = G.DOOR;
    face(ctx, [P(d.x + 0.12, d.y + 0.15, 0), P(d.x + 0.88, d.y + 0.15, 0), P(d.x + 0.88, d.y + 1.75, 0), P(d.x + 0.12, d.y + 1.75, 0)], '#e07a5f');
    inPlane(floorM(), () => {
      ctx.fillStyle = '#f4b183'; ctx.fillRect(d.x + 0.12, d.y + 0.15, 0.06, 1.6); ctx.fillRect(d.x + 0.82, d.y + 0.15, 0.06, 1.6);
      // 兩個往店內（y 變小）的箭頭
      [d.y + 0.35, d.y + 1.05].forEach(v => {
        ctx.beginPath(); ctx.moveTo(d.x + 0.5, v); ctx.lineTo(d.x + 0.76, v + 0.3); ctx.lineTo(d.x + 0.6, v + 0.3); ctx.lineTo(d.x + 0.6, v + 0.58); ctx.lineTo(d.x + 0.4, v + 0.58); ctx.lineTo(d.x + 0.4, v + 0.3); ctx.lineTo(d.x + 0.24, v + 0.3); ctx.closePath();
        ctx.fillStyle = '#fff4d6'; ctx.fill(); ctx.lineWidth = 0.04; ctx.strokeStyle = '#8a3a22'; ctx.stroke();
      });
    });
  }
  function drawRoom() {
    const S = G.S, C = G.COLS, Rw = G.ROWS;
    ctx.clearRect(0, 0, AW, AH);   // 第 17 輪：背景透明，露出後面的太空銀河
    hallway(C, Rw);
    const fc = G.deco(S, 'floorCol').c, fm = S.deco.floorMat;
    face(ctx, [P(C, 0, 0), P(C, Rw, 0), P(C, Rw, -0.3), P(C, 0, -0.3)], shade(fc, -0.35));
    // 地板
    for (let y = 0; y < Rw; y++) for (let x = 0; x < C; x++) floorTile(x, y, fm, fc);
    if (fm === 'carpet') inPlane(floorM(), () => { ctx.fillStyle = shade(fc, -0.2); ctx.fillRect(0.3, 0.3, C - 0.6, 0.08); ctx.fillRect(0.3, Rw - 0.38, C - 0.6, 0.08); ctx.fillRect(0.3, 0.3, 0.08, Rw - 0.6); ctx.fillRect(C - 0.38, 0.3, 0.08, Rw - 0.6);
      ctx.fillStyle = shade(fc, 0.22); for (let y = 1; y < Rw - 1; y++) for (let x = 1; x < C - 1; x++) if ((x + y) % 2) ctx.fillRect(x + 0.45, y + 0.45, 0.1, 0.1); });
    doorMat();
    // 後牆
    const W = G.deco(S, 'wallCol');
    wallSurface(false, Rw, shade(W.c, -0.04), W.cap, S.deco.wallMat, S.deco.wallPat);
    wallSurface(true, C, W.c, W.cap, S.deco.wallMat, S.deco.wallPat);
    stars = [];
    wallWin(true, 0.6, 3.4, 0.55, 1.6, 'planet');
    wallWin(true, C - 3.4, C - 0.6, 0.55, 1.6, 'ufo');
    wallWin(false, 1.2, 3.8, 0.55, 1.6, null);
    wallWin(false, Rw - 3.6, Rw - 1.0, 0.55, 1.6, 'ufo');
    // 招牌底板（字在放大後用高解析度畫，才看得清楚）
    const f = G.FACTIONS[S.faction];
    signBoard(true, C / 2, 1.12, 92, 10, '#ffd166');
    signs = [
      { along: C / 2, z: 1.12, text: '吸貓擼狗店', owner: S.owner, size: S.owner ? Math.min(9.5, 9.5 * 7 / (S.owner.length + 6)) : 9.5, color: '#5a3a22', icon: S.faction === 'woof' ? 'dog' : S.faction === 'meow' ? 'cat' : 'paw' },
      { along: C / 2, z: 0.48, text: f.name + ' 地球分店', size: 6, color: W.id === 'dark' || W.id === 'navy' || W.id === 'green' || W.id === 'brick' ? '#f3ecff' : '#7d6bb5' },
    ];
    // 牆頂
    const cap = S.deco.wallPat === 'rainbow' && W.id === 'lilac' ? '#9c8ad6' : W.cap;
    face(ctx, [P(-CAP, -CAP, WH), P(C, -CAP, WH), P(C, 0, WH), P(0, 0, WH)], cap);
    face(ctx, [P(-CAP, -CAP, WH), P(0, 0, WH), P(0, Rw, WH), P(-CAP, Rw, WH)], shade(cap, -0.08));
    face(ctx, [P(C, -CAP, 0), P(C, 0, 0), P(C, 0, WH), P(C, -CAP, WH)], shade(cap, -0.18));
    face(ctx, [P(-CAP, Rw, 0), P(0, Rw, 0), P(0, Rw, WH), P(-CAP, Rw, WH)], shade(cap, -0.28));
  }
  const roomKeyOf = S => S.faction + '|' + (S.owner || '') + '|' + JSON.stringify(S.deco || {});
  function buildRoom() {
    roomC = mk(AW, AH); ctx = roomC.getContext('2d');
    drawRoom();
    pixelize(roomC, { k: 56 });
    ctx = bctx; roomKey = roomKeyOf(G.S);
  }

  // ---------------- 物件精靈圖（快取）----------------
  const cache = new Map();
  function cached(key, fn) { let c = cache.get(key); if (!c) { if (cache.size > 4000) cache.clear(); c = fn(); cache.set(key, c); } return c; }

  // 家具：格子 (0,0) 的上角對到精靈圖 (FAX, FAY)
  const FW = 48, FH = 72, FAX = 24, FAY = 46;
  const FURN_Z = { station: 0.42, counter: 0.62, chair: 0.3, bowl: 0.05, tower: 1.22, dogbed: 0.14, plant: 0 };
  const FURN_SH = { station: 0.45, counter: 0.5, chair: 0.32, bowl: 0.34, tower: 0.45, dogbed: 0.48, plant: 0.25 };
  // 第 17 輪：家具風格（北歐／蒸氣龐克／未來科技／歐式古典），高度跟基本款一樣，貓狗坐的位置不變
  const FSP = {
    nordic: { body: '#3a3a40', top: '#d9d9d5', soft: '#b4b4b0', wood: '#d8c3a0', trim: '#8a8a90', acc: '#f2f2ee', pot: '#a2a2a6', leaf: '#4f7d5a' },
    steam: { body: '#6b4423', top: '#3b2a1e', soft: '#8b2e2e', wood: '#5a3a22', trim: '#d4a24c', acc: '#b87333', pot: '#b87333', leaf: '#6b8f3a' },
    tech: { body: '#e8eef5', top: '#c9d6e6', soft: '#9fb4d8', wood: '#dfe7f0', trim: '#3ef0ff', acc: '#ff5ad8', pot: '#f2f6fa', leaf: '#5ff5c8' },
    royal: { body: '#9b1b30', top: '#f6ecd6', soft: '#c2364f', wood: '#f6ecd6', trim: '#e8c15a', acc: '#fff2b8', pot: '#e8c15a', leaf: '#3f8f4a' },
  };
  function legs4(c, i, j, z, h, col, ins, w) { ins = ins || 0.16; w = w || 0.07; [[ins, ins], [1 - ins - w, ins], [ins, 1 - ins - w], [1 - ins - w, 1 - ins - w]].forEach(([a, b]) => box(c, i + a, j + b, w, w, z, h, col)); }
  function dots(c, pts, col) { c.fillStyle = col; pts.forEach(([x, y, z]) => { const [sx, sy] = P(x, y, z); c.fillRect(R(sx), R(sy), 1, 1); }); }
  function gear(c, x, y, z, r, col) {
    const [sx, sy] = P(x, y, z), rp = r * V.hw;
    for (let k = 0; k < 8; k++) { const an = k / 8 * Math.PI * 2; c.fillStyle = col; c.fillRect(R(sx + Math.cos(an) * rp * 1.25) - 1, R(sy + Math.sin(an) * rp * 0.8) - 1, 2, 2); }
    ell(c, sx, sy, rp, rp * 0.65); fs(c, col, 1); ell(c, sx, sy, rp * 0.35, rp * 0.25); fs(c, shade(col, -0.45));
  }
  const pawMark = (c, ci, cj, z, col) => { c.fillStyle = col; [[0, 0.06, 0.13], [-0.14, -0.12, 0.06], [-0.02, -0.18, 0.06], [0.1, -0.15, 0.06], [0.17, -0.05, 0.06]].forEach(([dx, dy, r]) => { const [sx, sy] = P(ci + dx, cj + dy, z); ell(c, sx, sy, r * V.hw, r * V.hh); c.fill(); }); };
  function drawFurnStyled(c, type, i, j, st) {
    const K2 = FSP[st], ci = i + 0.5, cj = j + 0.5;
    const steam = st === 'steam', tech = st === 'tech', royal = st === 'royal', nordic = st === 'nordic';
    switch (type) {
      case 'station':
        if (royal) { legs4(c, i, j, 0, 0.18, K2.trim, 0.14, 0.09); box(c, i + 0.12, j + 0.12, 0.76, 0.76, 0.16, 0.16, K2.body); box(c, i + 0.1, j + 0.1, 0.8, 0.8, 0.31, 0.03, K2.trim); box(c, i + 0.14, j + 0.14, 0.72, 0.72, 0.34, 0.07, K2.soft); dots(c, [[i + 0.14, j + 0.86, 0.12], [i + 0.86, j + 0.86, 0.12], [i + 0.86, j + 0.14, 0.12]], K2.trim); pawMark(c, ci, cj, 0.42, K2.trim); }
        else if (nordic) { legs4(c, i, j, 0, 0.2, K2.wood, 0.16, 0.06); box(c, i + 0.12, j + 0.12, 0.76, 0.76, 0.2, 0.12, K2.body); box(c, i + 0.14, j + 0.14, 0.72, 0.72, 0.32, 0.08, K2.top); pawMark(c, ci, cj, 0.4, '#ffffff'); }
        else if (steam) { box(c, i + 0.12, j + 0.12, 0.76, 0.76, 0, 0.28, K2.body); box(c, i + 0.105, j + 0.105, 0.79, 0.79, 0.1, 0.05, K2.trim); box(c, i + 0.16, j + 0.16, 0.68, 0.68, 0.28, 0.12, K2.soft); dots(c, [[i + 0.18, j + 0.18, 0.4], [i + 0.82, j + 0.18, 0.4], [i + 0.18, j + 0.82, 0.4], [i + 0.82, j + 0.82, 0.4]], '#ffe08a'); gear(c, i + 0.35, j + 0.9, 0.2, 0.1, K2.trim); pawMark(c, ci, cj, 0.4, K2.trim); }
        else { box(c, i + 0.14, j + 0.14, 0.72, 0.72, 0, 0.26, K2.body); box(c, i + 0.13, j + 0.13, 0.74, 0.74, 0.08, 0.04, K2.trim); box(c, i + 0.16, j + 0.16, 0.68, 0.68, 0.26, 0.12, K2.soft); disc(c, ci, cj, 0.39, 0.26, '#bff9ff', K2.trim); pawMark(c, ci, cj, 0.4, K2.acc); }
        break;
      case 'counter': {
        if (nordic) { box(c, i + 0.06, j + 0.1, 0.88, 0.8, 0, 0.56, K2.wood); box(c, i + 0.04, j + 0.08, 0.92, 0.84, 0.56, 0.06, K2.body); box(c, i + 0.6, j + 0.2, 0.26, 0.24, 0.62, 0.04, '#2a2a30'); face(c, [P(i + 0.62, j + 0.44, 0.84), P(i + 0.84, j + 0.44, 0.84), P(i + 0.84, j + 0.44, 0.66), P(i + 0.62, j + 0.44, 0.66)], '#9fd8ff', '#2a2a30'); }
        else if (steam) { box(c, i + 0.06, j + 0.1, 0.88, 0.8, 0, 0.56, K2.wood); [0.08, 0.4].forEach(z => box(c, i + 0.055, j + 0.095, 0.89, 0.81, z, 0.05, K2.trim)); box(c, i + 0.04, j + 0.08, 0.92, 0.84, 0.56, 0.06, K2.top); box(c, i + 0.56, j + 0.16, 0.32, 0.32, 0.62, 0.22, K2.trim); disc(c, i + 0.72, j + 0.32, 0.84, 0.08, '#ffd166'); cyl(c, i + 0.22, j + 0.22, 0.62, 0.32, 0.06, K2.acc, K2.acc); dots(c, [[i + 0.1, j + 0.9, 0.3], [i + 0.5, j + 0.9, 0.3], [i + 0.9, j + 0.9, 0.3]], '#ffe08a'); }
        else if (tech) { box(c, i + 0.06, j + 0.1, 0.88, 0.8, 0, 0.56, K2.body); box(c, i + 0.055, j + 0.095, 0.89, 0.81, 0.3, 0.04, K2.trim); box(c, i + 0.04, j + 0.08, 0.92, 0.84, 0.56, 0.06, '#bff0ff'); face(c, [P(i + 0.56, j + 0.36, 1.0), P(i + 0.9, j + 0.36, 1.0), P(i + 0.9, j + 0.36, 0.7), P(i + 0.56, j + 0.36, 0.7)], 'rgba(62,240,255,.7)', K2.trim); box(c, i + 0.68, j + 0.3, 0.1, 0.1, 0.62, 0.08, K2.top); }
        else { box(c, i + 0.06, j + 0.1, 0.88, 0.8, 0, 0.56, K2.top); [0.04, 0.46].forEach(z => box(c, i + 0.055, j + 0.095, 0.89, 0.81, z, 0.04, K2.trim)); box(c, i + 0.2, j + 0.895, 0.6, 0.01, 0.14, 0.26, K2.body); box(c, i + 0.04, j + 0.08, 0.92, 0.84, 0.56, 0.06, '#fbf7ef'); box(c, i + 0.58, j + 0.16, 0.3, 0.3, 0.62, 0.2, K2.trim); face(c, [P(i + 0.6, j + 0.46, 0.8), P(i + 0.86, j + 0.46, 0.8), P(i + 0.86, j + 0.46, 0.7), P(i + 0.6, j + 0.46, 0.7)], K2.body); }
        break;
      }
      case 'chair':
        if (tech) { cyl(c, ci, cj, 0, 0.22, 0.08, K2.body, K2.top); box(c, i + 0.2, j + 0.2, 0.6, 0.6, 0.2, 0.1, K2.body); box(c, i + 0.19, j + 0.19, 0.62, 0.62, 0.22, 0.03, K2.trim); box(c, i + 0.2, j + 0.22, 0.1, 0.56, 0.3, 0.42, K2.body); box(c, i + 0.195, j + 0.4, 0.11, 0.2, 0.45, 0.2, K2.trim); }
        else {
          const leg = royal ? K2.trim : steam ? K2.trim : K2.wood, seat = nordic ? K2.body : K2.soft;
          legs4(c, i, j, 0, 0.22, leg, 0.24, 0.08);
          box(c, i + 0.22, j + 0.22, 0.56, 0.56, 0.22, 0.08, seat);
          if (royal) { box(c, i + 0.2, j + 0.2, 0.12, 0.6, 0.3, 0.5, K2.trim); box(c, i + 0.215, j + 0.27, 0.11, 0.46, 0.36, 0.36, K2.body); disc(c, i + 0.26, j + 0.5, 0.82, 0.08, K2.trim); }
          else if (steam) { box(c, i + 0.22, j + 0.22, 0.1, 0.56, 0.3, 0.42, K2.wood); dots(c, [[i + 0.32, j + 0.3, 0.66], [i + 0.32, j + 0.7, 0.66], [i + 0.32, j + 0.3, 0.38], [i + 0.32, j + 0.7, 0.38]], '#ffe08a'); box(c, i + 0.215, j + 0.215, 0.11, 0.57, 0.62, 0.04, K2.trim); }
          else { box(c, i + 0.22, j + 0.24, 0.06, 0.06, 0.3, 0.4, K2.wood); box(c, i + 0.22, j + 0.7, 0.06, 0.06, 0.3, 0.4, K2.wood); box(c, i + 0.21, j + 0.22, 0.08, 0.56, 0.56, 0.14, K2.wood); }
        }
        break;
      case 'bowl':
        if (nordic) disc(c, ci, cj, 0, 0.4, K2.wood);
        if (royal) cyl(c, ci, cj, 0, 0.04, 0.34, K2.trim, shade(K2.trim, -0.2));
        cyl(c, ci, cj, royal ? 0.04 : 0, royal ? 0.1 : 0.12, 0.3, nordic ? '#6e625a' : tech ? '#2a3a55' : royal ? K2.body : '#7a3a12', nordic ? K2.pot : tech ? K2.body : royal ? K2.trim : K2.acc);
        if (tech) disc(c, ci, cj, 0.125, 0.3, 'rgba(0,0,0,0)', K2.trim);
        if (steam) dots(c, [[ci - 0.3, cj, 0.06], [ci + 0.3, cj, 0.06], [ci, cj + 0.3, 0.06], [ci, cj - 0.3, 0.06]], '#ffe08a');
        c.fillStyle = '#7a3a12';
        [[-0.12, -0.04], [0.04, 0.06], [0.12, -0.08], [-0.04, 0.14]].forEach(([dx, dy]) => { const [sx, sy] = P(ci + dx, cj + dy, 0.13); c.fillRect(R(sx), R(sy), 2, 1); });
        break;
      case 'tower': {
        const post = (a, b, h) => (steam ? cyl(c, i + a + 0.07, j + b + 0.07, 0.12, h, 0.07, K2.trim, K2.acc) : box(c, i + a, j + b, 0.14, 0.14, 0.12, h, nordic ? K2.wood : royal ? K2.trim : K2.body));
        box(c, i + 0.1, j + 0.1, 0.8, 0.8, 0, 0.12, nordic ? K2.body : steam ? K2.wood : royal ? K2.body : K2.body);
        if (tech || royal) box(c, i + 0.09, j + 0.09, 0.82, 0.82, 0.04, 0.03, K2.trim);
        post(0.24, 0.24, 1.0); post(0.62, 0.6, 0.58);
        const plat = (a, b, w, z) => { if (tech) box(c, i + a, j + b, w, w, z - 0.03, 0.03, K2.trim); box(c, i + a, j + b, w, w, z, 0.08, nordic ? K2.top : steam ? K2.top : royal ? K2.soft : K2.body); if (royal || steam) box(c, i + a - 0.01, j + b - 0.01, w + 0.02, w + 0.02, z + 0.07, 0.02, K2.trim); };
        plat(0.4, 0.36, 0.5, 0.7); plat(0.1, 0.1, 0.52, 1.12);
        if (steam) gear(c, i + 0.36, j + 0.62, 1.16, 0.1, K2.trim);
        if (royal) dots(c, [[i + 0.12, j + 0.12, 1.24], [i + 0.6, j + 0.12, 1.24], [i + 0.12, j + 0.6, 1.24]], K2.trim);
        if (tech) disc(c, i + 0.36, j + 0.36, 1.3, 0.12, '#bff9ff', K2.trim);
        { const [sx, sy] = P(i + 0.86, j + 0.4, 0.7); c.fillStyle = '#888'; c.fillRect(R(sx), R(sy), 1, R(V.zu * 0.3)); ell(c, sx + 0.5, sy + V.zu * 0.36, 2.2, 2.2); fs(c, tech ? K2.acc : royal ? K2.trim : nordic ? '#ffffff' : K2.acc, 1); }
        break;
      }
      case 'dogbed': {
        const side = nordic ? K2.trim : steam ? K2.body : tech ? K2.body : K2.body, rim = nordic ? K2.soft : steam ? K2.trim : tech ? K2.trim : K2.trim, inner = nordic ? '#e6e6e2' : steam ? '#c8a070' : tech ? K2.soft : K2.top;
        cyl(c, ci, cj, 0, 0.14, 0.44, rim, side);
        disc(c, ci, cj, 0.14, 0.3, inner);
        const [a1, b1] = P(ci + 0.18, cj - 0.22, 0.2), [a2, b2] = P(ci + 0.32, cj - 0.02, 0.2), bc = steam || royal ? K2.trim : tech ? K2.trim : '#ffffff';
        c.beginPath(); c.moveTo(a1, b1); c.lineTo(a2, b2); c.strokeStyle = bc; c.lineWidth = 2; c.stroke();
        [[a1, b1], [a2, b2]].forEach(([x, y]) => { ell(c, x, y, 1.6, 1.6); fs(c, bc, 1); });
        if (steam) dots(c, [[ci - 0.44, cj, 0.08], [ci, cj + 0.44, 0.08], [ci + 0.31, cj + 0.31, 0.08], [ci - 0.31, cj + 0.31, 0.08]], '#ffe08a');
        break;
      }
      case 'plant': {
        if (royal) { cyl(c, ci, cj, 0, 0.1, 0.1, K2.trim, shade(K2.trim, -0.2)); cyl(c, ci, cj, 0.1, 0.2, 0.2, shade(K2.trim, 0.2), K2.trim); const [sx, sy] = P(ci, cj, 0.62); ell(c, sx, sy, V.hw * 0.34, V.hw * 0.34); fs(c, K2.leaf, 1); ell(c, sx - 3, sy - 3, V.hw * 0.12, V.hw * 0.1); c.fillStyle = shade(K2.leaf, 0.3); c.fill(); dots(c, [[ci - 0.1, cj - 0.1, 0.75], [ci + 0.12, cj, 0.58]], '#ff8fb0'); break; }
        if (nordic) box(c, i + 0.32, j + 0.32, 0.36, 0.36, 0, 0.3, K2.pot);
        else if (steam) { cyl(c, ci, cj, 0, 0.3, 0.2, '#5a3a22', K2.acc); box(c, i + 0.29, j + 0.29, 0.42, 0.42, 0.12, 0.04, K2.trim); }
        else { cyl(c, ci, cj, 0, 0.3, 0.2, K2.top, K2.pot); disc(c, ci, cj, 0.15, 0.21, 'rgba(0,0,0,0)', K2.trim); }
        const [sx, sy] = P(ci, cj, 0.55);
        const leaves = nordic ? [[-0.3, 0.05, -0.6], [0.3, 0.05, 0.6], [0, -0.3, 0]] : [[-0.35, 0.1, -0.5], [0.35, 0.1, 0.5], [0, -0.25, 0], [-0.2, 0.3, -1], [0.2, 0.3, 1]];
        leaves.forEach(([dx, dy, rot]) => { ell(c, sx + dx * V.hw, sy + dy * V.hw, V.hw * (nordic ? 0.24 : 0.17), V.hw * (nordic ? 0.38 : 0.34), rot); fs(c, K2.leaf, 1); });
        if (steam) gear(c, ci, cj, 0.95, 0.09, K2.trim);
        if (tech) dots(c, [[ci, cj - 0.2, 0.9], [ci + 0.2, cj, 0.75], [ci - 0.2, cj + 0.1, 0.8]], '#ffffff');
        break;
      }
    }
  }
  function drawFurn(c, type, i, j, st) {
    const ci = i + 0.5, cj = j + 0.5;
    if (SHADOW) { disc(c, ci, cj + 0.04, 0, FURN_SH[type], '#000', false); return; }
    if (st && FSP[st]) { drawFurnStyled(c, type, i, j, st); return; }
    switch (type) {
      case 'station':
        box(c, i + 0.12, j + 0.12, 0.76, 0.76, 0, 0.3, '#d9a066');
        box(c, i + 0.16, j + 0.16, 0.68, 0.68, 0.3, 0.1, '#ffb3c7');
        c.fillStyle = '#ff7aa8';
        [[0, 0.06, 0.14], [-0.15, -0.12, 0.07], [-0.03, -0.18, 0.07], [0.09, -0.16, 0.07], [0.18, -0.06, 0.07]].forEach(([dx, dy, r]) => {
          const [sx, sy] = P(ci + dx, cj + dy, 0.4); ell(c, sx, sy, r * V.hw, r * V.hh); c.fill();
        });
        break;
      case 'counter':
        box(c, i + 0.06, j + 0.1, 0.88, 0.8, 0, 0.56, '#f3ede4');
        box(c, i + 0.055, j + 0.095, 0.89, 0.81, 0.36, 0.08, '#ff8fb0');
        box(c, i + 0.04, j + 0.08, 0.92, 0.84, 0.56, 0.06, '#fffaf2');
        box(c, i + 0.58, j + 0.16, 0.3, 0.32, 0.62, 0.2, '#9aa0ad');
        face(c, [P(i + 0.6, j + 0.48, 0.92), P(i + 0.86, j + 0.48, 0.92), P(i + 0.86, j + 0.48, 0.8), P(i + 0.6, j + 0.48, 0.8)], '#7cf0a0');
        break;
      case 'chair':
        [[0.26, 0.26], [0.66, 0.26], [0.26, 0.66], [0.66, 0.66]].forEach(([a, b]) => box(c, i + a, j + b, 0.08, 0.08, 0, 0.22, '#4a7fb5'));
        box(c, i + 0.22, j + 0.22, 0.56, 0.56, 0.22, 0.08, '#6aa9e0');
        box(c, i + 0.22, j + 0.22, 0.1, 0.56, 0.3, 0.42, '#5a95cf');
        break;
      case 'bowl':
        cyl(c, ci, cj, 0, 0.12, 0.3, '#b5652e', '#e85d75');
        c.fillStyle = '#7a3a12';
        [[-0.12, -0.04], [0.04, 0.06], [0.12, -0.08], [-0.04, 0.14]].forEach(([dx, dy]) => { const [sx, sy] = P(ci + dx, cj + dy, 0.12); c.fillRect(R(sx), R(sy), 2, 1); });
        break;
      case 'tower':
        box(c, i + 0.1, j + 0.1, 0.8, 0.8, 0, 0.12, '#b48ee0');
        box(c, i + 0.24, j + 0.24, 0.14, 0.14, 0.12, 1.0, '#e6cfa8');
        box(c, i + 0.62, j + 0.6, 0.14, 0.14, 0.12, 0.58, '#e6cfa8');
        box(c, i + 0.4, j + 0.36, 0.5, 0.5, 0.7, 0.08, '#9b7ede');
        box(c, i + 0.1, j + 0.1, 0.52, 0.52, 1.12, 0.08, '#9b7ede');
        { const [sx, sy] = P(i + 0.86, j + 0.4, 0.7); c.fillStyle = '#888'; c.fillRect(R(sx), R(sy), 1, R(V.zu * 0.3)); ell(c, sx + 0.5, sy + V.zu * 0.36, 2.2, 2.2); fs(c, '#ff6b6b', 1); }
        break;
      case 'dogbed': {
        cyl(c, ci, cj, 0, 0.14, 0.44, '#f2dfc0', '#8a5a3a');
        disc(c, ci, cj, 0.14, 0.3, '#fbefdc');
        const [a1, b1] = P(ci + 0.18, cj - 0.22, 0.2), [a2, b2] = P(ci + 0.32, cj - 0.02, 0.2);
        c.beginPath(); c.moveTo(a1, b1); c.lineTo(a2, b2); c.strokeStyle = '#ffffff'; c.lineWidth = 2; c.stroke();
        [[a1, b1], [a2, b2]].forEach(([x, y]) => { ell(c, x, y, 1.6, 1.6); fs(c, '#fff', 1); });
        break;
      }
      case 'plant': {
        box(c, i + 0.32, j + 0.32, 0.36, 0.36, 0, 0.3, '#d9774b');
        const [sx, sy] = P(ci, cj, 0.55);
        [[-0.35, 0.1, -0.5], [0.35, 0.1, 0.5], [0, -0.25, 0], [-0.2, 0.3, -1], [0.2, 0.3, 1]].forEach(([dx, dy, rot]) => { ell(c, sx + dx * V.hw, sy + dy * V.hw, V.hw * 0.17, V.hw * 0.34, rot); fs(c, '#5cb85c', 1); });
        break;
      }
    }
  }
  function furnSprite(type, shadow, st) {
    st = shadow ? '' : st || '';
    return cached('f|' + type + '|' + !!shadow + '|' + st, () => {
      const c = mk(FW, FH);
      withV(FAX, FAY, () => { SHADOW = !!shadow; try { drawFurn(c.getContext('2d'), type, 0, 0, st); } finally { SHADOW = false; } });
      return pixelize(c, { k: st ? 16 : 12 });
    });
  }
  const furnUrl = {};
  D.furnIcon = (type, st) => { const k = type + '|' + (st || ''); return furnUrl[k] || (furnUrl[k] = cropScale(furnSprite(type, false, st), 2)); };

  // 前方矮玻璃牆（每格一段，跟角色一起排深度）
  function glassSprite(side) {
    const S = G.S, gc = G.deco(S, 'glassCol').c, mc = G.deco(S, 'railCol').c;
    return cached('g|' + side + '|' + gc + mc, () => {
      const c = mk(48, 40), x = c.getContext('2d'), [r, g, b] = hexRgb(gc), fill = `rgba(${r},${g},${b},.45)`, edge = shade(gc, -0.4);
      withV(24, 26, () => {
        if (side === 'y') { face(x, [P(0, 0, 0), P(1, 0, 0), P(1, 0, GLASS_H), P(0, 0, GLASS_H)], fill, edge); box(x, 0, -0.06, 1, 0.12, GLASS_H, 0.06, mc); box(x, 0, -0.04, 0.06, 0.08, 0, GLASS_H, mc); }
        else { face(x, [P(0, 0, 0), P(0, 1, 0), P(0, 1, GLASS_H), P(0, 0, GLASS_H)], fill, edge); box(x, -0.06, 0, 0.12, 1, GLASS_H, 0.06, mc); box(x, -0.04, 0, 0.08, 0.06, 0, GLASS_H, mc); }
      });
      return pixelize(c, { k: 8, soft: true });
    });
  }

  // ---------------- 貓狗（不戴天線，用項圈顏色分角色）----------------
  // mode: walk / sit / sleep / eat / play / happy
  function drawPet(c, p, x, y, s, mode) {
    const co = p.coat, vn = co.vn, base = co.b, dark = shade(base, -0.3), light = co.p || shade(base, 0.25);
    const lw = 1;
    c.save(); c.translate(x, y);
    let bob = 0;
    if (mode === 'walk') bob = -Math.abs(Math.sin(p.anim * 9)) * s * 0.15;
    if (mode === 'play') bob = -Math.abs(Math.sin(p.anim * 5)) * s * 0.35;
    if (mode === 'happy') bob = -Math.abs(Math.sin(p.anim * 7)) * s * 0.12;
    c.translate(0, R(bob));
    c.lineJoin = 'round'; c.lineCap = 'round';
    const sleep = mode === 'sleep', cat = p.species === 'cat';
    const sty = co.st || (cat ? 'std' : 'flop');
    // 第 8 輪品種：波斯（大圓臉、小耳、長毛）、暹羅（臉耳腳尾深色、藍眼）、柴犬（白臉頰胸、捲尾）、邊牧（白鼻樑白胸、半垂耳）、哈士奇（白臉罩、藍眼、立耳）
    const persian = cat && sty === 'persian', siam = cat && sty === 'siamese', shiba = !cat && sty === 'shiba', collie = !cat && sty === 'collie', husky = !cat && sty === 'husky';
    const fluffy = sty === 'fluffy' || persian, curl = !cat && (sty === 'curl' || shiba || husky), prick = !cat && sty !== 'flop' && !collie;
    const PT = '#4a3328', WH2 = '#fbf6ee', BLUE = '#3f9cf0';
    // 尾巴
    const wag = Math.sin(p.anim * (cat ? 3 : 14)) * s * (cat ? 0.12 : 0.15);
    c.beginPath();
    if (sleep) { c.moveTo(-s * 0.5, s * 0.45); c.quadraticCurveTo(-s * 0.85, s * 0.55, -s * 0.6, s * 0.65); }
    else if (cat) { c.moveTo(-s * 0.42, s * 0.35); c.quadraticCurveTo(-s * 0.95, s * 0.2 + wag, -s * 0.72, -s * 0.3 + wag); }
    else if (curl) { c.moveTo(-s * 0.4, s * 0.15); c.lineTo(-s * 0.5, s * 0.05); c.arc(-s * 0.5, -s * 0.16, s * 0.2, Math.PI / 2, Math.PI / 2 + Math.PI * 1.8); }
    else { c.moveTo(-s * 0.42, s * 0.2); c.quadraticCurveTo(-s * 0.7, s * 0.05, -s * 0.66 + wag, -s * 0.28); }
    const tw = fluffy ? 1.7 : 1;
    c.strokeStyle = OUT; c.lineWidth = s * (cat ? 0.3 : 0.34) * tw; c.stroke();
    c.strokeStyle = siam ? PT : vn || base; c.lineWidth = s * (cat ? 0.14 : 0.18) * tw; c.stroke();
    // 身體
    if (sleep) ell(c, 0, s * 0.38, s * 0.62, s * 0.3); else ell(c, -s * 0.05, s * 0.28, s * 0.48, s * 0.4);
    fs(c, base, lw);
    if (vn) {   // 拉莫鬍：背上一塊斑
      c.save(); if (sleep) ell(c, 0, s * 0.38, s * 0.62, s * 0.3); else ell(c, -s * 0.05, s * 0.28, s * 0.48, s * 0.4); c.clip();
      if (sleep) ell(c, -s * 0.25, s * 0.14, s * 0.32, s * 0.16); else ell(c, -s * 0.32, s * 0.0, s * 0.26, s * 0.2);
      c.fillStyle = vn; c.fill(); c.restore();
      if (sleep) ell(c, 0, s * 0.38, s * 0.62, s * 0.3); else ell(c, -s * 0.05, s * 0.28, s * 0.48, s * 0.4); c.lineWidth = lw; c.strokeStyle = OUT; c.stroke();
    }
    if (co.sp) { c.fillStyle = co.sp; (sleep ? [[-0.3, 0.2], [0.1, 0.3], [0.35, 0.45]] : [[-0.44, 0.02], [-0.3, 0.32], [0.04, 0.44]]).forEach(([dx, dy]) => c.fillRect(R(dx * s), R(dy * s), 2, 2)); }
    if (co.tb) { c.fillStyle = co.tb; (sleep ? [-0.3, -0.05, 0.2] : [-0.46, -0.32]).forEach(dx => c.fillRect(R(dx * s), R(sleep ? s * 0.18 : -s * 0.04), 1, R(s * 0.36))); if (!sleep) c.fillRect(R(-s * 0.2), R(s * 0.5), R(s * 0.22), 1); }
    if (co.p && !sleep) { ell(c, s * 0.12, s * 0.36, s * 0.2, s * 0.24); c.fillStyle = light; c.fill(); }
    if ((shiba || collie || husky) && !sleep) { ell(c, s * 0.14, s * 0.34, s * 0.22, s * 0.27); c.fillStyle = WH2; c.fill(); }
    if (persian && !sleep) { ell(c, s * 0.16, s * 0.08, s * 0.3, s * 0.2); fs(c, base, lw); }   // 頸毛
    // 前腳
    if (!sleep) {
      const step = mode === 'walk' ? R(Math.sin(p.anim * 9) * s * 0.1) : 0;
      const paw = siam ? PT : (collie || husky || shiba) ? WH2 : light;
      ell(c, s * 0.02 + step, s * 0.62, s * 0.14, s * 0.09); fs(c, paw, lw);
      ell(c, s * 0.3 - step, s * 0.62, s * 0.14, s * 0.09); fs(c, paw, lw);
    }
    // 頭
    const hx = sleep ? s * 0.32 : s * 0.2, hy = sleep ? s * 0.18 : -s * 0.24, hr = s * (persian ? 0.52 : 0.46);
    // 項圈（粉＝服務、綠＝結帳）在頭下面
    ell(c, hx - hr * 0.15, hy + hr * 0.92, hr * 0.62, hr * 0.26); c.fillStyle = p.role === 'service' ? '#ff4f9a' : '#22c06a'; c.fill();
    c.fillStyle = '#ffd34d'; c.fillRect(R(hx + hr * 0.15), R(hy + hr * 1.1), 1, 1);
    // 耳朵：貓 尖耳／折耳（矮、往前折）；狗 立耳／捲尾＝三角立耳
    const EARS = cat && sty === 'fold' ? null
      : persian ? [[[-0.78, -0.42], [-0.66, -1.02], [-0.22, -0.82]], [[0.26, -0.86], [0.62, -1.0], [0.76, -0.4]]]
      : collie ? [[[-0.8, -0.3], [-0.64, -1.0], [-0.12, -0.78]], [[0.12, -0.84], [0.56, -1.02], [0.8, -0.3]]]
      : cat ? [[[-0.74, -0.38], [-0.6, -1.25], [-0.06, -0.82]], [[0.14, -0.86], [0.64, -1.22], [0.78, -0.34]]]
      : prick ? [[[-0.8, -0.3], [-0.62, -1.15], [-0.1, -0.78]], [[0.12, -0.84], [0.62, -1.12], [0.82, -0.3]]] : null;
    if (EARS) {
      EARS.forEach(tri => {
        c.beginPath(); tri.forEach(([ax, ay], i) => (i ? c.lineTo : c.moveTo).call(c, hx + ax * hr, hy + ay * hr)); c.closePath(); fs(c, siam ? PT : vn || base, lw);
        // 邊牧：耳尖往前折
        if (collie) { ell(c, hx + tri[1][0] * hr + hr * 0.14, hy + tri[1][1] * hr + hr * 0.2, hr * 0.17, hr * 0.12, 0.5); fs(c, base, lw); }
      });
    }
    ell(c, hx, hy, hr, hr * 0.92); fs(c, base, lw);
    if (co.p2) { c.save(); ell(c, hx, hy, hr, hr * 0.92); c.clip(); ell(c, hx - hr * 0.45, hy - hr * 0.55, hr * 0.6, hr * 0.5); c.fillStyle = co.p2; c.fill(); c.restore(); ell(c, hx, hy, hr, hr * 0.92); c.lineWidth = lw; c.strokeStyle = OUT; c.stroke(); }
    if (vn) {   // 拉莫鬍：頭罩蓋到眼睛、額頭一道白線往下接白口鼻
      c.save(); ell(c, hx, hy, hr, hr * 0.92); c.clip();
      ell(c, hx - hr * 0.1, hy - hr * 0.5, hr * 1.2, hr * 0.62); c.fillStyle = vn; c.fill();
      c.fillStyle = base; c.fillRect(R(hx + hr * 0.36), R(hy - hr * 0.95), 1, R(hr * 1.0));
      c.restore(); ell(c, hx, hy, hr, hr * 0.92); c.lineWidth = lw; c.strokeStyle = OUT; c.stroke();
    }
    if (cat && sty === 'fold') { [[-0.42, -0.8, 0.5], [0.38, -0.84, -0.5]].forEach(([dx, dy, rot]) => { ell(c, hx + dx * hr, hy + dy * hr, hr * 0.3, hr * 0.17, rot); fs(c, vn || dark, lw); }); }
    if (fluffy) { [[-0.92, 0.25], [-0.82, 0.55]].forEach(([dx, dy]) => { ell(c, hx + dx * hr, hy + dy * hr, hr * 0.22, hr * 0.16); fs(c, base, lw); }); }
    if (co.tb) { c.fillStyle = co.tb; c.fillRect(R(hx - hr * 0.15), R(hy - hr * 0.85), 1, 2); c.fillRect(R(hx + hr * 0.2), R(hy - hr * 0.9), 1, 2); }
    if (!cat && !prick) {
      ell(c, hx - hr * 0.64, hy - hr * 0.02, hr * 0.28, hr * 0.58, 0.35); fs(c, dark, lw);
      ell(c, hx + hr * 0.52, hy - hr * 0.44, hr * 0.2, hr * 0.34, -0.6); fs(c, dark, lw);
    }
    // 品種臉部花紋（畫在頭裡面）
    if (siam || shiba || collie || husky || persian) {
      c.save(); ell(c, hx, hy, hr, hr * 0.92); c.clip();
      if (siam) { ell(c, hx + hr * 0.4, hy + hr * 0.15, hr * 0.62, hr * 0.55); c.fillStyle = PT; c.fill(); }
      if (shiba) { ell(c, hx + hr * 0.45, hy + hr * 0.5, hr * 0.7, hr * 0.42); c.fillStyle = WH2; c.fill(); c.fillRect(R(hx + hr * 0.08), R(hy - hr * 0.42), 1, 1); c.fillRect(R(hx + hr * 0.56), R(hy - hr * 0.44), 1, 1); }
      if (husky) {
        ell(c, hx + hr * 0.4, hy + hr * 0.45, hr * 0.85, hr * 0.5); c.fillStyle = WH2; c.fill();
        c.fillRect(R(hx + hr * 0.36), R(hy - hr * 0.95), 1, R(hr * 0.9));   // 額頭白線
        c.fillRect(R(hx + hr * 0.04), R(hy - hr * 0.46), 2, 1); c.fillRect(R(hx + hr * 0.52), R(hy - hr * 0.48), 2, 1);   // 白眉
      }
      if (collie) { c.fillStyle = WH2; c.fillRect(R(hx + hr * 0.3), R(hy - hr * 1.0), 2, R(hr * 1.0)); ell(c, hx + hr * 0.5, hy + hr * 0.45, hr * 0.5, hr * 0.38); c.fill(); }
      c.restore();
      if (persian) { [[-0.98, 0.22], [-0.9, 0.58], [0.98, 0.5]].forEach(([dx, dy]) => { ell(c, hx + dx * hr, hy + dy * hr, hr * 0.24, hr * 0.17); fs(c, base, lw); }); }
      ell(c, hx, hy, hr, hr * 0.92); c.lineWidth = lw; c.strokeStyle = OUT; c.stroke();
    }
    if (persian) { ell(c, hx + hr * 0.5, hy + hr * 0.3, hr * 0.3, hr * 0.22); c.fillStyle = light; c.fill(); }   // 扁臉：口鼻小、靠內
    else if (!cat || co.p) { ell(c, hx + hr * 0.45, hy + hr * 0.36, hr * (cat ? 0.34 : 0.42), hr * 0.28); c.fillStyle = siam ? shade(PT, 0.15) : (shiba || husky || collie) ? WH2 : cat ? light : (co.p || shade(base, 0.35)); c.fill(); }
    if (vn) { c.fillStyle = vn; c.fillRect(R(hx + hr * 0.5), R(hy + hr * 0.34), 2, 1); c.fillRect(R(hx + hr * 0.84), R(hy + hr * 0.34), 1, 1); }   // 嘴邊拉莫鬍
    // 鼻子、眼睛：對齊像素
    c.fillStyle = cat ? '#ff6f9f' : EYE;
    c.fillRect(R(hx + hr * 0.78), R(hy + hr * 0.12), 1, 1);
    c.fillStyle = siam || husky ? BLUE : EYE;
    [[hx + hr * 0.12, hy - hr * 0.2], [hx + hr * 0.58, hy - hr * 0.22]].forEach(([ex, ey]) => {
      const X = R(ex), Y = R(ey);
      if (sleep) c.fillRect(X - 1, Y + 1, 2, 1);
      else if (mode === 'happy' || mode === 'eat') { c.fillRect(X - 1, Y + 1, 1, 1); c.fillRect(X, Y, 1, 1); c.fillRect(X + 1, Y + 1, 1, 1); }
      else c.fillRect(X, Y, 1, 2); // 方形黑點眼
    });
    c.restore();
  }
  // ---------------- 地球人客人 ----------------
  function drawCust(c, cu, x, y, s, mode) {
    const L = cu.look, lw = 1;
    c.save(); c.translate(x, y);
    let bob = 0;
    if (mode === 'walk') bob = -Math.abs(Math.sin(cu.anim * 8)) * s * 0.1;
    if (mode === 'sit') bob = s * 0.1;
    c.translate(0, R(bob));
    c.lineJoin = 'round'; c.lineCap = 'round';
    const st = mode === 'walk' ? R(Math.sin(cu.anim * 8) * s * 0.1) : 0;
    c.fillStyle = '#4a4458';
    c.fillRect(R(-s * 0.2) + st, R(s * 0.3), 2, R(s * 0.3)); c.fillRect(R(s * 0.06) - st, R(s * 0.3), 2, R(s * 0.3));
    if (L.long) { rr(c, -s * 0.38, -s * 0.62, s * 0.66, s * 0.64, s * 0.2); fs(c, L.hair, lw); }
    rr(c, -s * 0.32, -s * 0.12, s * 0.64, s * 0.52, s * 0.18); fs(c, L.shirt, lw);
    c.strokeStyle = OUT; c.lineWidth = 3;
    const reach = mode === 'pet' ? [s * 0.62, -s * 0.02 + Math.sin(cu.anim * 10) * s * 0.08] : mode === 'pay' ? [s * 0.52, -s * 0.05] : [s * 0.22, s * 0.32];
    c.beginPath(); c.moveTo(s * 0.12, 0); c.lineTo(reach[0], reach[1]); c.stroke();
    c.strokeStyle = L.skin; c.lineWidth = 1.4; c.stroke();
    ell(c, 0, -s * 0.42, s * 0.36, s * 0.34); fs(c, L.skin, lw);
    c.beginPath(); c.arc(0, -s * 0.47, s * 0.38, Math.PI, Math.PI * 2); c.lineTo(s * 0.38, -s * 0.5);
    c.quadraticCurveTo(s * 0.1, -s * 0.6, -s * 0.05, -s * 0.48); c.lineTo(-s * 0.38, -s * 0.34); c.closePath(); fs(c, L.hair, lw);
    c.fillStyle = EYE;
    [[s * 0.1, -s * 0.42], [s * 0.28, -s * 0.43]].forEach(([ex, ey]) => {
      if (mode === 'pet' || cu.happy) c.fillRect(R(ex), R(ey), 1, 1); else c.fillRect(R(ex), R(ey), 1, 2);
    });
    if (cu.angry) { c.fillStyle = '#ff4d4d'; c.fillRect(R(s * 0.06), R(-s * 0.52), 3, 1); }
    c.restore();
  }

  const SW = 32, SH = 40, SAX = 16, SAY = 27;
  const PET_FR = { walk: [0.1, 0.175], play: [0.16, 0.314], happy: [0.13, 0.224], sit: [0.45, 0.5], eat: [0.3, 0.5], sleep: [0.6, 0.5] };
  const CUST_FR = { walk: [0.1, 0.196], pet: [0.1, 0.157] };
  function petSprite(p, mode, f) {
    return cached(`p|${p.species}|${JSON.stringify(p.coat)}|${p.role}|${mode}|${f}`, () => {
      const c = mk(SW, SH);
      drawPet(c.getContext('2d'), { species: p.species, coat: p.coat, role: p.role, anim: f * PET_FR[mode][1] }, SAX, SAY, R(T * 0.36), mode);
      return pixelize(c, { k: 13, keep: [EYE, OUT, '#4a3328', '#fbf6ee', '#3f9cf0'].concat([p.coat.tb, p.coat.sp, p.coat.p2, p.coat.vn].filter(Boolean)) });
    });
  }
  function custSprite(cu, mode, f) {
    const L = cu.look;
    return cached(`c|${L.skin}|${L.hair}|${L.shirt}|${L.long}|${mode}|${f}|${!!cu.angry}`, () => {
      const c = mk(SW, SH);
      drawCust(c.getContext('2d'), { look: L, anim: f * (CUST_FR[mode] ? CUST_FR[mode][1] : 0), angry: cu.angry }, SAX, SAY, R(T * 0.42), mode);
      return pixelize(c, { k: 11, keep: [EYE, OUT] });
    });
  }
  function shadowSprite(w) {
    return cached('sh|' + w, () => { const c = mk(w + 2, 6), x = c.getContext('2d'); ell(x, (w + 2) / 2, 3, w / 2, 1.8); x.fillStyle = '#000'; x.fill(); return pixelize(c, { k: 1 }); });
  }
  function ringSprite() {
    return cached('ring', () => { const c = mk(26, 12), x = c.getContext('2d'); ell(x, 13, 6, 11, 4.5); x.strokeStyle = '#ffd34d'; x.lineWidth = 1.6; x.stroke(); return pixelize(c, { k: 1, keep: ['#ffd34d'] }); });
  }
  function diamondSprite(kind) {
    return cached('dm|' + kind, () => {
      const c = mk(42, 22), x = c.getContext('2d');
      poly(x, [[21, 1], [41, 11], [21, 21], [1, 11]]);
      if (kind === 'grid') { x.strokeStyle = '#6e508c'; x.lineWidth = 1; x.stroke(); return pixelize(c, { k: 1 }); }
      x.fillStyle = { ok: '#5ad17a', bad: '#ff6b6b', sel: '#ffd34d', blue: '#5aa9e6' }[kind] || '#ff6b6b'; x.fill();
      return pixelize(c, { k: 1 });
    });
  }
  D.petIcon = p => cropScale(petSprite(p, 'sit', 0), 3);

  // ---------------- 版面 ----------------
  const UW = G.COLS + G.ROWS + 3.6, UH = 3.4 + (G.COLS + G.ROWS + 2.4) / 2;
  AW = R(UW * HW); AH = R(UH * HW);
  V.ox = R((G.ROWS + 3.1) * HW); V.oy = R(3.2 * HW);
  D.ART = { W: AW, H: AH };
  D.init = function (canvas) {
    cv = canvas; vctx = cv.getContext('2d');
    buf = mk(AW, AH); bctx = buf.getContext('2d'); ctx = bctx;
  };
  // 依可用空間決定整數放大倍率（以實體像素計，確保每個像素一樣大）
  // 第 16 輪：太空銀河底圖（程式產生，給收購戰鬥畫面的空白邊當背景）
  let spaceURL = null;
  D.spaceBg = function () {
    if (spaceURL) return spaceURL;
    const w = 400, h = 225, c = mk(w, h), x = c.getContext('2d'), rand = G.rng(2026);
    const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#0b0820'); g.addColorStop(0.5, '#171037'); g.addColorStop(1, '#0c0a24');
    x.fillStyle = g; x.fillRect(0, 0, w, h);
    const band = t => [t * w, h * 0.85 - t * h * 0.7];   // 銀河帶：左下 → 右上
    const cols = ['rgba(140,90,220,', 'rgba(80,120,230,', 'rgba(230,110,190,', 'rgba(90,200,220,'];
    for (let i = 0; i < 46; i++) {
      const [bx, by] = band(rand()), ox = (rand() - 0.5) * 60, oy = (rand() - 0.5) * 50, r = 18 + rand() * 46;
      const rg = x.createRadialGradient(bx + ox, by + oy, 0, bx + ox, by + oy, r), col = cols[Math.floor(rand() * cols.length)];
      rg.addColorStop(0, col + (0.10 + rand() * 0.12) + ')'); rg.addColorStop(1, col + '0)');
      x.fillStyle = rg; x.fillRect(bx + ox - r, by + oy - r, r * 2, r * 2);
    }
    for (let i = 0; i < 900; i++) {   // 銀河帶裡密密的小星
      const [bx, by] = band(rand()), d = (rand() + rand() + rand() - 1.5) * 34;
      x.fillStyle = `rgba(255,255,255,${0.25 + rand() * 0.5})`; x.fillRect(R(bx + d * 0.6), R(by + d), 1, 1);
    }
    for (let i = 0; i < 260; i++) {   // 散星
      const v = rand(); x.fillStyle = v > 0.9 ? '#ffe9a8' : v > 0.8 ? '#a8d4ff' : `rgba(255,255,255,${0.35 + rand() * 0.6})`;
      x.fillRect(R(rand() * w), R(rand() * h), 1, 1);
    }
    for (let i = 0; i < 14; i++) {   // 十字亮星
      const sx = R(rand() * w), sy = R(rand() * h); x.fillStyle = '#ffffff';
      x.fillRect(sx, sy - 1, 1, 3); x.fillRect(sx - 1, sy, 3, 1);
      if (i % 3 === 0) { x.fillStyle = 'rgba(255,255,255,.55)'; x.fillRect(sx, sy - 2, 1, 1); x.fillRect(sx, sy + 2, 1, 1); x.fillRect(sx - 2, sy, 1, 1); x.fillRect(sx + 2, sy, 1, 1); }
    }
    // 遠方的小行星（右下）與小月亮（左上）
    const planet = (px, py, r, a, b) => { const pg = x.createRadialGradient(px - r * 0.4, py - r * 0.4, 1, px, py, r); pg.addColorStop(0, a); pg.addColorStop(1, b); x.fillStyle = pg; x.beginPath(); x.arc(px, py, r, 0, Math.PI * 2); x.fill(); };
    planet(352, 182, 13, '#f3a6c8', '#6b3a8a');
    x.strokeStyle = 'rgba(255,220,170,.75)'; x.lineWidth = 1.5; x.beginPath(); x.ellipse(352, 182, 22, 5, -0.35, 0, Math.PI * 2); x.stroke();
    planet(352, 182, 13, 'rgba(0,0,0,0)', 'rgba(0,0,0,0)');
    planet(46, 34, 6, '#cfe8ff', '#4a6aa8');
    spaceURL = pixelize(c, { k: 24 }).toDataURL();
    return spaceURL;
  };
  // fill：桌機世界地圖不取整數倍，直接撐滿（第 16 輪：拉大視窗不會留一大圈空白）
  D.layout = function (w, h, mobile, zoom, fill) {
    const dpr = Math.min(3, window.devicePixelRatio || 1);
    // 第 28 輪：手機整張塞進主畫面（不再左右捲動），雙指放大改用 CSS 縮放；zoom＝放大倍率，畫布解析度跟著提高才不糊
    if (mobile) {
      const css = Math.max(0.3, Math.min(w / AW, h / AH));
      K = Math.max(1, Math.min(Math.round(css * dpr * Math.max(1, zoom || 1)), Math.floor(4096 / Math.max(AW, AH))));
      cv.width = R(AW * K); cv.height = R(AH * K);
      cv.style.width = AW * css + 'px'; cv.style.height = AH * css + 'px';
      vctx = cv.getContext('2d');
      return { cssW: AW * css, cssH: AH * css, unit: css };
    }
    const fit = Math.min(w / AW, mobile ? Infinity : h / AH) * dpr;
    K = mobile ? Math.max(2, R(fit)) + (zoom || 0) : fill ? Math.max(1, fit) : Math.max(1, Math.floor(fit));   // zoom：手機放大級數（每級 +1 倍像素）
    cv.width = R(AW * K); cv.height = R(AH * K);
    const cssW = cv.width / dpr, cssH = cv.height / dpr;
    cv.style.width = cssW + 'px'; cv.style.height = cssH + 'px';
    vctx = cv.getContext('2d');
    return { cssW, cssH, unit: K / dpr };
  };
  D.toWorld = function (clientX, clientY) {
    const r = cv.getBoundingClientRect();
    const ax = (clientX - r.left) * AW / r.width, ay = (clientY - r.top) * AH / r.height;
    const a = (ax - V.ox) / V.hw, b = (ay - V.oy) / V.hh;
    return { x: (a + b) / 2 - 0.5, y: (b - a) / 2 - 0.5 };
  };

  // ---------------- 每幀繪製 ----------------
  function petMode(p) {
    if (p.moving) return 'walk';
    const f = G.sim.byId(p.target);
    if (p.state === 'floor') return 'sleep';
    if (p.state === 'rest' && f) {
      if (f.type === 'bowl') return 'eat';
      if (f.type === 'tower') return p.fatigue > 55 ? 'play' : 'sleep';
      return 'sleep';
    }
    if (p.state === 'post' && f && f.type === 'station') {
      const cu = G.sim.custById(f.cust);
      if (cu && cu.state === 'petting') return 'happy';
    }
    return 'sit';
  }
  function custMode(c) {
    if (c.moving) return 'walk';
    if (c.state === 'petting') return 'pet';
    if (c.state === 'paying') return 'pay';
    if (c.state === 'chair') return 'sit';
    return 'stand';
  }
  const onFurn = a => !a.moving && G.sim.furnAt(Math.round(a.x), Math.round(a.y));
  const zOf = a => { const f = onFurn(a); return f ? FURN_Z[f.type] || 0 : 0; };
  const feet = a => at(a.x, a.y, zOf(a));
  D.artPos = a => { const [x, y] = feet(a); return [x / AW, (y - 10) / AH]; };   // 第 23 輪：試營運鏡頭跟拍
  const PET_UP = R(T * 0.12), CUST_UP = R(T * 0.2);

  function blit(img, x, y, flip) {
    x = R(x); y = R(y);
    if (!flip) { ctx.drawImage(img, x, y); return; }
    ctx.save(); ctx.translate(x + img.width, y); ctx.scale(-1, 1); ctx.drawImage(img, 0, 0); ctx.restore();
  }
  function bar(x, y, w, v, color) {
    x = R(x - w / 2); y = R(y);
    ctx.fillStyle = OUT; ctx.fillRect(x - 1, y - 1, w + 2, 4);
    ctx.fillStyle = '#2a2040'; ctx.fillRect(x, y, w, 2);
    ctx.fillStyle = color; ctx.fillRect(x, y, R(w * Math.max(0, Math.min(1, v))), 2);
  }
  function icon(name, x, y) { const s = iconSprite(name); blit(s, x - s.width / 2, y - s.height / 2); }
  const fatColor = v => (v < 0.5 ? '#5ad17a' : v < 0.8 ? '#f2c94c' : '#ff6b6b');

  D.render = function (now) {
    const S = G.S;
    if (!S || !buf) return;
    const t = now / 1000;
    if (roomKey !== roomKeyOf(S) || !roomC) buildRoom();
    ctx = bctx; ctx.imageSmoothingEnabled = false;
    ctx.globalAlpha = 1;
    ctx.clearRect(0, 0, AW, AH);
    ctx.drawImage(roomC, 0, 0);
    ctx.fillStyle = '#ffffff';
    stars.forEach(([x, y, ph]) => { if (Math.sin(t * 2.2 + ph) > -0.2) ctx.fillRect(x, y, 1, 1); });

    // 建造模式：網格與預覽
    const tileAt = (x, y) => { const [sx, sy] = P(x, y, 0); return [sx - 21, sy - 1]; };
    if (D.showGrid) { ctx.globalAlpha = 0.35; for (let y = 0; y < G.ROWS; y++) for (let x = 0; x < G.COLS; x++) blit(diamondSprite('grid'), ...tileAt(x, y)); }
    ctx.globalAlpha = 1;
    const hv = D.hover;
    if (hv && hv.x >= 0 && hv.y >= 0 && hv.x < G.COLS && hv.y < G.ROWS) { ctx.globalAlpha = 0.5; blit(diamondSprite(hv.ok ? 'ok' : 'bad'), ...tileAt(hv.x, hv.y)); ctx.globalAlpha = 1; }

    // 家具影子（先畫，永遠在地上）
    ctx.globalAlpha = 0.2;
    S.furn.forEach(f => { const [x, y] = P(f.x, f.y, 0); blit(furnSprite(f.type, true), x - FAX, y - FAY); });
    ctx.globalAlpha = 1;

    // 深度排序：x+y 越大越前面
    const list = [];
    S.furn.forEach(f => list.push({ k: f.x + f.y, d: () => { const [x, y] = P(f.x, f.y, 0); blit(furnSprite(f.type, false, f.st), x - FAX, y - FAY); } }));
    if (hv && (hv.ok || hv.pin) && hv.type && hv.type !== 'remove') { const ht = G.sim.toolOf(hv.type); list.push({ k: hv.x + hv.y + 0.01, d: () => { ctx.globalAlpha = hv.ok ? (hv.pin ? 0.75 : 0.6) : 0.3; const [x, y] = P(hv.x, hv.y, 0); blit(furnSprite(ht.type, false, ht.st), x - FAX, y - FAY); ctx.globalAlpha = 1; } }); }
    for (let i = 0; i < G.COLS; i++) if (i !== G.DOOR.x) list.push({ k: i + G.ROWS - 0.45, d: () => { const [x, y] = P(i, G.ROWS, 0); blit(glassSprite('y'), x - 24, y - 26); } });
    for (let i = 0; i < G.ROWS; i++) list.push({ k: G.COLS + i - 0.45, d: () => { const [x, y] = P(G.COLS, i, 0); blit(glassSprite('x'), x - 24, y - 26); } });
    const crowd = !S.build;   // 建構模式：不畫貓狗客人
    if (crowd) S.pets.forEach(p => list.push({ k: p.x + p.y + 0.02, d: () => {
      const [x, y] = feet(p), m = petMode(p), fr = PET_FR[m];
      ctx.globalAlpha = 0.22; blit(shadowSprite(12), x - 7, y); ctx.globalAlpha = 1;
      if (G.UI && G.UI.sel === p.id) blit(ringSprite(), x - 13, y - 4);
      blit(petSprite(p, m, Math.floor(p.anim / fr[0]) % 4), x - SAX, y - PET_UP - SAY, (p.face || 1) < 0);
    } }));
    if (crowd) S.custs.forEach(c => list.push({ k: c.x + c.y + 0.01, d: () => {
      const [x, y] = feet(c), m = custMode(c), fr = CUST_FR[m];
      ctx.globalAlpha = 0.22; blit(shadowSprite(10), x - 6, y); ctx.globalAlpha = 1;
      blit(custSprite(c, m, fr ? Math.floor(c.anim / fr[0]) % 4 : 0), x - SAX, y - CUST_UP - SAY, (c.face || 1) < 0);
    } }));
    list.sort((a, b) => a.k - b.k).forEach(e => e.d());

    // 狀態條與圖示
    if (crowd) S.pets.forEach(p => {
      const [x, y0] = feet(p), y = y0 - PET_UP;
      bar(x, y - 17, 12, p.fatigue / G.TIRED, fatColor(p.fatigue / G.TIRED));
      const m = petMode(p);
      const ic = m === 'sleep' ? (p.state === 'floor' ? 'sweat' : 'zzz') : m === 'eat' ? 'food' : m === 'play' ? 'yarn' : null;
      if (ic) icon(ic, x + 10, y - 16 + R(Math.sin(p.anim * 3)));
    });
    S.custs.forEach(c => {
      if (c.state === 'leave' || c.state === 'enter') return;
      const [x, y0] = feet(c), y = y0 - CUST_UP;
      if (c.state === 'petting') bar(x, y - 21, 12, c.sat / 100, '#ff7aa8');
      else if (c.state === 'paying') { bar(x, y - 21, 12, c.payT, '#3ddc84'); icon('card', x + 11, y - 20); }
      else {
        const v = c.pat / c.maxPat;
        bar(x, y - 21, 12, v, v > 0.5 ? '#9be7ff' : v > 0.25 ? '#f2c94c' : '#ff6b6b');
        if (c.state !== 'queue') icon(c.pref === 'cat' ? 'cat' : c.pref === 'dog' ? 'dog' : 'heart', x + 11, y - 20);
      }
    });
    // 飄字／飄圖示
    G.FX.forEach(e => {
      const k = e.t / e.life, [x, y0] = at(e.x, e.y, 0), y = y0 - 10 - k * 14;
      ctx.globalAlpha = k > 0.7 ? (1 - k) / 0.3 : 1;
      const spr = ICONS[e.text] ? iconSprite(e.text) : textSprite(e.text, e.color || '#ffffff');
      blit(spr, x - spr.width / 2, y - spr.height / 2);
      ctx.globalAlpha = 1;
    });

    // 放大到畫面
    vctx.setTransform(1, 0, 0, 1, 0, 0);
    vctx.imageSmoothingEnabled = false;
    vctx.clearRect(0, 0, cv.width, cv.height);
    vctx.drawImage(buf, 0, 0, AW * K, AH * K);
    // 招牌文字（高解析度、斜貼牆面）
    signs.forEach(s => {
      const [x, y] = P(s.along, 0, s.z);
      vctx.save(); vctx.translate(x * K, y * K); vctx.transform(1, 0.5, 0, 1, 0, 0);
      vctx.font = `bold ${R(s.size * K)}px ${FONT}`; vctx.textAlign = 'center'; vctx.textBaseline = 'middle';
      vctx.fillStyle = s.color;
      const off = s.icon ? s.size * K * 0.7 : 0;
      const label = s.owner ? MeowI18n.shopTitle(s.owner) : trCanvas(s.text);
      const maxWidth = 100 * K;
      vctx.fillText(label, off, K, maxWidth);
      if (s.icon) {
        const ic = iconSprite(s.icon), tw = Math.min(maxWidth, vctx.measureText(label).width);
        vctx.drawImage(ic, -tw / 2 + off - ic.width * K * 1.1, -ic.height * K / 2, ic.width * K, ic.height * K);
      }
      vctx.restore();
    });
    if (S.build) {   // 建構模式橫幅
      const bw = 150 * K, bh = 16 * K, bx = (AW * K - bw) / 2, by = 5 * K;
      vctx.fillStyle = 'rgba(40,30,70,0.82)'; vctx.fillRect(bx, by, bw, bh);
      vctx.font = `bold ${R(9 * K)}px ${FONT}`; vctx.textAlign = 'center'; vctx.textBaseline = 'middle';
      vctx.fillStyle = '#ffd36b'; vctx.fillText(trCanvas('建構模式・暫停營業'), AW * K / 2, by + bh / 2 + K * 0.5);
    }
  };

  // ================= 世界地圖（第 8 輪）=================
  // 等距圓柱投影：經度 -80～156、緯度 75～-71，每度 2 像素
  // 第 13 輪：加了美洲西岸、夏威夷 → 地圖改成經度 -172～178 全幅（橫向 1.35、縱向 1.85 px／度）
  // 第 16 輪：往下畫到南極點（南極大陸要放關卡）→ 縱向改 1.72 px／度（緯度 80～-90）
  const mapXY = (lon, lat) => [R((lon + 172) * 1.35), R((80 - lat) * 1.72)];
  D.mapXY = mapXY;
  let mapC = null;
  function buildMap() {
    mapC = mk(AW, AH); const c = mapC.getContext('2d');
    const SEA = '#2d5d8f';
    c.fillStyle = SEA; c.fillRect(0, 0, AW, AH);
    const rand = G.rng(7);
    c.fillStyle = '#4a7fb5';
    for (let i = 0; i < 160; i++) c.fillRect(R(rand() * AW), R(rand() * AH), 3, 1);
    // 經緯線
    c.fillStyle = 'rgba(255,255,255,.07)';
    for (let lon = -150; lon <= 150; lon += 30) c.fillRect(mapXY(lon, 0)[0], 0, 1, AH);
    for (let lat = -60; lat <= 60; lat += 30) c.fillRect(0, mapXY(0, lat)[1], AW, 1);
    const shape = pts => { c.beginPath(); pts.forEach(([lo, la], i) => { const [x, y] = mapXY(lo, la); if (i) c.lineTo(x, y); else c.moveTo(x, y); }); c.closePath(); };
    const lands = G.WORLD.land.concat([G.TAIWAN]);
    // 先畫一圈沙灘描邊，再填陸地，最後挖內海
    lands.forEach(pts => { shape(pts); c.lineWidth = 3; c.strokeStyle = '#f1e2c8'; c.stroke(); });
    lands.forEach(pts => { shape(pts); c.fillStyle = '#7bc96f'; c.fill(); });
    G.WORLD.sea.forEach(pts => { shape(pts); c.fillStyle = SEA; c.fill(); });
    // 沙漠、雪地、森林色塊（剪在陸地裡）
    c.save(); c.beginPath();
    lands.forEach(pts => pts.forEach(([lo, la], i) => { const [x, y] = mapXY(lo, la); if (i) c.lineTo(x, y); else c.moveTo(x, y); }));
    c.clip('nonzero');
    const blob = (lon, lat, rx, ry, col) => { const [x, y] = mapXY(lon, lat); ell(c, x, y, rx, ry); c.fillStyle = col; c.fill(); };
    [[10, 24, 30, 10], [45, 23, 12, 8], [130, -25, 18, 10], [105, 42, 20, 7], [-110, 33, 8, 5]].forEach(([lo, la, rx, ry]) => blob(lo, la, rx, ry, '#e2cf8f'));
    [[100, 65, 60, 12], [-100, 62, 40, 10], [-40, 74, 20, 12]].forEach(([lo, la, rx, ry]) => blob(lo, la, rx, ry, '#e8f1f2'));
    [[-60, -5, 16, 10], [20, 0, 10, 8], [110, 0, 12, 6]].forEach(([lo, la, rx, ry]) => blob(lo, la, rx, ry, '#4fae5e'));
    c.restore();
    G.WORLD.sea.forEach(pts => { shape(pts); c.fillStyle = SEA; c.fill(); });
    // 南極大陸：冰原＋冰棚＋山脈＋冰縫
    G.WORLD.ice.forEach(pts => { shape(pts); c.lineWidth = 3; c.strokeStyle = '#a9d3ea'; c.stroke(); c.fillStyle = '#eef6f9'; c.fill(); });
    c.save(); G.WORLD.ice.forEach(pts => { shape(pts); }); c.clip();
    [[-170, -84, 26, 5], [-45, -83, 16, 4], [70, -76, 10, 3]].forEach(([lo, la, rx, ry]) => { const [x, y] = mapXY(lo, la); ell(c, x, y, rx, ry); c.fillStyle = '#d7ebf4'; c.fill(); });   // 冰棚（羅斯、威德爾、艾默里）
    c.fillStyle = '#b8cfdc';
    for (let lo = -175; lo <= 175; lo += 3) { const la = -82 + Math.sin(lo / 23) * 2.5; const [x, y] = mapXY(lo, la); if (lo > 150 || lo < -150 || (lo > 0 && lo < 60)) { c.fillRect(x, y, 2, 1); c.fillRect(x + 1, y - 1, 1, 1); } }   // 橫貫南極山脈
    const rr = G.rng(11); c.fillStyle = '#c8dfeb';
    for (let i = 0; i < 70; i++) { const [x, y] = mapXY(-178 + rr() * 356, -70 - rr() * 18); c.fillRect(x, y, 2 + R(rr() * 3), 1); }   // 冰縫
    c.restore();
    pixelize(mapC, { k: 16 });
  }
  D.renderMap = function (now, selId) {
    const S = G.S;
    if (!S || !buf) return;
    if (!mapC) buildMap();
    ctx = bctx; ctx.imageSmoothingEnabled = false; ctx.globalAlpha = 1;
    ctx.drawImage(mapC, 0, 0);
    const t = now / 1000, labels = [];
    const mark = (lon, lat, ic, sel, owned) => {
      const [x, y] = mapXY(lon, lat);
      if (sel && Math.floor(t * 3) % 2 === 0) blit(ringSprite(), x - 13, y - 1);
      icon(ic, x, y - 4);
      if (owned) icon('flag', x + 5, y - 11);
      return [x, y];
    };
    const [hx, hy] = mark(G.HOME.lon, G.HOME.lat, 'houseH', false);
    icon('star', hx, hy - 15 + R(Math.sin(t * 3)));
    labels.push({ x: hx, y: hy + 7, text: '台北本店', color: '#e8dcff' });
    G.RIVALS.forEach(r => {
      const w = S.world.shops[r.id];
      const [x, y] = mark(r.lon, r.lat, w.owned ? 'houseG' : 'houseR', r.id === selId, w.owned);
      const text = w.owned ? r.city : `${r.city} Lv${r.lvl}`, color = w.owned ? '#ffd34d' : '#ffffff';
      // lab：標籤放左邊／右邊（北部店家太擠）
      if (r.lab === 'l') labels.push({ x: x - 7, y: y - 7, text, color, align: 'right' });
      else if (r.lab === 'r') labels.push({ x: x + 7, y: y - 7, text, color, align: 'left' });
      else labels.push({ x, y: y + 7, text, color });
    });
    { const [ax, ay] = mapXY(0, -81); labels.push({ x: ax + 26, y: ay - 3, text: '南極大陸', color: '#bfe6ff' }); }
    { const [cx, cy] = D.abyssMark(now, selId === 'abyss'); labels.push({ x: cx - 17, y: cy - 16, text: G.ABYSS.name, color: '#d7b8ff', align: 'right' }); }   // 第 27 輪
    vctx.setTransform(1, 0, 0, 1, 0, 0); vctx.imageSmoothingEnabled = false;
    vctx.drawImage(buf, 0, 0, AW * K, AH * K);
    vctx.font = `bold ${R(5.2 * K)}px ${FONT}`; vctx.textAlign = 'center'; vctx.textBaseline = 'top';
    vctx.lineJoin = 'round'; vctx.lineWidth = Math.max(2, K * 1.2); vctx.strokeStyle = '#1d1840';
    labels.forEach(l => { vctx.textAlign = l.align || 'center'; vctx.strokeText(trCanvas(l.text), l.x * K, l.y * K); vctx.fillStyle = l.color; vctx.fillText(trCanvas(l.text), l.x * K, l.y * K); });
  };
  D.pickRivalAt = function (clientX, clientY) {
    const r = cv.getBoundingClientRect(), mx = (clientX - r.left) * AW / r.width, my = (clientY - r.top) * AH / r.height;
    let best = null, bd = 11;
    G.RIVALS.forEach(rv => { const [x, y] = mapXY(rv.lon, rv.lat); const d = Math.hypot(x - mx, y - 4 - my); if (d < bd) { bd = d; best = rv; } });
    return best;
  };

  // ================= 戰場（九宮格對九宮格）=================
  // 戰場畫在一半大小的畫布，再放大 2 倍 → 角色看起來比店裡大
  const BW = AW / 2, BH = AH / 2;
  const BVW = { hw: HW, hh: HW / 2, zu: HW * 1.2, ox: 158, oy: 36 };
  let bbuf = null, bbctx = null, fieldC = null;
  // 第 5 輪：每邊 2 列 × 3 排。我方在左下（y 4＝前列、5＝後列），對手在右上（y 1＝前列、0＝後列）；x＝排（0 上～2 下）
  const cellWorld = (side, col, row) => (side === 0 ? [row, 4 + col] : [row, 1 - col]);
  D.cellWorld = cellWorld;
  function buildField() {
    fieldC = mk(BW, BH); const c = fieldC.getContext('2d');
    const keep = V; V = BVW;
    // 第 8 輪：深灰黑地板、拿掉周圍雜物，讓角色和格子更清楚
    c.fillStyle = '#16161a'; c.fillRect(0, 0, BW, BH);
    for (let y = -8; y < 14; y++) for (let x = -8; x < 12; x++) {
      const n = (x * 7 + y * 13 + 40) % 5;
      face(c, [P(x, y, 0), P(x + 1, y, 0), P(x + 1, y + 1, 0), P(x, y + 1, 0)], n === 0 ? '#2b2b31' : (x + y) % 2 ? '#26262b' : '#212125', '#1a1a1e');
    }
    // 雙方九宮格框
    [[0, '#3f7fd0'], [1, '#d04545']].forEach(([side, col]) => {
      for (let cl = 0; cl < 2; cl++) for (let r = 0; r < 3; r++) {
        const [x, y] = cellWorld(side, cl, r);
        poly(c, [P(x + 0.05, y + 0.05, 0), P(x + 0.95, y + 0.05, 0), P(x + 0.95, y + 0.95, 0), P(x + 0.05, y + 0.95, 0)]);
        c.strokeStyle = col; c.lineWidth = 1.2; c.stroke();
      }
    });
    V = keep;
    pixelize(fieldC, { k: 18 });
  }
  // sc = { units, highlight:[{side,row,lane,kind,alpha}], actor:{side,cell,lunge}, flash:Set, fx:[{wx,wy,text,color,k}], bursts:[{wx,wy,color,k}], banner, names }
  D.renderBattle = function (now, sc) {
    if (!buf) return;
    if (!bbuf) { bbuf = mk(BW, BH); bbctx = bbuf.getContext('2d'); }
    if (!fieldC) buildField();
    const keepV = V; V = BVW; ctx = bbctx;
    ctx.imageSmoothingEnabled = false; ctx.globalAlpha = 1;
    ctx.drawImage(fieldC, 0, 0);
    (sc.highlight || []).forEach(h => {
      const [x, y] = cellWorld(h.side, h.col, h.row), [sx, sy] = P(x, y, 0);
      ctx.globalAlpha = h.alpha || 0.45; blit(diamondSprite(h.kind || 'sel'), sx - 21, sy - 1);
    });
    ctx.globalAlpha = 1;
    const list = sc.units.map(u => {
      const [x, y] = cellWorld(u.side, u.col, u.row);
      let wx = x + 0.5, wy = y + 0.5;
      if (sc.actor && sc.actor.side === u.side && sc.actor.cell === u.cell) { const d = sc.actor.lunge * 0.5; wy += u.side === 0 ? -d : d; }
      return { u, wx, wy };
    }).sort((a, b) => a.wx + a.wy - (b.wx + b.wy));
    list.forEach(({ u, wx, wy }) => {
      const [sx, sy] = P(wx, wy, 0);
      ctx.globalAlpha = 0.22; blit(shadowSprite(12), sx - 7, sy); ctx.globalAlpha = 1;
      if (u.hp <= 0) { ctx.globalAlpha = 0.45; blit(petSprite(u, 'sleep', 0), sx - SAX, sy - PET_UP - SAY, u.side === 1); ctx.globalAlpha = 1; return; }
      if (sc.flash && sc.flash.has(u.side + ':' + u.cell) && Math.floor(now / 70) % 2) return;
      const f = Math.floor((now / 1000 + u.cell * 0.37) / PET_FR.sit[0]) % 4;
      blit(petSprite(u, sc.actor && sc.actor.side === u.side && sc.actor.cell === u.cell ? 'happy' : 'sit', f), sx - SAX, sy - PET_UP - SAY, u.side === 1);
    });
    list.forEach(({ u, wx, wy }) => {
      if (u.hp <= 0) return;
      const [sx, sy] = P(wx, wy, 0), y = sy - PET_UP;
      bar(sx + 2, y - 18, 14, u.hp / u.maxHp, u.side === 0 ? '#5ad17a' : '#ff6b6b');
      icon('el_' + u.el, sx - 9, y - 17);
      Object.keys(u.st || {}).forEach((k, i) => icon('st_' + k, sx - 4 + i * 5, y - 23));
    });
    (sc.bursts || []).forEach(b => {
      const [sx, sy] = P(b.wx, b.wy, 0);
      ctx.save(); ctx.globalAlpha = b.k > 0.6 ? (1 - b.k) / 0.4 : 1;
      hitFx(b.fx, sx, sy - 12, b.k, b.color);
      ctx.restore();
    });
    (sc.fx || []).forEach(e => {
      const [sx, sy] = P(e.wx, e.wy, 0), spr = ICONS[e.text] ? iconSprite(e.text) : textSprite(e.text, e.color);
      ctx.globalAlpha = e.k > 0.7 ? (1 - e.k) / 0.3 : 1;
      blit(spr, sx - spr.width / 2, sy - 34 - e.k * 10);
      ctx.globalAlpha = 1;
    });
    V = keepV; ctx = bctx;
    vctx.setTransform(1, 0, 0, 1, 0, 0); vctx.imageSmoothingEnabled = false;
    vctx.drawImage(bbuf, 0, 0, BW * 2 * K, BH * 2 * K);
    const S2 = 2 * K;
    vctx.textAlign = 'center'; vctx.lineJoin = 'round';
    if (sc.names) {
      vctx.font = `bold ${R(3.6 * S2)}px ${FONT}`; vctx.textBaseline = 'top'; vctx.lineWidth = Math.max(2, S2 * 0.9); vctx.strokeStyle = '#1d1840';
      list.forEach(({ u, wx, wy }) => {
        V = BVW; const [sx, sy] = P(wx, wy, 0); V = keepV;
        const txt = `${u.name} Lv${u.lvl}`;
        vctx.strokeText(trCanvas(txt), sx * S2, (sy + 4) * S2); vctx.fillStyle = u.side === 0 ? '#cfe6ff' : '#ffd0d0'; vctx.fillText(trCanvas(txt), sx * S2, (sy + 4) * S2);
      });
    }
    if (sc.mystery) {   // 第 27 輪：南極深淵出戰準備——對面看不到是什麼
      V = BVW; const [mx, my] = P(1.5, 0.5, 0.4); V = keepV;
      vctx.font = `bold ${R(16 * S2)}px ${FONT}`; vctx.textBaseline = 'middle'; vctx.lineWidth = Math.max(3, S2 * 1.6); vctx.strokeStyle = '#1d1840';
      const bob = Math.sin(now / 400) * S2;
      vctx.strokeText('???', mx * S2, my * S2 + bob); vctx.fillStyle = '#d7b8ff'; vctx.fillText('???', mx * S2, my * S2 + bob);
    }
    if (sc.banner) {
      vctx.font = `bold ${R(7 * S2)}px ${FONT}`; vctx.textBaseline = 'middle';
      const w = vctx.measureText(trCanvas(sc.banner)).width + 16 * K, x = Math.max(w / 2 + 4 * K, 72 * S2), y = 12 * S2;
      vctx.fillStyle = 'rgba(29,24,64,.88)'; vctx.fillRect(x - w / 2, y - 7 * S2, w, 14 * S2);
      vctx.strokeStyle = sc.bannerColor || '#ffd34d'; vctx.lineWidth = K; vctx.strokeRect(x - w / 2, y - 7 * S2, w, 14 * S2);
      vctx.fillStyle = sc.bannerColor || '#ffd34d'; vctx.fillText(trCanvas(sc.banner), x, y + K * 0.5);
      if (sc.combo) {   // 組合技
        vctx.font = `bold ${R(5.5 * S2)}px ${FONT}`;
        const w2 = vctx.measureText(trCanvas(sc.combo)).width + 12 * K, y2 = y + 13 * S2;
        vctx.fillStyle = '#ff4f9a'; vctx.fillRect(x - w2 / 2, y2 - 5 * S2, w2, 10 * S2);
        vctx.fillStyle = '#ffffff'; vctx.fillText(trCanvas(sc.combo), x, y2 + K * 0.5);
      }
    }
  };

  // ---- 第 9 輪：屬性攻擊特效（cx,cy＝目標身體中心，k：0→1）----
  function hitFx(kind, cx, cy, k, color) {
    const c = ctx, line = (x1, y1, x2, y2, w, col) => { c.strokeStyle = col; c.lineWidth = w; c.beginPath(); c.moveTo(R(x1), R(y1)); c.lineTo(R(x2), R(y2)); c.stroke(); };
    c.lineCap = 'round';
    if (kind === 'claw') {          // 三道抓痕，一道一道劃下去
      for (let i = 0; i < 3; i++) {
        const t = Math.min(1, Math.max(0, k * 3.2 - i * 0.45)); if (!t) continue;
        const x0 = cx - 7 + i * 4, y0 = cy - 8;
        line(x0, y0, x0 + 6 * t, y0 + 15 * t, 3, '#7a1010'); line(x0, y0, x0 + 6 * t, y0 + 15 * t, 1.4, '#ff6b6b');
      }
    } else if (kind === 'fang') {   // 上下兩排牙咬合
      const g = Math.max(0, 7 * (1 - Math.min(1, k * 2.5)));
      [[-1, cy - 3 - g], [1, cy + 3 + g]].forEach(([d, y]) => {
        c.fillStyle = '#fffaf2'; c.strokeStyle = '#3b2a35'; c.lineWidth = 1;
        for (let i = -2; i <= 2; i++) { c.beginPath(); c.moveTo(cx + i * 3 - 1.5, y); c.lineTo(cx + i * 3 + 1.5, y); c.lineTo(cx + i * 3, y - d * 4); c.closePath(); c.fill(); c.stroke(); }
      });
      if (k > 0.4) { c.fillStyle = '#ff9f43'; for (let i = 0; i < 6; i++) { const a = i * 1.05; c.fillRect(R(cx + Math.cos(a) * (6 + k * 8)), R(cy + Math.sin(a) * (4 + k * 6)), 2, 2); } }
    } else if (kind === 'bone') {   // 骨頭砸下＋裂痕
      const y = cy - 14 * (1 - Math.min(1, k * 3));
      c.save(); c.translate(cx, y); c.rotate(k * 4); c.fillStyle = '#f4efe0'; c.strokeStyle = '#3b2a35'; c.lineWidth = 1;
      c.fillRect(-5, -1, 10, 2); [[-5, -2], [-5, 1], [5, -2], [5, 1]].forEach(([x, yy]) => { c.beginPath(); c.arc(x, yy + 0.5, 1.8, 0, 7); c.fill(); });
      c.restore();
      if (k > 0.3) { const t = Math.min(1, (k - 0.3) * 3); [[-1, -1], [1, -0.6], [0.4, 1], [-0.8, 0.8]].forEach(([dx, dy]) => line(cx, cy, cx + dx * 9 * t, cy + dy * 7 * t, 1, '#ffffff')); }
    } else if (kind === 'voice') {  // 擴散音波圈
      c.strokeStyle = '#ffd34d'; c.lineWidth = 1.5;
      for (let i = 0; i < 3; i++) { const t = k * 1.4 - i * 0.2; if (t <= 0 || t > 1) continue; ell(c, cx, cy, 3 + t * 14, (3 + t * 14) * 0.6); c.stroke(); }
    } else if (kind === 'shadow') { // 紫黑煙霧
      for (let i = 0; i < 7; i++) {
        const a = i * 0.9 + k * 2, r = 2 + k * 10;
        c.fillStyle = i % 2 ? '#a070ff' : '#3a2560';
        ell(c, cx + Math.cos(a) * r, cy + Math.sin(a) * r * 0.6 - k * 4, 3 + k * 3, 2 + k * 2); c.fill();
      }
    } else if (kind === 'roll') {   // 旋轉衝撞＋塵土
      c.strokeStyle = '#5ab8ff'; c.lineWidth = 2;
      for (let i = 0; i < 3; i++) { const a = k * 12 + i * 2.1; c.beginPath(); c.arc(cx, cy, 8, a, a + 1.2); c.stroke(); }
      c.fillStyle = '#c9b48a'; for (let i = 0; i < 5; i++) { ell(c, cx - 10 + i * 5, cy + 9 - k * 3, 2 + k * 2, 1.4 + k); c.fill(); }
    } else if (kind === 'belly') {  // 粉紅護盾泡泡
      c.strokeStyle = '#ffb3c7'; c.lineWidth = 2; ell(c, cx, cy, 10 + k * 2, 11 + k * 2); c.stroke();
      c.fillStyle = 'rgba(255,179,199,.25)'; c.fill();
      c.fillStyle = '#ffffff'; c.fillRect(R(cx - 5), R(cy - 7), 2, 2);
    } else if (kind === 'heal') {   // 綠色十字往上飄
      c.fillStyle = '#7cf0a0';
      [[-6, 0], [5, 3], [0, -3]].forEach(([dx, dy], i) => { const x = R(cx + dx), y = R(cy + dy - k * 12 - i * 2); c.fillRect(x - 1, y - 3, 2, 6); c.fillRect(x - 3, y - 1, 6, 2); });
    } else if (kind === 'bleed') {  // 血滴往下掉
      c.fillStyle = '#ff4d4d';
      [[-4, 0], [2, -3], [5, 1]].forEach(([dx, dy]) => { const y = R(cy + dy + k * 12); c.fillRect(R(cx + dx), y, 2, 3); c.fillRect(R(cx + dx), y - 1, 1, 1); });
    } else if (kind !== 'miss') {   // 其他：原本的爆點
      const r = 3 + k * 9; c.fillStyle = color;
      for (let a = 0; a < 8; a++) { const ang = a * Math.PI / 4 + k; c.fillRect(R(cx + Math.cos(ang) * r), R(cy + Math.sin(ang) * r * 0.6), 2, 2); }
    }
  }

  // 第 13 輪：戰鬥準備畫面點到我方哪一格（回傳 cell 0~5，沒點到＝-1）
  D.pickCellAt = function (clientX, clientY) {
    const r = cv.getBoundingClientRect(), bx = (clientX - r.left) * AW / r.width / 2, by = (clientY - r.top) * AH / r.height / 2;
    const keep = V; V = BVW;
    let best = -1, bd = 14;
    for (let cell = 0; cell < 6; cell++) {
      const [x, y] = cellWorld(0, Math.floor(cell / 3), cell % 3), [sx, sy] = P(x + 0.5, y + 0.5, 0);
      const d = Math.min(Math.hypot(sx - bx, sy - by), Math.hypot(sx - bx, sy - 10 - by));   // 格子中心或角色身體
      if (d < bd) { bd = d; best = cell; }
    }
    V = keep;
    return best;
  };
  // 點到哪隻貓狗（像素畫布座標）
  D.pickPetAt = function (clientX, clientY) {
    const r = cv.getBoundingClientRect(), mx = (clientX - r.left) * AW / r.width, my = (clientY - r.top) * AH / r.height;
    let best = null, bd = T * 0.6;
    if (G.S.build) return null;
    G.S.pets.forEach(p => { const [x, y] = feet(p); const d = Math.hypot(x - mx, y - PET_UP - 6 - my); if (d < bd) { bd = d; best = p; } });
    return best;
  };

  // ================= 第 27 輪：南極深淵 =================
  // ---- 怪物（程式繪製，原點＝腳下；s＝尺寸基準，Boss 用 2 倍）----
  function drawMonster(c, type, x, y, s, a, hurt) {
    c.save(); c.translate(x, y); c.lineJoin = 'round'; c.lineCap = 'round';
    const lw = 1, eye = (ex, ey, col, w, h) => { c.fillStyle = col || EYE; c.fillRect(R(ex), R(ey), w || Math.max(1, R(s * 0.1)), h || Math.max(2, R(s * 0.18))); };
    if (type === 'slime' || type === 'kingslime') {
      const sq = Math.sin(a * 6) * 0.08, king = type === 'kingslime', col = king ? '#5bb8ff' : '#72d98a';
      ell(c, 0, -s * 0.38 * (1 - sq), s * 0.62 * (1 + sq), s * 0.44 * (1 - sq)); fs(c, col, lw);
      ell(c, 0, -s * 0.16, s * 0.5 * (1 + sq), s * 0.14); c.fillStyle = shade(col, -0.18); c.fill();
      ell(c, -s * 0.26, -s * 0.6, s * 0.12, s * 0.08); c.fillStyle = '#ffffff'; c.fill();
      eye(s * 0.02, -s * 0.48); eye(s * 0.3, -s * 0.48);
      c.fillStyle = EYE; c.fillRect(R(s * 0.1), R(-s * 0.24), R(s * 0.16), 1);
      if (king) {   // 王冠
        const cy = -s * 0.8 * (1 - sq);
        c.beginPath(); c.moveTo(-s * 0.3, cy); c.lineTo(-s * 0.3, cy - s * 0.3); c.lineTo(-s * 0.15, cy - s * 0.15); c.lineTo(0, cy - s * 0.36); c.lineTo(s * 0.15, cy - s * 0.15); c.lineTo(s * 0.3, cy - s * 0.3); c.lineTo(s * 0.3, cy); c.closePath(); fs(c, '#ffd34d', lw);
        c.fillStyle = '#ff4f9a'; c.fillRect(R(-1), R(cy - s * 0.12), 2, 2);
      }
    } else if (type === 'pot' || type === 'flower') {
      const fl = type === 'flower', sw = Math.sin(a * 3) * s * 0.08;
      // 花盆
      c.beginPath(); c.moveTo(-s * 0.4, -s * 0.5); c.lineTo(s * 0.4, -s * 0.5); c.lineTo(s * 0.3, 0); c.lineTo(-s * 0.3, 0); c.closePath(); fs(c, fl ? '#3a2a44' : '#c8663a', lw);
      rr(c, -s * 0.46, -s * 0.62, s * 0.92, s * 0.16, 1); fs(c, fl ? '#5a3f6a' : '#e07f4f', lw);
      eye(-s * 0.18, -s * 0.38, fl ? '#ff4f9a' : EYE); eye(s * 0.1, -s * 0.38, fl ? '#ff4f9a' : EYE);
      c.fillStyle = EYE; c.fillRect(R(-s * 0.14), R(-s * 0.14), R(s * 0.3), 1);
      // 莖、葉
      c.strokeStyle = OUT; c.lineWidth = 3; c.beginPath(); c.moveTo(0, -s * 0.62); c.quadraticCurveTo(sw, -s * 0.9, sw * 1.5, -s * 1.12); c.stroke();
      c.strokeStyle = '#4caf50'; c.lineWidth = 1.4; c.stroke();
      ell(c, -s * 0.24, -s * 0.8, s * 0.2, s * 0.08, -0.5); fs(c, '#5cc45f', lw); ell(c, s * 0.26, -s * 0.86, s * 0.2, s * 0.08, 0.5); fs(c, '#5cc45f', lw);
      const hx = sw * 1.5, hy = -s * 1.22;
      if (fl) {   // 深淵花妖：紫色大花＋獠牙口
        for (let i = 0; i < 6; i++) { const ang = i * Math.PI / 3 + a; ell(c, hx + Math.cos(ang) * s * 0.26, hy + Math.sin(ang) * s * 0.2, s * 0.2, s * 0.13, ang); fs(c, '#b04ad0', lw); }
        ell(c, hx, hy, s * 0.22, s * 0.18); fs(c, '#ffd34d', lw);
        ell(c, hx, hy + s * 0.02, s * 0.14, s * 0.08); c.fillStyle = '#5a1030'; c.fill();
        c.fillStyle = '#ffffff'; c.fillRect(R(hx - s * 0.1), R(hy - s * 0.04), 1, 2); c.fillRect(R(hx + s * 0.08), R(hy - s * 0.04), 1, 2);
        // 藤蔓
        c.strokeStyle = '#3f8f4a'; c.lineWidth = 1.2;
        [-1, 1].forEach(d => { c.beginPath(); c.moveTo(d * s * 0.35, -s * 0.55); c.quadraticCurveTo(d * s * 0.8, -s * 0.9 + Math.sin(a * 4 + d) * s * 0.1, d * s * 0.7, -s * 0.3); c.stroke(); });
      } else {    // 花盆怪：捕蠅草的頭
        const open = (Math.sin(a * 5) + 1) * 0.08;
        ell(c, hx, hy - s * 0.06 - open * s, s * 0.24, s * 0.12); fs(c, '#e84f5f', lw);
        ell(c, hx, hy + s * 0.06 + open * s, s * 0.24, s * 0.12); fs(c, '#e84f5f', lw);
        c.fillStyle = '#ffffff'; for (let i = -1; i <= 1; i++) { c.fillRect(R(hx + i * s * 0.12), R(hy - open * s), 1, 1); }
      }
    } else if (type === 'spider' || type === 'queen') {
      const q = type === 'queen', col = q ? '#4a2a5f' : '#3a3046', lg = Math.sin(a * (q ? 8 : 14)) * s * 0.06;
      c.strokeStyle = OUT; c.lineWidth = q ? 2.2 : 1.4;
      for (let i = 0; i < 4; i++) [-1, 1].forEach(d => {
        const bx = d * s * 0.12, by = -s * 0.3, kx = d * s * (0.45 + i * 0.05), ky = -s * (0.55 - i * 0.08) + (i % 2 ? lg : -lg), fx2 = d * s * (0.5 + i * 0.1), fy = -s * 0.02;
        c.beginPath(); c.moveTo(bx, by); c.lineTo(kx, ky); c.lineTo(fx2, fy); c.stroke();
      });
      ell(c, -s * 0.18, -s * 0.36, s * 0.34, s * 0.28); fs(c, col, lw);   // 肚子
      if (q) { c.fillStyle = '#ff3b4f'; c.fillRect(R(-s * 0.22), R(-s * 0.46), 2, 2); c.fillRect(R(-s * 0.2), R(-s * 0.36), 2, 2); }
      else { c.fillStyle = shade(col, 0.25); c.fillRect(R(-s * 0.3), R(-s * 0.48), 2, 1); c.fillRect(R(-s * 0.16), R(-s * 0.4), 2, 1); }
      ell(c, s * 0.2, -s * 0.32, s * 0.2, s * 0.18); fs(c, shade(col, 0.1), lw);   // 頭
      c.fillStyle = '#ff4d4d'; [[0.16, -0.38], [0.28, -0.38], [0.2, -0.3], [0.32, -0.3]].forEach(([ex, ey]) => c.fillRect(R(s * ex), R(s * ey), 1, 1));
      if (q) {   // 女王：后冠＋獠牙
        c.fillStyle = '#ffd34d'; c.fillRect(R(s * 0.1), R(-s * 0.56), R(s * 0.22), 2); c.fillRect(R(s * 0.1), R(-s * 0.6), 1, 2); c.fillRect(R(s * 0.2), R(-s * 0.62), 1, 2); c.fillRect(R(s * 0.3), R(-s * 0.6), 1, 2);
        c.fillStyle = '#ffffff'; c.fillRect(R(s * 0.3), R(-s * 0.18), 1, 2); c.fillRect(R(s * 0.36), R(-s * 0.18), 1, 2);
      }
    } else if (type === 'turtle' || type === 'iceturtle') {
      const ice = type === 'iceturtle', shell = ice ? '#8fd0ee' : '#5a8f4a', skin = ice ? '#4a6f8f' : '#9cc46a', st = Math.sin(a * 4) * s * 0.03;
      [[-0.32, 0], [0.3, 0]].forEach(([dx]) => { ell(c, s * dx, -s * 0.08, s * 0.12, s * 0.1); fs(c, skin, lw); });
      ell(c, s * 0.52 + st, -s * 0.34, s * 0.2, s * 0.17); fs(c, skin, lw);   // 頭
      eye(s * 0.56 + st, -s * 0.4);
      c.beginPath(); c.moveTo(-s * 0.55, -s * 0.15); c.quadraticCurveTo(-s * 0.5, -s * 0.78, 0, -s * 0.8); c.quadraticCurveTo(s * 0.5, -s * 0.78, s * 0.52, -s * 0.15); c.closePath(); fs(c, shell, lw);
      c.strokeStyle = shade(shell, -0.3); c.lineWidth = 1;
      c.beginPath(); c.moveTo(-s * 0.2, -s * 0.62); c.lineTo(s * 0.2, -s * 0.62); c.lineTo(s * 0.3, -s * 0.35); c.lineTo(-s * 0.3, -s * 0.35); c.closePath(); c.stroke();
      c.fillStyle = shade(shell, -0.25); c.fillRect(R(-s * 0.55), R(-s * 0.18), R(s * 1.07), 1);
      if (ice) {   // 冰刺
        [[-0.3, -0.7], [0, -0.82], [0.3, -0.7]].forEach(([dx, dy]) => { c.beginPath(); c.moveTo(s * dx - s * 0.08, s * dy + s * 0.04); c.lineTo(s * dx, s * dy - s * 0.24); c.lineTo(s * dx + s * 0.08, s * dy + s * 0.04); c.closePath(); fs(c, '#eaf8ff', lw); });
      }
    } else if (type === 'bat') {
      const fly = -s * 0.5 + Math.sin(a * 5) * s * 0.1, fl = Math.sin(a * 16) * 0.5;
      ell(c, 0, -s * 0.05, s * 0.2, s * 0.06); c.fillStyle = 'rgba(0,0,0,.25)'; c.fill();
      [-1, 1].forEach(d => { c.beginPath(); c.moveTo(d * s * 0.1, fly - s * 0.2); c.lineTo(d * s * 0.6, fly - s * 0.38 - fl * s * 0.3); c.lineTo(d * s * 0.48, fly - s * 0.08); c.lineTo(d * s * 0.3, fly - s * 0.14); c.lineTo(d * s * 0.16, fly); c.closePath(); fs(c, '#4a3560', lw); });
      ell(c, 0, fly - s * 0.18, s * 0.2, s * 0.22); fs(c, '#5c4278', lw);
      c.beginPath(); c.moveTo(-s * 0.16, fly - s * 0.32); c.lineTo(-s * 0.1, fly - s * 0.52); c.lineTo(-s * 0.02, fly - s * 0.36); c.moveTo(s * 0.16, fly - s * 0.32); c.lineTo(s * 0.1, fly - s * 0.52); c.lineTo(s * 0.02, fly - s * 0.36); fs(c, '#5c4278', lw);
      c.fillStyle = '#ffd34d'; c.fillRect(R(-s * 0.1), R(fly - s * 0.24), 1, 1); c.fillRect(R(s * 0.06), R(fly - s * 0.24), 1, 1);
      c.fillStyle = '#ffffff'; c.fillRect(R(-s * 0.04), R(fly - s * 0.1), 1, 1); c.fillRect(R(s * 0.02), R(fly - s * 0.1), 1, 1);
    } else if (type === 'skull') {
      const bob = Math.sin(a * 4) * s * 0.03, bone = '#ece6d6';
      c.fillStyle = bone; c.strokeStyle = OUT;
      [[-0.12], [0.1]].forEach(([dx]) => { c.fillRect(R(s * dx), R(-s * 0.3), 2, R(s * 0.3)); });
      rr(c, -s * 0.22, -s * 0.62 + bob, s * 0.44, s * 0.34, 2); fs(c, bone, lw);   // 肋骨
      c.fillStyle = OUT; [0.52, 0.44, 0.36].forEach(k => c.fillRect(R(-s * 0.16), R(-s * k + bob), R(s * 0.32), 1));
      ell(c, s * 0.02, -s * 0.86 + bob, s * 0.26, s * 0.22); fs(c, bone, lw);   // 頭骨
      c.fillStyle = EYE; c.fillRect(R(-s * 0.1), R(-s * 0.9 + bob), 2, 2); c.fillRect(R(s * 0.08), R(-s * 0.9 + bob), 2, 2);
      c.fillRect(R(-s * 0.06), R(-s * 0.74 + bob), R(s * 0.16), 1);
      c.strokeStyle = OUT; c.lineWidth = 2.4; c.beginPath(); c.moveTo(s * 0.3, -s * 0.5 + bob); c.lineTo(s * 0.52, -s * 1.0 + bob); c.stroke();   // 骨劍
      c.strokeStyle = '#cfd6e0'; c.lineWidth = 1.2; c.stroke();
    }
    c.restore();
  }
  const MON_W = 40, MON_H = 48, MON_AX = 20, MON_AY = 38, BOSS_K = 2.6;   // 一般怪的畫布；Boss 放大 2.6 倍（佔 2×2 格）
  function monSprite(type, f, boss) {
    return cached(`m|${type}|${f}`, () => {
      const k = boss ? BOSS_K : 1, c = mk(R(MON_W * k), R(MON_H * k));
      drawMonster(c.getContext('2d'), type, R(MON_AX * k), R(MON_AY * k), R(T * 0.38 * k), f * 0.18);
      return pixelize(c, { k: 14, keep: [EYE, OUT, '#ff4d4d', '#ffd34d', '#ffffff'] });
    });
  }
  D.monIcon = (type, boss) => cropScale(monSprite(type, 0, boss), boss ? 1 : 3);

  // ---- 地牢場地（跟店面一樣大的 11×9 斜向格子）----
  let dunC = null, dunTorches = [];
  function buildDungeon() {
    dunC = mk(AW, AH); const keep = ctx; ctx = dunC.getContext('2d');
    const C = G.COLS, Rw = G.ROWS, c = ctx, rand = G.rng(27);
    c.fillStyle = '#07080d'; c.fillRect(0, 0, AW, AH);
    // 地板：冰冷的石磚、裂縫、青苔、結霜
    for (let y = 0; y < Rw; y++) for (let x = 0; x < C; x++) {
      const h = hash(x, y), base = h < 0.12 ? '#2f4a5a' : (x + y) % 2 ? '#353a48' : '#30343f';
      face(c, [P(x, y, 0), P(x + 1, y, 0), P(x + 1, y + 1, 0), P(x, y + 1, 0)], shade(base, (h - 0.5) * 0.12), '#1c1f28');
      inPlane(floorM(), () => {
        if (h > 0.7) { c.fillStyle = '#1c1f28'; c.fillRect(x + 0.2, y + 0.3 + h * 0.3, 0.5, 0.04); c.fillRect(x + 0.45, y + 0.3 + h * 0.3, 0.04, 0.3); }
        if (h > 0.3 && h < 0.4) { c.fillStyle = '#3f6650'; c.fillRect(x + 0.1, y + 0.6, 0.3, 0.1); c.fillRect(x + 0.2, y + 0.7, 0.2, 0.1); }
        if (h < 0.12) { c.fillStyle = '#a9d3ea'; c.fillRect(x + 0.3, y + 0.3, 0.06, 0.06); c.fillRect(x + 0.6, y + 0.55, 0.06, 0.06); }
      });
    }
    // 前緣厚度
    face(c, [P(C, 0, 0), P(C, Rw, 0), P(C, Rw, -0.35), P(C, 0, -0.35)], '#1d2029');
    face(c, [P(0, Rw, 0), P(C, Rw, 0), P(C, Rw, -0.35), P(0, Rw, -0.35)], '#15171e');
    // 後牆：石磚＋灰縫
    const H = WH;
    const wall = (onX, L, col) => {
      const pt = (a, z) => (onX ? P(a, 0, z) : P(0, a, z));
      face(c, [pt(0, 0), pt(L, 0), pt(L, H), pt(0, H)], col);
      c.strokeStyle = shade(col, -0.35); c.lineWidth = 1;
      for (let k = 1; k < 6; k++) { const z = H * k / 6; c.beginPath(); c.moveTo(...pt(0, z)); c.lineTo(...pt(L, z)); c.stroke(); }
      for (let k = 0; k < 6; k++) for (let a = (k % 2) * 0.5; a < L; a += 1) { const z0 = H * k / 6, z1 = H * (k + 1) / 6; c.beginPath(); c.moveTo(...pt(a, z0)); c.lineTo(...pt(a, z1)); c.stroke(); }
      // 冰柱
      c.fillStyle = '#cfeaf8';
      for (let a = 0.3; a < L; a += 0.9 + rand() * 0.6) { const [sx, sy] = pt(a, H), n = 2 + Math.floor(rand() * 4); for (let i = 0; i < n; i++) c.fillRect(R(sx), R(sy + i), Math.max(1, 2 - Math.floor(i / 2)), 1); }
    };
    wall(false, Rw, '#2a2e3b'); wall(true, C, '#333847');
    face(c, [P(-CAP, -CAP, H), P(C, -CAP, H), P(C, 0, H), P(0, 0, H)], '#4a5266');
    face(c, [P(-CAP, -CAP, H), P(0, 0, H), P(0, Rw, H), P(-CAP, Rw, H)], '#424a5c');
    // 牆上的鐵鍊、門（右後牆中間：怪物從這裡湧出）
    const chain = (onX, a) => { c.fillStyle = '#6b7282'; for (let i = 0; i < 6; i++) { const [sx, sy] = onX ? P(a, 0, H - 0.2 - i * 0.12) : P(0, a, H - 0.2 - i * 0.12); c.fillRect(R(sx), R(sy), 1, 2); } };
    chain(true, 2.2); chain(true, 7.6); chain(false, 6.3);
    { const a0 = C / 2 - 0.8, a1 = C / 2 + 0.8;
      face(c, [P(a0, 0, 0), P(a1, 0, 0), P(a1, 0, 1.2), P(a0, 0, 1.2)], '#120c18', '#4a5266');
      c.fillStyle = '#ff4d4d'; [[a0 + 0.55, 0.75], [a1 - 0.55, 0.75]].forEach(([a, z]) => { const [sx, sy] = P(a, 0, z); c.fillRect(R(sx), R(sy), 2, 1); }); }   // 門裡的紅眼
    // 地上雜物：骨頭、頭骨、冰晶、蜘蛛網
    const bone = (x, y) => { const [sx, sy] = P(x, y, 0); c.fillStyle = '#d8d2c0'; c.fillRect(R(sx - 3), R(sy), 6, 1); c.fillRect(R(sx - 4), R(sy - 1), 1, 3); c.fillRect(R(sx + 3), R(sy - 1), 1, 3); };
    [[3.3, 7.7], [7.4, 1.4], [5.6, 6.2], [1.6, 4.5], [8.8, 8.5]].forEach(([x, y]) => bone(x, y));
    const skullAt = (x, y) => { const [sx, sy] = P(x, y, 0); ell(c, sx, sy - 2, 3, 2.6); fs(c, '#e4dfcf', 1); c.fillStyle = EYE; c.fillRect(R(sx - 2), R(sy - 3), 1, 1); c.fillRect(R(sx + 1), R(sy - 3), 1, 1); };
    skullAt(0.4, 8.5); skullAt(10.5, 0.5);
    const crystal = (x, y, h) => { const [sx, sy] = P(x, y, 0); c.beginPath(); c.moveTo(sx - 2, sy); c.lineTo(sx, sy - h); c.lineTo(sx + 2, sy); c.closePath(); fs(c, '#8fd0ee', 1); c.fillStyle = '#eaf8ff'; c.fillRect(R(sx - 1), R(sy - h + 2), 1, 2); };
    crystal(0.3, 0.6, 9); crystal(0.6, 0.3, 6); crystal(10.6, 8.6, 8); crystal(4.5, 8.7, 5);
    c.strokeStyle = 'rgba(220,230,240,.55)'; c.lineWidth = 1;   // 牆角蜘蛛網
    { const [ox, oy] = P(0, 0, H - 0.05); for (let i = 0; i < 4; i++) { c.beginPath(); c.moveTo(ox, oy); c.lineTo(ox - 14 + i * 9, oy + 10 - Math.abs(i - 1.5) * 2); c.stroke(); }
      [5, 9].forEach(r => { c.beginPath(); c.moveTo(ox - r * 1.4, oy + r * 0.7); c.quadraticCurveTo(ox, oy + r * 0.9, ox + r * 1.3, oy + r * 0.6); c.stroke(); }); }
    pixelize(dunC, { k: 40 });
    dunTorches = [[true, 1.2], [true, C - 1.2], [true, 4.3], [false, 2.0], [false, Rw - 1.6]].map(([onX, a]) => (onX ? P(a, 0, 1.45) : P(0, a, 1.45)));
    ctx = keep;
  }
  function torch(sx, sy, t, i) {
    const c = ctx; sx = R(sx); sy = R(sy);
    c.fillStyle = '#4a3328'; c.fillRect(sx - 1, sy, 2, 5); c.fillStyle = '#6b7282'; c.fillRect(sx - 2, sy, 4, 1);
    const fl = Math.sin(t * 13 + i * 2) > 0;
    c.globalAlpha = 0.1; c.fillStyle = '#ffd890'; ell(c, sx, sy - 2, 12, 8); c.fill(); c.globalAlpha = 0.12; ell(c, sx, sy - 3, 6, 4); c.fill(); c.globalAlpha = 1;
    c.fillStyle = '#ff7a2f'; c.fillRect(sx - 2, sy - 4, 4, 4); c.fillStyle = '#ffd34d'; c.fillRect(sx - 1, sy - (fl ? 6 : 5), 2, fl ? 5 : 4);
    c.fillStyle = '#ffffff'; c.fillRect(sx, sy - 2, 1, 1);
  }
  // run＝G.abyss.run
  D.renderAbyss = function (now, run) {
    if (!buf || !run) return;
    if (!dunC) buildDungeon();
    const t = now / 1000, keepV = V;
    ctx = bctx; ctx.imageSmoothingEnabled = false; ctx.globalAlpha = 1;
    ctx.drawImage(dunC, 0, 0);
    dunTorches.forEach(([sx, sy], i) => torch(sx, sy, t, i));
    const cen = u => [u.x + u.size / 2, u.y + u.size / 2];
    const pos = u => {
      let [wx, wy] = cen(u);
      if (u.lunge > 0) { const k = Math.sin((0.3 - u.lunge) / 0.3 * Math.PI) * 0.35, d = Math.hypot(u.lx, u.ly) || 1; wx += u.lx / d * k; wy += u.ly / d * k; }
      return P(wx, wy, 0);
    };
    const list = run.units.slice().sort((a, b) => (a.hp > 0) - (b.hp > 0) || (a.x + a.y + a.size) - (b.x + b.y + b.size));
    list.forEach(u => {
      const [sx, sy] = pos(u), dead = u.hp <= 0;
      ctx.globalAlpha = 0.25; blit(shadowSprite(u.boss ? 36 : 12), sx - (u.boss ? 19 : 7), sy - 1); ctx.globalAlpha = 1;
      if (!dead && u.flash > 0 && Math.floor(now / 60) % 2) return;
      if (dead) ctx.globalAlpha = 0.4;
      if (u.kind === 'pet') {
        const mode = dead ? 'sleep' : u.moving ? 'walk' : u.lunge > 0 ? 'happy' : 'sit', fr = PET_FR[mode];
        blit(petSprite(u, mode, Math.floor(u.anim / fr[0]) % 4), sx - SAX, sy - PET_UP - SAY, u.face < 0);
      } else if (dead) {
        ctx.globalAlpha = 0.3; const spr = monSprite(u.mon, 0, u.boss); blit(spr, sx - R(MON_AX * (u.boss ? BOSS_K : 1)), sy - R(MON_AY * (u.boss ? BOSS_K : 1)) + 3, u.face > 0);
      } else {
        const spr = monSprite(u.mon, Math.floor(u.anim / 0.12) % 8, u.boss);   // 怪物圖預設臉朝右 → 往左走要翻
        blit(spr, sx - R(MON_AX * (u.boss ? BOSS_K : 1)), sy - R(MON_AY * (u.boss ? BOSS_K : 1)), u.face < 0);
      }
      ctx.globalAlpha = 1;
    });
    // 血條、狀態
    list.forEach(u => {
      if (u.hp <= 0) return;
      const [sx, sy] = pos(u), top = u.kind === 'pet' ? sy - PET_UP - 18 : sy - (u.boss ? 62 : 26);
      bar(sx, top, u.boss ? 30 : 14, u.hp / u.maxHp, u.side === 0 ? '#5ad17a' : '#ff6b6b');
      if (u.st.shield) { ctx.fillStyle = '#ffb3c7'; ctx.fillRect(R(sx - (u.boss ? 15 : 7)), R(top - 2), R((u.boss ? 30 : 14) * Math.min(1, u.st.shield / u.maxHp)), 1); }
      Object.keys(u.st).filter(k => k !== 'shield').forEach((k, i) => icon('st_' + k, sx - 4 + i * 5, top - 5));
    });
    (run.bursts || []).forEach(b => {
      const [sx, sy] = P(b.x + 0.5, b.y + 0.5, 0);
      ctx.save(); ctx.globalAlpha = b.k > 0.6 ? (1 - b.k) / 0.4 : 1;
      hitFx(b.fx, sx, sy - (b.big ? 30 : 12), b.k, b.color);
      ctx.restore();
    });
    (run.fx || []).forEach(e => {
      const [sx, sy] = P(e.x + 0.5, e.y + 0.5, 0), spr = ICONS[e.text] ? iconSprite(e.text) : textSprite(e.text, e.color);
      ctx.globalAlpha = e.k > 0.7 ? (1 - e.k) / 0.3 : 1;
      blit(spr, sx - spr.width / 2, sy - (e.big ? 66 : 30) - e.k * 10);
      ctx.globalAlpha = 1;
    });
    V = keepV;
    vctx.setTransform(1, 0, 0, 1, 0, 0); vctx.imageSmoothingEnabled = false;
    vctx.clearRect(0, 0, cv.width, cv.height);
    vctx.drawImage(buf, 0, 0, AW * K, AH * K);
    // 名字（高解析度小字）
    vctx.textAlign = 'center'; vctx.lineJoin = 'round'; vctx.textBaseline = 'top';
    vctx.font = `bold ${R(4.6 * K)}px ${FONT}`; vctx.lineWidth = Math.max(2, K * 0.9); vctx.strokeStyle = '#0b0820';
    list.forEach(u => {
      if (u.hp <= 0) return;
      const [sx, sy] = pos(u);
      vctx.strokeText(trCanvas(u.name), sx * K, (sy + 2) * K); vctx.fillStyle = u.side === 0 ? '#cfe6ff' : u.boss ? '#ffd34d' : '#ffb0b0'; vctx.fillText(trCanvas(u.name), sx * K, (sy + 2) * K);
    });
    // 上方橫幅
    const f = run.floor, boss = f % 5 === 0;
    const banner = (txt, y, col, size) => {
      vctx.font = `bold ${R(size * K)}px ${FONT}`; vctx.textBaseline = 'middle';
      const w = vctx.measureText(trCanvas(txt)).width + 14 * K, x = AW * K / 2;
      vctx.fillStyle = 'rgba(11,8,32,.86)'; vctx.fillRect(x - w / 2, y - size * 0.95 * K, w, size * 1.9 * K);
      vctx.strokeStyle = col; vctx.lineWidth = K; vctx.strokeRect(x - w / 2, y - size * 0.95 * K, w, size * 1.9 * K);
      vctx.fillStyle = col; vctx.fillText(trCanvas(txt), x, y + K * 0.5);
    };
    banner(`南極深淵 B${f}${boss ? '・Boss' : ''}`, 11 * K, boss ? '#ff6b6b' : '#a9d3ea', 7);
    if (run.combo) banner(run.combo.text, 26 * K, '#ff4f9a', 5.5);
    if (run.state === 'clear') banner(`第 ${f} 層清空！ +$${run.gain}`, AH * K * 0.42, '#ffd34d', 10);
    if (run.state === 'dead') banner('全滅……', AH * K * 0.42, '#ff8a8a', 10);
  };

  // ---- 世界地圖：南極大陸的冰封城堡 ----
  function castleSprite() {
    return cached('castle', () => {
      const c = mk(30, 30), x = c.getContext('2d'), st = '#b9d4e6', dk = '#7f9fb8';
      x.fillStyle = OUT; x.fillRect(3, 9, 24, 19);
      x.fillStyle = st; x.fillRect(4, 14, 22, 13);
      x.fillStyle = OUT; x.fillRect(2, 6, 8, 22); x.fillRect(20, 6, 8, 22); x.fillRect(11, 3, 8, 12);
      x.fillStyle = st; x.fillRect(3, 9, 6, 18); x.fillRect(21, 9, 6, 18); x.fillStyle = '#d7ebf4'; x.fillRect(12, 6, 6, 9);
      x.fillStyle = st; [3, 7].forEach(i => x.fillRect(i, 7, 2, 2)); [21, 25].forEach(i => x.fillRect(i, 7, 2, 2)); [12, 16].forEach(i => x.fillRect(i, 4, 2, 2));
      x.fillStyle = dk; x.fillRect(3, 20, 6, 1); x.fillRect(21, 20, 6, 1); x.fillRect(4, 24, 22, 1);
      x.fillStyle = '#1a1030'; x.fillRect(12, 19, 6, 8); x.fillRect(13, 18, 4, 1);   // 門
      x.fillStyle = '#ff4d4d'; x.fillRect(13, 21, 1, 1); x.fillRect(16, 21, 1, 1);   // 門裡的紅眼
      x.fillStyle = '#1a1030'; x.fillRect(5, 12, 2, 3); x.fillRect(23, 12, 2, 3); x.fillRect(14, 9, 2, 3);
      x.fillStyle = OUT; x.fillRect(14, 0, 1, 4); x.fillStyle = '#a070ff'; x.fillRect(15, 0, 4, 2);   // 旗子
      x.fillStyle = '#ffffff'; x.fillRect(9, 9, 1, 2); x.fillRect(20, 9, 1, 2);
      return c;
    });
  }
  D.abyssMark = function (now, sel) {
    const [x, y] = mapXY(G.ABYSS.pos.lon, G.ABYSS.pos.lat), t = now / 1000;
    if (sel && Math.floor(t * 3) % 2 === 0) blit(ringSprite(), x - 13, y - 1);
    // 第 35 輪：城堡背後的紫色幽光（呼吸＋外擴光環）
    const pulse = 0.5 + 0.5 * Math.sin(t * 2.4), gy = y - 13;
    ctx.save();
    const g = ctx.createRadialGradient(x, gy, 3, x, gy, 44 + pulse * 12);
    g.addColorStop(0, `rgba(200, 140, 255, ${0.55 + pulse * 0.3})`); g.addColorStop(0.45, `rgba(150, 70, 255, ${0.3 + pulse * 0.2})`); g.addColorStop(1, 'rgba(110, 40, 220, 0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, gy, 56 + pulse * 12, 0, Math.PI * 2); ctx.fill();
    const ph = (t * 0.6) % 1;   // 往外擴散的幽光圈
    ctx.strokeStyle = `rgba(200, 150, 255, ${0.7 * (1 - ph)})`; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.ellipse(x, y - 2, 12 + ph * 44, (12 + ph * 44) * 0.45, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.restore();
    blit(castleSprite(), x - 15, y - 27);
    // 飄起的紫色光點
    for (let i = 0; i < 6; i++) {
      const k = (t * 0.5 + i / 6) % 1, px = x + Math.sin(i * 2.1 + t * 1.3) * 14;
      ctx.fillStyle = `rgba(210, 160, 255, ${1 - k})`; ctx.fillRect(Math.round(px), Math.round(y - 4 - k * 34), 2, 2);
    }
    return [x, y];
  };
  D.pickAbyssAt = function (clientX, clientY) {
    const r = cv.getBoundingClientRect(), mx = (clientX - r.left) * AW / r.width, my = (clientY - r.top) * AH / r.height;
    const [x, y] = mapXY(G.ABYSS.pos.lon, G.ABYSS.pos.lat);
    return Math.hypot(x - mx, y - 12 - my) < 16;
  };
})();
