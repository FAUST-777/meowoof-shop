// 戰鬥：九宮格戰棋。雙方各 5 隻，依「前排→後排、左→右」順序輪流出手，沒有速度屬性。
(function () {
  const G = window.G;
  const B = G.battle = {};
  const rival = id => G.RIVALS.find(r => r.id === id);
  B.rival = rival;

  // 能力值（含等級成長）
  B.stats = bt => { const m = G.LV_MUL(bt.lvl); return { maxHp: Math.round(bt.hp * m), atk: Math.round(bt.atk * m), def: Math.round(bt.def * m) }; };
  B.elemMul = (a, d) => (G.ELEMENTS[a].beats === d ? G.EL_ADV : G.ELEMENTS[d].beats === a ? G.EL_DIS : 1);

  // 對手隊伍（固定種子，每次都一樣）
  B.rivalTeam = function (r) {
    const rand = G.rng(G.hashStr(r.id) + 99);
    const pickR = a => a[Math.floor(rand() * a.length)];
    const fk = Object.keys(G.FORMATIONS), form = fk[Math.floor(rand() * fk.length)];
    const sp = G.FACTIONS[r.fac].species;
    // 隊伍人數：Lv1 店 3 隻、Lv2~3 店 4 隻、之後 5 隻（後排先空著）
    const size = Math.min(5, 3 + Math.floor((r.lvl + 1) / 3));
    const keep = G.FORMATIONS[form].cells.map((c, i) => ({ i, k: c[0] * 3 + c[1] })).sort((a, b) => a.k - b.k).slice(0, size).map(o => o.i);
    const units = G.FORMATIONS[form].cells.map((c, i) => {
      const species = pickR(sp);
      const u = {
        name: pickR(species === 'cat' ? G.CAT_NAMES : G.DOG_NAMES), species,
        coat: pickR(species === 'cat' ? G.CAT_COATS : G.DOG_COATS), role: 'service',
        bt: G.makeBattle(rand, r.lvl + (r.lvl >= 3 && rand() < 0.3 ? 1 : 0)),
      };
      return keep.includes(i) ? u : null;
    });
    return { form, units };
  };

  // 把隊伍放進格子並套用陣型效果
  function build(side, form, members) {
    const F = G.FORMATIONS[form];
    return members.map((m, i) => {
      if (!m) return null;
      const [row, lane] = F.cells[i], st = B.stats(m.bt);
      let atk = st.atk, def = st.def, maxHp = st.maxHp, healMul = 1, taken = 1;
      if (form === 'arrow') atk *= 1.15;
      if (form === 'square') def *= 1.3;
      if (form === 'cross') maxHp *= 1.15;
      if (form === 'wall' && row === 0) taken = 0.75;
      if (form === 'crescent' && row === 2) { atk *= 1.25; healMul = 1.25; }
      maxHp = Math.round(maxHp);
      return {
        side, row, lane, cell: row * 3 + lane, id: m.id, name: m.name, species: m.species, coat: m.coat, role: m.role || 'service',
        el: m.bt.el, skill: m.bt.skill, lvl: m.bt.lvl, atk: Math.round(atk), def: Math.round(def), maxHp, hp: maxHp, healMul, taken,
      };
    }).filter(Boolean);
  }
  B.ourMembers = function () {
    const S = G.S;
    return S.team.slots.map(id => (id == null ? null : S.pets.find(p => p.id === id) || null));
  };
  B.preview = function (rid) {
    const r = rival(rid), t = B.rivalTeam(r);
    return { ours: build(0, G.S.team.form, B.ourMembers()), theirs: build(1, t.form, t.units), theirForm: t.form };
  };

  // ---- 模擬整場（先算完，畫面再慢慢播）----
  function pickSingle(u, foes, back) {
    const rows = foes.map(f => f.row), row = back ? Math.max(...rows) : Math.min(...rows);
    const c = foes.filter(f => f.row === row);
    c.sort((a, b) => Math.abs(a.lane - u.lane) - Math.abs(b.lane - u.lane) || a.lane - b.lane);
    return [c[0]];
  }
  function simulate(A, Bs, rand) {
    const sides = [A, Bs], events = [];
    const alive = s => sides[s].filter(u => u.hp > 0);
    const rnd = () => 0.9 + rand() * 0.2;
    function act(u) {
      const s = u.side, foes = alive(1 - s), friends = alive(s), sk = G.SKILLS[u.skill];
      let targets = [], heal = false, pow = sk.pow, area = sk.area;
      const hurt = friends.filter(f => f.hp < f.maxHp * 0.9);
      if (area === 'heal1' || area === 'healAll') {
        if (hurt.length) { heal = true; targets = area === 'heal1' ? [hurt.sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp)[0]] : friends; }
        else { targets = pickSingle(u, foes, false); pow = 0.7; area = 'single'; }
      } else if (area === 'single') targets = pickSingle(u, foes, false);
      else if (area === 'back') targets = pickSingle(u, foes, true);
      else if (area === 'row') { const r = Math.min(...foes.map(f => f.row)); targets = foes.filter(f => f.row === r); }
      else if (area === 'col') {
        let lane = u.lane;
        if (!foes.some(f => f.lane === lane)) { const cnt = [0, 1, 2].map(l => foes.filter(f => f.lane === l).length); lane = cnt.indexOf(Math.max(...cnt)); }
        targets = foes.filter(f => f.lane === lane);
      } else if (area === 'all') targets = foes;
      const hits = targets.map(t => {
        if (heal) {
          const amt = Math.round(u.atk * pow * u.healMul * rnd()), real = Math.min(amt, t.maxHp - t.hp);
          t.hp += real;
          return { side: t.side, cell: t.cell, heal: real, hp: t.hp };
        }
        const em = B.elemMul(u.el, t.el);
        const dmg = Math.max(1, Math.round(u.atk * pow * em * 60 / (60 + t.def) * t.taken * rnd()));
        t.hp = Math.max(0, t.hp - dmg);
        return { side: t.side, cell: t.cell, dmg, hp: t.hp, ko: t.hp === 0, eff: em > 1 ? 'good' : em < 1 ? 'bad' : '' };
      });
      events.push({ side: s, cell: u.cell, name: u.name, skill: u.skill, area, heal, hits });
    }
    const order = s => sides[s].slice().sort((a, b) => a.cell - b.cell);
    const oa = order(0), ob = order(1);
    let winner = null;
    for (let round = 0; round < 15 && winner == null; round++) {
      const n = Math.max(oa.length, ob.length);
      for (let i = 0; i < n && winner == null; i++) {
        for (const list of [oa, ob]) {
          const u = list[i];
          if (!u || u.hp <= 0) continue;
          act(u);
          if (!alive(1 - u.side).length) { winner = u.side; break; }
        }
      }
    }
    if (winner == null) {
      const ratio = s => sides[s].reduce((a, u) => a + u.hp, 0) / sides[s].reduce((a, u) => a + u.maxHp, 0);
      winner = ratio(0) > ratio(1) ? 0 : 1; // 平手算防守方贏
    }
    return { events, winner };
  }

  B._simulate = (a, b) => simulate(a, b, Math.random);
  B._build = build;

  // ---- 開戰：結果立刻寫進存檔，畫面只負責重播 ----
  B.canFight = function (rid) {
    const S = G.S, r = rival(rid), w = S.world.shops[rid];
    if (!r || w.owned) return 'owned';
    if (!B.ourMembers().some(Boolean)) return 'team';
    if (S.money < G.stake(r)) return 'money';
    return 'ok';
  };
  B.fight = function (rid) {
    const ok = B.canFight(rid);
    if (ok !== 'ok') return { err: ok };
    const S = G.S, r = rival(rid), w = S.world.shops[rid], stake = G.stake(r);
    const t = B.rivalTeam(r);
    const ours = build(0, S.team.form, B.ourMembers()), theirs = build(1, t.form, t.units);
    const start = { ours: ours.map(u => Object.assign({}, u)), theirs: theirs.map(u => Object.assign({}, u)) };
    const res = simulate(ours, theirs, Math.random);
    const win = res.winner === 0;
    let gain;
    if (win) { gain = Math.min(stake, w.cash); w.cash -= gain; w.wins++; }
    else { gain = -stake; w.cash += stake; w.losses++; }
    G.sim.spendBattle(gain);
    const acquired = win && w.cash <= 0;
    if (acquired) { w.cash = 0; w.owned = true; }
    // 經驗：出戰的貓狗都有
    const xp = Math.round(win ? 40 + r.lvl * 18 : 12 + r.lvl * 5), ups = [];
    B.ourMembers().filter(Boolean).forEach(p => {
      const b = p.bt; b.exp += xp;
      while (b.lvl < G.MAX_LV && b.exp >= G.expNeed(b.lvl)) { b.exp -= G.expNeed(b.lvl); b.lvl++; if (!ups.includes(p.name)) ups.push(p.name); }
    });
    return { rival: r, start, theirForm: t.form, ourForm: S.team.form, events: res.events, win, gain, acquired, xp, ups, stake };
  };

  // 自動配置：挑最強 5 隻，耐打的放前排、療癒和遠程放後排
  B.autoTeam = function () {
    const S = G.S;
    const power = p => { const s = B.stats(p.bt); return s.maxHp * 0.25 + s.atk * 3 + s.def * 2; };
    const best = S.pets.slice().sort((a, b) => power(b) - power(a)).slice(0, 5);
    const front = p => ({ bone: 3, phys: 2, sonic: 1, shadow: 1, heal: 0 }[p.bt.el] + B.stats(p.bt).def / 100);
    const cells = G.FORMATIONS[S.team.form].cells.map((c, i) => ({ i, row: c[0] })).sort((a, b) => a.row - b.row);
    best.sort((a, b) => front(b) - front(a));
    const slots = [null, null, null, null, null];
    cells.forEach((c, k) => { slots[c.i] = best[k] ? best[k].id : null; });
    S.team.slots = slots;
  };
})();
