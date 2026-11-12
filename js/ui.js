// 介面：HUD、四角數據、側欄分頁、建造、聘用、存檔、主迴圈
(function () {
  const G = window.G, D = G.DRAW;
  const $ = s => document.querySelector(s);
  const UI = G.UI = { tab: 'shop', tool: null, speed: 1, sel: null };
  const SAVE_KEY = 'meowoof-save-v1';
  let modalOpen = false, fireArm = null, resetArm = false, toastT = null;
  const ic = (name, s) => `<img class="pxi" src="${D.iconURL(name, s || 2)}" alt="">`;

  // ---------------- 存檔 ----------------
  function save() { try { if (G.S && !UI.noSave) localStorage.setItem(SAVE_KEY, G.sim.serialize()); } catch (e) { /* 無痕模式等 */ } }
  function loadSave() {
    try { const s = localStorage.getItem(SAVE_KEY); if (s) { G.sim.load(JSON.parse(s)); return true; } } catch (e) { /* 壞檔就重開 */ }
    return false;
  }

  function toast(msg) {
    const el = $('#toast'); el.textContent = msg; el.hidden = false;
    clearTimeout(toastT); toastT = setTimeout(() => { el.hidden = true; }, 1800);
  }

  // ---------------- Modal ----------------
  function modal(html) { $('#modalBody').innerHTML = html; $('#modal').hidden = false; modalOpen = true; }
  function closeModal() { $('#modal').hidden = true; modalOpen = false; }
  const FICON = { meow: 'cat', woof: 'dog', mix: 'paw' };

  function showStart() {
    const cards = Object.keys(G.FACTIONS).map(k => {
      const f = G.FACTIONS[k];
      return `<button class="fcard" data-faction="${k}">${ic(FICON[k], 5)}<b>${f.name}</b><small>${f.desc}</small></button>`;
    }).join('');
    modal(`<h2>喵汪星人吸貓擼狗店</h2>
      <p class="lead">貓星人和狗星人降落地球，發現地球人超愛摸毛……<br>那就開一間「吸貓擼狗店」賺地球幣吧！</p>
      <h3>選擇你的陣營</h3><div class="fgrid">${cards}</div>`);
  }
  const money = v => (v < 0 ? '-$' : '$') + Math.abs(v);
  function showDayEnd(s) {
    const r = Math.round(s.rep);
    modal(`<h2>第 ${s.day} 天打烊</h2>
      <div class="sumgrid">
        <div>服務客人</div><b>${s.served} 組</b>
        <div>生氣離開</div><b class="${s.angry ? 'bad' : ''}">${s.angry} 組</b>
        <div>營業收入</div><b>$${s.income}</b>
        <div>貓狗薪水</div><b class="bad">-$${s.wages}</b>
        <div>家具／招募</div><b class="${s.spent > 0 ? 'bad' : ''}">${s.spent > 0 ? '-' : ''}$${Math.abs(s.spent)}</b>
        <div>今日淨利</div><b class="${s.net < 0 ? 'bad' : 'good'}">${money(s.net)}</b>
        <div>日均營業利潤</div><b>${s.avg == null ? '—' : money(s.avg)}</b>
        <div>店鋪評價</div><b class="stars">${'★'.repeat(r)}${'☆'.repeat(5 - r)} ${s.rep.toFixed(1)}</b>
        <div>手上現金</div><b>${money(s.money)}</b>
      </div>
      ${s.money < 0 ? '<p class="bad">現金是負的！先解僱幾隻或賣掉家具撐一下。</p>' : ''}
      <p class="hint">招募區換了一批新面孔，可以去看看。</p>
      <button class="big" data-nextday>開始第 ${s.day + 1} 天</button>`);
  }

  // ---------------- HUD 與四角數據 ----------------
  function hud() {
    const S = G.S; if (!S) return;
    $('#hMoney').textContent = S.money;
    $('#hMoney').classList.toggle('bad', S.money < 0);
    $('#hDay').textContent = S.day;
    $('#hDayBar').style.width = Math.min(100, S.t / G.DAY_LEN * 100) + '%';
    $('#hRep').textContent = S.rep.toFixed(1);
    document.querySelectorAll('[data-speed]').forEach(b => b.classList.toggle('on', +b.dataset.speed === UI.speed));
  }
  function corners() {
    if (!G.S) return;
    const m = G.sim.metrics(), na = v => (v == null ? '—' : money(v));
    const row = (k, v, cls) => `<div><span>${k}</span><b class="${cls || ''}">${v}</b></div>`;
    const set = (id, html) => { const el = $('#' + id); if (el && el.innerHTML !== html) el.innerHTML = html; };
    set('cTL', `<h4>${ic('coin')}金流</h4>${row('現金', money(m.money), m.money < 0 ? 'bad' : '')}${row('今日收入', '+$' + m.income, 'good')}${row('今日支出', money(-m.spent), m.spent > 0 ? 'bad' : '')}${row('預估淨利', money(m.estNet), m.estNet < 0 ? 'bad' : 'good')}`);
    set('cTR', `<h4>${ic('box')}成本</h4>${row('每日薪水', '$' + m.wages)}${row('員工', m.staff + ' / ' + G.MAX_STAFF + ' 隻')}${row('家具資產', '$' + m.furnValue)}${row('累計支出', '$' + m.totalCost)}`);
    set('cBL', `<h4>${ic('chart')}營運</h4>${row('日均賺', na(m.avgOp), m.avgOp < 0 ? 'bad' : 'good')}${row('昨日淨利', na(m.lastNet), m.lastNet < 0 ? 'bad' : '')}${row('平均客單', na(m.avgTicket))}${row('累計收入', '$' + m.totalIncome)}`);
    set('cBR', `<h4>${ic('shop')}店況</h4>${row('評價', ic('star', 1) + ' ' + m.rep.toFixed(1))}${row('店內客人', m.custs + ' 人')}${row('等待／排隊', m.waiting + '／' + m.queued)}${row('今日服務', m.served + ' 組' + (m.angry ? `（氣走 ${m.angry}）` : ''), m.angry ? 'warn' : '')}`);
  }

  // ---------------- 分頁 ----------------
  const stateText = p => {
    const f = G.sim.byId(p.target);
    switch (p.state) {
      case 'idle': return '找位子';
      case 'wander': return p.role === 'service' ? '閒晃（沒有空的摸摸台）' : '閒晃（沒有空的櫃檯）';
      case 'toPost': return '前往崗位';
      case 'post':
        if (!f) return '—';
        if (f.type === 'station') { const c = G.sim.custById(f.cust); return c && c.state === 'petting' ? '給摸中' : '等客人'; }
        { const c = G.sim.custById(f.queue && f.queue[0]); return c && c.state === 'paying' ? '收銀中' : '等結帳'; }
      case 'toRest': return '累了，去休息';
      case 'rest': return f ? ({ bowl: '吃飯中', tower: '玩跳台', dogbed: '睡覺中' }[f.type] || '休息') : '休息';
      case 'floor': return '累趴在地上（缺休息家具）';
    }
    return p.state;
  };
  const dots = n => '■'.repeat(n) + '<i>' + '■'.repeat(5 - n) + '</i>';
  const sp = s => (s === 'cat' ? '貓星人' : '狗星人');

  function statsHtml(p) {
    return `<div class="stats">${G.STATS.map(s => `<span title="${s.desc}">${s.name}</span><span class="dots">${dots(p.stats[s.id])}</span>`).join('')}</div>`;
  }
  function traitHtml(p) {
    if (!p.trait) return '<span class="trait none">無特技</span>';
    const t = G.TRAITS[p.trait];
    return `<span class="trait ${p.trait === 'lazy' ? 'meh' : ''}">${t.name}<small>${t.desc}</small></span>`;
  }

  function shopTab() {
    const f = G.FACTIONS[G.S.faction];
    return `<section class="card"><h3>店長提醒</h3><ul class="warns" id="warns"></ul></section>
      <section class="card"><h3>怎麼玩</h3><ul class="how">
        <li>客人進門 → 找有貓狗的<b>吸貓擼狗台</b>摸摸 → 滿意度滿了去<b>櫃檯</b>結帳。</li>
        <li>沒台子時客人會坐<b>等待椅</b>，耐心沒了就生氣離開、扣評價。</li>
        <li>貓狗摸久了會累，會自己去<b>飼料碗</b>吃飯，再去<b>貓跳台／狗狗睡墊</b>休息。</li>
        <li>客人頭上 ${ic('cat', 1)}／${ic('dog', 1)} 是偏好，被喜歡的種族摸收入 +25%，不合 -20%。</li>
        <li>項圈<b style="color:#ff4f9a">粉色</b>＝服務、<b style="color:#1fae5b">綠色</b>＝結帳，在「員工」切換。</li>
        <li>畫面四角是經營數據；評價越高客人越多，每天打烊付薪水。</li></ul></section>
      <section class="card"><h3>${ic(FICON[G.S.faction])} ${f.name}</h3><p class="muted">${f.desc}</p>
        <button class="danger" data-reset>${resetArm ? '確定要重新開店？（存檔會清掉）' : '重新開店'}</button></section>`;
  }
  function updShop() {
    const w = G.sim.warnings(), el = $('#warns');
    if (el) {
      const html = w.length ? w.map(x => `<li>${x}</li>`).join('') : '<li class="ok">一切順利！</li>';
      if (el.innerHTML !== html) el.innerHTML = html;
    }
  }

  function buildTab() {
    const btns = G.BUILD_ORDER.map(t => {
      const f = G.FURN[t];
      return `<button class="bitem ${UI.tool === t ? 'on' : ''}" data-tool="${t}"><img class="pxi" src="${D.furnIcon(t)}" alt=""><b>${f.name}</b><span>$${f.cost}</span><small>${f.desc}</small></button>`;
    }).join('');
    return `<section class="card"><h3>擺家具</h3><p class="muted">選一個家具，再點店裡的格子放下。不能把走道堵死、不能擋門口。</p>
      <div class="bgrid">${btns}</div>
      <div class="brow"><button class="${UI.tool === 'remove' ? 'on' : ''}" data-tool="remove">拆除（退一半錢）</button>
      <button data-tool="">取消</button></div></section>`;
  }

  function staffTab() {
    const S = G.S;
    if (!S.pets.length) return '<section class="card"><p class="muted">店裡沒有員工，去「招募」聘幾隻吧！</p></section>';
    return `<p class="muted pad">共 ${S.pets.length}/${G.MAX_STAFF} 隻，每日薪水 $${G.sim.dailyWages()}。點店裡的貓狗也能選到牠。</p>` + S.pets.map(p => `
      <section class="card pcard ${UI.sel === p.id ? 'sel' : ''}" data-pid="${p.id}">
        <div class="phead"><img class="pxi" src="${D.petIcon(p)}" alt=""><div><b>${p.name}</b> <span class="chip">${sp(p.species)}</span> ${traitHtml(p)}
          <div class="pstate" data-st="${p.id}">${stateText(p)}</div></div></div>
        ${statsHtml(p)}
        <div class="fat"><span>疲勞</span><div class="fbar"><i data-fat="${p.id}"></i></div></div>
        <div class="prow">
          <div class="seg"><button class="${p.role === 'service' ? 'on' : ''}" data-role="service" data-id="${p.id}">服務</button><button class="${p.role === 'cashier' ? 'on' : ''}" data-role="cashier" data-id="${p.id}">結帳</button></div>
          <span class="wage">$${p.wage}/天</span>
          <button class="danger sm" data-fire="${p.id}">${fireArm === p.id ? '確定解僱？' : '解僱'}</button>
        </div>
      </section>`).join('');
  }
  function updStaff() {
    G.S.pets.forEach(p => {
      const st = document.querySelector(`[data-st="${p.id}"]`); if (st) { const t = stateText(p); if (st.textContent !== t) st.textContent = t; }
      const fb = document.querySelector(`[data-fat="${p.id}"]`);
      if (fb) { const v = Math.min(1, p.fatigue / G.TIRED); fb.style.width = v * 100 + '%'; fb.style.background = v < 0.5 ? '#5ad17a' : v < 0.8 ? '#f2c94c' : '#ff6b6b'; }
    });
  }

  function hireTab() {
    const S = G.S;
    const cards = S.cand.map((p, i) => `
      <section class="card pcard">
        <div class="phead"><img class="pxi" src="${D.petIcon(Object.assign({}, p, { role: p.role }))}" alt=""><div><b>${p.name}</b> <span class="chip">${sp(p.species)}</span> ${traitHtml(p)}
          <div class="muted">建議：${p.stats.cash > p.stats.pet ? '結帳' : '服務'}</div></div></div>
        ${statsHtml(p)}
        <div class="prow"><span class="wage">薪水 $${p.wage}/天</span>
          <button class="primary" data-hire="${i}">聘用 $${G.hireCost(p)}</button></div>
      </section>`).join('') || '<section class="card"><p class="muted">今天的應徵者都被你聘走了。</p></section>';
    return `<div class="pad hirebar"><span class="muted">每天打烊會換一批新面孔。簽約金＝3 天薪水。</span>
      <button data-reroll>換一批 $${G.REROLL_COST}</button></div>${cards}`;
  }

  function renderPanel() {
    document.querySelectorAll('[data-tab]').forEach(b => b.classList.toggle('on', b.dataset.tab === UI.tab));
    $('#tabBody').innerHTML = { shop: shopTab, build: buildTab, staff: staffTab, hire: hireTab }[UI.tab]();
    dynUpdate();
  }
  function dynUpdate() {
    corners();
    if (UI.tab === 'shop') updShop();
    if (UI.tab === 'staff') updStaff();
  }
  function setTool(t) {
    UI.tool = t || null;
    D.showGrid = !!UI.tool;
    if (!UI.tool) D.hover = null;
    if (UI.tab === 'build') renderPanel();
  }

  // ---------------- 事件 ----------------
  const MSG = {
    occupied: '那格已經有東西了', door: '門口不能放', agent: '有人站在那格，等一下再放', block: '這樣會把走道堵死',
    money: '錢不夠', out: '要放在店裡', busy: '有人正在用，等一下再拆', full: `員工最多 ${G.MAX_STAFF} 隻`,
  };
  function onClick(e) {
    const b = e.target.closest('button'); if (!b) return;
    const d = b.dataset;
    if (d.faction) { UI.noSave = false; G.sim.newGame(d.faction); closeModal(); UI.speed = 1; UI.tab = 'shop'; UI.sel = null; setTool(null); renderPanel(); save(); return; }
    if ('nextday' in d) { G.S.paused = false; closeModal(); renderPanel(); save(); return; }
    if (d.tab) { UI.tab = d.tab; if (d.tab !== 'build') setTool(null); fireArm = null; resetArm = false; renderPanel(); return; }
    if (d.speed != null) { UI.speed = +d.speed; hud(); return; }
    if (d.tool != null) { setTool(UI.tool === d.tool ? null : d.tool); return; }
    if (d.role) { G.sim.setRole(+d.id, d.role); renderPanel(); save(); return; }
    if (d.fire) {
      const id = +d.fire;
      if (fireArm === id) { G.sim.fire(id); fireArm = null; if (UI.sel === id) UI.sel = null; toast('已解僱'); save(); }
      else { fireArm = id; setTimeout(() => { if (fireArm === id) { fireArm = null; if (UI.tab === 'staff') renderPanel(); } }, 3000); }
      renderPanel(); return;
    }
    if (d.hire != null) {
      const r = G.sim.hire(+d.hire);
      if (r === 'ok') { toast('歡迎新夥伴！'); save(); } else toast(MSG[r] || r);
      renderPanel(); return;
    }
    if ('reroll' in d) { const r = G.sim.reroll(); if (r !== 'ok') toast(MSG[r]); renderPanel(); return; }
    if ('reset' in d) {
      if (resetArm) { resetArm = false; UI.noSave = true; try { localStorage.removeItem(SAVE_KEY); } catch (err) { /* 略 */ } showStart(); }
      else { resetArm = true; setTimeout(() => { resetArm = false; if (UI.tab === 'shop') renderPanel(); }, 3000); }
      renderPanel(); return;
    }
  }

  function tileOf(e) { const w = D.toWorld(e.clientX, e.clientY); return { x: Math.round(w.x), y: Math.round(w.y) }; }
  function onCanvasClick(e) {
    if (!G.S || modalOpen) return;
    const t = tileOf(e);
    if (UI.tool === 'remove') {
      const r = G.sim.remove(t.x, t.y);
      if (r === 'ok') { toast('拆掉了'); save(); } else if (r !== 'none') toast(MSG[r] || r);
      return;
    }
    if (UI.tool) {
      const r = G.sim.place(UI.tool, t.x, t.y);
      if (r === 'ok') save(); else toast(MSG[r] || r);
      D.hover = { x: t.x, y: t.y, type: UI.tool, ok: G.sim.canPlace(UI.tool, t.x, t.y) === 'ok' };
      return;
    }
    const p = D.pickPetAt(e.clientX, e.clientY);
    if (p) { UI.sel = p.id; UI.tab = 'staff'; renderPanel(); const el = document.querySelector(`[data-pid="${p.id}"]`); if (el) el.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }
    else if (UI.sel) { UI.sel = null; if (UI.tab === 'staff') renderPanel(); }
  }
  function onCanvasMove(e) {
    if (!UI.tool || !G.S) return;
    const t = tileOf(e);
    const ok = UI.tool === 'remove' ? !!G.sim.furnAt(t.x, t.y) : G.sim.canPlace(UI.tool, t.x, t.y) === 'ok';
    D.hover = { x: t.x, y: t.y, type: UI.tool, ok };
  }

  function fitStage() {
    const st = $('#stage'), mobile = window.innerWidth <= 820;
    st.classList.toggle('mobile', mobile);
    // 手機：四角數據搬到畫面下方；桌機：放回畫面四角
    const home = mobile ? $('#cgrid') : $('#board');
    ['cTL', 'cTR', 'cBL', 'cBR'].forEach(id => { const el = $('#' + id); if (el.parentNode !== home) home.appendChild(el); });
    const r = D.layout(st.clientWidth - 8, st.clientHeight - 8, mobile);
    const bd = $('#board');
    bd.style.width = r.cssW + 'px'; bd.style.height = r.cssH + 'px';
    bd.style.setProperty('--u', r.unit + 'px');
    if (mobile) { const sc = $('#boardScroll'); sc.scrollLeft = (sc.scrollWidth - sc.clientWidth) / 2; }
  }

  // ---------------- 主迴圈 ----------------
  let last = performance.now(), dynT = 0, saveT = 0;
  function frame(now) {
    const dt = Math.min(0.1, (now - last) / 1000); last = now;
    if (G.S && !modalOpen) {
      let rem = dt * UI.speed;
      while (rem > 1e-6) { const h = Math.min(0.05, rem); G.sim.step(h); rem -= h; }
    }
    D.render(now);
    hud();
    dynT += dt; saveT += dt;
    if (dynT > 0.3 && G.S) { dynT = 0; dynUpdate(); }
    if (saveT > 5) { saveT = 0; save(); }
    requestAnimationFrame(frame);
  }

  function init() {
    document.addEventListener('click', onClick);
    const cv = $('#cv');
    D.init(cv);
    cv.addEventListener('click', onCanvasClick); // 用 click：手機滑動畫面時不會誤觸
    cv.addEventListener('pointermove', onCanvasMove);
    cv.addEventListener('pointerleave', () => { if (UI.tool) D.hover = null; });
    window.addEventListener('resize', fitStage);
    document.addEventListener('keydown', e => { if (e.key === 'Escape') setTool(null); if (e.key === ' ' && !modalOpen) { UI.speed = UI.speed ? 0 : 1; e.preventDefault(); } });
    window.addEventListener('beforeunload', save);
    document.addEventListener('visibilitychange', () => { if (document.hidden) save(); });
    G.on('dayEnd', s => { save(); showDayEnd(s); });
    $('#hCoin').src = D.iconURL('coin', 2); $('#hStar').src = D.iconURL('star', 2);
    fitStage();
    if (loadSave()) renderPanel();
    else showStart();
    requestAnimationFrame(frame);
  }
  init();
})();
