// 畫面：等角（斜 45 度）視角，全部用 Canvas 程式繪製（不用外部圖片）
(function () {
  const G = window.G;
  const D = G.DRAW = {};
  let cv, ctx, W = 0, H = 0, dpr = 1;
  // V = 等角投影參數：hw 半格寬、hh 半格高、zu 一單位高度的像素、ox/oy 格子 (0,0) 角落的位置
  let V = { hw: 30, hh: 15, zu: 36, ox: 0, oy: 0 };
  let T = 34; // 角色尺寸基準（跟格子大小連動）
  const OUT = '#3b2a35', EDGE = 'rgba(60,40,70,.55)';
  const FONT = '"PingFang TC","Noto Sans TC","Microsoft JhengHei",sans-serif';
  const WH = 2.2, CAP = 0.25; // 牆高、牆厚
  D.hover = null; // { x, y, type, ok }

  // ---- 色彩與圖形小工具 ----
  function shade(hex, amt) {
    const n = parseInt(hex.slice(1), 16);
    let r = n >> 16, g = (n >> 8) & 255, b = n & 255;
    const t = amt < 0 ? 0 : 255, k = Math.abs(amt);
    r = Math.round(r + (t - r) * k); g = Math.round(g + (t - g) * k); b = Math.round(b + (t - b) * k);
    return '#' + ((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1);
  }
  function rr(c, x, y, w, h, r) {
    c.beginPath();
    c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r);
    c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath();
  }
  function ell(c, x, y, rx, ry, rot) { c.beginPath(); c.ellipse(x, y, Math.max(0.1, rx), Math.max(0.1, ry), rot || 0, 0, Math.PI * 2); }
  function fs(c, fill, lw) { c.fillStyle = fill; c.fill(); if (lw) { c.lineWidth = lw; c.strokeStyle = OUT; c.stroke(); } }

  // 世界座標（格子角落座標 x,y，高度 z）→ 螢幕
  const P = (x, y, z) => [V.ox + (x - y) * V.hw, V.oy + (x + y) * V.hh - (z || 0) * V.zu];
  function poly(c, pts) { c.beginPath(); pts.forEach((p, i) => (i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1]))); c.closePath(); }
  function face(c, pts, fill, edge) { poly(c, pts); c.fillStyle = fill; c.fill(); if (edge !== false) { c.lineWidth = 1; c.strokeStyle = edge || EDGE; c.stroke(); } }
  // 立方體：底面 (x,y)~(x+w,y+d)，從高度 z 起算 h；看得到上面、左前（y+d 面）、右前（x+w 面）
  function box(c, x, y, w, d, z, h, top, left, right) {
    left = left || shade(top, -0.12); right = right || shade(top, -0.24);
    face(c, [P(x, y + d, z + h), P(x + w, y + d, z + h), P(x + w, y + d, z), P(x, y + d, z)], left);
    face(c, [P(x + w, y, z + h), P(x + w, y + d, z + h), P(x + w, y + d, z), P(x + w, y, z)], right);
    face(c, [P(x, y, z + h), P(x + w, y, z + h), P(x + w, y + d, z + h), P(x, y + d, z + h)], top);
  }
  // 地上的等角圓（半徑 r 格）
  function disc(c, cx, cy, z, r, fill, edge) {
    const [sx, sy] = P(cx, cy, z);
    ell(c, sx, sy, r * V.hw * Math.SQRT2, r * V.hh * Math.SQRT2);
    c.fillStyle = fill; c.fill();
    if (edge !== false) { c.lineWidth = 1; c.strokeStyle = edge || EDGE; c.stroke(); }
  }
  // 圓柱（碗、墊子）：側面＋頂面
  function cyl(c, cx, cy, z, h, r, top, side) {
    const [x0, y0] = P(cx, cy, z), [, y1] = P(cx, cy, z + h);
    const rx = r * V.hw * Math.SQRT2, ry = r * V.hh * Math.SQRT2;
    c.beginPath(); c.ellipse(x0, y0, rx, ry, 0, 0, Math.PI); c.lineTo(x0 - rx, y1); c.ellipse(x0, y1, rx, ry, 0, Math.PI, 0, true); c.closePath();
    c.fillStyle = side; c.fill(); c.lineWidth = 1; c.strokeStyle = EDGE; c.stroke();
    ell(c, x0, y1, rx, ry); c.fillStyle = top; c.fill(); c.stroke();
  }

  // ---- 版面 ----
  const UW = () => G.COLS + G.ROWS + 3.6;              // 寬（以 hw 為單位）
  const UH = () => 3.4 + (G.COLS + G.ROWS + 2.4) / 2;  // 高（以 hw 為單位）
  D.init = function (canvas) { cv = canvas; ctx = cv.getContext('2d'); D.layout(); };
  // mobile：只看寬度，格子太小時讓畫面可以左右滑
  D.layout = function (mobile) {
    const st = cv.parentElement;
    const w = st.clientWidth - 8, h = mobile ? Infinity : st.clientHeight - 8;
    let hw = Math.min(w / UW(), h / UH());
    if (mobile) hw = Math.max(hw, 24);
    hw = Math.max(10, Math.floor(hw * 2) / 2);
    V = { hw, hh: hw / 2, zu: hw * 1.2, ox: (G.ROWS + 3.1) * hw, oy: 3.2 * hw };
    T = hw * 1.4;
    W = UW() * hw; H = UH() * hw;
    dpr = Math.min(3, window.devicePixelRatio || 1);
    cv.style.width = W + 'px'; cv.style.height = H + 'px';
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    return { W, H };
  };
  // 格子中心座標（sim 用整數＝格子中心）→ 螢幕
  const at = (x, y, z) => P(x + 0.5, y + 0.5, z);
  D.toWorld = function (clientX, clientY) {
    const r = cv.getBoundingClientRect();
    const a = (clientX - r.left - V.ox) / V.hw, b = (clientY - r.top - V.oy) / V.hh;
    return { x: (a + b) / 2 - 0.5, y: (b - a) / 2 - 0.5 };
  };

  // ---- 房間 ----
  const STARS = Array.from({ length: 30 }, (_, i) => [((i * 73) % 97) / 97, ((i * 41) % 89) / 89, (i % 3) + 1]);
  // 牆上的窗（在 y=0 牆：沿 x；在 x=0 牆：沿 y），外面是宇宙
  function wallWin(t, onX, a, b, z0, z1, deco) {
    const pts = onX ? [P(a, 0, z0), P(b, 0, z0), P(b, 0, z1), P(a, 0, z1)] : [P(0, a, z0), P(0, b, z0), P(0, b, z1), P(0, a, z1)];
    ctx.save();
    poly(ctx, pts); ctx.fillStyle = '#1d1840'; ctx.fill(); ctx.clip();
    const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]);
    const x0 = Math.min(...xs), y0 = Math.min(...ys), w = Math.max(...xs) - x0, h = Math.max(...ys) - y0;
    STARS.forEach(([sx, sy, s], i) => {
      ctx.fillStyle = `rgba(255,255,255,${0.35 + 0.65 * (0.5 + 0.5 * Math.sin(t * 2 + i))})`;
      ctx.fillRect(x0 + sx * w, y0 + sy * h, s * 0.8, s * 0.8);
    });
    if (deco === 'planet') {
      const [px, py] = onX ? P(a + (b - a) * 0.65, 0, (z0 + z1) / 2) : P(0, a + (b - a) * 0.35, (z0 + z1) / 2);
      ell(ctx, px, py, V.hw * 0.4, V.hw * 0.4); ctx.fillStyle = '#ffb86b'; ctx.fill();
      ell(ctx, px, py, V.hw * 0.7, V.hw * 0.13, -0.35); ctx.strokeStyle = '#ffe2b0'; ctx.lineWidth = 2; ctx.stroke();
    } else if (deco === 'ufo') {
      const k = 0.5 + 0.3 * Math.sin(t * 0.7);
      const [ux, uy] = onX ? P(a + (b - a) * k, 0, (z0 + z1) / 2) : P(0, a + (b - a) * k, (z0 + z1) / 2);
      ell(ctx, ux, uy - V.hw * 0.1, V.hw * 0.2, V.hw * 0.16); ctx.fillStyle = '#9be7ff'; ctx.fill();
      ell(ctx, ux, uy, V.hw * 0.45, V.hw * 0.13); ctx.fillStyle = '#c9c9d9'; ctx.fill();
    }
    ctx.restore();
    // 窗框
    poly(ctx, pts); ctx.lineWidth = Math.max(2, V.hw * 0.08); ctx.strokeStyle = '#fff'; ctx.stroke();
    const m = (a + b) / 2;
    const l = onX ? [P(m, 0, z0), P(m, 0, z1)] : [P(0, m, z0), P(0, m, z1)];
    ctx.beginPath(); ctx.moveTo(...l[0]); ctx.lineTo(...l[1]); ctx.lineWidth = Math.max(1.5, V.hw * 0.06); ctx.stroke();
  }
  // 牆上的斜字（貼著牆面）
  function wallText(onX, along, z, text, size, color, bg) {
    const [x, y] = onX ? P(along, 0, z) : P(0, along, z);
    ctx.save(); ctx.translate(x, y);
    ctx.transform(1, onX ? 0.5 : -0.5, 0, 1, 0, 0);
    ctx.font = `bold ${Math.round(size)}px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    if (bg) {
      const w = ctx.measureText(text).width + size * 1.2;
      rr(ctx, -w / 2, -size * 0.85, w, size * 1.7, size * 0.4); ctx.fillStyle = bg; ctx.fill();
      ctx.lineWidth = 2; ctx.strokeStyle = OUT; ctx.stroke();
    }
    ctx.fillStyle = color; ctx.fillText(text, 0, 1);
    ctx.restore();
  }
  function drawRoom(t) {
    const S = G.S, C = G.COLS, R = G.ROWS;
    ctx.fillStyle = '#2a2145'; ctx.fillRect(0, 0, W, H);
    // 街道人行道
    face(ctx, [P(-1.6, R, 0), P(C + 1.2, R, 0), P(C + 1.2, R + 1.4, 0), P(-1.6, R + 1.4, 0)], '#b9b4c9', false);
    for (let i = -1; i <= C; i++) { const a = P(i, R, 0), b = P(i, R + 1.4, 0); ctx.beginPath(); ctx.moveTo(...a); ctx.lineTo(...b); ctx.strokeStyle = 'rgba(90,80,110,.25)'; ctx.lineWidth = 1; ctx.stroke(); }
    // 地板厚度（右前方）
    face(ctx, [P(C, 0, 0), P(C, R, 0), P(C, R, -0.3), P(C, 0, -0.3)], '#a99878');
    // 地板磁磚
    for (let y = 0; y < R; y++) for (let x = 0; x < C; x++) {
      face(ctx, [P(x, y, 0), P(x + 1, y, 0), P(x + 1, y + 1, 0), P(x, y + 1, 0)], (x + y) % 2 ? '#f1e2c8' : '#fbf1de', 'rgba(170,150,120,.35)');
    }
    // 門墊
    const d = G.DOOR;
    face(ctx, [P(d.x + 0.12, d.y + 0.15, 0), P(d.x + 0.88, d.y + 0.15, 0), P(d.x + 0.88, d.y + 0.95, 0), P(d.x + 0.12, d.y + 0.95, 0)], '#e07a5f');
    // 後牆（y=0 沿 x、x=0 沿 y）
    face(ctx, [P(0, 0, 0), P(0, R, 0), P(0, R, WH), P(0, 0, WH)], '#e2d6fa');
    face(ctx, [P(0, 0, 0), P(C, 0, 0), P(C, 0, WH), P(0, 0, WH)], '#efe6ff');
    // 牆腳線與上緣彩條
    [[0, 0.16, '#9c8ad6'], [WH - 0.42, WH - 0.3, '#ff8fb0'], [WH - 0.3, WH - 0.2, '#ffd166'], [WH - 0.2, WH - 0.1, '#7bc96f']].forEach(([z0, z1, col]) => {
      face(ctx, [P(0, 0, z0), P(0, R, z0), P(0, R, z1), P(0, 0, z1)], shade(col, -0.06), false);
      face(ctx, [P(0, 0, z0), P(C, 0, z0), P(C, 0, z1), P(0, 0, z1)], col, false);
    });
    // 窗戶
    wallWin(t, true, 0.6, 3.4, 0.55, 1.6, 'planet');
    wallWin(t, true, C - 3.4, C - 0.6, 0.55, 1.6, 'ufo');
    wallWin(t, false, 1.2, 3.8, 0.55, 1.6, null);
    wallWin(t, false, R - 3.6, R - 1.0, 0.55, 1.6, 'ufo');
    // 招牌
    const f = G.FACTIONS[S.faction];
    wallText(true, C / 2, 1.1, `${f.icon} 吸貓擼狗店`, V.hw * 0.48, '#5a3a22', '#ffd166');
    wallText(true, C / 2, 0.5, f.name + ' 地球分店', V.hw * 0.3, '#7d6bb5');
    // 牆頂
    face(ctx, [P(-CAP, -CAP, WH), P(C, -CAP, WH), P(C, 0, WH), P(0, 0, WH)], '#9c8ad6');
    face(ctx, [P(-CAP, -CAP, WH), P(0, 0, WH), P(0, R, WH), P(-CAP, R, WH)], '#8e7cc8');
    face(ctx, [P(C, -CAP, 0), P(C, 0, 0), P(C, 0, WH), P(C, -CAP, WH)], '#7d6bb5');
    face(ctx, [P(-CAP, R, 0), P(0, R, 0), P(0, R, WH), P(-CAP, R, WH)], '#6c5aa5');
  }
  // 前方矮玻璃牆（要跟人物一起排深度）
  function frontWall(seg) {
    const H2 = 0.42, g = 'rgba(190,230,255,.45)';
    if (seg.side === 'y') {
      const x = seg.i, y = G.ROWS;
      face(ctx, [P(x, y, 0), P(x + 1, y, 0), P(x + 1, y, H2), P(x, y, H2)], g, 'rgba(120,150,190,.6)');
      box(ctx, x, y - 0.06, 1, 0.12, H2, 0.06, '#d9cdf5');
    } else {
      const x = G.COLS, y = seg.i;
      face(ctx, [P(x, y, 0), P(x, y + 1, 0), P(x, y + 1, H2), P(x, y, H2)], g, 'rgba(120,150,190,.6)');
      box(ctx, x - 0.06, y, 0.12, 1, H2, 0.06, '#d9cdf5');
    }
  }

  // ---- 家具（i,j = 格子）----
  // 角色坐在家具上時的高度
  const FURN_Z = { station: 0.42, counter: 0.62, chair: 0.3, bowl: 0.05, tower: 1.22, dogbed: 0.14, plant: 0 };
  function drawFurn(c, type, i, j) {
    const ci = i + 0.5, cj = j + 0.5;
    switch (type) {
      case 'station': {
        disc(c, ci, cj, 0, 0.45, 'rgba(0,0,0,.12)', false);
        box(c, i + 0.12, j + 0.12, 0.76, 0.76, 0, 0.3, '#d9a066');
        box(c, i + 0.16, j + 0.16, 0.68, 0.68, 0.3, 0.1, '#ffb3c7');
        c.fillStyle = '#ff8fb0';
        [[0, 0.06, 0.13], [-0.14, -0.1, 0.06], [-0.04, -0.17, 0.06], [0.08, -0.15, 0.06], [0.17, -0.06, 0.06]].forEach(([dx, dy, r]) => {
          const [sx, sy] = P(ci + dx, cj + dy, 0.4); ell(c, sx, sy, r * V.hw, r * V.hh); c.fill();
        });
        break;
      }
      case 'counter':
        disc(c, ci, cj, 0, 0.5, 'rgba(0,0,0,.12)', false);
        box(c, i + 0.06, j + 0.1, 0.88, 0.8, 0, 0.56, '#f3ede4');
        box(c, i + 0.055, j + 0.095, 0.89, 0.81, 0.36, 0.08, '#ff8fb0');
        box(c, i + 0.04, j + 0.08, 0.92, 0.84, 0.56, 0.06, '#fffaf2');
        box(c, i + 0.58, j + 0.16, 0.3, 0.32, 0.62, 0.2, '#9aa0ad');
        face(c, [P(i + 0.6, j + 0.48, 0.92), P(i + 0.86, j + 0.48, 0.92), P(i + 0.86, j + 0.48, 0.8), P(i + 0.6, j + 0.48, 0.8)], '#7cf0a0');
        break;
      case 'chair':
        disc(c, ci, cj, 0, 0.32, 'rgba(0,0,0,.12)', false);
        [[0.26, 0.26], [0.66, 0.26], [0.26, 0.66], [0.66, 0.66]].forEach(([a, b]) => box(c, i + a, j + b, 0.08, 0.08, 0, 0.22, '#4a7fb5'));
        box(c, i + 0.22, j + 0.22, 0.56, 0.56, 0.22, 0.08, '#6aa9e0');
        box(c, i + 0.22, j + 0.22, 0.1, 0.56, 0.3, 0.42, '#5a95cf');
        break;
      case 'bowl':
        cyl(c, ci, cj, 0, 0.12, 0.3, '#b5652e', '#e85d75');
        c.fillStyle = '#8a4a1e';
        [[-0.12, -0.04], [0.02, 0.06], [0.12, -0.06], [-0.04, 0.12], [0.08, 0.14]].forEach(([dx, dy]) => { const [sx, sy] = P(ci + dx, cj + dy, 0.12); ell(c, sx, sy, V.hw * 0.06, V.hh * 0.06); c.fill(); });
        break;
      case 'tower':
        disc(c, ci, cj, 0, 0.45, 'rgba(0,0,0,.12)', false);
        box(c, i + 0.1, j + 0.1, 0.8, 0.8, 0, 0.12, '#b48ee0');
        box(c, i + 0.24, j + 0.24, 0.12, 0.12, 0.12, 1.0, '#e6cfa8');
        box(c, i + 0.62, j + 0.6, 0.12, 0.12, 0.12, 0.58, '#e6cfa8');
        box(c, i + 0.4, j + 0.36, 0.5, 0.5, 0.7, 0.07, '#9b7ede');
        box(c, i + 0.1, j + 0.1, 0.52, 0.52, 1.12, 0.08, '#9b7ede');
        { const [sx, sy] = P(i + 0.85, j + 0.4, 0.7); c.beginPath(); c.moveTo(sx, sy); c.lineTo(sx, sy + V.zu * 0.3); c.strokeStyle = '#888'; c.lineWidth = 1; c.stroke(); ell(c, sx, sy + V.zu * 0.34, V.hw * 0.08, V.hw * 0.08); fs(c, '#ff6b6b'); }
        break;
      case 'dogbed':
        cyl(c, ci, cj, 0, 0.14, 0.44, '#f2dfc0', '#8a5a3a');
        disc(c, ci, cj, 0.14, 0.3, '#fbefdc');
        { // 骨頭
          const [a1, b1] = P(ci + 0.18, cj - 0.22, 0.2), [a2, b2] = P(ci + 0.32, cj - 0.02, 0.2);
          c.beginPath(); c.moveTo(a1, b1); c.lineTo(a2, b2); c.strokeStyle = OUT; c.lineWidth = V.hw * 0.12; c.lineCap = 'round'; c.stroke(); c.strokeStyle = '#fff'; c.lineWidth = V.hw * 0.07; c.stroke();
          [[a1, b1], [a2, b2]].forEach(([x, y]) => { ell(c, x, y, V.hw * 0.07, V.hw * 0.07); fs(c, '#fff', 1); });
        }
        break;
      case 'plant': {
        disc(c, ci, cj, 0, 0.25, 'rgba(0,0,0,.12)', false);
        box(c, i + 0.32, j + 0.32, 0.36, 0.36, 0, 0.3, '#d9774b');
        const [sx, sy] = P(ci, cj, 0.55);
        [[-0.35, 0.1, -0.5], [0.35, 0.1, 0.5], [0, -0.25, 0], [-0.2, 0.3, -1], [0.2, 0.3, 1]].forEach(([dx, dy, rot]) => { ell(c, sx + dx * V.hw, sy + dy * V.hw, V.hw * 0.17, V.hw * 0.34, rot); fs(c, '#5cb85c', 1); });
        break;
      }
    }
  }
  const iconCache = {};
  D.furnIcon = function (type) {
    if (iconCache[type]) return iconCache[type];
    const c = document.createElement('canvas'), s = 64; c.width = s; c.height = s;
    const keep = V;
    V = { hw: 22, hh: 11, zu: 22 * 1.2, ox: 32, oy: 36 - (type === 'tower' ? 0 : 6) };
    drawFurn(c.getContext('2d'), type, 0, 0);
    V = keep;
    return (iconCache[type] = c.toDataURL());
  };

  // ---- 貓狗星人 ----
  // mode: walk / sit / sleep / eat / play / happy
  function drawPet(c, p, x, y, s, mode) {
    const co = p.coat, base = co.b, dark = shade(base, -0.3), light = co.p || shade(base, 0.25);
    const lw = Math.max(1, s * 0.08);
    c.save(); c.translate(x, y);
    ell(c, 0, s * 0.62, s * 0.62, s * 0.15); fs(c, 'rgba(0,0,0,.16)');
    let bob = 0;
    if (mode === 'walk') bob = -Math.abs(Math.sin(p.anim * 9)) * s * 0.15;
    if (mode === 'play') bob = -Math.abs(Math.sin(p.anim * 5)) * s * 0.35;
    if (mode === 'happy') bob = -Math.abs(Math.sin(p.anim * 7)) * s * 0.06;
    c.translate(0, bob); c.scale(p.face || 1, 1);
    c.lineJoin = 'round'; c.lineCap = 'round';
    const sleep = mode === 'sleep', cat = p.species === 'cat';
    // 尾巴
    const wag = Math.sin(p.anim * (cat ? 3 : 14)) * s * (cat ? 0.12 : 0.15);
    c.beginPath();
    if (sleep) { c.moveTo(-s * 0.5, s * 0.45); c.quadraticCurveTo(-s * 0.85, s * 0.55, -s * 0.6, s * 0.65); }
    else if (cat) { c.moveTo(-s * 0.42, s * 0.35); c.quadraticCurveTo(-s * 0.95, s * 0.2 + wag, -s * 0.72, -s * 0.3 + wag); }
    else { c.moveTo(-s * 0.42, s * 0.2); c.quadraticCurveTo(-s * 0.7, s * 0.05, -s * 0.66 + wag, -s * 0.28); }
    c.strokeStyle = OUT; c.lineWidth = s * (cat ? 0.24 : 0.28); c.stroke();
    c.strokeStyle = base; c.lineWidth = s * (cat ? 0.13 : 0.17); c.stroke();
    // 身體
    if (sleep) ell(c, 0, s * 0.38, s * 0.6, s * 0.28);
    else ell(c, -s * 0.05, s * 0.28, s * 0.46, s * 0.38);
    fs(c, base, lw);
    if (co.sp) { c.fillStyle = co.sp; [[-0.2, 0.2], [0.05, 0.4], [-0.3, 0.42]].forEach(([dx, dy]) => { ell(c, dx * s, dy * s, s * 0.08, s * 0.07); c.fill(); }); }
    if (co.p && !sleep) { ell(c, s * 0.12, s * 0.34, s * 0.2, s * 0.24); c.fillStyle = light; c.fill(); }
    // 前腳
    if (!sleep) {
      const step = mode === 'walk' ? Math.sin(p.anim * 9) * s * 0.06 : 0;
      ell(c, s * 0.02 + step, s * 0.62, s * 0.12, s * 0.08); fs(c, light, lw * 0.8);
      ell(c, s * 0.26 - step, s * 0.62, s * 0.12, s * 0.08); fs(c, light, lw * 0.8);
    }
    // 頭
    const hx = sleep ? s * 0.32 : s * 0.2, hy = sleep ? s * 0.18 : -s * 0.22, hr = s * 0.42;
    if (cat) {
      [[[-0.72, -0.4], [-0.58, -1.22], [-0.08, -0.82]], [[0.12, -0.86], [0.62, -1.2], [0.76, -0.36]]].forEach(tri => {
        c.beginPath(); tri.forEach(([ax, ay], i) => (i ? c.lineTo : c.moveTo).call(c, hx + ax * hr, hy + ay * hr)); c.closePath(); fs(c, base, lw);
      });
      c.fillStyle = '#ffb3c7';
      c.beginPath(); c.moveTo(hx - 0.6 * hr, hy - 0.55 * hr); c.lineTo(hx - 0.52 * hr, hy - 1.02 * hr); c.lineTo(hx - 0.25 * hr, hy - 0.78 * hr); c.closePath(); c.fill();
    }
    ell(c, hx, hy, hr, hr * 0.92); fs(c, base, lw);
    if (co.p2) { c.save(); ell(c, hx, hy, hr, hr * 0.92); c.clip(); ell(c, hx - hr * 0.45, hy - hr * 0.55, hr * 0.6, hr * 0.5); c.fillStyle = co.p2; c.fill(); c.restore(); ell(c, hx, hy, hr, hr * 0.92); c.lineWidth = lw; c.strokeStyle = OUT; c.stroke(); }
    if (!cat) {
      ell(c, hx - hr * 0.62, hy - hr * 0.05, hr * 0.26, hr * 0.55, 0.35); fs(c, dark, lw);
      ell(c, hx + hr * 0.5, hy - hr * 0.42, hr * 0.18, hr * 0.32, -0.6); fs(c, dark, lw);
    }
    // 口鼻
    if (!cat || co.p) { ell(c, hx + hr * 0.45, hy + hr * 0.32, hr * (cat ? 0.32 : 0.4), hr * 0.27); c.fillStyle = cat ? light : (co.p || shade(base, 0.35)); c.fill(); }
    if (cat) { c.beginPath(); c.moveTo(hx + hr * 0.55, hy + hr * 0.14); c.lineTo(hx + hr * 0.75, hy + hr * 0.14); c.lineTo(hx + hr * 0.65, hy + hr * 0.27); c.closePath(); c.fillStyle = '#ff7aa8'; c.fill(); }
    else { ell(c, hx + hr * 0.78, hy + hr * 0.16, hr * 0.13, hr * 0.1); c.fillStyle = '#2a1c22'; c.fill(); }
    // 眼睛：方形黑點；睡覺、開心是線
    c.fillStyle = '#1a1020'; c.strokeStyle = '#1a1020'; c.lineWidth = Math.max(1, s * 0.06);
    const eyes = [[hx + hr * 0.18, hy - hr * 0.12, 1], [hx + hr * 0.62, hy - hr * 0.16, 0.8]];
    eyes.forEach(([ex, ey, k]) => {
      if (sleep) { c.beginPath(); c.moveTo(ex - hr * 0.12 * k, ey); c.lineTo(ex + hr * 0.12 * k, ey); c.stroke(); }
      else if (mode === 'happy' || mode === 'eat') { c.beginPath(); c.moveTo(ex - hr * 0.12 * k, ey + hr * 0.04); c.lineTo(ex, ey - hr * 0.08); c.lineTo(ex + hr * 0.12 * k, ey + hr * 0.04); c.stroke(); }
      else c.fillRect(ex - hr * 0.08 * k, ey - hr * 0.12 * k, hr * 0.16 * k, hr * 0.22 * k);
    });
    ell(c, hx + hr * 0.05, hy + hr * 0.22, hr * 0.12, hr * 0.07); c.fillStyle = 'rgba(255,120,150,.45)'; c.fill();
    // 外星天線（粉＝服務、綠＝結帳）
    const ax = hx + hr * 0.15, ay = hy - hr * 0.88, glow = p.role === 'service' ? '#ff6fae' : '#3ddc84';
    c.beginPath(); c.moveTo(ax, ay); c.quadraticCurveTo(ax + hr * 0.3, ay - hr * 0.45, ax + hr * 0.1 + Math.sin(p.anim * 4) * hr * 0.08, ay - hr * 0.7);
    c.strokeStyle = OUT; c.lineWidth = Math.max(1, s * 0.06); c.stroke();
    ell(c, ax + hr * 0.1 + Math.sin(p.anim * 4) * hr * 0.08, ay - hr * 0.72, hr * 0.15, hr * 0.15); fs(c, glow, lw * 0.7);
    c.restore();
  }
  const petIconCache = {};
  D.petIcon = function (p) {
    const k = p.species + JSON.stringify(p.coat) + p.role;
    if (petIconCache[k]) return petIconCache[k];
    const c = document.createElement('canvas'); c.width = 72; c.height = 72;
    drawPet(c.getContext('2d'), { species: p.species, coat: p.coat, role: p.role, anim: 0, face: 1 }, 34, 40, 26, 'sit');
    return (petIconCache[k] = c.toDataURL());
  };

  // ---- 地球人客人 ----
  function drawCust(c, cu, x, y, s, mode) {
    const L = cu.look, lw = Math.max(1, s * 0.07);
    c.save(); c.translate(x, y);
    ell(c, 0, s * 0.62, s * 0.45, s * 0.12); fs(c, 'rgba(0,0,0,.16)');
    let bob = 0;
    if (mode === 'walk') bob = -Math.abs(Math.sin(cu.anim * 8)) * s * 0.1;
    if (mode === 'sit') bob = s * 0.08;
    c.translate(0, bob); c.scale(cu.face || 1, 1);
    c.lineJoin = 'round'; c.lineCap = 'round';
    // 腳
    const st = mode === 'walk' ? Math.sin(cu.anim * 8) * s * 0.08 : 0;
    c.fillStyle = '#4a4458';
    c.fillRect(-s * 0.18 + st, s * 0.3, s * 0.14, s * 0.3); c.fillRect(s * 0.04 - st, s * 0.3, s * 0.14, s * 0.3);
    // 長髮在後面
    if (L.long) { rr(c, -s * 0.36, -s * 0.6, s * 0.62, s * 0.62, s * 0.2); fs(c, L.hair, lw); }
    // 身體
    rr(c, -s * 0.3, -s * 0.12, s * 0.6, s * 0.52, s * 0.18); fs(c, L.shirt, lw);
    // 手
    c.strokeStyle = OUT; c.lineWidth = s * 0.17;
    const reach = mode === 'pet' ? [s * 0.62, -s * 0.02 + Math.sin(cu.anim * 10) * s * 0.06] : mode === 'pay' ? [s * 0.5, -s * 0.05] : [s * 0.2, s * 0.32];
    c.beginPath(); c.moveTo(s * 0.12, -s * 0.02); c.lineTo(reach[0], reach[1]); c.stroke();
    c.strokeStyle = L.skin; c.lineWidth = s * 0.1; c.stroke();
    // 頭
    ell(c, 0, -s * 0.42, s * 0.34, s * 0.32); fs(c, L.skin, lw);
    c.beginPath(); c.arc(0, -s * 0.46, s * 0.36, Math.PI * 1.0, Math.PI * 2.0); c.lineTo(s * 0.36, -s * 0.5);
    c.quadraticCurveTo(s * 0.1, -s * 0.6, -s * 0.05, -s * 0.48); c.lineTo(-s * 0.36, -s * 0.36); c.closePath(); fs(c, L.hair, lw);
    c.fillStyle = '#1a1020';
    if (mode === 'pet' || cu.happy) {
      c.strokeStyle = '#1a1020'; c.lineWidth = Math.max(1, s * 0.05);
      [[s * 0.12, -s * 0.38], [s * 0.26, -s * 0.39]].forEach(([ex, ey]) => { c.beginPath(); c.moveTo(ex - s * 0.04, ey + s * 0.02); c.lineTo(ex, ey - s * 0.03); c.lineTo(ex + s * 0.04, ey + s * 0.02); c.stroke(); });
    } else {
      c.fillRect(s * 0.1, -s * 0.42, s * 0.06, s * 0.08); c.fillRect(s * 0.24, -s * 0.43, s * 0.05, s * 0.07);
    }
    if (cu.angry) { c.fillStyle = '#ff6b6b'; c.fillRect(s * 0.08, -s * 0.49, s * 0.1, s * 0.025); }
    c.restore();
  }

  function bar(x, y, w, v, color) {
    const h = Math.max(3, T * 0.08);
    rr(ctx, x - w / 2 - 1, y - 1, w + 2, h + 2, 2); ctx.fillStyle = 'rgba(30,20,40,.7)'; ctx.fill();
    ctx.fillStyle = color; ctx.fillRect(x - w / 2, y, w * Math.max(0, Math.min(1, v)), h);
  }
  function emoji(x, y, e, size) {
    ctx.font = `${Math.round(size || T * 0.32)}px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(e, x, y);
  }
  const fatColor = v => (v < 0.5 ? '#5ad17a' : v < 0.8 ? '#f2c94c' : '#ff6b6b');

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
  // 角色腳底螢幕位置
  function feet(a) { return at(a.x, a.y, zOf(a)); }

  function diamond(x, y, fill, stroke) {
    poly(ctx, [P(x, y, 0), P(x + 1, y, 0), P(x + 1, y + 1, 0), P(x, y + 1, 0)]);
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = 1; ctx.stroke(); }
  }

  D.render = function (now) {
    const S = G.S;
    if (!S || !ctx) return;
    const t = now / 1000;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    drawRoom(t);

    // 網格線（建造模式）
    if (D.showGrid) for (let y = 0; y < G.ROWS; y++) for (let x = 0; x < G.COLS; x++) diamond(x, y, null, 'rgba(90,70,120,.28)');
    // 建造預覽
    const hv = D.hover;
    if (hv && hv.x >= 0 && hv.y >= 0 && hv.x < G.COLS && hv.y < G.ROWS) diamond(hv.x, hv.y, hv.ok ? 'rgba(90,209,122,.45)' : 'rgba(255,107,107,.45)');

    // 深度排序：x+y 越大越前面
    const list = [];
    S.furn.forEach(f => list.push({ k: f.x + f.y, d: () => drawFurn(ctx, f.type, f.x, f.y) }));
    if (hv && hv.ok && hv.type && hv.type !== 'remove') list.push({ k: hv.x + hv.y, d: () => { ctx.globalAlpha = 0.6; drawFurn(ctx, hv.type, hv.x, hv.y); ctx.globalAlpha = 1; } });
    for (let i = 0; i < G.COLS; i++) if (i !== G.DOOR.x) list.push({ k: i + G.ROWS - 0.45, d: () => frontWall({ side: 'y', i }) });
    for (let i = 0; i < G.ROWS; i++) list.push({ k: G.COLS + i - 0.45, d: () => frontWall({ side: 'x', i }) });
    S.pets.forEach(p => list.push({ k: p.x + p.y + 0.02, d: () => {
      const [x, y] = feet(p);
      if (G.UI && G.UI.sel === p.id) { ell(ctx, x, y + T * 0.2, T * 0.38, T * 0.15); ctx.strokeStyle = '#ffd34d'; ctx.lineWidth = 3; ctx.stroke(); }
      drawPet(ctx, p, x, y - T * 0.12, T * 0.36, petMode(p));
    } }));
    S.custs.forEach(c => list.push({ k: c.x + c.y + 0.01, d: () => {
      const [x, y] = feet(c);
      drawCust(ctx, c, x, y - T * 0.2, T * 0.42, custMode(c));
    } }));
    list.sort((a, b) => a.k - b.k).forEach(e => e.d());

    // 狀態條與圖示
    S.pets.forEach(p => {
      const [x, y0] = feet(p), y = y0 - T * 0.12;
      bar(x, y - T * 0.62, T * 0.5, p.fatigue / G.TIRED, fatColor(p.fatigue / G.TIRED));
      const m = petMode(p);
      const ic = m === 'sleep' ? (p.state === 'floor' ? '😩' : '💤') : m === 'eat' ? '🍖' : m === 'play' ? '🧶' : null;
      if (ic) emoji(x + T * 0.34, y - T * 0.5 + Math.sin(p.anim * 3) * 2, ic, T * 0.28);
    });
    S.custs.forEach(c => {
      if (c.state === 'leave' || c.state === 'enter') return;
      const [x, y0] = feet(c), y = y0 - T * 0.2;
      if (c.state === 'petting') bar(x, y - T * 0.66, T * 0.5, c.sat / 100, '#ff7aa8');
      else if (c.state === 'paying') { bar(x, y - T * 0.66, T * 0.5, c.payT, '#3ddc84'); emoji(x + T * 0.36, y - T * 0.6, '💳', T * 0.26); }
      else {
        const v = c.pat / c.maxPat;
        bar(x, y - T * 0.66, T * 0.44, v, v > 0.5 ? '#9be7ff' : v > 0.25 ? '#f2c94c' : '#ff6b6b');
        if (c.state !== 'queue') emoji(x + T * 0.36, y - T * 0.62, c.pref === 'cat' ? '🐱' : c.pref === 'dog' ? '🐶' : '💗', T * 0.26);
      }
    });
    // 飄字
    G.FX.forEach(e => {
      const k = e.t / e.life;
      ctx.globalAlpha = 1 - k * k;
      ctx.font = `bold ${Math.round(T * (e.big ? 0.4 : 0.3))}px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      const [x, y0] = at(e.x, e.y, 0), y = y0 - k * T * 0.7;
      ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(40,20,40,.7)'; ctx.strokeText(e.text, x, y);
      ctx.fillStyle = e.color; ctx.fillText(e.text, x, y);
      ctx.globalAlpha = 1;
    });
  };

  // 點到哪隻貓狗（用螢幕距離）
  D.pickPetAt = function (clientX, clientY) {
    const r = cv.getBoundingClientRect(), mx = clientX - r.left, my = clientY - r.top;
    let best = null, bd = T * 0.6;
    G.S.pets.forEach(p => { const [x, y] = feet(p); const d = Math.hypot(x - mx, y - T * 0.3 - my); if (d < bd) { bd = d; best = p; } });
    return best;
  };
})();
