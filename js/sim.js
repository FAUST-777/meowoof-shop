// 模擬：網格、尋路、貓狗與客人的行為
(function () {
  const G = window.G;
  const { rnd, pick, clamp } = G.util;
  let S = null, grid = null, spotCache = {};
  const sim = G.sim = {};
  Object.defineProperty(G, 'S', { get: () => S });
  G.FX = [];
  const fx = (x, y, text, color, big) => G.FX.push({ x, y, text, color: color || '#fff', t: 0, life: 1.3, big });
  G.fx = fx;

  const byId = id => (id == null ? null : S.furn.find(f => f.id === id) || null);
  const petById = id => (id == null ? null : S.pets.find(p => p.id === id) || null);
  const custById = id => (id == null ? null : S.custs.find(c => c.id === id) || null);
  sim.byId = byId; sim.petById = petById; sim.custById = custById;

  // ---------------- 網格與尋路 ----------------
  const inside = (x, y) => x >= 0 && y >= 0 && x < G.COLS && y < G.ROWS;
  const walk = (x, y) => inside(x, y) && !grid[y][x];
  const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  const key = (x, y) => y * G.COLS + x;
  const adj = (f, x, y) => Math.abs(f.x - x) + Math.abs(f.y - y) === 1;

  function rebuildGrid() {
    grid = [];
    for (let y = 0; y < G.ROWS; y++) grid.push(new Array(G.COLS).fill(null));
    S.furn.forEach(f => { grid[f.y][f.x] = f; });
    spotCache = {};
  }
  sim.furnAt = (x, y) => (inside(x, y) ? grid[y][x] : null);

  // 從 (sx,sy) 找到第一個符合 isGoal 的可走格，回傳路徑（不含起點）；起點可以是家具格
  function bfs(sx, sy, isGoal) {
    if (isGoal(sx, sy)) return [];
    const s = key(sx, sy), prev = new Map([[s, -1]]), q = [[sx, sy]];
    for (let qi = 0; qi < q.length; qi++) {
      const [x, y] = q[qi];
      for (const [dx, dy] of DIRS) {
        const nx = x + dx, ny = y + dy;
        if (!walk(nx, ny)) continue;
        const k = key(nx, ny);
        if (prev.has(k)) continue;
        prev.set(k, key(x, y));
        if (isGoal(nx, ny)) {
          const path = [];
          for (let c = k; c !== s; c = prev.get(c)) path.push({ x: c % G.COLS, y: Math.floor(c / G.COLS) });
          return path.reverse();
        }
        q.push([nx, ny]);
      }
    }
    return null;
  }
  function distMap(sx, sy) {
    const d = new Array(G.COLS * G.ROWS).fill(null);
    d[key(sx, sy)] = 0;
    const q = [[sx, sy]];
    for (let qi = 0; qi < q.length; qi++) {
      const [x, y] = q[qi];
      for (const [dx, dy] of DIRS) {
        const nx = x + dx, ny = y + dy;
        if (!walk(nx, ny) || d[key(nx, ny)] != null) continue;
        d[key(nx, ny)] = d[key(x, y)] + 1;
        q.push([nx, ny]);
      }
    }
    return d;
  }

  // 走到 isGoal，hop = 最後跳上去的家具格
  function goTo(a, isGoal, hop) {
    const sx = Math.round(a.x), sy = Math.round(a.y);
    const p = bfs(sx, sy, isGoal);
    a.goalFn = isGoal; a.hop = hop || null;
    if (!p) { a.path = []; return false; }
    if (a.x !== sx || a.y !== sy) p.unshift({ x: sx, y: sy });
    if (hop) p.push({ x: hop.x, y: hop.y });
    a.path = p;
    return true;
  }
  const goToTile = (a, t) => goTo(a, (x, y) => x === t.x && y === t.y);

  // 找最近的家具（走到它旁邊），回傳 { f, path }
  function nearest(a, list) {
    if (!list.length) return null;
    const sx = Math.round(a.x), sy = Math.round(a.y);
    const goal = (x, y) => list.some(f => adj(f, x, y));
    const path = bfs(sx, sy, goal);
    if (!path) return null;
    const end = path.length ? path[path.length - 1] : { x: sx, y: sy };
    const f = list.find(f => adj(f, end.x, end.y));
    if (a.x !== sx || a.y !== sy) path.unshift({ x: sx, y: sy });
    return { f, path, goal: (x, y) => adj(f, x, y) };
  }

  function randomFloorNear(a, r) {
    const sx = Math.round(a.x), sy = Math.round(a.y), out = [];
    for (let y = 0; y < G.ROWS; y++) for (let x = 0; x < G.COLS; x++) {
      if (!walk(x, y) || (x === G.DOOR.x && y === G.DOOR.y)) continue;
      const d = Math.abs(x - sx) + Math.abs(y - sy);
      if (d >= 1 && d <= r) out.push({ x, y });
    }
    return out.length ? pick(out) : null;
  }

  function move(a, dt, speed) {
    let d = speed * dt;
    while (d > 0 && a.path && a.path.length) {
      const t = a.path[0], dx = t.x - a.x, dy = t.y - a.y, dist = Math.hypot(dx, dy);
      const sd = dx - dy; if (Math.abs(sd) > 0.01) a.face = sd > 0 ? 1 : -1; // 等角視角：螢幕左右＝x-y
      if (dist <= d) { a.x = t.x; a.y = t.y; a.path.shift(); d -= dist; }
      else { a.x += dx / dist * d; a.y += dy / dist * d; d = 0; }
    }
    a.moving = !!(a.path && a.path.length);
    return !a.moving;
  }

  // ---------------- 能力換算 ----------------
  const tr = (p, id) => p.trait === id;
  const petRate = p => (8 + p.stats.pet * 3) * (tr(p, 'fastpet') ? 1.25 : 1) * (S.faction === 'meow' && p.species === 'cat' ? 1.15 : 1);
  const tireMul = p => (tr(p, 'iron') ? 0.8 : 1) * (tr(p, 'lazy') ? 1.25 : 1) * (S.faction === 'woof' ? 0.9 : 1);
  const tireRate = p => (8 - p.stats.stam) * tireMul(p);
  const recMul = p => (0.7 + p.stats.rec * 0.15) * (tr(p, 'sleepy') ? 1.3 : 1);
  const cashDur = p => (4.6 - p.stats.cash * 0.6) / ((tr(p, 'cashier') ? 1.2 : 1) * (S.faction === 'woof' ? 1.15 : 1));
  const petSpeed = p => 2.4 * (tr(p, 'swift') ? 1.4 : 1);
  sim.petRate = petRate; sim.cashDur = cashDur;

  // ---------------- 新遊戲 / 存讀檔 ----------------
  const newStats = () => ({ served: 0, angry: 0, income: 0, spent: 0, battle: 0, mkt: 0 });
  const newTotal = () => ({ served: 0, income: 0, spent: 0, wages: 0, battle: 0, branch: 0, mkt: 0, mod: 0 });
  function ensureWorld() {
    S.world = S.world || { shops: {} };
    S.ads = S.ads || {};
    G.RIVALS.forEach(r => { const w = S.world.shops[r.id]; if (!w) S.world.shops[r.id] = { cash: r.cash, owned: false, wins: 0, losses: 0 }; else if (!w.owned && w.cash > r.cash) w.cash = r.cash; });
    // 第 5 輪：舊的九宮格陣型 → 6 格；舊屬性（物理、聲波）或沒有天賦 → 重抽屬性，保留等級經驗
    if (!S.team || !S.team.slots || S.team.slots.length !== 6) S.team = { slots: [null, null, null, null, null, null] };
    S.pets.concat(S.cand).forEach(p => {
      // 第 13 輪：叫聲系拿掉 → 隨機換成其他屬性，基礎能力照比例換算（保留等級、經驗、訓練）
      const lg = p.bt && G.LEGACY_EL_BASE[p.bt.el];
      if (lg) {
        const b = p.bt, el = pick(G.EL_ORDER), n = G.EL_BASE[el];
        ['hp', 'atk', 'def'].forEach(k => { b[k] = Math.max(1, Math.round(b[k] / lg[k] * n[k])); });
        b.el = el; b.skill = el + '_' + p.species;
      }
      if (!p.bt || !G.ELEMENTS[p.bt.el] || !p.bt.talent || G.SKILLS[p.bt.skill] == null) {
        const old = p.bt; p.bt = G.makeBattle(Math.random, old ? old.lvl : 1, p.species);
        if (old) p.bt.exp = old.exp || 0;
      }
    });
  }
  sim.ownedCount = () => G.RIVALS.filter(r => S.world.shops[r.id].owned).length;

  function initPet(p) {
    p.x = G.DOOR.x; p.y = G.DOOR.y; p.path = []; p.state = 'idle'; p.target = null;
    p.anim = rnd(0, 10); p.face = 1; p.restStage = 0; p.ate = 0; p.retry = 0; p.timer = 0;
    return p;
  }
  function addFurn(type, x, y, st) {
    const f = { id: S.nextId++, type, x, y, pet: null, cust: null };
    if (st) f.st = st;   // 第 17 輪：家具風格
    if (type === 'counter') f.queue = [];
    S.furn.push(f);
    return f;
  }
  function rollCandidates() {
    const sp = G.FACTIONS[S.faction].species;
    const lvl = S.world ? 1 + Math.floor(sim.ownedCount() * 0.6) : 1; // 收購越多，應徵者等級越高
    S.cand = (S.cand || []).filter(c => c.free);   // 第 28 輪：神秘模式員工換一批也會留著
    for (let i = 0; i < 4; i++) S.cand.push(G.makePet(pick(sp), { lvl }));
  }

  sim.newGame = function (faction, owner) {
    S = {
      v: 1, faction, owner: owner || '', freeRolls: 1, money: G.START_MONEY, day: 1, t: 0, rep: 2.5, furn: [], pets: [], custs: [], cand: [],
      tut: 1, tutQ: 0, nextId: 1, spawnT: 1.5, stats: newStats(), total: newTotal(), hist: [], paused: false, deco: Object.assign({}, G.DECO_DEF),
    };
    G.START_LAYOUT[faction].forEach(([type, x, y]) => addFurn(type, x, y));
    rebuildGrid();
    G.START_STAFF[faction].forEach(([sp, role]) => {
      const p = G.makePet(sp || pick(['cat', 'dog']), { role, lo: 2, hi: 3, traitChance: 0.4 });
      p.id = S.nextId++;
      S.pets.push(initPet(p));
    });
    ensureWorld();
    rollCandidates();
    G.FX.length = 0;
  };

  const PET_KEEP = ['id', 'name', 'species', 'coat', 'stats', 'trait', 'wage', 'fatigue', 'role', 'bt'];
  sim.serialize = function () {
    const o = {};
    Object.keys(S).forEach(k => { if (k !== 'custs' && k !== 'furn' && k !== 'pets') o[k] = S[k]; });
    o.furn = S.furn.map(({ id, type, x, y, st }) => (st ? { id, type, x, y, st } : { id, type, x, y }));
    o.pets = S.pets.map(p => { const q = {}; PET_KEEP.forEach(k => { q[k] = p[k]; }); return q; });
    return JSON.stringify(o);
  };
  sim.load = function (data) {
    S = Object.assign({ cand: [], hist: [] }, data);
    S.stats = Object.assign(newStats(), data.stats); S.total = Object.assign(newTotal(), data.total);
    S.custs = []; S.paused = false; S.build = false; S.tutQ = 0;
    S.deco = Object.assign({}, G.DECO_DEF, data.deco);
    S.furn.forEach(f => { f.pet = null; f.cust = null; if (f.type === 'counter') f.queue = []; });
    S.pets.forEach(initPet);
    ensureWorld();
    rebuildGrid();
    G.FX.length = 0;
  };

  // ---------------- 貓狗 ----------------
  const postKind = p => (p.role === 'service' ? 'station' : 'counter');
  const napType = p => (p.species === 'cat' ? 'tower' : 'dogbed');
  const freeOf = type => S.furn.filter(f => f.type === type && f.pet == null);

  function reservePet(p, f) { f.pet = p.id; p.target = f.id; }
  function releasePet(p) {
    const f = byId(p.target);
    if (f && f.pet === p.id) f.pet = null;
    p.target = null;
  }
  function postBusy(f) {
    if (f.type === 'station') return f.cust != null;
    if (f.type === 'counter') { const c = custById(f.queue[0]); return !!(c && c.state === 'paying'); }
    return false;
  }

  function goRest(p) {
    releasePet(p);
    let list = p.restStage === 0 ? freeOf('bowl') : [];
    if (!list.length) { list = freeOf(napType(p)); if (list.length) p.restStage = 1; }
    if (!list.length) list = freeOf('bowl');
    const r = nearest(p, list);
    if (r) {
      reservePet(p, r.f);
      p.path = r.path; p.path.push({ x: r.f.x, y: r.f.y });
      p.goalFn = r.goal; p.hop = r.f;
      p.state = 'toRest';
      return;
    }
    p.state = 'floor'; p.path = []; p.retry = 1.5;
  }

  function petDecide(p) {
    if (p.fatigue >= G.TIRED) { p.restStage = 0; p.ate = 0; goRest(p); return; }
    const r = nearest(p, S.furn.filter(f => f.type === postKind(p) && f.pet == null));
    if (r) {
      reservePet(p, r.f);
      p.path = r.path; p.path.push({ x: r.f.x, y: r.f.y });
      p.goalFn = r.goal; p.hop = r.f;
      p.state = 'toPost';
      return;
    }
    const t = randomFloorNear(p, 3);
    if (t) goToTile(p, t);
    p.state = 'wander'; p.timer = rnd(1.5, 3);
  }

  function petUpdate(p, dt) {
    const arrived = move(p, dt, petSpeed(p));
    p.anim += dt;
    const f = byId(p.target);
    switch (p.state) {
      case 'idle': petDecide(p); break;
      case 'wander':
        p.timer -= dt;
        if (arrived && p.timer <= 0) petDecide(p);
        break;
      case 'toPost': if (arrived) p.state = 'post'; break;
      case 'post':
        if (!f) { p.state = 'idle'; break; }
        if (postBusy(f)) break;
        if (p.fatigue >= G.TIRED) { p.restStage = 0; p.ate = 0; goRest(p); fx(p.x, p.y - 0.4, 'sweat'); break; }
        if (f.type !== postKind(p)) { releasePet(p); p.state = 'idle'; }
        break;
      case 'toRest': if (arrived) p.state = 'rest'; break;
      case 'rest': {
        if (!f) { p.state = 'idle'; break; }
        const r = G.FURN[f.type].rate * recMul(p) * dt;
        p.fatigue = Math.max(0, p.fatigue - r); p.ate += r;
        if (p.fatigue <= G.RESTED) { releasePet(p); p.state = 'idle'; p.restStage = 0; }
        else if (f.type === 'bowl' && p.ate >= 30 && freeOf(napType(p)).length) { p.restStage = 1; goRest(p); }
        break;
      }
      case 'floor':
        p.fatigue = Math.max(0, p.fatigue - G.FLOOR_REST * recMul(p) * dt);
        if (p.fatigue <= G.RESTED) { p.state = 'idle'; p.restStage = 0; break; }
        p.retry -= dt;
        if (p.retry <= 0) { p.retry = 1.5; if (freeOf(napType(p)).length || freeOf('bowl').length) goRest(p); }
        break;
    }
  }

  // ---------------- 客人 ----------------
  function spawnCust() {
    const side = Math.random() < 0.5 ? -1 : G.COLS;
    const prefs = G.FACTIONS[S.faction].prefs;
    let r = Math.random(), pref = 'any';
    for (const k of ['cat', 'dog', 'any']) { r -= prefs[k]; if (r < 0) { pref = k; break; } }
    const maxPat = G.PATIENCE * (S.faction === 'mix' ? 1.2 : 1) * (1 + sim.adFx().patience);
    S.custs.push({
      id: S.nextId++, x: side, y: G.ROWS, face: side < 0 ? 1 : -1,
      path: [{ x: G.DOOR.x, y: G.ROWS }, { x: G.DOOR.x, y: G.DOOR.y }],
      state: 'enter', pref, pat: maxPat, maxPat, sat: 0, target: null, spot: null,
      look: G.makeCustLook(), anim: rnd(0, 10), retry: 0, payT: 0, heartT: 0, speed: rnd(1.7, 2.2),
    });
  }

  function releaseCust(c) {
    const f = byId(c.target);
    if (f) {
      if (f.cust === c.id) f.cust = null;
      if (f.queue) { const i = f.queue.indexOf(c.id); if (i >= 0) { f.queue.splice(i, 1); assignSpots(f); } }
    }
    c.target = null; c.spot = null;
  }

  function tryStation(c) {
    const ready = S.furn.filter(f => {
      if (f.type !== 'station' || f.cust != null) return false;
      const p = petById(f.pet);
      return p && p.fatigue < G.TIRED && (p.state === 'post' || p.state === 'toPost');
    });
    if (!ready.length) return false;
    const liked = c.pref === 'any' ? [] : ready.filter(f => petById(f.pet).species === c.pref);
    const r = nearest(c, liked) || nearest(c, ready);
    if (!r) return false;
    releaseCust(c);
    r.f.cust = c.id; c.target = r.f.id; c.path = r.path; c.goalFn = r.goal; c.hop = null;
    c.state = 'toStation';
    return true;
  }
  function tryChair(c) {
    const r = nearest(c, S.furn.filter(f => f.type === 'chair' && f.cust == null));
    if (!r) return false;
    releaseCust(c);
    r.f.cust = c.id; c.target = r.f.id;
    c.path = r.path; c.path.push({ x: r.f.x, y: r.f.y }); c.goalFn = r.goal; c.hop = r.f;
    c.state = 'toChair';
    return true;
  }
  function standWait(c) {
    const t = randomFloorNear(c, 3);
    if (t) goToTile(c, t);
    c.state = 'wait';
  }
  function decide(c) { if (!tryStation(c) && !tryChair(c)) standWait(c); }

  function queueSpots(f) {
    if (spotCache[f.id]) return spotCache[f.id];
    const dist = distMap(G.DOOR.x, G.DOOR.y);
    const around = DIRS.map(([dx, dy]) => ({ x: f.x + dx, y: f.y + dy })).filter(t => walk(t.x, t.y) && dist[key(t.x, t.y)] != null);
    if (!around.length) return (spotCache[f.id] = []);
    around.sort((a, b) => dist[key(a.x, a.y)] - dist[key(b.x, b.y)]);
    const order = [], seen = new Set([key(around[0].x, around[0].y)]), q = [around[0]];
    for (let qi = 0; qi < q.length && order.length < 8; qi++) {
      const t = q[qi];
      if (!(t.x === G.DOOR.x && t.y === G.DOOR.y)) order.push(t);
      for (const [dx, dy] of DIRS) {
        const n = { x: t.x + dx, y: t.y + dy };
        if (!walk(n.x, n.y) || seen.has(key(n.x, n.y))) continue;
        seen.add(key(n.x, n.y)); q.push(n);
      }
    }
    return (spotCache[f.id] = order);
  }
  function assignSpots(f) {
    const spots = queueSpots(f);
    f.queue.forEach((id, i) => {
      const c = custById(id);
      const s = spots[Math.min(i, spots.length - 1)];
      if (!c || !s) return;
      if (!c.spot || c.spot.x !== s.x || c.spot.y !== s.y) { c.spot = s; goToTile(c, s); }
    });
  }
  function joinQueue(c) {
    const cs = S.furn.filter(f => f.type === 'counter');
    if (!cs.length) { c.state = 'seekCounter'; c.retry = 0.5; return; }
    let best = null, bs = 1e9;
    cs.forEach(f => { const s = f.queue.length + (petById(f.pet) ? 0 : 6); if (s < bs) { bs = s; best = f; } });
    c.target = best.id; best.queue.push(c.id); c.state = 'queue'; c.spot = null;
    assignSpots(best);
  }

  function leave(c) {
    c.state = 'leave';
    const d = G.DOOR;
    if (Math.round(c.y) >= G.ROWS) c.path = [];
    else goToTile(c, d);
    c.path.push({ x: d.x, y: G.ROWS }, { x: Math.random() < 0.5 ? -1.5 : G.COLS + 0.5, y: G.ROWS });
  }
  function payUp(c) {
    const sb = c.servedBy || {};
    const match = c.pref === 'any' ? 1 : (sb.species === c.pref ? 1.25 : 0.8);
    const mood = 0.6 + 0.6 * Math.max(0, c.pat) / c.maxPat;
    const q = match * mood * (sb.trait === 'healing' ? 1.1 : 1);
    const price = Math.round(G.BASE_PRICE * q * (sb.trait === 'charm' ? 1.2 : 1) * (1 + sim.adFx().spend));
    S.money += price; S.stats.income += price; S.stats.served++;
    S.total.served++; S.total.income += price;
    if (S.tut === 1 && S.total.income >= G.TUT.earn) sim.setTut(2);
    const stars = q >= 1.3 ? 5 : q >= 1.1 ? 4 : q >= 0.9 ? 3 : q >= 0.75 ? 2 : 1;
    S.rep = clamp(S.rep + (stars - S.rep) * 0.05, 0.5, 5);
    fx(c.x, c.y - 0.3, '+$' + price, '#ffd34d', true);
    releaseCust(c);
    leave(c);
  }
  function angry(c) {
    releaseCust(c);
    S.stats.angry++;
    S.rep = clamp(S.rep - 0.15, 0.5, 5);
    c.angry = true;
    fx(c.x, c.y - 0.3, 'anger');
    leave(c);
  }
  function drain(c, dt, mul) {
    const cx = Math.round(c.x), cy = Math.round(c.y);
    if (S.furn.some(f => f.type === 'plant' && Math.abs(f.x - cx) <= 1 && Math.abs(f.y - cy) <= 1)) mul *= 0.75;
    c.pat -= dt * mul;
  }

  function custUpdate(c, dt) {
    const arrived = move(c, dt, c.speed);
    c.anim += dt; c.retry -= dt;
    const f = byId(c.target);
    switch (c.state) {
      case 'enter': if (arrived) decide(c); break;
      case 'wait':
        drain(c, dt, 1);
        if (c.retry <= 0) { c.retry = 0.4; if (!tryStation(c)) tryChair(c); }
        break;
      case 'toChair':
        drain(c, dt, 0.5);
        if (arrived) c.state = 'chair';
        else if (c.retry <= 0) { c.retry = 0.4; tryStation(c); }
        break;
      case 'chair':
        drain(c, dt, 0.5);
        if (c.retry <= 0) { c.retry = 0.4; tryStation(c); }
        break;
      case 'toStation': drain(c, dt, 0.3); if (arrived) c.state = 'atStation'; break;
      case 'atStation': {
        drain(c, dt, 0.6);
        const p = f && petById(f.pet);
        if (p && p.state === 'post') { c.state = 'petting'; break; }
        if (!p && c.retry <= 0) { c.retry = 0.5; tryStation(c); }
        break;
      }
      case 'petting': {
        const p = f && petById(f.pet);
        if (!p || p.state !== 'post') { c.state = 'atStation'; break; }
        c.face = (f.x - f.y) >= (c.x - c.y) ? 1 : -1;
        c.sat += petRate(p) * dt;
        p.fatigue = Math.min(130, p.fatigue + tireRate(p) * dt);
        c.heartT -= dt;
        if (c.heartT <= 0) { c.heartT = 0.7; fx((c.x + f.x) / 2 + rnd(-0.2, 0.2), (c.y + f.y) / 2 - 0.3, 'heart'); }
        if (c.sat >= 100) {
          c.sat = 100; c.servedBy = { species: p.species, trait: p.trait };
          releaseCust(c); joinQueue(c);
        }
        break;
      }
      case 'seekCounter': drain(c, dt, 0.4); if (c.retry <= 0) { c.retry = 0.5; joinQueue(c); } break;
      case 'queue':
        drain(c, dt, 0.25);
        if (arrived && f && f.queue[0] === c.id) {
          const p = petById(f.pet);
          if (p && p.state === 'post') { c.state = 'paying'; c.payT = 0; }
        }
        break;
      case 'paying': {
        const p = f && petById(f.pet);
        if (!p || p.state !== 'post') { c.state = 'queue'; break; }
        c.face = (f.x - f.y) >= (c.x - c.y) ? 1 : -1;
        c.payT += dt / cashDur(p);
        if (c.payT >= 1) { p.fatigue = Math.min(130, p.fatigue + 3 * tireMul(p)); payUp(c); }
        break;
      }
      case 'leave': if (arrived) c.gone = true; break;
    }
    if (c.pat <= 0 && c.state !== 'leave' && c.state !== 'paying' && c.state !== 'petting') angry(c);
  }

  // ---------------- 主迴圈 ----------------
  const spawnInterval = () => Math.max(1, 6 - S.rep * 0.8 - Math.min(S.day - 1, 8) * 0.15) * rnd(0.6, 1.4) / (1 + sim.adFx().traffic);
  const custCap = () => Math.round(G.MAX_CUSTS * (1 + sim.adFx().traffic * 0.5));

  // ---------------- 行銷投放 ----------------
  // 目前所有投放中廣告的加成總和
  sim.adFx = function () {
    const o = { traffic: 0, spend: 0, patience: 0, n: 0 };
    if (!S || !S.ads) return o;
    Object.keys(S.ads).forEach(id => { const a = G.ADS[id]; if (!a) return; o.n++; o.traffic += a.traffic || 0; o.spend += a.spend || 0; o.patience += a.patience || 0; });
    return o;
  };
  // 第 32 輪：行銷投放中的廣告，對「全部未收購店家」收購戰鬥貓狗的效果（同種相加）
  sim.rivalFx = function () {
    const o = {};
    Object.keys(S.ads || {}).forEach(id => { const a = G.ADS[id]; if (!a || !a.rv) return; Object.keys(a.rv).forEach(k => { o[k] = k === 'startHp' ? Math.min(o[k] || 1, a.rv[k]) : (o[k] || 0) + a.rv[k]; }); });
    return o;
  };
  sim.rivalFxList = function (fx) {
    fx = fx || sim.rivalFx(); const p = v => Math.round(v * 1000) / 10 + '%', out = []; // 第 37 輪：顯示到小數一位（7.5%、12.5%）
    if (fx.hpCut) out.push(`最大 HP -${p(fx.hpCut)}`);
    if (fx.startHp) out.push(`開場 HP 剩 ${p(fx.startHp)}`);
    if (fx.dmgCut) out.push(`傷害 -${p(fx.dmgCut)}`);
    if (fx.defCut) out.push(`防禦 -${p(fx.defCut)}`);
    if (fx.dodgeCut) out.push(`閃避 -${p(fx.dodgeCut)}`);
    if (fx.healCut) out.push(`受到治療 -${p(fx.healCut)}`);
    return out;
  };
  sim.buyAd = function (id, target, days) {
    const a = G.ADS[id];
    if (!a) return 'none';
    const d = G.AD_DAYS.includes(days) ? days : G.AD_DAYS[0], cost = G.adPrice(id, d);
    if (a.rival === 'one') {
      const w = target && S.world.shops[target];
      if (!w || w.owned) return 'target';
    }
    if (S.money < cost) return 'money';
    spend(cost); S.total.mkt += cost; S.stats.mkt += cost;
    const cur = S.ads[id];
    if (cur) { cur.left += d; if (a.rival === 'one') cur.target = target; }
    else S.ads[id] = { left: d, target: a.rival === 'one' ? target : null };
    if (a.rep) S.rep = clamp(S.rep + a.rep, 0.5, 5);
    if (a.risk && Math.random() < a.risk) { S.rep = clamp(S.rep - a.riskRep, 0.5, 5); return 'caught'; }
    return 'ok';
  };
  // 打烊：廣告天數 -1（第 29 輪：收購改成打贏一場就收購，行銷不再扣對手存款）
  function adsEndDay() {
    Object.keys(S.ads).forEach(id => { if (--S.ads[id].left <= 0) delete S.ads[id]; });
    return 0;
  }

  // 第 17 輪：店面裝潢（建構模式中才能改；第 19 輪：每次換收 $5／$10）
  sim.setDeco = function (k, v) {
    if (!S.build) return 'build';
    if (k === 'reset') {
      if (G.DECO_ORDER.every(([, ks]) => ks.every(q => (S.deco[q] || G.DECO_DEF[q]) === G.DECO_DEF[q]))) return 'same';
      if (S.money < G.DECO_RESET) return 'money';
      spend(G.DECO_RESET); S.deco = Object.assign({}, G.DECO_DEF); return 'ok';
    }
    if (!G.DECO[k] || !G.DECO[k].list.some(o => o.id === v)) return 'none';
    if ((S.deco[k] || G.DECO_DEF[k]) === v) return 'same';
    if (S.money < G.DECO[k].cost) return 'money';
    spend(G.DECO[k].cost);
    S.deco = Object.assign({}, G.DECO_DEF, S.deco, { [k]: v });
    return 'ok';
  };
  // 第 14 輪：建構模式——貓狗、客人清場（貓狗在後台趴著休息），不接客、沒有營收；時間照走，打烊照付薪水
  sim.setBuild = function (on) {
    on = !!on;
    if (!!S.build === on) return;
    S.build = on;
    S.custs = [];
    S.furn.forEach(f => { f.pet = null; f.cust = null; if (f.type === 'counter') f.queue = []; });
    S.pets.forEach(initPet);
    G.FX.length = 0;
    if (!on) S.spawnT = 1.5;
  };
  // 第 23 輪：試營運——客人一次只來兩組，兩組都走了才來下一批
  function tutSpawn(dt) {
    if (!S.custs.length && !S.tutQ) { S.tutQ = G.TUT.batch; S.spawnT = G.TUT.rest; }
    S.spawnT -= dt;
    if (S.tutQ > 0 && S.spawnT <= 0) { spawnCust(); S.tutQ--; S.spawnT = G.TUT.gap; }
  }
  sim.setTut = function (n) { if (S.tut === n) return; S.tut = n; S.tutQ = 0; G.emit('tut', n); };
  sim.step = function (dt) {
    if (!S || S.paused) return;
    S.t += dt;
    if (S.build) {
      S.pets.forEach(p => { p.fatigue = Math.max(0, p.fatigue - G.FLOOR_REST * dt); });
      if (S.t >= G.DAY_LEN) endDay();
      return;
    }
    if (S.tut === 1) tutSpawn(dt);
    else { S.spawnT -= dt; if (S.spawnT <= 0) { S.spawnT = spawnInterval(); if (S.custs.length < custCap()) spawnCust(); } }
    S.pets.forEach(p => petUpdate(p, dt));
    S.custs.forEach(c => custUpdate(c, dt));
    S.custs = S.custs.filter(c => !c.gone);
    for (const e of G.FX) e.t += dt;
    for (let i = G.FX.length - 1; i >= 0; i--) if (G.FX[i].t >= G.FX[i].life) G.FX.splice(i, 1);
    if (S.t >= G.DAY_LEN) endDay();
  };
  sim.spendBattle = function (n) { S.money += n; S.stats.battle += n; S.total.battle += n; };

  function endDay() {
    const wages = S.pets.reduce((a, p) => a + p.wage, 0);
    const branch = G.RIVALS.filter(r => S.world.shops[r.id].owned).reduce((a, r) => a + G.branchIncome(r), 0);
    S.money += branch - wages; S.total.wages += wages; S.total.branch += branch;
    const rivalHit = adsEndDay();
    const st = S.stats;
    const rec = {
      day: S.day, income: st.income, battle: st.battle, branch, wages, spent: st.spent, served: st.served, angry: st.angry,
      op: st.income - wages, net: st.income + st.battle + branch - wages - st.spent, cash: S.money, mkt: st.mkt || 0, rivalHit,
    };
    S.hist.push(rec); if (S.hist.length > 60) S.hist.shift();
    S.day++; S.t = 0; S.stats = newStats();
    S.freeRolls = Math.min(G.FREE_ROLL_MAX, (S.freeRolls || 0) + 1);   // 第 9 輪：不自動換人，改送免費換一批
    G.emit('dayEnd', rec);
  }

  // ---------------- 玩家操作 ----------------
  sim.dailyWages = () => S.pets.reduce((a, p) => a + p.wage, 0);
  function spend(n) { S.money -= n; S.stats.spent += n; S.total.spent += n; }

  // 四角數據
  sim.metrics = function () {
    const h = S.hist.slice(-7), last = S.hist[S.hist.length - 1];
    const waiting = S.custs.filter(c => ['wait', 'chair', 'toChair', 'atStation'].includes(c.state)).length;
    const queued = S.custs.filter(c => c.state === 'queue' || c.state === 'paying').length;
    const wages = sim.dailyWages();
    return {
      money: S.money, income: S.stats.income, spent: S.stats.spent,
      battle: S.stats.battle, owned: sim.ownedCount(),
      branch: G.RIVALS.filter(r => S.world.shops[r.id].owned).reduce((a, r) => a + G.branchIncome(r), 0),
      estNet: S.stats.income + S.stats.battle - S.stats.spent - wages + G.RIVALS.filter(r => S.world.shops[r.id].owned).reduce((a, r) => a + G.branchIncome(r), 0),
      wages, staff: S.pets.length,
      furnValue: S.furn.reduce((a, f) => a + G.furnCost(f.type, f.st), 0),
      totalCost: S.total.spent + S.total.wages,
      avgOp: h.length ? Math.round(h.reduce((a, r) => a + r.op, 0) / h.length) : null,
      lastNet: last ? last.net : null,
      avgTicket: S.total.served ? Math.round(S.total.income / S.total.served) : null,
      totalIncome: S.total.income,
      rep: S.rep, custs: S.custs.filter(c => c.state !== 'leave').length, waiting, queued,
      served: S.stats.served, angry: S.stats.angry, ads: sim.adFx().n,
    };
  };

  sim.hire = function (i) {
    const c = S.cand[i];
    if (!c) return 'none';
    if (S.pets.length >= G.MAX_STAFF) return 'full';
    if (S.money < G.hireCost(c)) return 'money';
    spend(G.hireCost(c));
    c.id = S.nextId++;
    S.pets.push(initPet(c));
    S.cand.splice(i, 1);
    if (S.tut === 3) sim.setTut(0);
    return 'ok';
  };
  sim.fire = function (id) {
    const p = petById(id);
    if (!p) return;
    releasePet(p);
    S.pets = S.pets.filter(q => q !== p);
    S.team.slots = S.team.slots.map(x => (x === id ? null : x));
  };
  // ---------------- 貓狗改造（付費）----------------
  function modPay(n) { if (S.money < n) return false; spend(n); S.total.mod += n; return true; }
  sim.renamePet = function (id, name) {
    const p = petById(id); if (!p) return 'none';
    name = String(name || '').replace(/[<>&"'`\s]/g, '').slice(0, G.MOD.NAME_MAX);
    if (!name) return 'name';
    if (name === p.name) return 'same';
    if (!modPay(G.MOD.rename)) return 'money';
    p.name = name; return 'ok';
  };
  sim.restyle = function (id, sel) {
    const p = petById(id); if (!p) return 'none';
    const co = G.makeCoat(p.species, sel);
    if (JSON.stringify(co) === JSON.stringify(G.makeCoat(p.species, G.coatSel(p.species, p.coat)))) return 'same';
    if (!modPay(G.MOD.look)) return 'money';
    p.coat = co; return 'ok';
  };
  sim.changeTalent = function (id, t) {
    const p = petById(id); if (!p) return 'none';
    if (!G.TALENTS[t] || G.TALENTS[t].sp !== p.species) return 'none';
    if (p.bt.talent === t) return 'same';
    if (!modPay(G.MOD.talent(p.bt.lvl))) return 'money';
    p.bt.talent = t; return 'ok';
  };
  // 換屬性：技能跟著換；基礎 HP／攻／防依新屬性重算，保留原本的資質高低（比例）
  sim.changeElement = function (id, el) {
    const p = petById(id); if (!p) return 'none';
    if (!G.ELEMENTS[el]) return 'none';
    const b = p.bt; if (b.el === el) return 'same';
    if (!modPay(G.MOD.element(b.lvl))) return 'money';
    const o = G.EL_BASE[b.el], n = G.EL_BASE[el];
    ['hp', 'atk', 'def'].forEach(k => { b[k] = Math.max(1, Math.round(b[k] / o[k] * n[k])); });
    b.el = el; b.skill = el + '_' + p.species; return 'ok';
  };
  // 第 14 輪：改變種族（貓↔狗）：技能換成新種族版本、天賦換對應的、樣式換新種族第一款，其他都保留
  sim.changeSpecies = function (id, to) {
    const p = petById(id); if (!p) return 'none';
    if (to !== 'cat' && to !== 'dog') return 'none';
    if (p.species === to) return 'same';
    if (!G.FACTIONS[S.faction].species.includes(to)) return 'faction';
    if (!modPay(G.MOD.species(p.bt.lvl))) return 'money';
    const sel = G.coatSel(p.species, p.coat);
    p.species = to;
    p.coat = G.makeCoat(to, { cid: sel.cid, pat: sel.pat, st: G.PET_STYLES[to][0].id });
    p.bt.skill = p.bt.el + '_' + to;
    p.bt.talent = G.TALENT_SWAP[p.bt.talent] || G.SP_TALENTS[to][0];
    return 'ok';
  };
  // 第 13 輪：買經營特性（null＝無特性）；薪水依新特性重算
  sim.wageOf = (stats, trait) => {
    const sum = stats.pet + stats.cash + stats.stam + stats.rec;
    const w = 10 + sum * 3 + (trait && trait !== 'lazy' ? 8 : 0);
    return trait === 'lazy' ? Math.round(w * 0.7) : w;
  };
  // 第 30 輪：地牢光環（拿掉不用錢）
  sim.changeAura = function (id, a) {
    const p = petById(id); if (!p) return 'none';
    a = a && G.AURAS[a] ? a : null;
    if ((p.bt.aura || null) === a) return 'same';
    if (a && !modPay(G.MOD.aura(p.bt.lvl))) return 'money';
    if (a) p.bt.aura = a; else delete p.bt.aura;
    return 'ok';
  };
  sim.changeTrait = function (id, t) {
    const p = petById(id); if (!p) return 'none';
    t = t || null;
    if (t && !G.TRAITS[t]) return 'none';
    if ((p.trait || null) === t) return 'same';
    if (!modPay(G.MOD.trait)) return 'money';
    p.trait = t; p.wage = sim.wageOf(p.stats, t); return 'ok';
  };
  sim.trainCost = (p, k) => G.MOD.train((p.bt.tr && p.bt.tr[k]) || 0);
  sim.train = function (id, k) {
    const p = petById(id); if (!p || !G.MOD.TRAIN_GAIN[k]) return 'none';
    const tr = p.bt.tr = p.bt.tr || { hp: 0, atk: 0, def: 0 };
    if ((tr[k] || 0) >= G.MOD.TRAIN_MAX) return 'max';
    if (!modPay(sim.trainCost(p, k))) return 'money';
    tr[k] = (tr[k] || 0) + 1; return 'ok';
  };

  sim.setRole = function (id, role) { const p = petById(id); if (p) p.role = role; };
  // 第 28 輪：神秘模式——密碼正確：現金 +100 萬、招募區多 5 位能力值全滿、招募費 0 的員工
  sim.secret = function (code) {
    if (String(code).trim() !== G.SECRET.code) return 'code';
    S.money += G.SECRET.money;
    const lvl = 1 + Math.floor(sim.ownedCount() * 0.6);
    const vip = G.SECRET.pets.map(([name, species]) => {
      const p = G.makePet(species, { lo: 5, hi: 5, traitChance: 0, lvl });
      p.name = name; p.free = true;
      return p;
    });
    S.cand = vip.concat(S.cand || []);
    return 'ok';
  };
  sim.reroll = function () {
    if (S.freeRolls > 0) { S.freeRolls--; rollCandidates(); return 'ok'; }
    if (S.money < G.REROLL_COST) return 'money';
    spend(G.REROLL_COST);
    rollCandidates();
    return 'ok';
  };

  // 新家具會不會把走道堵死：店內所有空地都要從門口走得到，每個家具（盆栽除外）旁邊都要有走得到的格子
  function layoutOk(bx, by, btype) {
    const blocked = (x, y) => !inside(x, y) || grid[y][x] || (x === bx && y === by);
    const seen = new Set([key(G.DOOR.x, G.DOOR.y)]), q = [[G.DOOR.x, G.DOOR.y]];
    for (let qi = 0; qi < q.length; qi++) {
      const [x, y] = q[qi];
      for (const [dx, dy] of DIRS) {
        const nx = x + dx, ny = y + dy;
        if (blocked(nx, ny) || seen.has(key(nx, ny))) continue;
        seen.add(key(nx, ny)); q.push([nx, ny]);
      }
    }
    let free = 0;
    for (let y = 0; y < G.ROWS; y++) for (let x = 0; x < G.COLS; x++) if (!blocked(x, y)) free++;
    if (seen.size !== free) return false;
    const all = S.furn.map(f => ({ x: f.x, y: f.y, type: f.type })).concat([{ x: bx, y: by, type: btype }]);
    return all.every(f => f.type === 'plant' || DIRS.some(([dx, dy]) => seen.has(key(f.x + dx, f.y + dy)) && !blocked(f.x + dx, f.y + dy)));
  }
  const agentOn = (x, y) => S.pets.concat(S.custs).some(a => Math.round(a.x) === x && Math.round(a.y) === y);

  // 工具字串：'station' 或 'station@steam'（第 17 輪：家具風格）
  const toolOf = t => { const [type, st] = String(t).split('@'); return { type, st: st && G.FURN_STYLES[st] ? st : null }; };
  sim.toolOf = toolOf;
  sim.canPlace = function (tool, x, y) {
    const { type, st } = toolOf(tool);
    if (!G.FURN[type]) return 'none';
    if (!inside(x, y)) return 'out';
    if (grid[y][x]) return 'occupied';
    if (x === G.DOOR.x && y === G.DOOR.y) return 'door';
    if (agentOn(x, y)) return 'agent';
    if (!layoutOk(x, y, type)) return 'block';
    if (S.money < G.furnCost(type, st)) return 'money';
    return 'ok';
  };
  function relayout() {
    rebuildGrid();
    // 路徑被新家具擋到的人重新找路
    S.pets.concat(S.custs).forEach(a => {
      if (a.state === 'leave') { if (Math.round(a.y) < G.ROWS) leave(a); return; }
      if (!a.path || !a.path.length || !a.goalFn) return;
      const body = a.hop ? a.path.slice(0, -1) : a.path;
      if (body.some(t => inside(t.x, t.y) && grid[t.y][t.x])) goTo(a, a.goalFn, a.hop);
    });
    S.furn.filter(f => f.type === 'counter').forEach(assignSpots);
  }
  sim.place = function (tool, x, y) {
    const r = sim.canPlace(tool, x, y);
    if (r !== 'ok') return r;
    const { type, st } = toolOf(tool);
    spend(G.furnCost(type, st));
    addFurn(type, x, y, st);
    relayout();
    return 'ok';
  };
  sim.remove = function (x, y) {
    const f = sim.furnAt(x, y);
    if (!f) return 'none';
    const inUse = f.pet != null || f.cust != null || (f.queue && f.queue.length) ||
      S.pets.concat(S.custs).some(a => a.target === f.id);
    if (inUse) return 'busy';
    spend(-Math.floor(G.furnCost(f.type, f.st) / 2));
    S.furn = S.furn.filter(q => q !== f);
    relayout();
    return 'ok';
  };

  // 店長提醒
  sim.warnings = function () {
    const w = [], has = t => S.furn.some(f => f.type === t);
    if (S.build) w.push('建構模式中：暫停營業，沒有收入（到「建構」關掉就恢復）');
    const cats = S.pets.some(p => p.species === 'cat'), dogs = S.pets.some(p => p.species === 'dog');
    if (!has('station')) w.push('沒有吸貓擼狗台，客人沒地方摸');
    if (!has('counter')) w.push('沒有結帳櫃檯，客人沒辦法付錢');
    if (!S.pets.some(p => p.role === 'service')) w.push('沒有負責「服務」的貓狗');
    if (!S.pets.some(p => p.role === 'cashier')) w.push('沒有負責「結帳」的貓狗');
    if (cats && !has('tower')) w.push('沒有貓跳台：貓咪累了只能趴地上，恢復很慢');
    if (dogs && !has('dogbed')) w.push('沒有狗狗睡墊：狗狗累了只能趴地上，恢復很慢');
    if (!has('bowl')) w.push('沒有飼料碗');
    if (!has('chair')) w.push('沒有等待椅，客人站著等耐心掉很快');
    const st = S.furn.filter(f => f.type === 'station').length, sv = S.pets.filter(p => p.role === 'service').length;
    if (st > sv) w.push(`台子 ${st} 張，但服務的貓狗只有 ${sv} 隻`);
    if (S.pets.some(p => p.state === 'floor')) w.push('有貓狗累趴在地上（休息家具不夠）');
    return w;
  };
})();
