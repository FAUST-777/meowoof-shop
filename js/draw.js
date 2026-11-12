// 畫面：全部用 Canvas 程式繪製（不用外部圖片）
(function () {
  const G = window.G;
  const D = G.DRAW = {};
  let cv, ctx, T = 48, ox = 0, oy = 0, W = 0, H = 0, dpr = 1;
  const OUT = '#3b2a35';
  const FONT = '"PingFang TC","Noto Sans TC","Microsoft JhengHei",sans-serif';
  D.hover = null; // { x, y, type, ok }

  // ---- 色彩小工具 ----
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

  // ---- 版面 ----
  D.init = function (canvas) { cv = canvas; ctx = cv.getContext('2d'); D.layout(); };
  D.layout = function () {
    const st = cv.parentElement;
    const w = st.clientWidth - 8, h = st.clientHeight - 8;
    T = Math.max(20, Math.floor(Math.min(w / (G.COLS + 0.4), h / (G.ROWS + 2.7))));
    W = T * (G.COLS + 0.4); H = T * (G.ROWS + 2.7);
    dpr = Math.min(3, window.devicePixelRatio || 1);
    cv.style.width = W + 'px'; cv.style.height = H + 'px';
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    ox = T * 0.2; oy = T * 1.6;
  };
  D.ratio = () => (G.ROWS + 2.7) / (G.COLS + 0.4);
  const px = x => ox + (x + 0.5) * T, py = y => oy + (y + 0.5) * T;
  D.toWorld = function (clientX, clientY) {
    const r = cv.getBoundingClientRect();
    return { x: (clientX - r.left - ox) / T - 0.5, y: (clientY - r.top - oy) / T - 0.5 };
  };

  // ---- 房間 ----
  const STARS = Array.from({ length: 40 }, (_, i) => [((i * 73) % 97) / 97, ((i * 41) % 89) / 89, (i % 3) + 1]);
  function drawRoom(t) {
    const S = G.S;
    // 外框背景
    ctx.fillStyle = '#5b4a8a'; ctx.fillRect(0, 0, W, H);
    // 牆
    const wg = ctx.createLinearGradient(0, 0, 0, oy);
    wg.addColorStop(0, '#9c8ad6'); wg.addColorStop(1, '#7d6bb5');
    ctx.fillStyle = wg; ctx.fillRect(0, 0, W, oy);
    // 窗戶（外面是宇宙）
    [[0.6, 2.6], [G.COLS - 3.2, 2.6]].forEach(([wx, ww], wi) => {
      const x = ox + wx * T, y = T * 0.22, w = ww * T, h = oy - T * 0.55;
      rr(ctx, x - 3, y - 3, w + 6, h + 6, 6); fs(ctx, '#f3e9ff');
      rr(ctx, x, y, w, h, 4);
      ctx.save(); ctx.clip();
      ctx.fillStyle = '#1d1840'; ctx.fillRect(x, y, w, h);
      STARS.forEach(([sx, sy, s], i) => {
        const tw = 0.5 + 0.5 * Math.sin(t * 2 + i);
        ctx.fillStyle = `rgba(255,255,255,${0.4 + tw * 0.6})`;
        ctx.fillRect(x + sx * w, y + sy * h, s * 0.8, s * 0.8);
      });
      if (wi === 0) { ell(ctx, x + w * 0.72, y + h * 0.4, T * 0.32, T * 0.32); fs(ctx, '#ffb86b'); ell(ctx, x + w * 0.72, y + h * 0.4, T * 0.55, T * 0.1, -0.3); ctx.strokeStyle = '#ffe2b0'; ctx.lineWidth = 2; ctx.stroke(); }
      else { // 小飛碟
        const ux = x + w * (0.3 + 0.2 * Math.sin(t * 0.7)), uy = y + h * 0.5;
        ell(ctx, ux, uy - T * 0.08, T * 0.16, T * 0.13); fs(ctx, '#9be7ff');
        ell(ctx, ux, uy, T * 0.36, T * 0.1); fs(ctx, '#c9c9d9');
      }
      ctx.restore();
      ctx.fillStyle = '#f3e9ff'; ctx.fillRect(x + w / 2 - 1.5, y, 3, h);
    });
    // 招牌
    const f = G.FACTIONS[S.faction];
    const label = `${f.icon} 吸貓擼狗店`;
    ctx.font = `bold ${Math.round(T * 0.42)}px ${FONT}`;
    const tw = ctx.measureText(label).width + T * 0.6;
    const sx = W / 2 - tw / 2, sy = T * 0.25, sh = T * 0.75;
    rr(ctx, sx, sy, tw, sh, T * 0.2); fs(ctx, '#ffd166', 2);
    ctx.fillStyle = '#5a3a22'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(label, W / 2, sy + sh / 2 + 1);
    ctx.font = `${Math.round(T * 0.26)}px ${FONT}`; ctx.fillStyle = '#fff';
    ctx.fillText(f.name + ' 地球分店', W / 2, sy + sh + T * 0.25);
    // 地板
    for (let y = 0; y < G.ROWS; y++) for (let x = 0; x < G.COLS; x++) {
      ctx.fillStyle = (x + y) % 2 ? '#f3e3cc' : '#fbefdd';
      ctx.fillRect(ox + x * T, oy + y * T, T + 0.5, T + 0.5);
    }
    // 牆腳
    ctx.fillStyle = '#5b4a8a'; ctx.fillRect(ox, oy - T * 0.08, G.COLS * T, T * 0.08);
    // 下方牆與門
    const by = oy + G.ROWS * T;
    ctx.fillStyle = '#7d6bb5';
    ctx.fillRect(0, by, ox + G.DOOR.x * T, T * 0.16);
    ctx.fillRect(ox + (G.DOOR.x + 1) * T, by, W, T * 0.16);
    // 街道
    ctx.fillStyle = '#b9b4c9'; ctx.fillRect(0, by + T * 0.16, W, H - by);
    ctx.fillStyle = '#a7a2b8';
    for (let i = 0; i < G.COLS + 1; i++) ctx.fillRect(ox + i * T - 1, by + T * 0.16, 2, H - by);
    // 門墊
    rr(ctx, px(G.DOOR.x) - T * 0.4, py(G.DOOR.y) - T * 0.3, T * 0.8, T * 0.6, T * 0.1); fs(ctx, '#e07a5f');
    ctx.fillStyle = '#fff'; ctx.font = `bold ${Math.round(T * 0.13)}px ${FONT}`;
    ctx.fillText('WELCOME', px(G.DOOR.x), py(G.DOOR.y) + 1);
  }

  // ---- 家具 ----
  function drawFurn(c, type, cx, cy, T) {
    const lw = Math.max(1, T * 0.04);
    switch (type) {
      case 'station':
        ell(c, cx, cy + T * 0.3, T * 0.42, T * 0.12); fs(c, 'rgba(0,0,0,.15)');
        rr(c, cx - T * 0.42, cy - T * 0.2, T * 0.84, T * 0.5, T * 0.12); fs(c, '#c98b5a', lw);
        rr(c, cx - T * 0.36, cy - T * 0.32, T * 0.72, T * 0.4, T * 0.16); fs(c, '#ffb3c7', lw);
        c.fillStyle = '#ff8fb0';
        [[0, 0.02, 0.09], [-0.12, -0.1, 0.045], [-0.04, -0.15, 0.045], [0.05, -0.15, 0.045], [0.13, -0.1, 0.045]].forEach(([dx, dy, r]) => { ell(c, cx + dx * T, cy - T * 0.1 + dy * T, r * T, r * T * 0.85); c.fill(); });
        break;
      case 'counter':
        ell(c, cx, cy + T * 0.36, T * 0.46, T * 0.1); fs(c, 'rgba(0,0,0,.15)');
        rr(c, cx - T * 0.46, cy - T * 0.18, T * 0.92, T * 0.56, T * 0.06); fs(c, '#a56b3f', lw);
        rr(c, cx - T * 0.48, cy - T * 0.3, T * 0.96, T * 0.18, T * 0.06); fs(c, '#d39a62', lw);
        rr(c, cx + T * 0.1, cy - T * 0.52, T * 0.32, T * 0.24, T * 0.04); fs(c, '#8d93a0', lw);
        rr(c, cx + T * 0.15, cy - T * 0.48, T * 0.22, T * 0.09, T * 0.02); fs(c, '#7cf0a0');
        c.fillStyle = '#ffd34d'; c.font = `bold ${Math.round(T * 0.22)}px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle';
        c.fillText('$', cx - T * 0.22, cy + T * 0.1);
        break;
      case 'chair':
        ell(c, cx, cy + T * 0.32, T * 0.3, T * 0.08); fs(c, 'rgba(0,0,0,.15)');
        c.fillStyle = '#4a7fb5'; c.fillRect(cx - T * 0.24, cy + T * 0.05, T * 0.06, T * 0.27); c.fillRect(cx + T * 0.18, cy + T * 0.05, T * 0.06, T * 0.27);
        rr(c, cx - T * 0.28, cy - T * 0.4, T * 0.56, T * 0.32, T * 0.1); fs(c, '#4a7fb5', lw);
        rr(c, cx - T * 0.3, cy - T * 0.08, T * 0.6, T * 0.18, T * 0.07); fs(c, '#6aa9e0', lw);
        break;
      case 'bowl':
        ell(c, cx, cy + T * 0.18, T * 0.34, T * 0.1); fs(c, 'rgba(0,0,0,.15)');
        c.beginPath(); c.moveTo(cx - T * 0.32, cy - T * 0.02); c.lineTo(cx + T * 0.32, cy - T * 0.02); c.lineTo(cx + T * 0.24, cy + T * 0.2); c.lineTo(cx - T * 0.24, cy + T * 0.2); c.closePath(); fs(c, '#e85d75', lw);
        ell(c, cx, cy - T * 0.02, T * 0.32, T * 0.1); fs(c, '#b5652e', lw);
        c.fillStyle = '#8a4a1e';
        [[-0.15, -0.03], [0, 0], [0.13, -0.04], [-0.05, -0.06], [0.07, 0.02]].forEach(([dx, dy]) => { ell(c, cx + dx * T, cy + dy * T, T * 0.04, T * 0.03); c.fill(); });
        break;
      case 'tower':
        ell(c, cx, cy + T * 0.36, T * 0.4, T * 0.1); fs(c, 'rgba(0,0,0,.15)');
        rr(c, cx - T * 0.4, cy + T * 0.18, T * 0.8, T * 0.18, T * 0.05); fs(c, '#b48ee0', lw);
        c.fillStyle = '#e6cfa8'; c.strokeStyle = OUT; c.lineWidth = lw;
        [[-0.2, -0.35, 0.55], [0.18, -0.6, 0.8]].forEach(([dx, top, len]) => { c.fillRect(cx + dx * T - T * 0.06, cy + top * T, T * 0.12, len * T); c.strokeRect(cx + dx * T - T * 0.06, cy + top * T, T * 0.12, len * T); });
        ell(c, cx - T * 0.2, cy - T * 0.36, T * 0.26, T * 0.08); fs(c, '#9b7ede', lw);
        ell(c, cx + T * 0.18, cy - T * 0.62, T * 0.24, T * 0.08); fs(c, '#9b7ede', lw);
        c.beginPath(); c.moveTo(cx - T * 0.38, cy - T * 0.36); c.lineTo(cx - T * 0.38, cy - T * 0.1); c.strokeStyle = '#888'; c.lineWidth = 1; c.stroke();
        ell(c, cx - T * 0.38, cy - T * 0.06, T * 0.06, T * 0.06); fs(c, '#ff6b6b');
        break;
      case 'dogbed':
        ell(c, cx, cy + T * 0.22, T * 0.44, T * 0.12); fs(c, 'rgba(0,0,0,.15)');
        ell(c, cx, cy + T * 0.05, T * 0.44, T * 0.3); fs(c, '#8a5a3a', lw);
        ell(c, cx, cy + T * 0.06, T * 0.32, T * 0.2); fs(c, '#f2dfc0', lw);
        c.save(); c.translate(cx + T * 0.2, cy - T * 0.18); c.rotate(-0.4);
        c.fillStyle = '#fff'; c.strokeStyle = OUT; c.lineWidth = lw;
        c.fillRect(-T * 0.1, -T * 0.03, T * 0.2, T * 0.06);
        [[-0.1, -0.035], [-0.1, 0.035], [0.1, -0.035], [0.1, 0.035]].forEach(([dx, dy]) => { ell(c, dx * T, dy * T, T * 0.04, T * 0.04); c.fill(); c.stroke(); });
        c.fillRect(-T * 0.1, -T * 0.03, T * 0.2, T * 0.06);
        c.restore();
        break;
      case 'plant':
        ell(c, cx, cy + T * 0.32, T * 0.24, T * 0.07); fs(c, 'rgba(0,0,0,.15)');
        [[-0.16, -0.25, -0.5], [0.16, -0.25, 0.5], [0, -0.38, 0], [-0.08, -0.12, -0.9], [0.1, -0.12, 0.9]].forEach(([dx, dy, rot]) => { ell(c, cx + dx * T, cy + dy * T, T * 0.1, T * 0.2, rot); fs(c, '#5cb85c', lw); });
        c.beginPath(); c.moveTo(cx - T * 0.2, cy - T * 0.02); c.lineTo(cx + T * 0.2, cy - T * 0.02); c.lineTo(cx + T * 0.15, cy + T * 0.32); c.lineTo(cx - T * 0.15, cy + T * 0.32); c.closePath(); fs(c, '#d9774b', lw);
        break;
    }
  }
  const iconCache = {};
  D.furnIcon = function (type) {
    if (iconCache[type]) return iconCache[type];
    const c = document.createElement('canvas'), s = 64; c.width = s; c.height = s;
    drawFurn(c.getContext('2d'), type, s / 2, s / 2 + 4, s * 0.9);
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

  D.render = function (now) {
    const S = G.S;
    if (!S || !ctx) return;
    const t = now / 1000;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    drawRoom(t);

    // 建造預覽
    const hv = D.hover;
    if (hv && hv.x >= 0 && hv.y >= 0 && hv.x < G.COLS && hv.y < G.ROWS) {
      ctx.fillStyle = hv.ok ? 'rgba(90,209,122,.35)' : 'rgba(255,107,107,.35)';
      ctx.fillRect(ox + hv.x * T, oy + hv.y * T, T, T);
      if (hv.type && hv.type !== 'remove' && hv.ok) { ctx.globalAlpha = 0.6; drawFurn(ctx, hv.type, px(hv.x), py(hv.y), T); ctx.globalAlpha = 1; }
    }
    // 網格線（建造模式）
    if (D.showGrid) {
      ctx.strokeStyle = 'rgba(90,70,120,.18)'; ctx.lineWidth = 1;
      for (let x = 0; x <= G.COLS; x++) { ctx.beginPath(); ctx.moveTo(ox + x * T, oy); ctx.lineTo(ox + x * T, oy + G.ROWS * T); ctx.stroke(); }
      for (let y = 0; y <= G.ROWS; y++) { ctx.beginPath(); ctx.moveTo(ox, oy + y * T); ctx.lineTo(ox + G.COLS * T, oy + y * T); ctx.stroke(); }
    }

    const list = [];
    S.furn.forEach(f => list.push({ y: f.y - 0.01, d: () => drawFurn(ctx, f.type, px(f.x), py(f.y), T) }));
    S.pets.forEach(p => list.push({ y: p.y + 0.02, d: () => {
      const up = onFurn(p) ? T * 0.2 : 0;
      if (G.UI && G.UI.sel === p.id) { ell(ctx, px(p.x), py(p.y) + T * 0.24 - up, T * 0.36, T * 0.13); ctx.strokeStyle = '#ffd34d'; ctx.lineWidth = 3; ctx.stroke(); }
      drawPet(ctx, p, px(p.x), py(p.y) - up, T * 0.36, petMode(p));
    } }));
    S.custs.forEach(c => list.push({ y: c.y + 0.01, d: () => drawCust(ctx, c, px(c.x), py(c.y) - T * 0.08 - (c.state === 'chair' ? T * 0.15 : 0), T * 0.42, custMode(c)) }));
    list.sort((a, b) => a.y - b.y).forEach(e => e.d());

    // 狀態條與圖示
    S.pets.forEach(p => {
      const x = px(p.x), y = py(p.y) - (onFurn(p) ? T * 0.2 : 0);
      bar(x, y - T * 0.62, T * 0.5, p.fatigue / G.TIRED, fatColor(p.fatigue / G.TIRED));
      const m = petMode(p);
      const ic = m === 'sleep' ? (p.state === 'floor' ? '😩' : '💤') : m === 'eat' ? '🍖' : m === 'play' ? '🧶' : null;
      if (ic) emoji(x + T * 0.32, y - T * 0.5 + Math.sin(p.anim * 3) * 2, ic, T * 0.26);
    });
    S.custs.forEach(c => {
      if (c.state === 'leave' || c.state === 'enter') return;
      const x = px(c.x), y = py(c.y) - T * 0.08 - (c.state === 'chair' ? T * 0.15 : 0);
      if (c.state === 'petting') bar(x, y - T * 0.66, T * 0.5, c.sat / 100, '#ff7aa8');
      else if (c.state === 'paying') { bar(x, y - T * 0.66, T * 0.5, c.payT, '#3ddc84'); emoji(x + T * 0.34, y - T * 0.6, '💳', T * 0.24); }
      else {
        const v = c.pat / c.maxPat;
        bar(x, y - T * 0.66, T * 0.44, v, v > 0.5 ? '#9be7ff' : v > 0.25 ? '#f2c94c' : '#ff6b6b');
        if (c.state !== 'queue') emoji(x + T * 0.34, y - T * 0.62, c.pref === 'cat' ? '🐱' : c.pref === 'dog' ? '🐶' : '💗', T * 0.24);
      }
    });
    // 飄字
    G.FX.forEach(e => {
      const k = e.t / e.life;
      ctx.globalAlpha = 1 - k * k;
      ctx.font = `bold ${Math.round(T * (e.big ? 0.36 : 0.28))}px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      const x = px(e.x), y = py(e.y) - k * T * 0.7;
      ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(40,20,40,.7)'; ctx.strokeText(e.text, x, y);
      ctx.fillStyle = e.color; ctx.fillText(e.text, x, y);
      ctx.globalAlpha = 1;
    });
  };

  // 點到哪隻貓狗
  D.pickPet = function (wx, wy) {
    const S = G.S; let best = null, bd = 0.6;
    S.pets.forEach(p => { const d = Math.hypot(p.x - wx, p.y - (onFurn(p) ? 0.2 : 0) - wy); if (d < bd) { bd = d; best = p; } });
    return best;
  };
})();
