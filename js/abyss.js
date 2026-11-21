// 第 27 輪：南極深淵——地牢即時戰。
// 場地＝店面同尺寸的 11×9 斜向格子。我方 5 隻從最左邊出發、怪物在右邊，大家自由走動互相靠近，
// 只能攻擊「十字方向」相鄰的格子。傷害公式、狀態、組合技、天賦都跟收購戰鬥一樣（battle.js），只是改成各自冷卻、即時出手。
// 一層打完拿獎金，可以「撤退」或「下一層」；每 5 層一隻 2×2 的 Boss。HP 會帶到下一層，倒下的這趟不能再上。
(function () {
  const G = window.G, B = G.battle;
  const A = G.abyss = { run: null };
  const C = G.COLS, RW = G.ROWS;
  const PET_CD = 1.25, PET_SPD = 1.9;

  A.isBoss = f => f % 5 === 0;
  A.bossOf = f => G.BOSS_ORDER[(f / 5 - 1) % G.BOSS_ORDER.length];
  A.best = () => (G.S.abyss && G.S.abyss.best) || 0;

  // ---------------- 第 28 輪：地牢卡牌 ----------------
  A.cards = () => G.RIVALS.filter(r => G.S.world.shops[r.id] && G.S.world.shops[r.id].owned).map(r => G.cardOf(r.id));
  // 帶進地牢的牌（存在 S.abyss.deck；還沒選過＝自動帶前 10 張）
  A.deck = function () {
    const own = A.cards().map(c => c.id), ab = G.S.abyss || (G.S.abyss = { best: 0, runs: 0 });
    if (!ab.deck) return own.slice(0, G.DECK_MAX);
    return ab.deck.filter(id => own.includes(id)).slice(0, G.DECK_MAX);
  };
  A.toggleCard = function (id) {
    const ab = G.S.abyss || (G.S.abyss = { best: 0, runs: 0 }), d = A.deck();
    const i = d.indexOf(id);
    if (i >= 0) d.splice(i, 1);
    else if (d.length >= G.DECK_MAX) return 'deckfull';
    else d.push(id);
    ab.deck = d;
    return 'ok';
  };
  const bf = k => (A.run && A.run.buffs[k]) || 0;   // 已觸發的效果（同種疊加的次數）
  A.buffList = () => (A.run ? Object.keys(A.run.buffs).filter(k => A.run.buffs[k]).map(k => ({ fx: k, n: A.run.buffs[k] })) : []);
  const cdMul = () => Math.max(0.3, Math.pow(1 - G.CARD_FX.cd.v, bf('cd')));
  const has = k => bf(k) > 0;
  const hpCards = () => ['pDef', 'pAtk', 'pDodge'].filter(has).length;   // 強力卡 A／B／C 各 +15% 最大 HP
  // 這層開打前：從剩下的牌抽 3 張讓玩家選 1 張（沒牌就直接開打）
  function beginFloor() {
    const R = A.run;
    if (R.pool.length) {
      R.choices = R.pool.slice().sort(() => Math.random() - 0.5).slice(0, 3);
      R.state = 'pick';
      R.log.unshift({ side: 2, text: `── 第 ${R.floor} 層開打前：抽 ${R.choices.length} 張卡牌選 1 張 ──` });
    } else spawnFloor();
  }
  A.pick = function (id) {
    const R = A.run; if (!R || R.state !== 'pick' || !R.choices.includes(id)) return;
    const c = G.cardOf(id), fx = G.CARD_FX[c.fx];
    R.buffs[c.fx] = (R.buffs[c.fx] || 0) + 1;
    R.pool = R.pool.filter(x => x !== id); R.used.push(id); R.choices = null;
    R.log.unshift({ side: 2, text: `🃏 ${c.city}之牌【${fx.name}】：${fx.desc}` });
    spawnFloor();
  };

  let uid = 1;
  const rnd = () => 0.9 + Math.random() * 0.2;
  const tiles = (u, x, y) => { const s = u.size, out = []; for (let i = 0; i < s; i++) for (let j = 0; j < s; j++) out.push([x + i, y + j]); return out; };
  const foot = u => tiles(u, u.tx, u.ty);
  function adjacent(a, b) {
    const fa = foot(a), fb = foot(b);
    return fa.some(([ax, ay]) => fb.some(([bx, by]) => Math.abs(ax - bx) + Math.abs(ay - by) === 1));
  }
  function dist(a, b) {
    let d = 99; foot(a).forEach(([ax, ay]) => foot(b).forEach(([bx, by]) => { d = Math.min(d, Math.abs(ax - bx) + Math.abs(ay - by)); }));
    return d;
  }
  const alive = side => A.run.units.filter(u => u.side === side && u.hp > 0);

  // ---------------- 建立單位 ----------------
  function petUnit(p, cell, carry) {
    const st = B.stats(p.bt);
    let atk = st.atk; if (p.bt.talent === 'loyal') atk = Math.round(atk * 1.15);
    const maxHp = Math.round(st.maxHp * (1 + G.CARD_FX.hp.v * bf('hp') + 0.15 * hpCards())), def = Math.round(st.def * (1 + G.CARD_FX.def.v * bf('def')));
    const col = Math.floor(cell / 3), row = cell % 3, tx = col === 0 ? 1 : 0, ty = 2 + row * 2;
    return {
      id: uid++, pid: p.id, side: 0, kind: 'pet', aura: p.bt.aura || null, name: p.name, species: p.species, coat: p.coat, role: p.role || 'service', lvl: p.bt.lvl,
      el: p.bt.el, skill: p.bt.skill, talent: p.bt.talent, atk, def, maxHp, hp: carry == null ? maxHp : Math.min(maxHp, carry),
      size: 1, tx, ty, x: tx, y: ty, spd: PET_SPD, cdMax: PET_CD * cdMul(), cd: (0.4 + cell * 0.12) * cdMul(), st: {}, face: 1, anim: Math.random() * 3, nAct: 0,
    };
  }
  function monUnit(type, f, tx, ty, boss) {
    const m = boss ? G.BOSSES[type] : G.MONSTERS[type], lap = boss ? Math.floor((f / 5 - 1) / G.BOSS_ORDER.length) : 0;
    const k = G.abyssMul(f) * (1 + lap * 0.25);
    return {
      id: uid++, side: 1, kind: 'mon', mon: type, boss: !!boss, name: m.name, el: m.el, m, lvl: f,
      atk: Math.round(m.atk * k), def: Math.round(m.def * k), maxHp: Math.round(m.hp * k), hp: Math.round(m.hp * k),
      size: m.size || 1, tx, ty, x: tx, y: ty, spd: m.spd, cdMax: m.cd, cd: 0.8 + Math.random() * 0.8, st: {}, face: -1, anim: Math.random() * 3, nAct: 0,
    };
  }
  function spawnFloor() {
    const R = A.run, f = R.floor, units = [];
    const risen = [];
    R.team.forEach(({ pid, cell }) => {
      const p = G.S.pets.find(q => q.id === pid), hp = R.carry[pid];
      if (!p) return;
      if (hp !== 0) units.push(petUnit(p, cell, hp));
      else if (has('mRise')) { const u = petUnit(p, cell, null); u.hp = Math.max(1, Math.round(u.maxHp * 0.5)); u.risen = true; units.push(u); risen.push(p.name); }   // 機制卡 G：每層開場復活
    });
    const pool = Object.keys(G.MONSTERS).filter(k => G.MONSTERS[k].from <= f), pick = () => pool[Math.floor(Math.random() * pool.length)];
    if (A.isBoss(f)) {
      units.push(monUnit(A.bossOf(f), f, 8, 3, true));
      [[10, 0], [10, 8], [10, 2], [10, 6]].forEach(([x, y]) => units.push(monUnit(pick(), f, x, y)));
    } else {
      const spots = [[9, 1], [10, 3], [9, 4], [10, 5], [9, 7]].sort(() => Math.random() - 0.5);
      spots.forEach(([x, y]) => units.push(monUnit(pick(), f, x, y)));
    }
    B.auraStats(units.filter(u => u.side === 0));   // 第 30 輪：地牢光環（每層重新算，獻祭復活每層 1 次）
    units.filter(u => u.risen).forEach(u => { u.hp = Math.max(1, Math.round(u.maxHp * 0.5)); });
    if (has('mBerserk')) units.filter(u => u.side === 0).forEach(u => { u.hp = Math.max(1, Math.round(u.hp * 0.5)); });   // 機制卡 J
    R.kit = B.auraKit(units);
    R.fl = { tt: 0, n: 0, kills: 0, sac: false, last: false };   // 這一層的計時（行動數）與疊層
    if (risen.length) R.log.unshift({ side: 2, text: `⚰ 不死軍團：${risen.join('、')} 復活（50% HP）` });
    R.units = units; R.state = 'fight';
    // 開場護盾：卡牌「肚肚護盾」＋壁壘光環 20%（都會乘上機制卡 H ×3、壁壘的閃避倍率）
    units.filter(u => u.side === 0).forEach(u => {
      const k = G.CARD_FX.shield.v * bf('shield') + (R.kit.has(0, 'bulwark') ? 0.2 : 0);
      if (k > 0) giveShield(u, u.maxHp * k);
    }); R.t = 0; R.fx = []; R.bursts = []; R.gain = 0; R.ups = [];
    R.log.unshift({ side: 2, text: `── 第 ${f} 層${A.isBoss(f) ? `：Boss ${G.BOSSES[A.bossOf(f)].name} 出現！` : ''} ──` });
  }

  // ---------------- 開始／下一層／結束 ----------------
  A.canStart = () => (B.ourMembers().some(Boolean) ? 'ok' : 'team');
  A.start = function () {
    if (A.canStart() !== 'ok') return 'team';
    G.S.abyss = G.S.abyss || { best: 0, runs: 0 };
    G.S.abyss.runs = (G.S.abyss.runs || 0) + 1;
    const team = G.S.team.slots.map((id, cell) => (id == null ? null : { pid: id, cell })).filter(Boolean);
    const deck = A.deck();
    A.run = { floor: 1, team, carry: {}, earned: 0, log: [], state: 'fight', units: [], fx: [], bursts: [], buffs: {}, pool: deck.slice(), used: [], choices: null, deaths: 0, fl: { tt: 0, n: 0, kills: 0 } };
    beginFloor();
    return 'ok';
  };
  A.next = function () {
    const R = A.run; if (!R || R.state !== 'clear') return;
    R.floor++; beginFloor();
  };
  A.end = function () { A.run = null; };

  function clearFloor() {
    const R = A.run, f = R.floor, S = G.S;
    R.state = 'clear';
    const gain = Math.round(G.abyssReward(f) * (1 + G.CARD_FX.gold.v * bf('gold'))), xp = Math.round(G.abyssXp(f) * (1 + G.CARD_FX.xp.v * bf('xp')));
    G.sim.spendBattle(gain); R.earned += gain; R.gain = gain; R.xp = xp;
    S.abyss.best = Math.max(S.abyss.best || 0, f);
    R.units.filter(u => u.side === 0).forEach(u => {
      R.carry[u.pid] = u.hp > 0 ? Math.min(u.maxHp, Math.round(u.hp + u.maxHp * (G.ABYSS_REST + G.CARD_FX.heal.v * bf('heal')))) : 0;
      const p = S.pets.find(q => q.id === u.pid); if (!p) return;
      const b = p.bt; b.exp += xp;
      while (b.lvl < G.MAX_LV && b.exp >= G.expNeed(b.lvl)) { b.exp -= G.expNeed(b.lvl); b.lvl++; if (!R.ups.includes(p.name)) R.ups.push(p.name); }
    });
    // 卡牌「九命不死」：倒下的（包含前幾層倒下的）復活
    if (bf('revive')) {
      const back = [];
      R.team.forEach(({ pid }) => {
        if (R.carry[pid] !== 0) return;
        const p = S.pets.find(q => q.id === pid); if (!p) return;
        R.carry[pid] = Math.max(1, Math.round(B.stats(p.bt).maxHp * (1 + G.CARD_FX.hp.v * bf('hp')) * Math.min(1, G.CARD_FX.revive.v * bf('revive'))));
        back.push(p.name);
      });
      if (back.length) R.log.unshift({ side: 2, text: `✚ 九命不死：${back.join('、')} 復活了` });
    }
    R.log.unshift({ side: 2, text: `第 ${f} 層清空！+$${gain}，每隻 +${xp} 經驗${R.ups.length ? `（升級：${R.ups.join('、')}）` : ''}` });
  }

  // ---------------- 尋路（BFS，size×size 的身體）----------------
  function blockedSet(self) {
    const set = new Set();
    A.run.units.forEach(u => {
      if (u === self || u.hp <= 0) return;
      foot(u).forEach(([x, y]) => set.add(x + ',' + y));
      if (u.moving) tiles(u, u.nx, u.ny).forEach(([x, y]) => set.add(x + ',' + y));
    });
    return set;
  }
  function pathStep(u, tgt) {
    const bl = blockedSet(u), s = u.size;
    const ok = (x, y) => x >= 0 && y >= 0 && x + s <= C && y + s <= RW && tiles(u, x, y).every(([a, b]) => !bl.has(a + ',' + b));
    const goal = (x, y) => { const keep = [u.tx, u.ty]; u.tx = x; u.ty = y; const r = adjacent(u, tgt); u.tx = keep[0]; u.ty = keep[1]; return r; };
    const start = u.tx + ',' + u.ty, prev = new Map([[start, null]]), q = [[u.tx, u.ty]];
    // 往目標方向的鄰格先試，路線比較自然
    const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]].sort((a, b) => (Math.abs(u.tx + a[0] - tgt.tx) + Math.abs(u.ty + a[1] - tgt.ty)) - (Math.abs(u.tx + b[0] - tgt.tx) + Math.abs(u.ty + b[1] - tgt.ty)));
    while (q.length) {
      const [x, y] = q.shift();
      if ((x !== u.tx || y !== u.ty) && goal(x, y)) {
        let k = x + ',' + y, step = [x, y];
        while (prev.get(k) !== start) { step = prev.get(k).split(',').map(Number); k = prev.get(k); }
        return step;
      }
      for (const [dx, dy] of dirs) {
        const nx = x + dx, ny = y + dy, k = nx + ',' + ny;
        if (prev.has(k) || !ok(nx, ny)) continue;
        prev.set(k, x + ',' + y); q.push([nx, ny]);
      }
    }
    return null;
  }

  // ---------------- 出手 ----------------
  const atkOf = u => (u.st.shave ? u.atk * G.SHAVE : u.atk) * (u.side === 0 ? 1 + G.CARD_FX.atk.v * bf('atk') : 1);
  const center = u => [u.x + u.size / 2 - 0.5, u.y + u.size / 2 - 0.5];

  // ---------------- 第 31 輪：卡牌（機制／靈氣／強力）的戰鬥中效果 ----------------
  // 範圍：5×5＝身體周圍 2 格內、3×3＝1 格內（切比雪夫距離，Boss 2×2 任一格算）
  function near(a, b, r) { return foot(a).some(([ax, ay]) => foot(b).some(([bx, by]) => Math.max(Math.abs(ax - bx), Math.abs(ay - by)) <= r)); }
  const pals = (u, r) => alive(0).filter(p => p !== u && near(u, p, r));
  const lastOne = u => u.side === 0 && has('mLast') && alive(0).length === 1;
  // 我方造成傷害的倍率
  function petDmg(u) {
    let m = 1;
    if (has('pAtk')) m *= 1.3;
    if (has('mKill')) m *= 1 + 0.03 * A.run.fl.kills;
    if (has('mRise')) m *= 1.15;
    if (has('mBerserk')) m *= 1.77;
    if (has('aRally')) m *= 1 + 0.03 * pals(u, 2).length;
    if (lastOne(u)) m *= 1.3;
    return m;
  }
  function petDef(t) {
    let m = 1;
    if (has('pDef')) m *= 1.3;
    if (has('mKill')) m *= 1 + 0.02 * A.run.fl.kills;
    if (has('mRise')) m *= 0.85;
    if (lastOne(t)) m *= 1.2;
    return m;
  }
  const warded = t => t.side === 0 && has('aWard') && pals(t, 2).length > 0;   // 靈氣卡 E：不會被掛負面狀態
  const critMul = () => 2 + (has('mGrief') ? 2.5 * Math.min(4, A.run.deaths) : 0);
  // 治療我方（機制卡 H 不能補、機制卡 G 少 25%、幽影光環）
  function healPet(t, amt) {
    if (t.hp <= 0 || amt <= 0) return 0;
    if (t.side === 0 && has('mNoHeal')) return 0;
    if (t.side === 0 && has('mRise')) amt = Math.round(amt * 0.75);
    const real = A.run.kit.heal(t, Math.min(amt, t.maxHp - t.hp));
    t.hp += real; return real;
  }
  // 給護盾（機制卡 H：我方的護盾 ×3）
  // 基礎閃避：輕巧天賦＋（我方）卡牌
  const baseDodge = x => (x.talent === 'agile' ? 0.15 : 0) + (x.side === 0 ? G.CARD_FX.dodge.v * bf('dodge') + (has('pDodge') ? 0.3 : 0) + (lastOne(x) ? 0.1 : 0) : 0);
  const shieldAmt = (t, amt) => Math.round(amt * (t.side === 0 && has('mNoHeal') ? 3 : 1) * (A.run && A.run.kit ? A.run.kit.shieldMul(t, baseDodge(t)) : 1));
  function giveShield(t, amt) { const a = shieldAmt(t, amt); t.st.shield = (t.st.shield || 0) + a; return a; }
  // 倒下時（只觸發一次）
  function onDeath(t) {
    if (t.deadFx) return; t.deadFx = true;
    const R = A.run;
    if (t.side === 1) {
      if (has('mKill') && R.fl.kills < 5) {
        R.fl.kills++;
        alive(0).forEach(p => { const h = healPet(p, Math.round(p.maxHp * 0.05)); if (h) fx(p, '+' + h, '#7cf0a0'); });
        R.log.unshift({ side: 2, text: `☠ 嗜血狂熱 ${R.fl.kills} 層：傷害 +${R.fl.kills * 3}%、防禦 +${R.fl.kills * 2}%` });
      }
      return;
    }
    if (has('mGrief') && R.deaths < 4) { R.deaths++; R.log.unshift({ side: 2, text: `💢 悲憤之力：暴擊傷害 ×${critMul().toFixed(1)}` }); }
    if (has('pBoom')) {
      fx(t, '💥', '#ff9f43', 'bone', '#ff9f43');
      const hit = [];
      alive(1).filter(m => near(t, m, 2)).forEach(m => { const h = {}; const d = hurt(m, t.maxHp, h); m.flash = 0.3; fx(m, '-' + d, '#ff9f43', 'bone', '#ff9f43'); hit.push(`${m.name} -${d}`); });
      alive(0).filter(p => near(t, p, 2)).forEach(p => { const h = healPet(p, p.maxHp); if (h) fx(p, '+' + h, '#7cf0a0', 'heal', '#7cf0a0'); });
      R.log.unshift({ side: 0, text: `💥 ${t.name} 殉爆${hit.length ? '：' + hit.join('、') : ''}` });
    }
  }
  // 每 1 個行動（1.25 秒）跑一次：靈氣、機制卡的定時效果
  function onTick() {
    const R = A.run, F = R.fl, pets = alive(0);
    F.n++;
    if (has('aRegen')) pets.forEach(p => { const n = pets.filter(q => q === p || near(q, p, 2)).length, h = healPet(p, 5 * n); if (h) fx(p, '+' + h, '#7cf0a0'); });
    if (has('aBurn')) pets.forEach(p => alive(1).filter(m => near(p, m, 1)).forEach(m => {
      const d = Math.max(1, Math.round(atkOf(p) * petDmg(p) * 0.25)); hurt(m, d, {}); m.flash = 0.2; fx(m, '-' + d, '#ff8c3a', 'claw', '#ff8c3a');
    }));
    if (has('aDecay')) pets.forEach(p => alive(1).filter(m => near(p, m, 1)).forEach(m => { m.st.decay = G.STATUS.decay.t; }));
    if (F.n % 3 === 0) {
      const foes = alive(1), avg = pets.length ? pets.reduce((a, p) => a + atkOf(p), 0) / pets.length : 0;
      const tags = [];
      if (has('mMark')) { foes.forEach(m => { m.st.mark = G.STATUS.mark.t; }); tags.push('標記'); }
      if (has('mBleed')) { foes.forEach(m => addSt(m, 'bleed', Math.round(avg * G.BLEED_RATE))); tags.push('流血'); }
      if (has('mBreak')) { foes.forEach(m => { m.st.broken = G.STATUS.broken.t; }); tags.push('破甲'); }
      if (tags.length && foes.length) R.log.unshift({ side: 0, text: `🃏 敵人全體掛上：${tags.join('、')}` });
    }
    if (has('mSac') && F.n === 7 && !F.sac && pets.length >= 2) {
      F.sac = true;
      const v = pets[Math.floor(Math.random() * pets.length)];
      v.hp = 0; fx(v, '獻祭', '#ff4f9a', 'heal', '#ff4f9a');
      R.log.unshift({ side: 2, text: `⚱ 獻祭儀式：${v.name} 倒下，全隊獲得 ${shieldAmt(v, v.maxHp)} 護盾` });
      onDeath(v);
      alive(0).forEach(p => { giveShield(p, v.maxHp); fx(p, 'st_shield', '#ffb3c7', 'belly', '#ffb3c7'); });
    }
  }
  function fx(t, text, color, kind, burstColor) {
    const [x, y] = center(t), R = A.run;
    R.fx.push({ x, y, text, color, k: 0, big: t.boss });
    if (kind) R.bursts.push({ x, y, fx: kind, color: burstColor || color, k: 0, big: t.boss });
  }
  function hurt(t, dmg, h) {
    if (t.st.shield) { const a = Math.min(t.st.shield, dmg); t.st.shield -= a; dmg -= a; h.absorb = a; if (!t.st.shield) delete t.st.shield; }
    t.hp = Math.max(0, t.hp - dmg);
    const K = A.run && A.run.kit;
    if (K) K.onHurt(t, dmg);
    if (t.hp === 0 && A.run) onDeath(t);
    return dmg;
  }
  const addSt = (t, id, v) => {
    if (warded(t)) return false;
    if (id === 'bleed') t.st.bleed = { v: Math.max(v, t.st.bleed ? t.st.bleed.v : 0), t: G.STATUS.bleed.t };
    else if (id === 'stun') t.st.stun = 1;
    else t.st[id] = G.STATUS[id].t;
    return true;
  };
  // 一下攻擊（跟 battle.js 的公式一樣）
  function strike(u, t, pow, stId, chance, parts) {
    if (t.hp <= 0) return;
    t.flash = 0.3;
    const K = A.run.kit;
    if (Math.random() < K.dodge(t, baseDodge(t))) { fx(t, 'MISS', '#b9b4c9', 'miss'); parts.push(`${t.name} 閃開`); return; }
    let mul = K.dmgMul(u, t, baseDodge(u), true);
    const combo = G.COMBOS.find(c => c.el === u.el && t.st[c.st]);
    if (combo) mul *= combo.mul;
    if (u.talent === 'hunter' && t.hp < t.maxHp / 2) mul *= 1.35;
    if (u.talent === 'pack' && t.hp > t.maxHp / 2) mul *= 1.3;
    if (t.st.mark) { mul *= 1.4; delete t.st.mark; }
    if (t.talent === 'tough' || t.talent === 'nine') mul *= 0.85;
    // 第 31 輪：卡牌倍率
    let defM = K.defMul(t, baseDodge(t)), crit = false;
    if (u.side === 0) mul *= petDmg(u);
    if (t.side === 0) { defM *= petDef(t); if (lastOne(t)) mul *= 0.5; }
    if (u.st.decay) mul *= 0.8;
    if (t.st.decay) mul *= 1.15;
    if (t.side === 1 && has('aRegen') && alive(0).some(p => near(p, t, 2))) defM *= 0.85;
    if (u.side === 0 && has('pCrit') && Math.random() < 0.05) { crit = true; mul *= critMul(); }
    const def = (t.st.broken ? t.def * 0.5 : t.def) * defM, h = {};
    const raw = Math.max(1, Math.round(atkOf(u) * pow * mul * 60 / (60 + def) * rnd()));
    const dmg = hurt(t, raw, h);
    if (h.absorb) {
      let rf = Math.round(h.absorb * 0.25);
      // 第 32 輪：我方吃到的反彈可以閃避、也吃防禦（敵方照舊直接扣）
      if (rf > 0 && u.side === 0) {
        if (Math.random() < K.dodge(u, baseDodge(u))) { rf = 0; fx(u, 'MISS', '#b9b4c9', 'miss'); }
        else rf = Math.max(1, Math.round(rf * 60 / (60 + (u.st.broken ? u.def * 0.5 : u.def) * K.defFor(u, baseDodge(u)) * petDef(u))));
      }
      if (rf > 0) { hurt(u, rf, {}); fx(u, '-' + rf, '#ffb3c7'); }
    }
    if (u.m && u.m.drain && dmg > 0) { const hl = Math.min(u.maxHp - u.hp, Math.round(dmg * u.m.drain)); if (hl > 0) { u.hp += hl; fx(u, '+' + hl, '#7cf0a0'); } }
    let tag = '';
    if (t.hp > 0) {
      if (stId && (!chance || Math.random() < chance)) {
        let v = Math.round(atkOf(u) * G.BLEED_RATE);
        if (stId === 'bleed' && combo && combo.el === 'claw') v *= 2;
        if (addSt(t, stId, v)) tag += '・' + G.STATUS[stId].name;
      }
      if (combo && combo.el === 'bone') { delete t.st.stun; if (addSt(t, 'shave')) tag += '・剃骨'; }
    }
    if (crit) { tag = '・暴擊' + tag; fx(t, '暴擊', '#ffd34d'); }
    fx(t, '-' + dmg, crit ? '#ffd34d' : combo ? '#ff4f9a' : '#ffffff', u.el, G.ELEMENTS[u.el].color);
    if (combo) A.run.combo = { text: `組合技・${combo.name}！`, k: 0 };
    parts.push(`${t.name} -${dmg}${h.absorb ? `（盾擋 ${h.absorb}）` : ''}${combo ? `【${combo.name}】` : ''}${tag}${t.hp === 0 ? '・倒下' : ''}`);
  }
  function guard(u, t, amt, taunt, parts) {
    amt = giveShield(t, amt);
    if (taunt) t.st.taunt = G.STATUS.taunt.t + 1;
    fx(t, 'st_shield', '#ffb3c7', 'belly', '#ffb3c7');
    parts.push(`${t.name} 護盾 ${amt}${taunt ? '・嘲諷' : ''}`);
  }
  // 身邊十字方向的敵人（嘲諷的排前面，再來血少的）
  const adjFoes = u => alive(1 - u.side).filter(f => adjacent(u, f)).sort((a, b) => (b.st.taunt ? 1 : 0) - (a.st.taunt ? 1 : 0) || a.hp - b.hp);

  // 回傳 true＝有出手（進冷卻）
  function act(u) {
    const R = A.run, adj = adjFoes(u), parts = [];
    let what = '';
    if (u.kind === 'mon') {
      const m = u.m;
      if (m.guard && u.nAct % 3 === 0 && !u.st.shield) { what = '縮進殼裡'; guard(u, u, Math.round(u.maxHp * m.guard), true, parts); }
      else {
        if (!adj.length) return false;
        what = m.all ? '橫掃' : '攻擊';
        const list = m.all ? adj : [adj[0]];
        for (let k = 0; k < (m.hits || 1); k++) list.forEach(t => strike(u, t, m.pow, m.st, m.chance, parts));
      }
    } else {
      const sk = G.SKILLS[u.skill], friends = alive(0);
      what = sk.name;
      if (sk.area === 'heal1' || sk.area === 'healAll') {
        const hurtF = friends.filter(f => f.hp < f.maxHp * 0.9 || f.st.bleed);
        if (hurtF.length) {
          const list = sk.area === 'heal1' ? [hurtF.sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp)[0]] : friends;
          list.forEach(t => {
            const real = healPet(t, Math.round(atkOf(u) * sk.pow * rnd()));
            let cl = ''; if (sk.area === 'heal1' && t.st.bleed) { delete t.st.bleed; cl = '（止血）'; }
            if (!real && has('mNoHeal')) { fx(t, '無法治療', '#9aa3ad'); parts.push(`${t.name} 無法治療${cl}`); }
            else { fx(t, '+' + real, '#7cf0a0', 'heal', '#7cf0a0'); parts.push(`${t.name} +${real}${cl}`); }
          });
        } else if (adj.length) { what = '小抓一下'; strike(u, adj[0], 0.6, null, 0, parts); }
        else return false;
      } else if (sk.area === 'guardSelf') {
        if (!u.st.shield) guard(u, u, Math.round(u.maxHp * sk.pow), true, parts);
        else if (adj.length) { what = '肚子撞'; strike(u, adj[0], 0.8, null, 0, parts); }
        else return false;
      } else if (sk.area === 'guardAlly') {
        const low = friends.filter(f => !f.st.shield && f.hp < f.maxHp * 0.75).sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp)[0];
        if (low) guard(u, low, Math.round(u.maxHp * sk.pow), false, parts);
        else if (adj.length) { what = '肉墊拍'; strike(u, adj[0], 0.8, null, 0, parts); }
        else return false;
      } else {
        if (!adj.length) return false;
        const single = sk.area === 'front' || sk.area === 'back';
        const list = single ? [adj[0]] : adj;   // 打整排／整列的技能＝打身邊十字所有敵人
        for (let k = 0; k < (sk.hits || 1); k++) list.forEach(t => strike(u, t, sk.pow, sk.st, sk.chance, parts));
      }
    }
    u.nAct++;
    const tgt = adj[0];
    if (tgt && !parts.every(p => p.includes('護盾') || p.includes('+'))) { u.lunge = 0.3; u.lx = tgt.x - u.x; u.ly = tgt.y - u.y; faceTo(u, tgt); }
    R.log.unshift({ side: u.side, text: `${u.name}「${what}」→ ${parts.join('、')}` });
    if (R.log.length > 60) R.log.length = 60;
    return true;
  }
  // 自己的回合：流血 → 暈眩跳過 → 出手 → 狀態倒數
  function turn(u) {
    if (u.st.bleed) {
      const h = {}, d = hurt(u, u.st.bleed.v, h); u.flash = 0.25;
      fx(u, '-' + d, '#ff4d4d', 'bleed', '#ff4d4d');
      if (--u.st.bleed.t <= 0) delete u.st.bleed;
      if (u.hp <= 0) { A.run.log.unshift({ side: u.side, text: `${u.name} 流血倒下` }); return true; }
    }
    if (u.st.stun) { delete u.st.stun; fx(u, '暈', '#5ab8ff'); A.run.log.unshift({ side: u.side, text: `${u.name} 暈眩中，跳過` }); }
    else if (!act(u)) return false;
    ['broken', 'shave', 'mark', 'taunt', 'decay'].forEach(k => { if (u.st[k] && --u.st[k] <= 0) delete u.st[k]; });
    return true;
  }
  function faceTo(u, t) {
    const d = (t.x + t.size / 2) - (t.y + t.size / 2) - ((u.x + u.size / 2) - (u.y + u.size / 2));   // 螢幕 x＝(x−y)
    if (Math.abs(d) > 0.01) u.face = d > 0 ? 1 : -1;
  }

  // ---------------- 每幀 ----------------
  A.step = function (dt) {
    const R = A.run; if (!R) return;
    R.fx.forEach(e => { e.k += dt; }); R.fx = R.fx.filter(e => e.k < 1);
    R.bursts.forEach(b => { b.k += dt / 0.55; }); R.bursts = R.bursts.filter(b => b.k < 1);
    if (R.combo) { R.combo.k += dt; if (R.combo.k > 1.2) R.combo = null; }
    R.units.forEach(u => { u.anim += dt; if (u.flash > 0) u.flash -= dt; if (u.lunge > 0) u.lunge -= dt; });
    if (R.state !== 'fight') return;
    R.t += dt;
    R.fl.tt += dt;
    while (R.fl.tt >= G.ABYSS_TICK && alive(0).length && alive(1).length) { R.fl.tt -= G.ABYSS_TICK; onTick(); }
    if (has('mLast') && !R.fl.last && alive(0).length === 1 && alive(1).length) {   // 機制卡 I：剩最後一位
      R.fl.last = true; const p = alive(0)[0], a = giveShield(p, p.maxHp * 0.5);
      fx(p, 'st_shield', '#ffb3c7', 'belly', '#ffb3c7');
      R.log.unshift({ side: 2, text: `♛ 最後倖存者：${p.name} 獲得 ${a} 護盾，受到傷害 -50%、傷害 +30%` });
    }
    const order = R.units.filter(u => u.hp > 0).sort((a, b) => a.cd - b.cd);
    for (const u of order) {
      if (u.hp <= 0) continue;
      if (u.moving) {
        const dx = u.nx - u.x, dy = u.ny - u.y, d = Math.hypot(dx, dy), mv = u.spd * dt;
        if (d <= mv) { u.x = u.nx; u.y = u.ny; u.tx = u.nx; u.ty = u.ny; u.moving = false; }
        else { u.x += dx / d * mv; u.y += dy / d * mv; }
      }
      u.cd -= dt;
      if (u.moving) continue;
      const foes = alive(1 - u.side);
      if (!foes.length) break;
      if (u.cd <= 0) { if (turn(u)) { u.cd = u.cdMax * R.kit.cdMul(u) * (0.92 + Math.random() * 0.16); continue; } u.cd = 0; }
      if (adjFoes(u).length) continue;   // 已經貼著敵人，等冷卻
      // 走向最近的敵人（走不到就換下一個）
      const byDist = foes.slice().sort((a, b) => dist(u, a) - dist(u, b));
      for (const t of byDist.slice(0, 3)) {
        const st = pathStep(u, t);
        if (st) { u.nx = st[0]; u.ny = st[1]; u.moving = true; const d = (st[0] - u.tx) - (st[1] - u.ty); if (d) u.face = d > 0 ? 1 : -1; break; }
      }
    }
    if (!alive(1).length) clearFloor();
    else if (!alive(0).length) {
      R.state = 'dead';
      R.units.filter(u => u.side === 0).forEach(u => { R.carry[u.pid] = 0; });
      R.log.unshift({ side: 2, text: `全滅……停在第 ${R.floor} 層。這趟共賺 $${R.earned}` });
    } else if (R.t > 180) {   // 卡住保險：3 分鐘打不完算撤退
      R.state = 'dead'; R.log.unshift({ side: 2, text: '打太久了，隊員體力不支先撤退' });
    }
  };
})();
