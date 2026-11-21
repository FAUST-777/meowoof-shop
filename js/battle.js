// 戰鬥（第 5 輪）：左右各 6 格（2 列 × 3 排），最多上場 5 隻。
// 出手順序與速度無關：進攻方（我方）先，雙方輪流；各自依「前列→後列、上→下」。
// 屬性不相剋，改成狀態 × 組合技（G.COMBOS），外加種族天賦（G.TALENTS）。
(function () {
  const G = window.G;
  const B = G.battle = {};
  const rival = id => G.RIVALS.find(r => r.id === id);
  B.rival = rival;
  const CELLS = 6;

  B.stats = bt => {
    const m = G.LV_MUL(bt.lvl) * (bt.boost || 1), tr = bt.tr || {}, g = G.MOD.TRAIN_GAIN;   // boost：後期對手的能力加成（第 13 輪）
    return { maxHp: Math.round(bt.hp * m) + (tr.hp || 0) * g.hp, atk: Math.round(bt.atk * m) + (tr.atk || 0) * g.atk, def: Math.round(bt.def * m) + (tr.def || 0) * g.def };
  };
  B.emptySlots = () => Array(CELLS).fill(null);

  // ---------------- 第 30 輪：地牢光環（收購戰鬥、南極深淵共用） ----------------
  // 單位需要：side、hp、maxHp、atk、def、st、talent、aura；同一邊重複的光環只算一次
  const DEBUFFS = ['bleed', 'stun', 'broken', 'shave', 'mark', 'decay'];
  B.auraSet = units => new Set(units.map(u => u.aura).filter(a => a && G.AURAS[a]));
  // 開場數值：HP／防禦（hp 原本是滿的就跟著變滿，否則只夾上限——深淵帶上一層的血）
  B.auraStats = function (units) {
    const set = B.auraSet(units);
    units.forEach(u => {
      let hm = 1, dm = 1;
      if (set.has('hp')) hm *= 1.15;
      if (set.has('berserk')) hm *= 0.95;
      if (u.aura === 'martyr') hm *= 0.88;   // 第 33 輪：獻祭光環改版
      if (set.has('fort')) dm *= 1.25;
      if (u.aura === 'haste') dm *= 0.9;
      const full = u.hp >= u.maxHp;
      u.maxHp = Math.max(1, Math.round(u.maxHp * hm)); u.def = Math.round(u.def * dm);
      u.hp = full ? u.maxHp : Math.min(u.hp, u.maxHp);
    });
  };
  // 戰鬥中的動態效果。base＝這隻的基礎閃避（天賦、卡牌等，由各引擎提供）
  B.auraKit = function (all) {
    const side = [0, 1].map(s => ({ set: B.auraSet(all.filter(u => u.side === s)) , rage: 0 }));
    const has = (s, a) => side[s].set.has(a);
    const alive = s => all.filter(u => u.side === s && u.hp > 0).length;
    // 閃避值（還沒套專注／壁壘）：基礎＋獻祭 +10%＋幽影累積，上限 90%
    const raw = (t, base) => Math.min(0.9, (base || 0) + (has(t.side, 'martyr') ? 0.1 : 0) + (t.eDodge || 0));
    const defBoost = (t, base) => {
      let dm = 1; const s = t.side;
      if (has(s, 'hex')) dm *= 1 + 0.02 * all.filter(x => x.side === 1 - s && x.hp > 0).reduce((a, x) => a + DEBUFFS.filter(k => x.st[k]).length, 0);
      if (has(s, 'unity')) dm *= 1 + 0.02 * alive(s);
      if (has(s, 'bulwark')) dm *= 1 + 0.5 * raw(t, base);   // 壁壘：閃避的一半加到防禦
      return dm;
    };
    const K = {
      has, raw,
      any: s => side[s].set.size > 0,
      rage: s => side[s].rage,
      // 實際閃避率：專注、壁壘＝不能閃
      dodge(t, base) { if (has(t.side, 'focus') || has(t.side, 'bulwark')) return 0; return raw(t, base); },
      dmgMul(u, t, base, skill) {
        let m = 1; const s = u.side;
        if (has(s, 'berserk')) m *= 1.15;
        if (has(s, 'rage')) m *= 1 + 0.02 * side[s].rage;
        if (has(s, 'focus')) m *= 1 + raw(u, base);          // 專注：自己原本的閃避率轉成傷害
        if (has(s, 'unity')) m *= 1 + 0.02 * alive(s);
        if (skill && u.aura === 'fort') m *= 0.9;
        return m;
      },
      defMul: (t, base) => defBoost(t, base),   // 防守方的防禦倍率
      defFor: (t, base) => defBoost(t, base),
      shieldMul: (t, base) => (has(t.side, 'bulwark') ? 1 + raw(t, base) : 1),   // 壁壘：獲得的護盾 +閃避%
      onHurt(t, dmg) { if (dmg > 0 && t.aura === 'rage' && has(t.side, 'rage')) side[t.side].rage = Math.min(5, side[t.side].rage + 1); },
      // 療癒：幽影光環＝不回血，閃避 +1%（最多 50%）
      heal(t, amt) { if (!has(t.side, 'ghost')) return amt; t.eDodge = Math.min(0.5, (t.eDodge || 0) + 0.01); return 0; },
      cdMul(u) {
        let c = 0;
        if (has(u.side, 'haste')) c += 0.2;
        if (has(u.side, 'martyr')) c += 0.15;
        if (has(u.side, 'unity')) c += 0.03 * alive(u.side);
        return Math.max(0.3, 1 - c);
      },
    };
    return K;
  };

  // 對手隊伍（固定種子，每次都一樣）
  B.rivalTeam = function (r) {
    const rand = G.rng(G.hashStr(r.seed || r.id) + 199);   // 第 18 輪：可以指定 seed 挑隊伍強度
    const pickR = a => a[Math.floor(rand() * a.length)];
    const sp = G.FACTIONS[r.fac].species;
    const size = Math.min(G.TEAM_MAX, 3 + Math.floor((r.lvl + 1) / 3)), boost = G.rivalBoost(r);
    const units = [];
    for (let i = 0; i < size; i++) {
      const species = pickR(sp), bt = G.makeBattle(rand, r.lvl + (r.lvl >= 3 && rand() < 0.3 ? 1 : 0), species);
      if (boost > 1) bt.boost = boost;
      units.push({
        name: pickR(species === 'cat' ? G.CAT_NAMES : G.DOG_NAMES), species,
        coat: pickR(species === 'cat' ? G.CAT_COATS : G.DOG_COATS), role: 'service',
        bt,
      });
    }
    return { slots: B.arrange(units) };
  };

  // 排位置：耐打的放前列，療癒／影子放後列
  const FRONT = { belly: 5, bone: 4, roll: 3, fang: 3, claw: 2, shadow: 0, heal: -1 };
  B.arrange = function (units) {
    const list = units.slice().sort((a, b) => FRONT[b.bt.el] - FRONT[a.bt.el] || B.stats(b.bt).def - B.stats(a.bt).def);
    const slots = B.emptySlots();
    const order = [1, 0, 2, 4, 3, 5];     // 先放中間
    const nFront = Math.min(3, Math.max(list.length - 3, Math.ceil(list.length / 2)));
    list.forEach((u, i) => {
      const cell = i < nFront ? order[i] : order[3 + (i - nFront)];
      slots[cell] = u;
    });
    return slots;
  };

  function build(side, members) {
    const units = members.map((m, cell) => {
      if (!m) return null;
      const st = B.stats(m.bt);
      return {
        side, cell, col: Math.floor(cell / 3), row: cell % 3, id: m.id, name: m.name, species: m.species, coat: m.coat, role: m.role || 'service',
        el: m.bt.el, skill: m.bt.skill, talent: m.bt.talent, lvl: m.bt.lvl, atk: st.atk, def: st.def, maxHp: st.maxHp, hp: st.maxHp, st: {}, aura: m.bt.aura || null,
      };
    }).filter(Boolean);
    B.auraStats(units);   // 第 30 輪：地牢光環
    // 第 33 輪：壁壘光環——開場 20% 最大 HP 護盾（乘上閃避值）
    if (B.auraSet(units).has('bulwark')) {
      const mart = B.auraSet(units).has('martyr') ? 0.1 : 0;
      units.forEach(u => { u.st.shield = (u.st.shield || 0) + Math.round(u.maxHp * 0.2 * (1 + Math.min(0.9, (u.talent === 'agile' ? 0.15 : 0) + mart))); });
    }
    // 第 13 輪：忠犬固定攻擊 +15%
    units.forEach(u => { if (u.talent === 'loyal') u.atk = Math.round(u.atk * 1.15); });
    return units;
  }
  B.ourMembers = function () {
    const S = G.S;
    return S.team.slots.map(id => (id == null ? null : S.pets.find(p => p.id === id) || null));
  };
  B.preview = function (rid) {
    const t = B.rivalTeam(rival(rid));
    return { ours: build(0, B.ourMembers()), theirs: build(1, t.slots) };
  };

  // ---- 選目標 ----
  // 「面前最近」：同一排優先（前列→後列），沒有就找最近的排（平手取上面）
  function nearestRow(u, foes) {
    const rows = [...new Set(foes.map(f => f.row))];
    rows.sort((a, b) => Math.abs(a - u.row) - Math.abs(b - u.row) || a - b);
    return rows[0];
  }
  function pickFront(u, foes) {
    const taunt = foes.filter(f => f.st.taunt);
    if (taunt.length) return [taunt[0]];
    const row = nearestRow(u, foes);
    return [foes.filter(f => f.row === row).sort((a, b) => a.col - b.col)[0]];
  }
  function pickBack(u, foes) {
    const back = foes.filter(f => f.col === 1);
    if (!back.length) return pickFront(u, foes);
    const row = nearestRow(u, back);
    return [back.find(f => f.row === row)];
  }
  function pickRow(u, foes) {
    const row = foes.some(f => f.st.taunt) ? foes.find(f => f.st.taunt).row : nearestRow(u, foes);
    return foes.filter(f => f.row === row);
  }
  function pickCol(foes, col) {
    const c = foes.filter(f => f.col === col);
    return c.length ? c : foes.filter(f => f.col !== col);
  }

  // ---- 模擬整場（先算完，畫面再慢慢播）----
  function simulate(A, Bs, rand) {
    const sides = [A, Bs], events = [], kit = B.auraKit(A.concat(Bs));
    const dodgeOf = t => Math.max(0, kit.dodge(t, t.talent === 'agile' ? 0.15 : 0) - ((t.rv && t.rv.dodgeCut) || 0));
    const alive = s => sides[s].filter(u => u.hp > 0);
    const rnd = () => 0.9 + rand() * 0.2;
    const snap = u => ({ side: u.side, cell: u.cell, hp: u.hp, st: JSON.parse(JSON.stringify(u.st)) });
    const atkOf = u => {
      let a = u.atk;
      if (u.st.shave) a *= G.SHAVE;   // 剃骨：攻擊 -30%
      return a;
    };
    const addSt = (t, id, v) => {
      if (id === 'bleed') t.st.bleed = { v: Math.max(v, t.st.bleed ? t.st.bleed.v : 0), t: G.STATUS.bleed.t };
      else if (id === 'stun') t.st.stun = 1;
      else t.st[id] = G.STATUS[id].t;
    };
    // 扣血（護盾、九命）；回傳實際傷害
    function hurt(t, dmg, h) {
      if (t.st.shield) { const a = Math.min(t.st.shield, dmg); t.st.shield -= a; dmg -= a; h.absorb = a; if (!t.st.shield) delete t.st.shield; }
      t.hp = Math.max(0, t.hp - dmg);
      kit.onHurt(t, dmg);
      return dmg;
    }

    function act(u) {
      const s = u.side, foes = alive(1 - s), friends = alive(s), sk = G.SKILLS[u.skill], ev = { kind: 'act', side: s, cell: u.cell, name: u.name, skill: u.skill, area: sk.area, hits: [] };
      const touched = new Set([u]);
      if (sk.area === 'heal1' || sk.area === 'healAll') {
        ev.heal = true;
        const hurtF = friends.filter(f => f.hp < f.maxHp || f.st.bleed);
        const targets = sk.area === 'heal1' ? (hurtF.length ? [hurtF.sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp)[0]] : [u]) : friends;
        targets.forEach(t => {
          const amt = Math.round(atkOf(u) * sk.pow * rnd() * (1 - ((t.rv && t.rv.healCut) || 0))), real = kit.heal(t, Math.min(amt, t.maxHp - t.hp));
          t.hp += real; const h = { side: t.side, cell: t.cell, heal: real };
          if (sk.area === 'heal1' && t.st.bleed) { delete t.st.bleed; h.cleanse = true; }
          ev.hits.push(h); touched.add(t);
        });
      } else if (sk.area === 'guardSelf' || sk.area === 'guardAlly') {
        ev.guard = true;
        const t = sk.area === 'guardSelf' ? u : friends.slice().sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp)[0];
        const amt = Math.round(u.maxHp * sk.pow * kit.shieldMul(t, t.talent === 'agile' ? 0.15 : 0));
        t.st.shield = (t.st.shield || 0) + amt;
        if (sk.area === 'guardSelf') t.st.taunt = G.STATUS.taunt.t + 1;   // +1：自己這回合結束會先扣一次
        ev.hits.push({ side: t.side, cell: t.cell, shield: amt }); touched.add(t);
      } else {
        let targets;
        if (sk.area === 'front') targets = pickFront(u, foes);
        else if (sk.area === 'back') targets = pickBack(u, foes);
        else if (sk.area === 'row') targets = pickRow(u, foes);
        else if (sk.area === 'frontCol') targets = pickCol(foes, 0);
        else if (sk.area === 'backCol') targets = pickCol(foes, 1);
        else targets = foes;
        const nHits = sk.hits || 1;
        for (let k = 0; k < nHits; k++) targets.forEach(t => {
          if (t.hp <= 0) return;
          touched.add(t);
          const h = { side: t.side, cell: t.cell };
          if (rand() < dodgeOf(t)) { h.dodge = true; ev.hits.push(h); return; }
          let mul = kit.dmgMul(u, t, u.talent === 'agile' ? 0.15 : 0, true);
          if (u.rv && u.rv.dmgCut) mul *= 1 - u.rv.dmgCut;   // 第 32 輪：黃仁燻代言
          const combo = G.COMBOS.find(c => c.el === u.el && t.st[c.st]);
          if (combo) { mul *= combo.mul; h.combo = combo.name; }
          if (u.talent === 'hunter' && t.hp < t.maxHp / 2) mul *= 1.35;
          if (u.talent === 'pack' && t.hp > t.maxHp / 2) mul *= 1.3;
          if (t.st.mark) { mul *= 1.4; delete t.st.mark; }
          if (t.talent === 'tough' || t.talent === 'nine') mul *= 0.85;
          const def = (t.st.broken ? t.def * 0.5 : t.def) * kit.defMul(t, t.talent === 'agile' ? 0.15 : 0);
          const raw = Math.max(1, Math.round(atkOf(u) * sk.pow * mul * 60 / (60 + def) * rnd()));
          h.dmg = hurt(t, raw, h);
          // 肉肚護盾反彈
          if (h.absorb) {
            let rf = Math.round(h.absorb * 0.25);
            // 第 32 輪：我方吃到的反彈可以閃避、也吃防禦（敵方照舊直接扣）
            if (rf > 0 && u.side === 0) {
              if (rand() < dodgeOf(u)) { rf = 0; h.reflectMiss = true; }
              else rf = Math.max(1, Math.round(rf * 60 / (60 + (u.st.broken ? u.def * 0.5 : u.def) * kit.defFor(u, u.talent === 'agile' ? 0.15 : 0))));
            }
            if (rf > 0) { hurt(u, rf, {}); h.reflect = rf; }
          }
          h.ko = t.hp === 0;
          if (!h.ko) {
            // 附加狀態
            if (sk.st && (!sk.chance || rand() < sk.chance)) {
              let v = Math.round(atkOf(u) * G.BLEED_RATE);
              if (sk.st === 'bleed' && combo && combo.el === 'claw') v *= 2;
              addSt(t, sk.st, v); h.st = sk.st;
            }
            if (combo && combo.el === 'bone') { delete t.st.stun; addSt(t, 'shave'); h.st2 = 'shave'; }   // 敲醒，但剃骨（攻擊 -30%）
          }
          ev.hits.push(h);
        });
      }
      ev.after = [...touched].map(snap);
      events.push(ev);
    }
    // 自己的回合：先流血、暈眩就跳過，結束時狀態倒數
    function turn(u) {
      if (u.st.bleed) {
        const h = { side: u.side, cell: u.cell };
        h.dmg = hurt(u, u.st.bleed.v, h); h.ko = u.hp === 0;
        if (--u.st.bleed.t <= 0) delete u.st.bleed;
        events.push({ kind: 'bleed', side: u.side, cell: u.cell, name: u.name, hits: [h], after: [snap(u)] });
        if (u.hp <= 0) return;
      }
      if (u.st.stun) { delete u.st.stun; events.push({ kind: 'skip', side: u.side, cell: u.cell, name: u.name, hits: [], after: [snap(u)] }); }
      else {
        act(u);
        // 第 30 輪：回合制沒有冷卻——技能冷卻 -x% 換算成「再出手一次」的機率
        const extra = 1 / kit.cdMul(u) - 1;
        if (extra > 0 && u.hp > 0 && alive(1 - u.side).length && rand() < Math.min(1, extra)) act(u);
      }
      ['broken', 'shave', 'mark', 'taunt'].forEach(k => { if (u.st[k] && --u.st[k] <= 0) delete u.st[k]; });
    }
    const order = s => sides[s].slice().sort((a, b) => a.cell - b.cell);
    const oa = order(0), ob = order(1);
    let winner = null;
    for (let round = 0; round < 20 && winner == null; round++) {
      const n = Math.max(oa.length, ob.length);
      for (let i = 0; i < n && winner == null; i++) {
        for (const list of [oa, ob]) {
          const u = list[i];
          if (!u || u.hp <= 0) continue;
          turn(u);
          if (!alive(0).length) { winner = 1; break; }
          if (!alive(1).length) { winner = 0; break; }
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
    if (!r) return 'owned';
    if (!B.ourMembers().some(Boolean)) return 'team';
    return 'ok';                              // 第 29 輪：不用賭注，打贏一場就收購
  };
  B.fight = function (rid) {
    const ok = B.canFight(rid);
    if (ok !== 'ok') return { err: ok };
    const S = G.S, r = rival(rid), w = S.world.shops[rid], spar = !!w.owned, stake = 0;
    const t = B.rivalTeam(r);
    const ours = build(0, B.ourMembers()), theirs = build(1, t.slots);
    const rfx = spar ? {} : G.sim.rivalFx();   // 第 32 輪：行銷投放——全部未收購店家的戰鬥貓狗變弱
    theirs.forEach(u => {
      if (rfx.hpCut) u.maxHp = u.hp = Math.max(1, Math.round(u.maxHp * (1 - rfx.hpCut)));
      if (rfx.startHp) u.hp = Math.max(1, Math.round(u.maxHp * rfx.startHp));
      if (rfx.defCut) u.def = Math.round(u.def * (1 - rfx.defCut));
      u.rv = rfx;
    });
    const start = { ours: ours.map(u => Object.assign({}, u, { st: {} })), theirs: theirs.map(u => Object.assign({}, u, { st: {} })) };
    const res = simulate(ours, theirs, Math.random);
    const win = res.winner === 0;
    let gain;
    if (spar) { gain = win ? G.sparReward(r) : 0; if (win) w.wins++; else w.losses++; }
    else { gain = 0; if (win) w.wins++; else w.losses++; }
    if (gain) G.sim.spendBattle(gain);
    const acquired = !spar && win;
    if (acquired) { w.cash = 0; w.owned = true; }
    const xp = Math.round(win ? 40 + r.lvl * 18 : 12 + r.lvl * 5), ups = [];
    B.ourMembers().filter(Boolean).forEach(p => {
      const b = p.bt; b.exp += xp;
      while (b.lvl < G.MAX_LV && b.exp >= G.expNeed(b.lvl)) { b.exp -= G.expNeed(b.lvl); b.lvl++; if (!ups.includes(p.name)) ups.push(p.name); }
    });
    return { rival: r, start, events: res.events, win, gain, acquired, xp, ups, stake, spar, rfx };
  };

  // 自動配置：挑最強 5 隻再排位置
  B.autoTeam = function () {
    const S = G.S;
    const power = p => { const s = B.stats(p.bt); return s.maxHp * 0.25 + s.atk * 3 + s.def * 2; };
    const best = S.pets.slice().sort((a, b) => power(b) - power(a)).slice(0, G.TEAM_MAX);
    S.team.slots = B.arrange(best).map(p => (p ? p.id : null));
  };
})();
