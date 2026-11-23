// 介面：HUD、四角數據、側欄（店面分頁／地圖／戰備／戰鬥）、存檔、主迴圈
(function () {
  const G = window.G, D = G.DRAW, B = G.battle;
  const $ = s => document.querySelector(s);
  const UI = G.UI = { view: 'shop', tab: 'shop', tool: null, speed: 1, sel: null, rival: null, modPet: null, look: null, troll: null, adDays: {} };
  const SAVE_KEY = 'meowoof-save-v1', SET_KEY = 'meowoof-settings';
  // 設定（音樂開關、音量）存在另一個 key，重新開店也不會清掉
  G.settings = { bgmOn: true, bgmVol: 50 };
  try { Object.assign(G.settings, JSON.parse(localStorage.getItem(SET_KEY) || '{}')); } catch (e) { /* 略 */ }
  const saveSettings = () => { try { localStorage.setItem(SET_KEY, JSON.stringify(G.settings)); } catch (e) { /* 略 */ } if (G.BGM) G.BGM.update(); };
  let layoutMap = false;
  let modalOpen = false, fireArm = null, resetArm = false, hardArm = false, toastT = null, BP = null;
  const ic = (name, s) => `<img class="pxi" src="${D.iconURL(name, s || 2)}" alt="">`;
  const money = v => (v < 0 ? '-$' : '$') + Math.abs(v);
  const sgn = v => (v > 0 ? '+$' + v : v < 0 ? '-$' + -v : '$0');

  // ---------------- 存檔 ----------------
  function save() { try { if (G.S && !UI.noSave) localStorage.setItem(SAVE_KEY, G.sim.serialize()); } catch (e) { /* 無痕模式等 */ } }
  function loadSave() {
    try { const s = localStorage.getItem(SAVE_KEY); if (s) { G.sim.load(JSON.parse(s)); return true; } } catch (e) { /* 壞檔就重開 */ }
    return false;
  }
  // ---- 第 8 輪：存檔匯出／匯入（換裝置用）----
  // 代碼：MEOWOOF-SAVE1Z:＋base64(gzip(JSON))；瀏覽器不支援壓縮時用 MEOWOOF-SAVE1:＋base64(JSON)
  const b64 = bytes => { let s = ''; for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000)); return btoa(s); };
  const unb64 = str => Uint8Array.from(atob(str), c => c.charCodeAt(0));
  async function exportCode() {
    save();
    const json = G.sim.serialize(), raw = new TextEncoder().encode(json);
    if (window.CompressionStream) {
      const buf = await new Response(new Blob([raw]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer();
      return 'MEOWOOF-SAVE1Z:' + b64(new Uint8Array(buf));
    }
    return 'MEOWOOF-SAVE1:' + b64(raw);
  }
  async function parseCode(code) {
    try {
      code = (code || '').trim().replace(/\s+/g, '');
      let json;
      if (code.startsWith('MEOWOOF-SAVE1Z:')) {
        const bytes = unb64(code.slice(15));
        json = await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).text();
      } else if (code.startsWith('MEOWOOF-SAVE1:')) json = new TextDecoder().decode(unb64(code.slice(14)));
      else if (code.startsWith('{')) json = code;
      else return null;
      const s = JSON.parse(json);
      return s && s.faction && Array.isArray(s.pets) && s.world ? { s, json } : null;
    } catch (e) { return null; }
  }
  function stamp() { const d = new Date(), p = n => String(n).padStart(2, '0'); return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}_${p(d.getHours())}${p(d.getMinutes())}`; }
  async function saveDownload() {
    const code = await exportCode(), a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([code], { type: 'text/plain' })); a.download = `meowoof_save_${stamp()}.txt`;
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    toast('存檔已下載');
  }
  async function saveCopy() {
    const code = await exportCode();
    try { await navigator.clipboard.writeText(code); toast('存檔代碼已複製，貼到另一台裝置的「匯入」'); }
    catch (e) { const el = $('#saveCode'); if (el) { el.value = code; el.hidden = false; el.select(); } toast('無法自動複製，請手動複製下方代碼'); }
  }
  let pendingImport = null;
  async function importCheck(code) {
    const r = await parseCode(code);
    if (!r) { toast('看不懂這份存檔，請確認是完整的代碼或檔案'); return; }
    pendingImport = r;
    const s = r.s, owned = G.RIVALS.filter(v => s.world.shops[v.id] && s.world.shops[v.id].owned).length;
    const box = $('#impCheck');
    box.innerHTML = `<div class="kv"><span>陣營</span><b>${(G.FACTIONS[s.faction] || {}).name || s.faction}</b><span>天數</span><b>第 ${s.day} 天</b>
      <span>現金</span><b>${money(Math.round(s.money))}</b><span>員工</span><b>${s.pets.length} 隻</b><span>收購</span><b>${owned} / ${G.RIVALS.length} 家</b></div>
      <p class="bad">匯入後會覆蓋這台裝置目前的存檔。</p><button class="primary" data-impok>確定匯入</button>`;
    box.hidden = false;
  }
  function importApply() {
    if (!pendingImport) return;
    UI.noSave = true;
    try { localStorage.setItem(SAVE_KEY, pendingImport.json); } catch (e) { toast('寫入失敗（可能是無痕模式）'); return; }
    location.reload();
  }
  const saveBox = (exp = true) => `${exp ? `<div class="brow"><button data-savedl>下載存檔檔案</button><button data-savecopy>複製存檔代碼</button></div>
      <textarea id="saveCode" readonly hidden></textarea>` : ''}
      <h4 class="sub">匯入（換裝置）</h4>
      <div class="brow"><label class="filebtn">選擇存檔檔案<input type="file" id="saveFile" accept=".txt,text/plain"></label></div>
      <textarea id="saveImp" placeholder="或把存檔代碼貼在這裡（MEOWOOF-SAVE1… 開頭）"></textarea>
      <div class="brow"><button data-saveread>讀取代碼</button></div>
      <div id="impCheck" hidden></div>`;
  const languagePicker = () => `<h3>語言 / Language</h3>
      <label class="langpick settingslang"><span>🌐</span><select id="langSelect" aria-label="語言">
        <option value="zh-Hant">繁體中文</option>
        <option value="zh-Hans">简体中文</option>
        <option value="ja">日本語</option>
        <option value="en">English</option>
        <option value="ko">한국어</option>
      </select></label>`;
  function showSettings() {
    const st = G.settings;
    modal(`<div class="mhead"><h2>設定</h2><button class="sm" data-closemodal>關閉</button></div>
      ${languagePicker()}
      <h3>音樂</h3>
      <label class="tog"><input type="checkbox" id="bgmOn" ${st.bgmOn !== false ? 'checked' : ''}> 背景音樂</label>
      <div class="vol"><span>音量</span><input type="range" id="bgmVol" min="0" max="100" value="${st.bgmVol}"><b id="bgmVolN">${st.bgmVol}</b></div>
      <p class="muted">原創 8-bit 配樂，店面、世界地圖、戰鬥各一首。手機要先點一下畫面才會出聲。</p>
      ${G.DONATE_URL ? `<h3>支持作者</h3><p class="muted">喜歡這款遊戲的話，請作者喝一杯養樂多，繼續開發新內容！</p>
        <a class="donate" href="${G.DONATE_URL}" target="_blank" rel="noopener noreferrer">PayPal 斗內作者</a>${G.OTHER_GAMES}` : ''}
      <h3>存檔</h3><p class="muted">存檔放在這台裝置的瀏覽器裡。要換手機或電腦玩，先在這裡匯出，再到另一台匯入。</p>
      ${saveBox()}
      <h3>神秘模式</h3><p class="muted">知道密碼的人才進得去。</p>
      <div class="brow secretrow"><input id="secretCode" type="password" inputmode="numeric" autocomplete="off" placeholder="輸入密碼"><button class="primary" data-secret>啟動</button></div>
      <h3>重置遊戲</h3><p class="muted">清掉這台裝置的遊戲紀錄，從選陣營重新開始（無法復原，要留的話先匯出存檔）。</p>
      <div class="brow"><button class="danger" data-hardreset>重置遊戲紀錄</button></div>`);
  }

  function toast(msg) {
    const el = $('#toast'); el.textContent = msg; el.hidden = false;
    clearTimeout(toastT); toastT = setTimeout(() => { el.hidden = true; }, 2200);
  }

  // ---------------- 第 23 輪：試營運（功能逐步開放＋鏡頭跟拍客人） ----------------
  const TUT_LOCK = { 1: ['staff', 'hire', 'fin', 'map', 'mkt', 'mod'], 2: ['staff', 'hire', 'fin', 'map', 'mkt', 'mod'], 3: ['fin', 'map', 'mkt', 'mod'] };
  const tutLocked = k => !!(G.S && G.S.tut && TUT_LOCK[G.S.tut].includes(k));
  function abyssSeen() {
    const S = G.S; if (!S) return true;
    if (!S.abyssSeen && (UI.rival === 'abyss' || (S.abyss && (S.abyss.runs || S.abyss.best)))) { S.abyssSeen = true; save(); }
    return !!S.abyssSeen;
  }
  function tutHud() {
    const S = G.S, tut = S && S.tut;
    document.querySelectorAll('.tabs [data-tab], .views [data-view]').forEach(b => {
      const k = b.dataset.tab || b.dataset.view, lk = tutLocked(k);
      if (b.disabled !== lk) { b.disabled = lk; b.classList.toggle('locked', lk); b.title = lk ? '試營運中，之後開放' : ''; }
      const dot = (tut === 2 && k === 'build') || (tut === 3 && k === 'hire');
      if (b.classList.contains('dot') !== dot) b.classList.toggle('dot', dot);
      // 第 35 輪：還沒點過南極深淵 → 「收購戰鬥」閃爍
      const bl = k === 'map' && !lk && !abyssSeen();
      if (b.classList.contains('blink') !== bl) b.classList.toggle('blink', bl);
    });
  }
  const CAM = { z: 1, x: 0.5, y: 0.5, id: null };
  const CAM_TXT = {
    enter: '剛進門，在找有貓狗的吸貓擼狗台', wait: '在看哪裡有空位', toChair: '台子都有人，先去等待椅坐', chair: '坐在等待椅上等空台子（耐心會慢慢掉）',
    toStation: '走去吸貓擼狗台', atStation: '在台子前等貓狗就位', petting: '摸摸中！粉紅條滿了就滿意', seekCounter: '摸夠了，找櫃檯結帳',
    queue: '在櫃檯排隊結帳', paying: '結帳中', leave: '付完錢，開心回家',
  };
  function cam(dt) {
    const S = G.S, cv = $('#cv'), tip = $('#camTip');
    const on = !!(S && S.tut === 1 && UI.view === 'shop' && !S.build);
    let tz = 1, tx = 0.5, ty = 0.5, txt = '';
    if (on) {
      const act = c => c.state !== 'leave';
      let c = S.custs.find(q => q.id === CAM.id && act(q)) || S.custs.find(act) || S.custs.find(q => q.id === CAM.id);
      if (c) {
        CAM.id = c.id; const p = D.artPos(c); tz = $('#stage').classList.contains('mobile') ? G.TUT.zoomM : G.TUT.zoom; tx = p[0]; ty = p[1];
        txt = `👀 跟著客人：${c.state === 'leave' && c.angry ? '等太久，生氣走了（評價下降）' : CAM_TXT[c.state] || ''}`;
      } else txt = '⏳ 下一批客人快到了…';
    }
    const k = 1 - Math.exp(-dt * 3);
    CAM.z += (tz - CAM.z) * k; CAM.x += (tx - CAM.x) * k; CAM.y += (ty - CAM.y) * k;
    if (!on && Math.abs(CAM.z - 1) < 0.003) { CAM.z = 1; CAM.x = CAM.y = 0.5; if (cv.style.transform) { cv.style.transform = ''; $('#board').classList.remove('cam'); } }
    else {
      const W = cv.offsetWidth, H = cv.offsetHeight, z = CAM.z;
      const ox = Math.min(0, Math.max(W - W * z, W / 2 - CAM.x * W * z)), oy = Math.min(0, Math.max(H - H * z, H / 2 - CAM.y * H * z));
      cv.style.transform = `translate(${ox.toFixed(1)}px,${oy.toFixed(1)}px) scale(${z.toFixed(3)})`;
      $('#board').classList.add('cam');
    }
    if (tip.hidden !== !txt) tip.hidden = !txt;
    if (txt && rendered.get(tip) !== txt) { rendered.set(tip, txt); tip.textContent = txt; }
  }

  // ---------------- 開店畫面 ----------------
  const rendered = new WeakMap();
  function setHTML(el, html) {
    if (el && rendered.get(el) !== html) {
      rendered.set(el, html);
      el.innerHTML = html;
    }
  }
  function modal(html) { $('#modalBody').innerHTML = html; $('#modal').hidden = false; modalOpen = true; }
  function closeModal() { $('#modal').hidden = true; modalOpen = false; }
  const FICON = { meow: 'cat', woof: 'dog', mix: 'paw' };
  function showStart() {
    const cards = Object.keys(G.FACTIONS).map(k => {
      const f = G.FACTIONS[k];
      return `<button class="fcard" data-faction="${k}">${ic(FICON[k], 5)}<b>${f.name}</b><small>${f.desc}</small></button>`;
    }).join('');
    modal(`<h2>喵汪星人吸貓擼狗店</h2>
      ${languagePicker()}
      <p class="lead">貓星人和狗星人降落地球，發現地球人超愛摸毛……<br>先在台北開一間「吸貓擼狗店」，再一路收購全世界的貓狗店！</p>
      <div class="story"><b>故事大綱</b><p>你立志開一家吸貓擼狗店，解決現代社畜的貓狗成癮問題，並且要併購全世界的貓狗店，成為最大財團、逆襲人生！</p></div>
      <h3>店主名字</h3><input id="ownerName" maxlength="${G.OWNER_MAX}" placeholder="輸入你的名字（最多 ${G.OWNER_MAX} 字）">
      <p class="muted">招牌會掛上「<b id="ownerPrev" data-i18n-ignore>店長</b> 的吸貓擼狗店」</p>
      <h3>選擇你的陣營</h3><div class="fgrid">${cards}</div>
      <details class="impbox"><summary>已經有存檔？從別的裝置匯入</summary>${saveBox(false)}</details>`);
  }

  // ---------------- HUD 與四角數據 ----------------
  // 舊存檔補取店主名字（第 9 輪之前開的店）
  function askOwner() {
    modal(`<h2>幫你的店取個名字</h2>
      ${languagePicker()}
      <div class="story"><b>故事大綱</b><p>你立志開一家吸貓擼狗店，解決現代社畜的貓狗成癮問題，並且要併購全世界的貓狗店，成為最大財團、逆襲人生！</p></div>
      <h3>店主名字</h3><input id="ownerName" maxlength="${G.OWNER_MAX}" placeholder="輸入你的名字（最多 ${G.OWNER_MAX} 字）">
      <p class="muted">招牌會掛上「<b id="ownerPrev" data-i18n-ignore>店長</b> 的吸貓擼狗店」</p>
      <div class="brow"><button class="primary" data-ownerok>開張！</button></div>`);
  }
  // 手機：四格經營數據可收合（預設收起，讓店面大一點）
  function applyCg() {
    const open = !!G.settings.cgOpen;
    $('#stage').classList.toggle('cgopen', open);
    // 手機：主畫面整個折疊（同天空裂洞的戰鬥畫面折疊），狀態記在設定
    const fold = false;   // 第 28 輪：手機主畫面常駐（面板改成可拉動高度），不再折疊
    $('#stage').classList.toggle('folded', fold);
    $('[data-fold]').textContent = fold ? '▼ 展開畫面' : '▲';
    $('[data-fold]').title = fold ? '展開主畫面' : '折疊主畫面';
    $('[data-cgtog]').textContent = open ? '收起經營數據 ▲' : '展開經營數據（金流／成本／營運／店況）▼';
    $('#panel').classList.toggle('cgopen', open);
    fitStage();
  }
  function setBrand() { const t = MeowI18n.shopTitle(G.S?.owner); $('.brand').textContent = t; document.title = t; }
  function hud() {
    const S = G.S; if (!S) return;
    $('#hMoney').textContent = S.money;
    $('#hMoney').classList.toggle('bad', S.money < 0);
    $('#hDay').textContent = S.day;
    $('#hDayBar').style.width = Math.min(100, S.t / G.DAY_LEN * 100) + '%';
    $('#hRep').textContent = S.rep.toFixed(1);
    document.querySelectorAll('[data-speed]').forEach(b => b.classList.toggle('on', +b.dataset.speed === UI.speed));
    const v = ['shop', 'mkt', 'mod'].includes(UI.view) ? UI.view : 'map';
    document.querySelectorAll('[data-view]').forEach(b => b.classList.toggle('on', b.dataset.view === v));
    tutHud();
  }
  function corners() {
    if (!G.S) return;
    const m = G.sim.metrics(), na = v => (v == null ? '—' : money(v));
    const row = (k, v, cls) => `<div><span>${k}</span><b class="${cls || ''}">${v}</b></div>`;
    const set = (id, html) => setHTML($('#' + id), html);
    set('cTL', `<h4>${ic('coin')}金流</h4>${row('現金', money(m.money), m.money < 0 ? 'bad' : '')}${row('今日營收', '+$' + m.income, 'good')}${row('今日戰鬥', sgn(m.battle), m.battle < 0 ? 'bad' : m.battle > 0 ? 'good' : '')}${row('今日支出', money(-m.spent), m.spent > 0 ? 'bad' : '')}${row('預估淨利', money(m.estNet), m.estNet < 0 ? 'bad' : 'good')}`);
    set('cTR', `<h4>${ic('box')}成本</h4>${row('每日薪水', '$' + m.wages)}${row('員工', m.staff + ' / ' + G.MAX_STAFF + ' 隻')}${row('家具資產', '$' + m.furnValue)}${row('累計支出', '$' + m.totalCost)}`);
    set('cBL', `<h4>${ic('chart')}營運</h4>${row('日均賺', na(m.avgOp), m.avgOp < 0 ? 'bad' : 'good')}${row('昨日淨利', na(m.lastNet), m.lastNet < 0 ? 'bad' : '')}${row('平均客單', na(m.avgTicket))}${row('分店日收', '+$' + m.branch, m.branch ? 'good' : '')}`);
    set('cBR', `<h4>${ic('shop')}店況</h4>${row('評價', ic('star', 1) + ' ' + m.rep.toFixed(1))}${row('店內客人', m.custs + ' 人')}${row('等待／排隊', m.waiting + '／' + m.queued)}${row('今日服務', m.served + ' 組' + (m.angry ? `（氣走 ${m.angry}）` : ''), m.angry ? 'warn' : '')}${row('收購', m.owned + ' / ' + G.RIVALS.length + ' 家', m.owned ? 'good' : '')}${m.ads ? row('廣告', m.ads + ' 檔投放中', 'good') : ''}`);
  }

  // ---------------- 共用：貓狗卡片 ----------------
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
  function battleHtml(p, withExp) {
    const b = p.bt, s = B.stats(b), E = G.ELEMENTS[b.el], k = G.SKILLS[b.skill], T = G.TALENTS[b.talent];
    const exp = withExp ? `<div class="xpbar" title="經驗 ${b.exp}/${G.expNeed(b.lvl)}"><i style="width:${Math.min(100, b.exp / G.expNeed(b.lvl) * 100)}%"></i></div>` : '';
    return `<div class="btl"><div class="btop">${ic('el_' + b.el)}<b style="color:${E.color === '#f4efe0' ? '#9a8a6a' : E.color}">${E.name}</b><span class="lv">Lv${b.lvl}</span>
      <span>HP <b>${s.maxHp}</b></span><span>攻 <b>${s.atk}</b></span><span>防 <b>${s.def}</b></span></div>${exp}
      <div class="skill">技能「${k.name}」<small>${G.AREA_NAME[k.area]}・${k.desc}</small></div>
      ${T ? `<div class="skill tal">天賦「${T.name}」<small>${T.desc}</small></div>` : ''}</div>`;
  }

  // ---------------- 店面分頁 ----------------
  function shopTab() {
    const f = G.FACTIONS[G.S.faction];
    const tut = G.S.tut, tutCard = !tut ? '' : `<section class="card tutcard"><h3>🔰 新店試營運</h3><p id="tutMsg">${tutMsg()}</p></section>`;
    return `${tutCard}<section class="card"><h3>店長提醒</h3><ul class="warns" id="warns"></ul></section>
      <section class="card"><h3>怎麼玩</h3><ul class="how">
        <li>客人進門 → 找有貓狗的<b>吸貓擼狗台</b>摸摸 → 滿意度滿了去<b>櫃檯</b>結帳。</li>
        <li>沒台子時客人會坐<b>等待椅</b>，耐心沒了就生氣離開、扣評價。</li>
        <li>貓狗摸久了會累，會自己去<b>飼料碗</b>吃飯，再去<b>貓跳台／狗狗睡墊</b>休息。</li>
        <li>客人頭上 ${ic('cat', 1)}／${ic('dog', 1)} 是偏好，被喜歡的種族摸收入 +25%，不合 -20%。</li>
        <li>項圈<b style="color:#ff4f9a">粉色</b>＝服務、<b style="color:#1fae5b">綠色</b>＝結帳，在「員工」切換。</li>
        <li>上方「收購戰鬥」可以在世界地圖上挑戰別家店；「行銷投放」買廣告；「貓狗改造」改名、換裝、換技能、訓練，打到對方存款歸零就收購，每天多一筆分店收入。</li>
        <li>每天打烊自動結算，到「財報」看每天的營收與結餘。</li></ul></section>
      <section class="card"><h3>${ic(FICON[G.S.faction])} ${f.name}</h3><p class="muted">${f.desc}</p>
        <button class="danger" data-reset>${resetArm ? '確定要重新開店？（存檔會清掉）' : '重新開店'}</button></section>`;
  }
  function tutMsg() {
    const t = G.S.tut;
    if (t === 1) return `客人一次只來兩組，鏡頭會跟著客人，看看他們怎麼摸貓狗、怎麼結帳。<br>賺到 <b>$${G.TUT.earn}</b> 就開放更多功能（已賺 <b>$${Math.min(G.TUT.earn, G.S.total.income)}</b>）。`;
    if (t === 2) return '試營運成功！客人會正常上門了。點一下閃爍的「<b>建造</b>」看看能擺什麼。';
    if (t === 3) return '「員工」「招募」開放了！到「<b>招募</b>」請一位新夥伴，就會開放全部功能。';
    return '';
  }
  function updShop() {
    setHTML($('#tutMsg'), tutMsg());
    const w = G.sim.warnings(), el = $('#warns');
    if (el) {
      const html = w.length ? w.map(x => `<li>${x}</li>`).join('') : '<li class="ok">一切順利！</li>';
      setHTML(el, html);
    }
  }
  function buildTab() {
    const fst = UI.fstyle || '';
    const styleTabs = [''].concat(G.FURN_STYLE_ORDER).map(k => `<button class="${fst === k ? 'on' : ''}" data-fstyle="${k}">${k ? G.FURN_STYLES[k].short : '基本'}</button>`).join('');
    const btns = G.BUILD_ORDER.map(t => {
      const f = G.FURN[t], tool = fst ? t + '@' + fst : t;
      return `<button class="bitem ${UI.tool === tool ? 'on' : ''}" data-tool="${tool}"><img class="pxi" src="${D.furnIcon(t, fst)}" alt=""><b>${f.name}</b><span>$${G.furnCost(t, fst)}</span><small>${f.desc}</small></button>`;
    }).join('');
    const bm = !!G.S.build;
    const S = G.S, deco = G.DECO_ORDER.map(([title, keys]) => `<div class="dgroup"><h4>${title}</h4>${keys.map(k => {
      const D2 = G.DECO[k], cur = G.deco(S, k).id;
      return `<div class="drow"><span>${D2.name.replace(title, '') || D2.name}<small>$${D2.cost}</small></span><div>${D2.list.map(o => `<button class="ch ${o.id === cur ? 'on' : ''}" data-deco="${k}:${o.id}">${o.c ? `<i style="background:${o.c}"></i>` : ''}${o.name}</button>`).join('')}</div></div>`;
    }).join('')}</div>`).join('');
    return `<section class="card buildmode ${bm ? 'on' : ''}"><h3>建構模式</h3>
      <p class="muted">${bm ? '目前暫停營業：貓狗在後台休息、沒有客人，也沒有收入（時間照走，打烊照付薪水）。擺好了記得關掉！' : '按下去貓狗和客人會清場，方便擺家具、改裝潢。建構模式中不會有收入。'}</p>
      <button class="${bm ? 'primary' : ''} wide" data-buildmode>${bm ? '結束建構，開門營業' : '進入建構模式'}</button></section>
      <section class="card"><h3>擺家具</h3><p class="muted">選一個家具，再點店裡的格子放下。不能把走道堵死、不能擋門口。</p>
      <div class="seg fstyles">${styleTabs}</div>
      <p class="muted fsdesc">${fst ? `${G.FURN_STYLES[fst].name}：${G.FURN_STYLES[fst].desc}。功能跟基本款一樣，價格 ×${G.FURN_STYLES[fst].mult}。` : '基本款：最便宜。上面可以切換其他風格（功能一樣、比較貴）。'}</p>
      <div class="bgrid">${btns}</div>
      <div class="brow"><button class="${UI.tool === 'remove' ? 'on' : ''}" data-tool="remove">拆除（退一半錢）</button>
      <button data-tool="">取消</button></div></section>
      <section class="card decocard"><h3>店面裝潢 <span class="cost">$1～5</span></h3>
      ${bm ? `<p class="muted">點一下就換（扣錢），${touchUI() ? '上面懸浮的店面' : '店面'}直接看效果。點目前已選的不會扣錢。</p>${deco}<div class="brow"><button data-deco="reset:">恢復預設 $${G.DECO_RESET}</button></div>` : '<p class="muted">進入「建構模式」才能改地板、牆壁、窗框、走廊和玻璃柵欄。</p>'}</section>`;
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
        ${battleHtml(p, true)}
        <div class="prow">
          <div class="seg"><button class="${p.role === 'service' ? 'on' : ''}" data-role="service" data-id="${p.id}">服務</button><button class="${p.role === 'cashier' ? 'on' : ''}" data-role="cashier" data-id="${p.id}">結帳</button></div>
          <span class="wage">$${p.wage}/天</span>
          <button class="sm" data-modpet="${p.id}">改造</button>
          <button class="danger sm" data-fire="${p.id}">${fireArm === p.id ? '確定解僱？' : '解僱'}</button>
        </div>
      </section>`).join('');
  }
  function updStaff() {
    G.S.pets.forEach(p => {
      const st = document.querySelector(`[data-st="${p.id}"]`); if (st) { const t = stateText(p); if (rendered.get(st) !== t) { rendered.set(st, t); st.textContent = t; } }
      const fb = document.querySelector(`[data-fat="${p.id}"]`);
      if (fb) { const v = Math.min(1, p.fatigue / G.TIRED); fb.style.width = v * 100 + '%'; fb.style.background = v < 0.5 ? '#5ad17a' : v < 0.8 ? '#f2c94c' : '#ff6b6b'; }
    });
  }
  function hireTab() {
    const S = G.S;
    const cards = S.cand.map((p, i) => `
      <section class="card pcard">
        <div class="phead"><img class="pxi" src="${D.petIcon(p)}" alt=""><div><b>${p.name}</b> <span class="chip">${sp(p.species)}</span> ${traitHtml(p)}
          <div class="muted">店裡建議：${p.stats.cash > p.stats.pet ? '結帳' : '服務'}</div></div></div>
        ${statsHtml(p)}
        ${battleHtml(p, false)}
        <div class="prow"><span class="wage">薪水 $${p.wage}/天</span>
          <button class="primary" data-hire="${i}">聘用 $${G.hireCost(p)}</button></div>
      </section>`).join('') || '<section class="card"><p class="muted">今天的應徵者都被你聘走了。</p></section>';
    const fr = S.freeRolls || 0;
    return `<div class="pad hirebar"><span class="muted">應徵者不會自動換。每天打烊送 1 次免費「換一批」（最多存 ${G.FREE_ROLL_MAX} 次，目前 ${fr} 次）；收購越多店，應徵者等級越高。簽約金＝3 天薪水。</span>
      <button data-reroll ${fr ? 'class="primary"' : ''}>${fr ? `免費換一批（剩 ${fr}）` : `換一批 $${G.REROLL_COST}`}</button></div>${cards}`;
  }
  // 財報：每天營收與結餘
  function finTab() {
    const S = G.S, m = G.sim.metrics(), st = S.stats;
    const today = { day: S.day, income: st.income, battle: st.battle, branch: m.branch, wages: m.wages, spent: st.spent, net: m.estNet, cash: null, live: true };
    const rows = [today].concat(S.hist.slice().reverse());
    const h7 = S.hist.slice(-7), avg = h7.length ? Math.round(h7.reduce((a, r) => a + r.net, 0) / h7.length) : null;
    const tot = k => S.hist.reduce((a, r) => a + (r[k] || 0), 0);
    const cell = (v, neg) => `<td class="${v < 0 ? 'bad' : neg && v > 0 ? 'bad' : ''}">${v == null ? '—' : (neg && v > 0 ? '-' : '') + (neg ? '$' + Math.abs(v) : money(v))}</td>`;
    return `<section class="card"><h3>${ic('chart')}財務總覽</h3>
        <div class="kv"><span>近 7 天日均淨利</span><b class="${avg < 0 ? 'bad' : 'good'}">${avg == null ? '—' : money(avg)}</b>
        <span>累計營收</span><b>$${tot('income')}</b><span>累計戰鬥</span><b class="${tot('battle') < 0 ? 'bad' : ''}">${sgn(tot('battle'))}</b>
        <span>累計分店收入</span><b>$${tot('branch')}</b><span>累計薪水</span><b>$${tot('wages')}</b>
        <span>累計行銷</span><b>$${S.total.mkt || 0}</b><span>累計改造</span><b>$${S.total.mod || 0}</b></div></section>
      <section class="card"><h3>每日報表</h3><p class="muted">每天打烊自動結算。第一列是今天（還在營業，薪水和分店收入是預估）。「支出」含家具、招募、廣告、改造。</p>
        <div class="tscroll"><table class="fin"><thead><tr><th>天</th><th>營收</th><th>戰鬥</th><th>分店</th><th>薪水</th><th>支出</th><th>淨利</th><th>結餘</th></tr></thead><tbody>
        ${rows.map(r => `<tr class="${r.live ? 'live' : ''}"><td>${r.day}${r.live ? '<small>今</small>' : ''}</td>${cell(r.income)}<td class="${r.battle < 0 ? 'bad' : r.battle > 0 ? 'good' : ''}">${sgn(r.battle || 0)}</td>${cell(r.branch || 0)}${cell(r.wages, true)}${cell(r.spent, true)}<td class="${r.net < 0 ? 'bad' : 'good'}"><b>${money(r.net)}</b></td><td>${r.cash == null ? '<small>營業中</small>' : money(r.cash)}</td></tr>`).join('')}
        </tbody></table></div></section>`;
  }

  // ---------------- 世界地圖 ----------------
  function mapPanel() {
    const S = G.S, m = G.sim.metrics();
    const r = UI.rival && B.rival(UI.rival);
    let sel = `<section class="card"><p class="muted">點地圖上的紅色小店，查看對手資料。</p></section>`;
    if (UI.rival === 'abyss') sel = abyssCard();
    if (r) {
      const w = S.world.shops[r.id], t = B.rivalTeam(r), rvl = G.sim.rivalFxList();
      const els = t.slots.filter(Boolean).map(u => ic('el_' + u.bt.el)).join(' ');
      sel = `<section class="card rival"><h3>${ic(w.owned ? 'houseG' : 'houseR')} ${r.name}</h3>
        <div class="kv"><span>地點</span><b>${r.city}</b><span>陣營</span><b>${G.FACTIONS[r.fac].name}</b>
          <span>戰鬥員</span><b>Lv${r.lvl}</b><span>戰績</span><b>${w.wins} 勝 ${w.losses} 敗</b>
          <span>收購條件</span><b>打贏 1 場</b>${G.rivalBoost(r) > 1 ? `<span>敵方能力</span><b class="bad">HP／攻／防 +${Math.round((G.rivalBoost(r) - 1) * 100)}%</b>` : ''}<span>收購後日收</span><b class="good">+$${G.branchIncome(r)}</b></div>
        ${w.owned ? `<p class="good"><b>已收購！</b>每天都有分店收入。</p>${rewardCard(r, true)}
        <p class="muted">重複切磋：不用賭注，打贏拿該店日收 10%（$${G.sparReward(r)}），輸了不扣錢；貓狗照樣拿經驗。</p>
        <button class="primary big" data-prep>重複切磋（贏 +$${G.sparReward(r)}）</button>` : `
        <p class="muted">敵方 ${t.slots.filter(Boolean).length} 隻　屬性：${els}</p>
        ${rvl.length ? `<p class="warn">行銷打擊中（收購戰鬥時對方全體）：${rvl.join('、')}</p>` : ''}
        <p class="muted">不用賭注，打贏一場就收購；輸了不扣錢，可以再挑戰。</p>
        ${rewardCard(r, false)}
        <button class="primary big" data-prep>出戰準備</button>`}</section>`;
    }
    const list = G.RIVALS.map(rv => {
      const w = S.world.shops[rv.id];
      return `<button class="rrow ${w.owned ? 'owned' : ''} ${rv.id === UI.rival ? 'on' : ''}" data-rival="${rv.id}">${ic(w.owned ? 'houseG' : 'houseR', 1)}<b>${rv.city}</b><span>Lv${rv.lvl}</span><span>${w.owned ? '已收購' : '未收購'}</span></button>`;
    }).join('') + `<button class="rrow abyss ${UI.rival === 'abyss' ? 'on' : ''} ${G.S.abyssSeen || UI.rival === 'abyss' ? '' : 'blink'}" data-rival="abyss"><img class="pxi" src="${D.monIcon('kingslime', true)}" alt=""><b>${G.ABYSS.name}</b><span>???</span><span>最深 B${G.abyss.best()}</span></button>`;
    return `<section class="card"><h3>${ic('flag')}收購進度 ${m.owned} / ${G.RIVALS.length}</h3>
        <div class="kv"><span>現金</span><b>${money(S.money)}</b><span>分店日收</span><b class="good">+$${m.branch}</b></div></section>
      ${sel}<section class="card"><h3>全世界店家</h3><p class="muted">綠色＝已收購的分店，點進去可以「重複切磋」賺日收 10%。</p><div class="rlist">${list}</div></section>`;
  }

  // ---------------- 行銷投放／貓狗改造 ----------------
  const pct = v => Math.round(v * 100) + '%';
  function mktPanel() {
    return adsPanel();
  }
  const AD_ICON = { seo: 'search', geo: 'bot', net: 'flag', ott: 'tv', jensen: 'jacket', troll: 'troll' };
  function adEffects(a) {
    const out = [];
    if (a.traffic) out.push(`來客 +${pct(a.traffic)}`);
    if (a.spend) out.push(`客單 +${pct(a.spend)}`);
    if (a.patience) out.push(`耐心 +${pct(a.patience)}`);
    if (a.rep) out.push(`評價 +${a.rep}`);
    if (a.rv) G.sim.rivalFxList(a.rv).forEach(x => out.push(`未收購對手${x}`));
    return out.map(x => `<span class="eff">${x}</span>`).join('');
  }
  function adsPanel() {
    const S = G.S, fx = G.sim.adFx();
    const open = G.RIVALS.filter(r => !S.world.shops[r.id].owned);
    if (!UI.troll || S.world.shops[UI.troll].owned) UI.troll = (S.ads.troll && S.ads.troll.target) || (open[0] && open[0].id) || null;
    const cards = G.AD_ORDER.map(id => {
      const a = G.ADS[id], cur = S.ads[id], dd = UI.adDays[id] || G.AD_DAYS[0], price = G.adPrice(id, dd);
      const daySel = `<div class="seg days">${G.AD_DAYS.map(n => `<button class="${n === dd ? 'on' : ''}" data-addays="${id}:${n}">${n} 天<small>$${G.adPrice(id, n)}</small></button>`).join('')}</div>`;
      const tgt = a.rival === 'one' ? `<label class="tgt">目標 <select data-troll>${open.map(r => `<option value="${r.id}" ${r.id === UI.troll ? 'selected' : ''}>${r.city} ${r.name}（Lv${r.lvl}）</option>`).join('')}</select></label>` : '';
      return `<section class="card mktcard ${cur ? 'live' : ''}"><h3>${ic(AD_ICON[id])} ${a.name}${cur ? `<span class="chip on">投放中・剩 ${cur.left} 天</span>` : ''}</h3>
        <p class="muted">${a.desc}</p><div class="effs">${adEffects(a)}</div>
        ${cur && a.rival === 'one' && cur.target ? `<p class="warn">正在攻擊：${B.rival(cur.target).name}</p>` : ''}${tgt}
        <div class="prow">${daySel}<button class="primary" data-ad="${id}" ${a.rival === 'one' && !open.length ? 'disabled' : ''}>${cur ? `加碼 +${dd} 天` : `投放 ${dd} 天`} $${price}</button></div></section>`;
    }).join('');
    const hits = G.sim.rivalFxList().length ? open.length : 0;
    return `<section class="card"><h3>${ic('mega')}目前效果</h3>
        <div class="kv"><span>來客</span><b class="${fx.traffic ? 'good' : ''}">+${pct(fx.traffic)}</b><span>客單</span><b class="${fx.spend ? 'good' : ''}">+${pct(fx.spend)}</b>
        <span>耐心</span><b class="${fx.patience ? 'good' : ''}">+${pct(fx.patience)}</b><span>被打擊對手</span><b>${hits} 家</b>
        <span>現金</span><b>${money(S.money)}</b><span>累計行銷</span><b>$${S.total.mkt || 0}</b></div>
        <p class="muted">可選投放 3／5／10 天，價格依天數等比。不同廣告效果會疊加，同一檔再買＝延長天數。客人變多要記得多擺摸摸台、多請貓狗，不然排不到會生氣。聯播網、OTT、黃仁燻代言、網軍投放期間，全部未收購店家在收購戰鬥時會變弱（效果可疊加）。</p></section>${cards}`;
  }
  const modPetObj = () => G.S.pets.find(p => p.id === UI.modPet);
  // 第 30 輪：地牢光環——出戰隊伍的光環一覽＋重複提示
  const auraName = a => `${G.AURAS[a].tag}・${G.AURAS[a].name}`;
  function teamAuraInfo() {
    const S = G.S, team = S.team.slots.map(id => (id == null ? null : S.pets.find(p => p.id === id))).filter(Boolean);
    const by = {};
    team.forEach(p => { const a = p.bt.aura; if (a && G.AURAS[a]) (by[a] = by[a] || []).push(p.name); });
    return { team, by, dup: Object.keys(by).filter(a => by[a].length > 1) };
  }
  function teamAuraHtml() {
    const { by, dup } = teamAuraInfo(), ks = Object.keys(by);
    return `<section class="card auracard"><h3>✨ 隊伍地牢光環</h3>
      ${ks.length ? `<div class="effs">${ks.map(a => `<span class="eff ${by[a].length > 1 ? 'dupe' : ''}" title="${G.AURAS[a].desc}">${auraName(a)}（${by[a].join('、')}）</span>`).join('')}</div>` : '<p class="muted">出戰隊員都沒有光環（到「貓狗改造」裝）。</p>'}
      ${dup.length ? `<p class="warn">⚠ 重複：${dup.map(a => `${G.AURAS[a].name}（${by[a].join('、')}）`).join('；')}。同一隊重複的光環不會疊加，只算一次。</p>` : ks.length ? '<p class="good">沒有重複的光環 ✓</p>' : ''}</section>`;
  }
  function auraModCard(p) {
    const b = p.bt, cur = b.aura || null, cost = G.MOD.aura(b.lvl), { by } = teamAuraInfo(), inTeam = G.S.team.slots.includes(p.id);
    const others = a => (by[a] || []).filter(n => n !== p.name);
    const opts = [null].concat(G.AURA_ORDER).map(a => {
      const on = cur === a, o = a ? others(a) : [];
      return `<button class="opt ${on ? 'on' : ''} ${o.length ? 'dupe' : ''}" data-aura="${a || ''}" ${on ? 'disabled' : ''}><b>${a ? auraName(a) : '無光環'}</b><small>${a ? G.AURAS[a].desc : '拿掉光環（免費）'}</small>${o.length ? `<small class="warn">⚠ 隊伍裡 ${o.join('、')} 已經有，重複不疊加</small>` : ''}</button>`;
    }).join('');
    const dupNow = cur && others(cur).length;
    return `<section class="card"><h3>✨ 地牢光環 <span class="cost">$${cost}</span></h3>
      <p class="muted">每隻可以裝 1 個，貓狗都一樣。南極深淵、收購戰鬥都有效；「全體」＝整個出戰隊伍。同一隊有兩隻裝同一個光環不會疊加。${inTeam ? '' : '（這隻目前不在出戰隊伍裡）'}</p>
      ${dupNow ? `<p class="warn">⚠ 目前的「${G.AURAS[cur].name}」跟 ${others(cur).join('、')} 重複了，只算一次。</p>` : ''}
      <div class="opts">${opts}</div></section>`;
  }
  // 第 14 輪：改造的操作區搬到主畫面（比較大）；說明看板搬到側欄
  function modWorkHtml() {
    const S = G.S;
    if (!S.pets.length) return '<section class="card"><p class="muted">店裡沒有員工，先去「店面 → 招募」。</p></section>';
    if (!modPetObj()) UI.modPet = S.pets[0].id;
    const p = modPetObj(), b = p.bt, st = B.stats(b), M = G.MOD;
    if (!UI.look || UI.look.pid !== p.id) UI.look = Object.assign({ pid: p.id }, G.coatSel(p.species, p.coat));
    const L = UI.look;
    const picker = S.pets.map(q => `<button class="mpet ${q.id === p.id ? 'on' : ''}" data-modpet="${q.id}"><img class="pxi" src="${D.petIcon(q)}" alt=""><span>${q.name}</span></button>`).join('');
    const preview = D.petIcon({ species: p.species, role: p.role, coat: G.makeCoat(p.species, L) });
    const changed = JSON.stringify(G.makeCoat(p.species, L)) !== JSON.stringify(G.makeCoat(p.species, G.coatSel(p.species, p.coat)));
    const choice = (key, list, label) => `<div class="chs"><span>${label}</span><div>${list.map(o => `<button class="ch ${L[key] === o.id ? 'on' : ''}" data-look="${key}:${o.id}">${o.b ? `<i style="background:${o.b}"></i>` : ''}${o.name}</button>`).join('')}</div></div>`;
    const els = G.EL_ORDER.map(e => {
      const E = G.ELEMENTS[e], k = G.SKILLS[e + '_' + p.species];
      return `<button class="opt ${b.el === e ? 'on' : ''}" data-el="${e}" ${b.el === e ? 'disabled' : ''}>${ic('el_' + e)}<b>${E.name}</b><small>${k.name}・${G.AREA_NAME[k.area]}</small></button>`;
    }).join('');
    const tals = G.SP_TALENTS[p.species].map(t => `<button class="opt ${b.talent === t ? 'on' : ''}" data-tal="${t}" ${b.talent === t ? 'disabled' : ''}><b>${G.TALENTS[t].name}</b><small>${G.TALENTS[t].desc}</small></button>`).join('');
    const tr = b.tr || {};
    const trains = ['hp', 'atk', 'def'].map(k => {
      const n = tr[k] || 0, max = n >= M.TRAIN_MAX;
      return `<div class="trow"><b>${G.TRAIN_NAME[k]}</b><span>+${M.TRAIN_GAIN[k]}／次</span><span class="dots">${'■'.repeat(n)}<i>${'■'.repeat(M.TRAIN_MAX - n)}</i></span>
        <button class="sm primary" data-train="${k}" ${max ? 'disabled' : ''}>${max ? '已滿' : '$' + G.sim.trainCost(p, k)}</button></div>`;
    }).join('');
    const to = p.species === 'cat' ? 'dog' : 'cat', spOk = G.FACTIONS[S.faction].species.includes(to);
    const spCard = `<section class="card"><h3>${ic(to)}改變種族 <span class="cost">$${M.species(b.lvl)}</span></h3>
        <p class="muted">${sp(p.species)} → ${sp(to)}。屬性、等級、經驗、訓練、能力值、名字、顏色花紋都保留；技能換成${sp(to)}的版本，天賦換成對應的${to === 'dog' ? '狗' : '貓'}天賦，樣式換成${to === 'dog' ? '狗' : '貓'}的樣式。</p>
        ${spOk ? `<button class="primary wide" data-species="${to}">變成${sp(to)}</button>` : `<p class="bad">「${G.FACTIONS[S.faction].name}」只能有${sp(p.species)}，不能轉換種族（毛球同盟才可以）。</p>`}</section>`;
    return `<div class="mw">
      <section class="card mwpick"><h3>選一隻貓狗 <span class="muted">共 ${S.pets.length} 隻</span></h3><div class="mpets">${picker}</div></section>
      <div class="mwgrid"><div class="mwcol">
        <section class="card pcard mwhero"><div class="phead"><img class="pxi" src="${D.petIcon(p)}" alt=""><div><b>${p.name}</b> <span class="chip">${sp(p.species)}</span> ${traitHtml(p)}</div></div>
          ${battleHtml(p, true)}
          <div class="prow rename"><input id="rename" maxlength="${M.NAME_MAX}" value="${p.name}" placeholder="最多 ${M.NAME_MAX} 字"><button class="primary" data-rename>改名 $${M.rename}</button></div></section>
        <section class="card mwlook"><h3>${ic('brush')}外觀 <span class="cost">$${M.look}</span></h3>
          <div class="lookbox"><div class="lookprev"><img class="pxi" src="${preview}" alt=""><small>${changed ? '換裝後的樣子' : '目前的樣子'}</small></div>
            <div class="lookopts">${choice('st', G.PET_STYLES[p.species], '樣式')}${choice('cid', G.COAT_COLORS, '顏色')}${choice('pat', G.PATTERNS, '花紋')}</div></div>
          <div class="brow"><button data-lookreset ${changed ? '' : 'disabled'}>還原</button><button class="primary" data-restyle ${changed ? '' : 'disabled'}>確認換裝 $${M.look}</button></div></section>
        ${spCard}
      </div><div class="mwcol">
        <section class="card"><h3>${ic('el_' + b.el)}屬性技能 <span class="cost">$${M.element(b.lvl)}</span></h3>
          <p class="muted">換屬性＝技能跟著換。HP／攻／防依新屬性重算，保留原本資質；等級、經驗、訓練不變。</p><div class="opts">${els}</div></section>
        <section class="card"><h3>${ic(p.species)}種族天賦 <span class="cost">$${M.talent(b.lvl)}</span></h3><div class="opts">${tals}</div></section>
        ${auraModCard(p)}
        <section class="card"><h3>${ic('shop')}經營特性 <span class="cost">$${M.trait}</span></h3>
          <p class="muted">店裡上班用的特性（走路、結帳、摸摸…）。也可以買「無特性」拿掉；薪水會依新特性重算。</p>
          <div class="opts">${[null].concat(Object.keys(G.TRAITS)).map(t => { const on = (p.trait || null) === t; return `<button class="opt ${on ? 'on' : ''}" data-trait="${t || ''}" ${on ? 'disabled' : ''}><b>${t ? G.TRAITS[t].name : '無特性'}</b><small>${t ? G.TRAITS[t].desc : '拿掉目前的特性'}</small></button>`; }).join('')}</div></section>
        <section class="card"><h3>${ic('dumbbell')}訓練 <span class="muted">每項最多 ${M.TRAIN_MAX} 次，越練越貴</span></h3>
          <div class="kv"><span>目前</span><b>HP ${st.maxHp}・攻 ${st.atk}・防 ${st.def}</b></div>${trains}</section>
      </div></div></div>`;
  }

  // ---------------- 貓狗改造：主畫面的屬性／技能／組合看板（第 8 輪）----------------
  function infoBoardHtml() {
    const p = modPetObj(), cur = p && p.bt.el;
    const elName = e => `${ic('el_' + e)}${G.ELEMENTS[e].name}`;
    const stOf = e => [...new Set(['cat', 'dog'].map(s => G.SKILLS[e + '_' + s].st).filter(Boolean))];
    const cards = G.EL_ORDER.map(e => {
      const E = G.ELEMENTS[e], b = G.EL_BASE[e], sts = stOf(e);
      const opens = G.COMBOS.filter(c => sts.includes(c.st));               // 這屬性上的狀態，誰能接
      const fin = G.COMBOS.filter(c => c.el === e);                          // 這屬性能收割什麼
      const sk = s => { const k = G.SKILLS[e + '_' + s]; return `<li>${ic(s)}<b>${k.name}</b><span class="area">${G.AREA_NAME[k.area]}</span><small>${k.desc}</small></li>`; };
      return `<div class="ecard ${e === cur ? 'cur' : ''}" style="--ec:${E.color}">
        <h4>${ic('el_' + e)}${E.name}<span>${E.role}</span>${e === cur ? `<em>${p.name}</em>` : ''}</h4>
        <div class="base">HP ${b.hp}・攻 ${b.atk}・防 ${b.def}</div>
        <ul class="sk">${sk('cat')}${sk('dog')}</ul>
        ${sts.length ? `<div class="tag">附加：${sts.map(s => `${ic('st_' + s)}${G.STATUS[s].name}`).join('、')}</div>` : ''}
        ${opens.length ? `<div class="tag">幫隊友開：${opens.map(c => `<b>${c.name}</b>（${G.ELEMENTS[c.el].name}接）`).join('、')}</div>` : ''}
        ${fin.length ? `<div class="tag fin">收割：${fin.map(c => `<b>${c.name}</b>（打${G.STATUS[c.st].name}）`).join('、')}</div>` : ''}
      </div>`;
    }).join('');
    const tips = G.TEAM_TIPS.map(t => `<div class="tip"><h4>${t.name}</h4><div class="els">${t.els.map(elName).join('<i>＋</i>')}</div><p>${t.how}</p></div>`).join('');
    return `<div class="ib ibside"><p class="ibhead">戰鬥說明：屬性、技能、組合技、狀態、天賦。換屬性前可以先看這裡。</p>
      <section><h3>${ic('star')}組合建議</h3><div class="tips">${tips}</div><ul class="hints">${G.TEAM_HINTS.map(h => `<li>${h}</li>`).join('')}</ul></section>
      <section><h3>${ic('sword')}屬性特性與技能攻擊範圍</h3><p class="note">技能＝屬性 × 種族（貓、狗各一招）。單體攻擊打「面前最近」的敵人；影子系打後列。</p><div class="ecards">${cards}</div></section>
      <section class="two"><div><h3>組合技</h3><ul class="hints">${G.COMBOS.map(c => `<li>${ic('el_' + c.el)}<b>${c.name}</b>：${c.desc}</li>`).join('')}</ul></div>
        <div><h3>狀態</h3><ul class="hints">${Object.keys(G.STATUS).map(k => `<li>${ic('st_' + k)}<b>${G.STATUS[k].name}</b>：${G.STATUS[k].desc}</li>`).join('')}</ul>
        <h3>種族天賦</h3><ul class="hints">${Object.values(G.TALENTS).map(t => `<li>${ic(t.sp)}<b>${t.name}</b>：${t.desc}</li>`).join('')}</ul></div></section>
    </div>`;
  }

  // ---------------- 戰鬥準備 ----------------
  // 組合技、狀態、天賦說明
  const comboChart = () => `<ul class="how">${G.COMBOS.map(c => `<li>${ic('el_' + c.el)}<b>${c.name}</b>：${c.desc}</li>`).join('')}</ul>
    <h4 class="sub">狀態</h4><ul class="how">${Object.keys(G.STATUS).map(k => `<li>${ic('st_' + k)}<b>${G.STATUS[k].name}</b>：${G.STATUS[k].desc}</li>`).join('')}</ul>
    <h4 class="sub">種族天賦</h4><ul class="how">${Object.values(G.TALENTS).map(t => `<li>${ic(t.sp)}<b>${t.name}</b>：${t.desc}</li>`).join('')}</ul>`;
  // ---------------- 第 27 輪：南極深淵 ----------------
  function abyssCard() {
    const best = G.abyss.best(), mons = Object.keys(G.MONSTERS).map(k => `<img class="pxi" src="${D.monIcon(k)}" alt="" title="${G.MONSTERS[k].name}">`).join('');
    return `<section class="card rival abyss"><h3>🏰 ${G.ABYSS.name}</h3>
      <p class="muted">南極冰層下的${G.ABYSS.castle}，地底傳出怪聲……對手是誰？<b>???</b></p>
      <div class="kv"><span>最深紀錄</span><b>B${best}</b><span>入場費</span><b class="good">免費</b>
        <span>第 1 層獎金</span><b class="good">+$${G.abyssReward(1)}</b><span>Boss</span><b class="bad">每 5 層一隻</b></div>
      <ul class="how"><li>選 5 隻出場，在地牢裡自由走動，<b>只能打十字方向相鄰的格子</b>，大家會自己靠近開打。</li>
        <li>打完一層拿獎金＋經驗，可以<b>撤退</b>或<b>下一層</b>；越下面怪越強、錢越多。</li>
        <li>HP 會帶到下一層（過關回 ${Math.round(G.ABYSS_REST * 100)}%），倒下的這趟不能再上。全滅只是結束，已拿的錢不會扣。</li>
        <li>Boss 佔 2×2 格，可以四面圍毆。</li></ul>
      <p class="mons">${mons}</p>
      <button class="primary big" data-aprep>出戰準備</button></section>`;
  }
  function teamCard() {
    const S = G.S, used = new Set(S.team.slots.filter(x => x != null)), full = used.size >= G.TEAM_MAX;
    const slot = i => {
      const cur = S.team.slots[i];
      const opts = ['<option value="">（空）</option>'].concat(S.pets.map(p => {
        const s = B.stats(p.bt), dis = (used.has(p.id) && p.id !== cur) || (full && cur == null && !used.has(p.id));
        return `<option value="${p.id}" ${p.id === cur ? 'selected' : ''} ${dis ? 'disabled' : ''}>${p.name} Lv${p.bt.lvl}・${G.ELEMENTS[p.bt.el].name}・${G.SKILLS[p.bt.skill].name}・HP${s.maxHp} 攻${s.atk} 防${s.def}</option>`;
      })).join('');
      const p = cur != null && S.pets.find(q => q.id === cur);
      return `<div class="slot"><span class="slab">${G.ROW_NAME[i % 3]}</span><button class="spick" data-pick="${i}" title="從列表選">${p ? `<img class="pxi" src="${D.petIcon(p)}" alt="">` : '＋'}</button><select data-slot="${i}">${opts}</select></div>`;
    };
    const grid = [0, 1, 2].map(row => `<div class="g6row">${slot(3 + row)}${slot(row)}</div>`).join('');
    return `<section class="card"><h3>出戰隊員（${used.size}/${G.TEAM_MAX}）</h3>
        <div class="g6head"><span>後列</span><span>前列 → 敵人</span></div>${grid}
        <div class="brow"><button data-auto>自動配置</button><button data-clear>清空</button></div></section>`;
  }
  function aprepPanel() {
    const can = G.abyss.canStart();
    return `<section class="card"><h3>🏰 ${G.ABYSS.name}：出戰準備</h3>
        <div class="kv"><span>對手</span><b>???</b><span>最深紀錄</span><b>B${G.abyss.best()}</b><span>我的現金</span><b>${money(G.S.money)}</b></div>
        <p class="muted">進場後前列站最左邊第二排、後列站最左邊。技能照舊：單體技打身邊一隻，打整排／整列的技能改成打身邊十字所有敵人；療癒、護盾隨時可以放。</p>
        <p class="tipline">直接點左邊戰場上的格子（或格子旁的頭貼鈕），就能從列表挑誰上場。</p></section>
      ${teamCard()}
      ${teamAuraHtml()}
      ${deckCard()}
      <section class="card">${can !== 'ok' ? `<p class="bad">至少要派 1 隻上場</p>` : ''}
        <button class="primary big" data-adive ${can !== 'ok' ? 'disabled' : ''}>進入深淵！</button>
        <button class="big2" data-view="map">返回地圖</button></section>`;
  }
  // 第 28 輪：地牢卡牌
  const cardHtml = (c, attr, cls) => { const f = G.CARD_FX[c.fx], kd = G.CARD_KIND[f.kind]; return `<button class="dcard k-${f.kind} ${cls || ''}" ${attr}><span class="dci">${f.icon}</span><b>${f.name}</b><small class="dck">${f.tag || kd.name}</small><small class="dcs">${c.city}之牌</small><small>${f.desc}</small></button>`; };
  // 第 32 輪：收購店家可以拿到的地牢卡牌
  function rewardCard(r, got) {
    const c = G.cardOf(r.id);
    return `<div class="reward"><span class="muted">${got ? '已取得的地牢卡牌' : '收購後獲得地牢卡牌'}</span><div class="dgrid one">${cardHtml(c, 'disabled', got ? 'on' : '')}</div></div>`;
  }
  // 第 32 輪：深淵整備畫面——主畫面最上面顯示帶了幾張卡
  function deckTip() {
    const el = $('#deckTip'), on = UI.view === 'aprep' && G.S;
    el.hidden = !on; if (!on) return;
    const deck = G.abyss.deck(), own = G.abyss.cards().length;
    const kinds = Object.keys(G.CARD_KIND).map(k => { const n = deck.filter(id => G.CARD_FX[G.cardOf(id).fx].kind === k).length; return n ? `<i class="k-${k}">${G.CARD_KIND[k].name.slice(0, 2)} ${n}</i>` : ''; }).join('');
    const h = `🃏 帶進地牢的卡牌 <b>${deck.length}/${G.DECK_MAX}</b> 張<button class="sm" data-deckclear ${deck.length ? '' : 'disabled'}>清空卡片</button><small>（擁有 ${own} 張）</small>${kinds}`;
    setHTML(el, h);
  }
  function deckCard() {
    const own = G.abyss.cards(), deck = G.abyss.deck(), lock = G.RIVALS.length - own.length;
    const list = own.map(c => cardHtml(c, `data-acard="${c.id}"`, deck.includes(c.id) ? 'on' : '')).join('');
    return `<section class="card deckcard"><h3>🃏 收購卡牌（帶 ${deck.length}/${G.DECK_MAX} 張）</h3>
        <p class="muted">每收購一家店得到一張該店的地牢牌。點卡牌選要帶的（最多 ${G.DECK_MAX} 張）。每層開打前從帶的牌隨機抽 3 張選 1 張，效果一直生效到離開地牢，同種可以疊加。</p>
        ${own.length ? `<div class="dgrid">${list}</div>` : '<p class="warn">還沒有卡牌：先去收購店家！</p>'}
        ${lock ? `<p class="muted">還有 ${lock} 張沒拿到（收購更多店家解鎖）</p>` : ''}
        <details class="fxall"><summary>全部 ${G.CARD_ORDER.length} 張卡牌功能一覽</summary>
        <p class="muted">「1 個行動」＝我方標準出手間隔約 1.25 秒；狀態持續 N 個行動＝中招者自己行動 N 次。</p>
        ${Object.keys(G.CARD_KIND).map(kd => `<h4 class="fxk k-${kd}">${G.CARD_KIND[kd].name}</h4><ul>${G.CARD_ORDER.filter(k => G.CARD_FX[k].kind === kd).map(k => { const r = G.RIVALS[G.CARD_ORDER.indexOf(k)], got = r && G.S.world.shops[r.id] && G.S.world.shops[r.id].owned; return `<li class="${got ? '' : 'lock'}"><b>${G.CARD_FX[k].icon} ${G.CARD_FX[k].tag ? G.CARD_FX[k].tag + '・' : ''}${G.CARD_FX[k].name}</b>：${G.CARD_FX[k].desc}<small>（${r ? r.city : '—'}${got ? '・已取得' : '・未取得'}）</small></li>`; }).join('')}</ul>`).join('')}</details></section>`;
  }
  const buffsHtml = () => { const b = G.abyss.buffList(); return b.length ? `<div class="effs">${b.map(x => `<span class="eff k-${G.CARD_FX[x.fx].kind}">${G.CARD_FX[x.fx].icon} ${G.CARD_FX[x.fx].name}${x.n > 1 ? ' ×' + x.n : ''}</span>`).join('')}</div>` : '<p class="muted">還沒有觸發卡牌效果</p>'; };
  const pickHtml = R => R.choices.map(id => cardHtml(G.cardOf(id), `data-apick="${id}"`)).join('');
  function abyssPanel() {
    const R = G.abyss.run; if (!R) return '';
    const f = R.floor, boss = f % 5 === 0;
    let act;
    if (R.state === 'clear') act = `<section class="card result win"><h3>第 ${f} 層清空！</h3>
        <div class="kv"><span>獎金</span><b class="good">+$${R.gain}</b><span>經驗</span><b>每隻 +${R.xp}</b><span>這趟共賺</span><b class="good">$${R.earned}</b><span>下一層</span><b class="${(f + 1) % 5 === 0 ? 'bad' : ''}">B${f + 1}${(f + 1) % 5 === 0 ? `・Boss ${G.BOSSES[G.abyss.bossOf(f + 1)].name}` : ''}（獎金 $${G.abyssReward(f + 1)}）</b></div>
        ${R.ups.length ? `<p class="good">升級：${R.ups.join('、')}</p>` : ''}
        <div class="brow"><button data-aretreat>撤退</button><button class="primary" data-anext>下一層 ▼</button></div></section>`;
    else if (R.state === 'dead') act = `<section class="card result lose"><h3>全滅……</h3>
        <div class="kv"><span>停在</span><b>B${f}</b><span>這趟共賺</span><b class="good">$${R.earned}</b><span>最深紀錄</span><b>B${G.abyss.best()}</b></div>
        <div class="brow"><button data-aretreat>回地圖</button><button class="primary" data-aprep>再挑戰一次</button></div></section>`;
    else if (R.state === 'pick') act = `<section class="card result"><h3>🃏 第 ${f} 層開打前：選 1 張卡牌</h3><div class="dgrid">${pickHtml(R)}</div><p class="muted">剩下 ${R.pool.length} 張牌可抽</p></section>`;
    else act = `<section class="card"><p class="muted">播放速度用最上面的 1×／2×／4×，II 暫停。</p><div class="brow"><button data-aretreat>放棄這層・撤退</button></div></section>`;
    return `<section class="card"><h3>🏰 ${G.ABYSS.name} B${f}${boss ? `・Boss ${G.BOSSES[G.abyss.bossOf(f)].name}` : ''}</h3>
        <div class="kv"><span>這趟共賺</span><b class="good">$${R.earned}</b><span>最深紀錄</span><b>B${G.abyss.best()}</b></div>
        ${boss ? `<p class="warn">${G.BOSSES[G.abyss.bossOf(f)].desc}</p>` : ''}</section>
      ${act}<section class="card"><h3>本趟卡牌效果</h3>${buffsHtml()}</section><section class="card"><h3>隊員</h3><div id="ateam">${abyssTeam()}</div></section>
      <section class="card"><h3>戰鬥紀錄</h3><ul class="blog" id="alog"></ul></section>`;
  }
  function abyssTeam() {
    const R = G.abyss.run; if (!R) return '';
    const pets = R.units.filter(u => u.side === 0), out = R.team.filter(t => !pets.some(u => u.pid === t.pid));
    return pets.map(u => `<div class="arow ${u.hp <= 0 ? 'down' : ''}"><b>${u.name}</b><div class="fbar"><i style="width:${u.hp / u.maxHp * 100}%;background:${u.hp / u.maxHp > 0.5 ? '#5ad17a' : u.hp / u.maxHp > 0.25 ? '#f2c94c' : '#ff6b6b'}"></i></div><span>${u.hp}/${u.maxHp}</span></div>`).join('')
      + out.map(t => { const p = G.S.pets.find(q => q.id === t.pid); if (!p) return ''; const wait = !pets.length && R.carry[t.pid] !== 0; return `<div class="arow ${wait ? '' : 'down'}"><b>${p.name}</b><span>${wait ? '準備進場' : '已倒下'}</span></div>`; }).join('');
  }
  function updAbyss() {
    const R = G.abyss.run; if (!R) return;
    setHTML($('#ateam'), abyssTeam());
    const l = $('#alog'); if (l) setHTML(l, R.log.slice(0, 40).map(x => `<li class="${x.side === 1 ? 'foe' : x.side === 2 ? 'sys' : 'me'}">${x.text}</li>`).join(''));
  }
  function abyssBar() {
    const el = $('#abyssBar'), R = UI.view === 'abyss' && G.abyss.run, st = R ? R.state : '';
    const key = st + (R ? R.floor : '');
    if (el.dataset.st === key) return;
    el.dataset.st = key;
    el.hidden = !R || st === 'fight';
    if (st === 'clear') el.innerHTML = `<button data-aretreat>撤退</button><button class="primary" data-anext>下一層 ▼</button>`;
    else if (st === 'dead') el.innerHTML = `<button data-aretreat>回地圖</button><button class="primary" data-aprep>再挑戰</button>`;
    else if (st === 'pick') el.innerHTML = `<div class="apick"><div class="aptitle">🃏 B${R.floor} 開打前：選 1 張卡牌</div><div class="aprow">${pickHtml(R)}</div></div>`;
    el.classList.toggle('picking', st === 'pick');
  }

  function prepPanel() {
    const S = G.S, r = B.rival(UI.rival), w = S.world.shops[r.id], spar = !!w.owned, rvl = spar ? [] : G.sim.rivalFxList(), t = B.rivalTeam(r);
    const used = new Set(S.team.slots.filter(x => x != null)), full = used.size >= G.TEAM_MAX;
    const slot = i => {
      const cur = S.team.slots[i];
      const opts = ['<option value="">（空）</option>'].concat(S.pets.map(p => {
        const s = B.stats(p.bt), dis = (used.has(p.id) && p.id !== cur) || (full && cur == null && !used.has(p.id));
        return `<option value="${p.id}" ${p.id === cur ? 'selected' : ''} ${dis ? 'disabled' : ''}>${p.name} Lv${p.bt.lvl}・${G.ELEMENTS[p.bt.el].name}・${G.SKILLS[p.bt.skill].name}・HP${s.maxHp} 攻${s.atk} 防${s.def}</option>`;
      })).join('');
      const p = cur != null && S.pets.find(q => q.id === cur);
      return `<div class="slot"><span class="slab">${G.ROW_NAME[i % 3]}</span><button class="spick" data-pick="${i}" title="從列表選">${p ? `<img class="pxi" src="${D.petIcon(p)}" alt="">` : '＋'}</button><select data-slot="${i}">${opts}</select></div>`;
    };
    // 我方在左邊：畫面上後列在左、前列在右（靠近敵人）
    const grid = [0, 1, 2].map(row => `<div class="g6row">${slot(3 + row)}${slot(row)}</div>`).join('');
    const can = B.canFight(r.id);
    const why = { team: '至少要派 1 隻上場', owned: '已經收購了' }[can];
    const head = spar ? `<section class="card"><h3>${ic('sword')}切磋 ${r.name}（分店）</h3>
        <div class="kv"><span>對手</span><b>Lv${r.lvl}・${t.slots.filter(Boolean).length} 隻</b><span>贏了</span><b class="good">+$${G.sparReward(r)}（日收 10%）</b>
          <span>輸了</span><b>不扣錢</b><span>我的現金</span><b>${money(S.money)}</b></div>`
      : `<section class="card"><h3>${ic('sword')}挑戰 ${r.name}</h3>
        <div class="kv"><span>對手</span><b>Lv${r.lvl}・${t.slots.filter(Boolean).length} 隻</b><span>贏了</span><b class="good">直接收購</b>
          <span>輸了</span><b>不扣錢</b><span>收購後日收</span><b class="good">+$${G.branchIncome(r)}</b></div>
        ${rvl.length ? `<p class="warn">行銷打擊中：對方全體 ${rvl.join('、')}</p>` : ''}${rewardCard(r, false)}`;
    return `${head}
        <p class="muted">出手順序：我方先，雙方輪流；各自從前列到後列、上到下。單體攻擊打面前最近的，影子系打後列。</p>
        <p class="tipline">直接點左邊戰場上的格子（或格子旁的頭貼鈕），就能從列表挑誰上場。</p></section>
      <section class="card"><h3>出戰隊員（${used.size}/${G.TEAM_MAX}）</h3>
        <div class="g6head"><span>後列</span><span>前列 → 敵人</span></div>${grid}
        <div class="brow"><button data-auto>自動配置</button><button data-clear>清空</button></div></section>
      ${teamAuraHtml()}
      <section class="card">${why ? `<p class="bad">${why}</p>` : ''}
        <button class="primary big" data-fight ${can !== 'ok' ? 'disabled' : ''}>${spar ? `開始切磋！（贏 +$${G.sparReward(r)}）` : '開戰！（贏了就收購）'}</button>
        <button class="big2" data-view="map">返回地圖</button></section>
      <section class="card"><h3>組合技</h3>${comboChart()}</section>`;
  }
  // 第 13 輪：點戰場格子 → 列表＋頭貼挑誰上場
  function setSlot(i, id) {
    const cur = G.S.team.slots, cnt = cur.filter(x => x != null && x !== id).length;
    if (id != null && cur[i] == null && !cur.includes(id) && cnt >= G.TEAM_MAX) { toast(`最多上場 ${G.TEAM_MAX} 隻`); return false; }
    G.S.team.slots = cur.map((x, k) => (k === i ? id : x === id ? cur[i] : x));   // 已在別格＝兩格互換
    return true;
  }
  function pickModal(i) {
    const S = G.S, cur = S.team.slots[i], where = id => S.team.slots.indexOf(id);
    const cellName = k => `${G.COL_NAME[Math.floor(k / 3)]}${G.ROW_NAME[k % 3]}`;
    const rows = S.pets.slice().sort((a, b) => b.bt.lvl - a.bt.lvl).map(p => {
      const st = B.stats(p.bt), k = where(p.id), T = G.TALENTS[p.bt.talent];
      return `<button class="pickrow ${p.id === cur ? 'on' : ''}" data-pickpet="${p.id}"><img class="pxi" src="${D.petIcon(p)}" alt="">
        <span class="pn"><b>${p.name}</b> Lv${p.bt.lvl} ${ic('el_' + p.bt.el)}${G.ELEMENTS[p.bt.el].name}<small>${G.SKILLS[p.bt.skill].name}・${G.AREA_NAME[G.SKILLS[p.bt.skill].area]}・${T.name}</small></span>
        <span class="ps">HP ${st.maxHp}<br>攻 ${st.atk} 防 ${st.def}</span>${k >= 0 ? `<em>${k === i ? '這格' : cellName(k)}</em>` : ''}</button>`;
    }).join('');
    UI.pickCell = i;
    modal(`<h2>${cellName(i)}：派誰上場？</h2><p class="muted">已上場的會跟這格互換位置。</p><div class="picklist">${rows}</div>
      <div class="brow"><button data-pickpet="">清空這格</button><button data-closemodal>取消</button></div>`);
  }
  function prepScene() {
    if (UI.view === 'aprep') {
      const sc = { units: B._build(0, B.ourMembers()), names: true, highlight: [], mystery: true };
      G.S.team.slots.forEach((id, i) => sc.highlight.push({ side: 0, col: Math.floor(i / 3), row: i % 3, kind: id == null ? 'sel' : 'blue', alpha: 0.4 }));
      return sc;
    }
    const S = G.S, pv = B.preview(UI.rival);
    const sc = { units: pv.ours.concat(pv.theirs), names: true, highlight: [] };
    S.team.slots.forEach((id, i) => sc.highlight.push({ side: 0, col: Math.floor(i / 3), row: i % 3, kind: id == null ? 'sel' : 'blue', alpha: 0.4 }));
    return sc;
  }

  // ---------------- 戰鬥播放 ----------------
  const EV_DUR = 1.1, HIT_AT = 0.38;
  function startBattle() {
    const res = B.fight(UI.rival);
    if (res.err) { toast(MSG[res.err] || res.err); return; }
    save();
    BP = { res, units: res.start.ours.concat(res.start.theirs).map(u => Object.assign({}, u)), i: 0, t: 0, speed: BP ? BP.speed : 1, done: false, log: [], fx: [], bursts: [], applied: -1 };
    UI.view = 'battle'; renderPanel();
  }
  const unitAt = (side, cell) => BP.units.find(u => u.side === side && u.cell === cell);
  const evDur = ev => (ev.kind === 'act' ? EV_DUR : 0.6);
  const ST_NAME = k => G.STATUS[k].name;
  function applyEvent(ev) {
    const pos = (side, cell) => { const [x, y] = D.cellWorld(side, Math.floor(cell / 3), cell % 3); return [x + 0.5, y + 0.5]; };
    const who = `${ev.side === 0 ? '我方' : '對手'} ${ev.name}`;
    (ev.after || []).forEach(a => { const u = unitAt(a.side, a.cell); u.hp = a.hp; u.st = a.st; });
    if (ev.kind === 'skip') { BP.log.unshift({ side: ev.side, text: `${who} 暈眩中，跳過這回合` }); return; }
    const color = ev.kind === 'bleed' ? '#ff4d4d' : G.ELEMENTS[unitAt(ev.side, ev.cell).el].color;
    const parts = ev.hits.map(h => {
      const u = unitAt(h.side, h.cell), [wx, wy] = pos(h.side, h.cell);
      let text, col = '#ffffff', line;
      if (h.dodge) { text = 'MISS'; col = '#b9b4c9'; line = `${u.name} 閃開了`; }
      else if (h.heal != null) { text = '+' + h.heal; col = '#7cf0a0'; line = `${u.name} +${h.heal}${h.cleanse ? '（止血）' : ''}`; }
      else if (h.shield != null) { text = 'st_shield'; line = `${u.name} 護盾 ${h.shield}${ev.area === 'guardSelf' ? '・嘲諷' : ''}`; }
      else {
        text = '-' + h.dmg; col = h.combo ? '#ff4f9a' : ev.kind === 'bleed' ? '#ff4d4d' : '#ffffff';
        line = `${u.name} -${h.dmg}${h.absorb ? `（盾擋 ${h.absorb}）` : ''}${h.combo ? `【${h.combo}】` : ''}${h.st ? `・${ST_NAME(h.st)}` : ''}${h.st2 ? `・${ST_NAME(h.st2)}` : ''}${h.reflect ? `・反彈 ${h.reflect}` : ''}${h.reflectMiss ? '・閃開反彈' : ''}${h.ko ? '・倒下' : ''}`;
      }
      BP.fx.push({ wx, wy, text, color: col, k: 0 });
      const fx = ev.kind === 'bleed' ? 'bleed' : h.heal != null ? 'heal' : h.shield != null ? 'belly' : h.dodge ? 'miss' : unitAt(ev.side, ev.cell).el;
      BP.bursts.push({ wx, wy, color: h.heal != null ? '#7cf0a0' : color, k: 0, fx });
      return line;
    });
    BP.log.unshift({ side: ev.side, text: ev.kind === 'bleed' ? `${who} 流血 → ${parts.join('')}` : `${who}「${G.SKILLS[ev.skill].name}」→ ${parts.join('、')}` });
  }
  function finishBattle() {
    BP.done = true;
    if (BP.res.acquired) {   // 第 32 輪：收購成功跳出獲得的地牢卡牌
      const c = G.cardOf(BP.res.rival.id), f = G.CARD_FX[c.fx];
      modal(`<div class="mhead"><h2>🃏 獲得地牢卡牌</h2><button class="sm" data-closemodal>關閉</button></div>
        <p>收購 <b>${BP.res.rival.name}</b>，獲得「<b>${f.name}</b>」（${(f.tag || G.CARD_KIND[f.kind].name)}）！</p>
        <div class="dgrid one">${cardHtml(c, 'disabled')}</div>
        <p class="muted">到「南極深淵 → 出戰準備」的收購卡牌選擇要不要帶進地牢。</p>
        <div class="brow"><button class="primary" data-closemodal>太好了！</button></div>`);
      toast(`獲得地牢卡牌「${f.name}」`);
    }
    if (document.body.classList.contains('mob')) sheetUp('half');   // 第 28 輪：手機打完把結果面板拉上來
    BP.fx = []; BP.bursts = [];
    renderPanel();
  }
  function stepBattle(dt) {
    if (!BP || BP.done) return;
    const d = dt * UI.speed;   // 第 11 輪：共用最上面的 1×／2×／4×（II＝暫停）
    BP.t += d;
    BP.fx.forEach(e => { e.k += d; }); BP.fx = BP.fx.filter(e => e.k < 1);
    BP.bursts.forEach(b => { b.k += d / 0.55; }); BP.bursts = BP.bursts.filter(b => b.k < 1);
    const ev = BP.res.events[BP.i];
    if (!ev) { finishBattle(); return; }
    if (BP.applied < BP.i && BP.t >= (ev.kind === 'act' ? HIT_AT : 0.15)) { applyEvent(ev); BP.applied = BP.i; updBattleLog(); }
    if (BP.t >= evDur(ev)) { BP.i++; BP.t = 0; }
  }
  function skipBattle() {
    if (!BP || BP.done) return;
    for (; BP.i < BP.res.events.length; BP.i++) if (BP.applied < BP.i) { applyEvent(BP.res.events[BP.i]); BP.applied = BP.i; }
    finishBattle();
  }
  function battleScene() {
    const sc = { units: BP.units, fx: BP.fx, bursts: BP.bursts };
    const ev = !BP.done && BP.res.events[BP.i];
    if (ev) {
      const t = BP.t, actor = unitAt(ev.side, ev.cell), cc = c => ({ col: Math.floor(c / 3), row: c % 3 });
      sc.highlight = [Object.assign({ side: ev.side, kind: 'sel', alpha: 0.5 }, cc(ev.cell))];
      if (ev.kind === 'act') {
        const lunge = ev.heal || ev.guard ? 0 : t < 0.25 ? t / 0.25 : t < 0.55 ? 1 : Math.max(0, 1 - (t - 0.55) / 0.3);
        sc.actor = { side: ev.side, cell: ev.cell, lunge };
        ev.hits.forEach(h => sc.highlight.push(Object.assign({ side: h.side, kind: ev.heal || ev.guard ? 'ok' : 'bad', alpha: 0.55 }, cc(h.cell))));
        if (!ev.heal && !ev.guard && t > HIT_AT && t < 0.75) sc.flash = new Set(ev.hits.filter(h => !h.dodge).map(h => h.side + ':' + h.cell));
        sc.banner = `${ev.side === 0 ? '我方' : '對手'} ${ev.name}：${G.SKILLS[ev.skill].name}（${G.AREA_NAME[ev.area]}）`;
        sc.bannerColor = G.ELEMENTS[actor.el].color;
        const combo = t > HIT_AT && ev.hits.find(h => h.combo);
        if (combo) sc.combo = `組合技・${combo.combo}！`;
      } else if (ev.kind === 'bleed') {
        if (t > 0.15 && t < 0.45) sc.flash = new Set([ev.side + ':' + ev.cell]);
        sc.banner = `${ev.name} 流血中`; sc.bannerColor = '#ff4d4d';
      } else { sc.banner = `${ev.name} 暈眩中…`; sc.bannerColor = '#5ab8ff'; }
    } else if (BP.done) { sc.banner = BP.res.win ? '勝利！' : '落敗……'; sc.bannerColor = BP.res.win ? '#ffd34d' : '#ff8a8a'; }
    return sc;
  }
  function battlePanel() {
    const R = BP.res, r = R.rival;
    let result = '';
    if (BP.done) {
      const w = G.S.world.shops[r.id];
      result = `<section class="card result ${R.win ? 'win' : 'lose'}"><h3>${R.win ? '勝利！' : '落敗……'}</h3>
        <div class="kv"><span>${R.spar ? '切磋獎金' : '金錢'}</span><b class="${R.gain < 0 ? 'bad' : 'good'}">${sgn(R.gain)}</b><span>經驗</span><b>每隻 +${R.xp}</b>
<span>我的現金</span><b>${money(G.S.money)}</b></div>
        ${R.ups.length ? `<p class="good">升級：${R.ups.join('、')}</p>` : ''}
        ${R.acquired ? `<p class="good"><b>收購成功！</b>${r.name} 成為分店，每天 +$${G.branchIncome(r)}。</p>${rewardCard(r, true)}` : ''}
        <div class="brow"><button data-view="map">回地圖</button><button class="primary" data-prep>${w.owned ? '再切磋一次' : '再戰一次'}</button></div></section>`;
    }
    return `<section class="card"><h3>${ic('sword')}我方 vs ${r.name}</h3>
        <p class="muted">${R.spar ? `切磋（贏 +$${G.sparReward(r)}）` : `收購戰（贏了就收購）${R.rfx && G.sim.rivalFxList(R.rfx).length ? `・行銷：對方 ${G.sim.rivalFxList(R.rfx).join('、')}` : ''}`}・我方 ${R.start.ours.length} 隻 vs 對手 ${R.start.theirs.length} 隻</p>
        <p class="muted">播放速度用最上面的 1×／2×／4×，II 暫停。</p><div class="brow"><button data-bskip ${BP.done ? 'disabled' : ''}>跳過</button></div></section>
      ${result}<section class="card"><h3>戰鬥紀錄</h3><ul class="blog" id="blog"></ul></section>`;
  }
  function updBattleLog() {
    const el = $('#blog'); if (!el || !BP) return;
    setHTML(el, BP.log.slice(0, 40).map(l => `<li class="${l.side ? 'foe' : 'me'}">${l.text}</li>`).join(''));
  }

  // ---------------- 側欄 ----------------
  function renderPanel() {
    const shop = UI.view === 'shop';
    $('.tabs').hidden = !shop;
    document.querySelectorAll('[data-tab]').forEach(b => b.classList.toggle('on', b.dataset.tab === UI.tab));
    let html;
    if (shop) html = { shop: shopTab, build: buildTab, staff: staffTab, hire: hireTab, fin: finTab }[UI.tab]();
    else if (UI.view === 'map') html = mapPanel();
    else if (UI.view === 'mkt') html = mktPanel();
    else if (UI.view === 'mod') html = infoBoardHtml();
    else if (UI.view === 'prep') html = prepPanel();
    else if (UI.view === 'aprep') html = aprepPanel();
    else if (UI.view === 'abyss') html = abyssPanel();
    else html = battlePanel();
    $('#tabBody').innerHTML = html;
    // 貓狗改造：主畫面不顯示店面，改放改造操作（第 14 輪：原本的說明看板搬到側欄）
    const info = UI.view === 'mod';
    $('#infoBoard').hidden = !info; $('#boardScroll').hidden = info;
    $('#stage').classList.toggle('info', info);
    $('#stage').classList.toggle('mkt', UI.view === 'mkt');   // 手機：行銷投放不顯示店面，廣告卡片直接在最上面
    if (info) setHTML($('#infoBoard'), modWorkHtml());
    $('#stage').classList.toggle('battle', UI.view === 'prep' || UI.view === 'battle' || UI.view === 'map' || UI.view === 'aprep' || UI.view === 'abyss');   // 地圖也收起四角（世界地圖邊角有陸地）
    $('#stage').classList.toggle('mapv', UI.view === 'map');
    // 第 28 輪：手機主畫面常駐上方（取代第 20 輪的建造懸浮）；換畫面就把縮放還原、面板調到合適高度
    $('#panel').classList.toggle('shopv', shop);
    if (PZ.view !== UI.view) {
      const was = PZ.view; PZ.view = UI.view; pzReset(PZ_DEF[UI.view]);
      if (['map', 'prep', 'aprep'].includes(UI.view)) sheetUp('half');
      if ((UI.view === 'battle' || UI.view === 'abyss') && was) setSheet('min');
      requestAnimationFrame(fitStage);
    }
    placebar();
    if ((UI.view === 'map' || UI.view === 'abyss') !== layoutMap) { layoutMap = UI.view === 'map' || UI.view === 'abyss'; fitStage(); }   // 世界地圖用不同的縮放（撐滿）
    dynUpdate();
    if (UI.view === 'battle') updBattleLog();
    if (UI.view === 'abyss') updAbyss();
    abyssBar();
    deckTip();
  }
  function dynUpdate() {
    corners();
    if (UI.view === 'abyss') updAbyss();
    if (UI.view !== 'shop') return;
    if (UI.pend && UI.tool) { pend(UI.pend.x, UI.pend.y); placebar(); }   // 預覽格子上有人走過、錢變了：即時更新能不能放
    if (UI.tab === 'shop') updShop();
    if (UI.tab === 'staff') updStaff();
  }
  function setTool(t) {
    UI.tool = t || null;
    D.showGrid = !!UI.tool;
    UI.pend = null; D.hover = null;
    if (UI.tool && UI.tool !== 'remove' && touchUI() && G.S) { const c = freeTile(UI.tool); if (c) pend(c.x, c.y); }
    if (UI.view === 'shop' && UI.tab === 'build') renderPanel();
    placebar();
  }
  // 第 20 輪：手機（觸控）擺家具改成「先預覽、再確定」——點格子先看家具擺上去的樣子和位置，按「放這裡」或再點同一格才真的買
  function touchUI() { return window.innerWidth <= 820 || (window.matchMedia && matchMedia('(pointer: coarse)').matches); }
  function freeTile(tool) {
    const cx = (G.COLS - 1) / 2, cy = (G.ROWS - 1) / 2, cells = [];
    for (let y = 0; y < G.ROWS; y++) for (let x = 0; x < G.COLS; x++) cells.push({ x, y, d: Math.hypot(x - cx, y - cy) });
    cells.sort((a, b) => a.d - b.d);
    return cells.find(c => G.sim.canPlace(tool, c.x, c.y) === 'ok') || null;
  }
  function pend(x, y) {
    UI.pend = { x, y };
    const ok = UI.tool === 'remove' ? !!G.sim.furnAt(x, y) : G.sim.canPlace(UI.tool, x, y) === 'ok';
    D.hover = { x, y, type: UI.tool, ok, pin: true };
  }
  function placebar() {
    const el = $('#placebar'); if (!el) return;
    const show = !!(UI.tool && touchUI() && UI.view === 'shop' && G.S);
    el.hidden = !show;
    if (!show) { setStH(); return; }
    let msg, btn = '';
    if (UI.tool === 'remove') {
      const f = UI.pend && G.sim.furnAt(UI.pend.x, UI.pend.y);
      msg = f ? `拆掉${G.FURN[f.type].name}？退 $${Math.floor(G.furnCost(f.type, f.st) / 2)}` : '點店裡要拆的家具';
      if (f) btn = '<button class="primary" data-pbok>拆掉</button>';
    } else {
      const tt = G.sim.toolOf(UI.tool), nm = G.FURN[tt.type].name + (tt.st ? `（${G.FURN_STYLES[tt.st].short}）` : ''), c = G.furnCost(tt.type, tt.st);
      const r = UI.pend ? G.sim.canPlace(UI.tool, UI.pend.x, UI.pend.y) : null;
      msg = !UI.pend ? `${nm}：點店裡的格子預覽` : r === 'ok' ? `${nm} $${c}：點別格可以換位置` : `${nm}：${MSG[r] || r}`;
      if (UI.pend && r === 'ok') btn = `<button class="primary" data-pbok>放這裡 $${c}</button>`;
    }
    const h = `<span>${msg}</span>${btn}<button data-tool="">完成</button>`;
    if (el.dataset.h !== h) { el.dataset.h = h; el.innerHTML = h; }   // 內容沒變就不重畫，手指按到一半按鈕不會被換掉
    setStH();
  }
  function commitPend() {
    if (!UI.tool || !UI.pend) return;
    const { x, y } = UI.pend;
    if (UI.tool === 'remove') {
      const r = G.sim.remove(x, y);
      if (r === 'ok') { toast('拆掉了'); save(); } else if (r !== 'none') toast(MSG[r] || r);
      pend(x, y);
    } else {
      const r = G.sim.place(UI.tool, x, y);
      if (r === 'ok') { save(); const tt = G.sim.toolOf(UI.tool); toast(`${G.FURN[tt.type].name}放好了 -$${G.furnCost(tt.type, tt.st)}`); UI.pend = null; D.hover = null; const c = freeTile(UI.tool); if (c) pend(c.x, c.y); }
      else { toast(MSG[r] || r); pend(x, y); }
    }
    placebar();
  }
  function setView(v) {
    if (UI.view === 'battle' && BP && !BP.done) skipBattle();
    if (UI.view === 'abyss' && v !== 'abyss') { G.abyss.end(); save(); }
    UI.view = v;
    if (v !== 'shop') setTool(null);
    renderPanel();
  }

  // ---------------- 事件 ----------------
  const MSG = {
    occupied: '那格已經有東西了', door: '門口不能放', agent: '有人站在那格，等一下再放', block: '這樣會把走道堵死',
    money: '錢不夠', out: '要放在店裡', busy: '有人正在用，等一下再拆', full: `員工最多 ${G.MAX_STAFF} 隻`,
    team: '至少要派 1 隻上場', owned: '已經收購了',
    target: '先選一家還沒收購的對手', faction: '這個陣營不能轉換種族', name: '名字不能空白', same: '跟現在一樣，不用花錢', max: '這項已經練滿了',
  };
  const modDone = (r, msg) => { if (r === 'ok') { toast(msg); save(); } else toast(MSG[r] || r); renderPanel(); };
  function onClick(e) {
    const b = e.target.closest('button'); if (!b || b.disabled) return;
    const d = b.dataset;
    if (d.faction) {
      const nm = (($('#ownerName') || {}).value || '').trim().slice(0, G.OWNER_MAX) || '店長';
      UI.noSave = false; G.sim.newGame(d.faction, nm); setBrand(); closeModal(); UI.speed = 1; UI.view = 'shop'; UI.tab = 'shop'; UI.sel = null; UI.rival = null; BP = null; setTool(null); renderPanel(); save(); return; }
    if (d.view) { if (tutLocked(d.view)) return; setView(d.view); return; }
    if (d.zoom) {
      // 第 28 輪：放大縮小以畫面中心為準（也可以雙指縮放、雙擊放大）
      if (+d.zoom === 0) { pzReset(); fitStage(); return; }
      pzZoom(PZ.s * (+d.zoom > 0 ? 1.5 : 1 / 1.5), PZ.W / 2, PZ.H / 2); return;
    }
    if ('fold' in d) { G.settings.stageFold = !G.settings.stageFold; saveSettings(); applyCg(); return; }
    if ('cgtog' in d) { G.settings.cgOpen = !G.settings.cgOpen; saveSettings(); applyCg(); return; }
    if ('settings' in d) { showSettings(); return; }
    if ('closemodal' in d) { closeModal(); return; }
    if ('ownerok' in d) { G.S.owner = (($('#ownerName') || {}).value || '').trim().slice(0, G.OWNER_MAX) || '店長'; setBrand(); closeModal(); save(); return; }
    if ('savedl' in d) { saveDownload(); return; }
    if ('savecopy' in d) { saveCopy(); return; }
    if ('saveread' in d) { importCheck($('#saveImp').value); return; }
    if ('impok' in d) { importApply(); return; }
    if (d.tab && tutLocked(d.tab)) return;
    if (d.tab === 'build' && G.S.tut === 2) { G.sim.setTut(3); save(); }
    if (d.tab) { if (UI.tab === d.tab || (G.settings.sheet || 'min') === 'min') sheetUp('half'); UI.tab = d.tab; if (d.tab !== 'build') setTool(null); fireArm = null; resetArm = false; renderPanel(); return; }
    if (d.speed != null) { UI.speed = +d.speed; hud(); return; }
    if (d.fstyle != null) { UI.fstyle = d.fstyle; if (UI.tool && UI.tool !== 'remove') setTool(null); renderPanel(); return; }
    if (d.deco) { const [k, v] = d.deco.split(':'); const r = G.sim.setDeco(k, v); if (r === 'ok') { save(); toast(k === 'reset' ? `恢復預設 -$${G.DECO_RESET}` : `${G.DECO[k].name}換好了 -$${G.DECO[k].cost}`); } else if (r !== 'same') toast(r === 'build' ? '要先進入建構模式' : MSG[r] || r); renderPanel(); return; }
    if (d.buildmode != null) { G.sim.setBuild(!G.S.build); renderPanel(); save(); return; }
    if (d.tool != null) { setTool(UI.tool === d.tool ? null : d.tool); return; }
    if (d.pbok != null) { commitPend(); return; }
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
    if ('hardreset' in d) {
      if (hardArm) { hardArm = false; UI.noSave = true; try { localStorage.removeItem(SAVE_KEY); } catch (err) { /* 略 */ } showStart(); return; }
      hardArm = true; b.textContent = '再按一次確定重置（無法復原）';
      setTimeout(() => { hardArm = false; const b = $('[data-hardreset]'); if (b) b.textContent = '重置遊戲紀錄'; }, 3000);
      return;
    }
    if ('reset' in d) {
      if (resetArm) { resetArm = false; UI.noSave = true; try { localStorage.removeItem(SAVE_KEY); } catch (err) { /* 略 */ } showStart(); }
      else { resetArm = true; setTimeout(() => { resetArm = false; if (UI.tab === 'shop') renderPanel(); }, 3000); }
      renderPanel(); return;
    }
    // 地圖／戰鬥
    if (d.rival) { UI.rival = d.rival; renderPanel(); return; }
    if ('aprep' in d) { G.abyss.end(); if (!G.S.team.slots.some(x => x != null)) B.autoTeam(); UI.view = 'aprep'; renderPanel(); return; }
    if ('adive' in d) { if (G.abyss.start() !== 'ok') { toast(MSG.team); return; } UI.view = 'abyss'; abyssSt = G.abyss.run.state; renderPanel(); return; }
    if ('anext' in d) { G.abyss.next(); abyssSt = G.abyss.run && G.abyss.run.state; save(); renderPanel(); return; }
    if (d.apick) { G.abyss.pick(d.apick); abyssSt = G.abyss.run && G.abyss.run.state; renderPanel(); return; }
    if ('deckclear' in d) { G.S.abyss = G.S.abyss || { best: 0, runs: 0 }; G.S.abyss.deck = []; save(); toast('已清空帶進地牢的卡牌'); renderPanel(); return; }
    if (d.acard) { const r = G.abyss.toggleCard(d.acard); if (r !== 'ok') toast(`最多帶 ${G.DECK_MAX} 張，先取消一張`); save(); renderPanel(); return; }
    if ('secret' in d) {
      const inp = $('#secretCode'), r = G.sim.secret(inp ? inp.value : '');
      if (r !== 'ok') { toast('密碼不對'); return; }
      save(); closeModal(); UI.view = 'shop'; UI.tab = 'hire'; renderPanel(); toast('🔮 神秘模式啟動！現金 +$1,000,000，招募區來了 5 位傳奇員工');
      return;
    }
    if ('aretreat' in d) { const R = G.abyss.run; if (R && R.earned) toast(`撤退！這趟共賺 $${R.earned}`); G.abyss.end(); UI.rival = 'abyss'; save(); setView('map'); return; }
    if ('prep' in d) { if (!G.S.team.slots.some(x => x != null)) B.autoTeam(); UI.view = 'prep'; BP = null; renderPanel(); return; }
    if ('auto' in d) { B.autoTeam(); renderPanel(); save(); return; }
    if ('clear' in d) { G.S.team.slots = B.emptySlots(); renderPanel(); return; }
    if ('fight' in d) { startBattle(); return; }
    if (d.pick != null) { pickModal(+d.pick); return; }
    if (d.pickpet != null) { if (setSlot(UI.pickCell, d.pickpet === '' ? null : +d.pickpet)) { closeModal(); renderPanel(); save(); } return; }
    if (d.aura != null) {
      const a = d.aura || null, r = G.sim.changeAura(UI.modPet, a);
      if (r === 'ok') { toast(a ? `裝上「${G.AURAS[a].name}」！` : '拿掉光環了'); save(); } else toast(MSG[r] || r);
      renderPanel(); return;
    }
    if (d.trait != null) {
      const p = modPetObj(), t = d.trait || null, cost = G.MOD.trait, nm = t ? G.TRAITS[t].name : '無特性';
      const nw = G.sim.wageOf(p.stats, t);
      modal(`<h2>確定更改？</h2><p>${p.name}：經營特性「${p.trait ? G.TRAITS[p.trait].name : '無特性'}」→ <b>「${nm}」</b>${t ? `（${G.TRAITS[t].desc}）` : ''}</p>
        <div class="kv"><span>花費</span><b class="bad">$${cost}</b><span>目前現金</span><b class="${G.S.money < cost ? 'bad' : ''}">${money(G.S.money)}</b>
        <span>每日薪水</span><b>$${p.wage} → $${nw}</b></div>
        <div class="brow"><button data-closemodal>取消</button><button class="primary" data-traitok="${t || ''}" ${G.S.money < cost ? 'disabled' : ''}>確定花 $${cost} 更改</button></div>`);
      return;
    }
    if (d.traitok != null) { closeModal(); const t = d.traitok || null; modDone(G.sim.changeTrait(UI.modPet, t), `經營特性改成「${t ? G.TRAITS[t].name : '無特性'}」！`); return; }
    if ('bskip' in d) { skipBattle(); return; }
    // 行銷投放／改造
    if (d.modpet) { UI.modPet = +d.modpet; UI.look = null; if (UI.view !== 'mod') setView('mod'); else renderPanel(); return; }
    if (d.addays) { const [id, n] = d.addays.split(':'); UI.adDays[id] = +n; renderPanel(); return; }
    if (d.ad) {
      const a = G.ADS[d.ad], r = G.sim.buyAd(d.ad, UI.troll, UI.adDays[d.ad] || G.AD_DAYS[0]);
      if (r === 'ok') toast(`${a.name} 投放成功！`); else if (r === 'caught') toast('網軍被抓包了！評價 -' + a.riskRep); else toast(MSG[r] || r);
      if (r === 'ok' || r === 'caught') save();
      renderPanel(); return;
    }
    if ('rename' in d) { const el = $('#rename'); modDone(G.sim.renamePet(UI.modPet, el && el.value), '改名成功！'); return; }
    if (d.look) {
      const [k, v] = d.look.split(':'); UI.look[k] = v;
      const sty = k === 'st' && G.PET_STYLES[modPetObj().species].find(o => o.id === v);
      if (sty && sty.breed) { UI.look.cid = sty.cid; UI.look.pat = 'solid'; }   // 選品種＝套用品種毛色
      renderPanel(); return;
    }
    if ('lookreset' in d) { UI.look = null; renderPanel(); return; }
    if ('restyle' in d) { modDone(G.sim.restyle(UI.modPet, UI.look), '換好新造型了！'); return; }
    if (d.el || d.tal) {
      const p = modPetObj(), isEl = !!d.el, cost = isEl ? G.MOD.element(p.bt.lvl) : G.MOD.talent(p.bt.lvl);
      const what = isEl ? `${G.ELEMENTS[p.bt.el].name} → <b>${G.ELEMENTS[d.el].name}</b>（技能變成「${G.SKILLS[d.el + '_' + p.species].name}」）`
        : `天賦「${G.TALENTS[p.bt.talent].name}」→ <b>「${G.TALENTS[d.tal].name}」</b>（${G.TALENTS[d.tal].desc}）`;
      modal(`<h2>確定更改？</h2><p>${p.name}：${what}</p>
        <div class="kv"><span>花費</span><b class="bad">$${cost}</b><span>目前現金</span><b class="${G.S.money < cost ? 'bad' : ''}">${money(G.S.money)}</b></div>
        <div class="brow"><button data-closemodal>取消</button><button class="primary" ${isEl ? `data-elok="${d.el}"` : `data-talok="${d.tal}"`} ${G.S.money < cost ? 'disabled' : ''}>確定花 $${cost} 更改</button></div>`);
      return;
    }
    if (d.species) {
      const p = modPetObj(), cost = G.MOD.species(p.bt.lvl), to = d.species, nt = G.TALENT_SWAP[p.bt.talent];
      modal(`<h2>確定改變種族？</h2><p>${p.name}：${sp(p.species)} → <b>${sp(to)}</b></p>
        <ul class="how"><li>技能「${G.SKILLS[p.bt.skill].name}」→「${G.SKILLS[p.bt.el + '_' + to].name}」（${G.SKILLS[p.bt.el + '_' + to].desc}）</li>
          <li>天賦「${G.TALENTS[p.bt.talent].name}」→「${G.TALENTS[nt].name}」（${G.TALENTS[nt].desc}）</li>
          <li>樣式換成「${G.PET_STYLES[to][0].name}」，顏色花紋保留（之後可以再換外觀）</li>
          <li>屬性、等級、經驗、訓練、能力值、名字、經營特性都不變</li></ul>
        <div class="kv"><span>花費</span><b class="bad">$${cost}</b><span>目前現金</span><b class="${G.S.money < cost ? 'bad' : ''}">${money(G.S.money)}</b></div>
        <div class="brow"><button data-closemodal>取消</button><button class="primary" data-speciesok="${to}" ${G.S.money < cost ? 'disabled' : ''}>確定花 $${cost} 轉換</button></div>`);
      return;
    }
    if (d.speciesok) { closeModal(); UI.look = null; modDone(G.sim.changeSpecies(UI.modPet, d.speciesok), `變成${sp(d.speciesok)}了！`); return; }
    if (d.elok) { closeModal(); modDone(G.sim.changeElement(UI.modPet, d.elok), `改成${G.ELEMENTS[d.elok].name}！`); return; }
    if (d.talok) { closeModal(); modDone(G.sim.changeTalent(UI.modPet, d.talok), `天賦改成「${G.TALENTS[d.talok].name}」！`); return; }
    if (d.train) { modDone(G.sim.train(UI.modPet, d.train), `${G.TRAIN_NAME[d.train]} 訓練完成！`); return; }
  }
  function onChange(e) {
    const s = e.target;
    if (s.id === 'bgmOn') { G.settings.bgmOn = s.checked; saveSettings(); return; }
    if (s.id === 'saveFile') { const f = s.files && s.files[0]; if (f) f.text().then(importCheck); return; }
    if ('troll' in s.dataset) { UI.troll = s.value; return; }
    if (s.dataset.slot != null) {
      const i = +s.dataset.slot, id = s.value === '' ? null : +s.value;
      if (setSlot(i, id)) save();
      renderPanel();
    }
  }

  function tileOf(e) { const w = D.toWorld(e.clientX, e.clientY); return { x: Math.round(w.x), y: Math.round(w.y) }; }
  function onCanvasClick(e) {
    if (!G.S || modalOpen) return;
    if (UI.view === 'map') { if (D.pickAbyssAt(e.clientX, e.clientY)) { UI.rival = 'abyss'; renderPanel(); return; } const r = D.pickRivalAt(e.clientX, e.clientY); if (r) { UI.rival = r.id; renderPanel(); } return; }
    if (UI.view === 'prep' || UI.view === 'aprep') { const c = D.pickCellAt(e.clientX, e.clientY); if (c >= 0) pickModal(c); return; }
    if (UI.view === 'mkt') return;
    if (UI.view !== 'shop') return;
    const t = tileOf(e);
    if (UI.tool && touchUI()) {
      if (t.x < 0 || t.y < 0 || t.x >= G.COLS || t.y >= G.ROWS) return;
      if (UI.pend && UI.pend.x === t.x && UI.pend.y === t.y) commitPend();   // 同一格再點一次＝確定（不能放會跳原因）
      else { pend(t.x, t.y); placebar(); }
      return;
    }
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
    if (UI.view !== 'shop' || !UI.tool || !G.S) return;
    if (e.pointerType === 'touch' || (UI.pend && touchUI())) return;   // 觸控：預覽停在點的那格
    const t = tileOf(e);
    const ok = UI.tool === 'remove' ? !!G.sim.furnAt(t.x, t.y) : G.sim.canPlace(UI.tool, t.x, t.y) === 'ok';
    D.hover = { x: t.x, y: t.y, type: UI.tool, ok };
  }

  function fitStage() {
    const st = $('#stage'), mobile = window.innerWidth <= 820;
    st.classList.toggle('mobile', mobile);
    document.body.classList.toggle('mob', mobile);
    // 手機：四角數據搬到下方面板裡；桌機：放回畫面四角
    const home = mobile ? $('#cgrid') : $('#board');
    ['cTL', 'cTR', 'cBL', 'cBR'].forEach(id => { const el = $('#' + id); if (el.parentNode !== home) home.appendChild(el); });
    const cgHome = mobile ? $('#pscroll') : st;   // 第 28 輪：經營數據開關搬進面板，不佔主畫面
    ['.cgtog', '#cgrid'].forEach(q => { const el = $(q); if (el.parentNode !== cgHome) cgHome.insertBefore(el, mobile ? $('#tabBody') : $('#placebar')); });
    const bd = $('#board');
    if (mobile) {
      const sc = $('#boardScroll');
      if (!sc.clientWidth || !sc.clientHeight) return;
      const want = PZ.want; if (want) PZ.tier = pzTier(want);
      const r = D.layout(sc.clientWidth - 6, sc.clientHeight - 6, true, PZ.tier, false);
      bd.style.width = r.cssW + 'px'; bd.style.height = r.cssH + 'px';
      bd.style.setProperty('--u', r.unit + 'px');
      PZ.bw = r.cssW; PZ.bh = r.cssH; PZ.W = sc.clientWidth; PZ.H = sc.clientHeight;
      if (want) {   // 換畫面時的預設放大（置中）：店面、戰鬥一打開就是大畫面
        PZ.want = 0; PZ.s = Math.max(1, Math.min(want, PZ.H / PZ.bh));
        PZ.x = (PZ.W - PZ.bw * PZ.s) / 2; PZ.y = (PZ.H - PZ.bh * PZ.s) / 2;
      }
      pzApply();
    } else {
      bd.style.transform = '';
      const fill = UI.view === 'map' || UI.view === 'abyss';   // 第 27 輪：深淵也撐滿   // 第 16 輪：桌機世界地圖撐滿
      const r = D.layout(st.clientWidth - (fill ? 16 : 8), st.clientHeight - (fill ? 16 : 8), false, 0, fill);
      bd.style.width = r.cssW + 'px'; bd.style.height = r.cssH + 'px';
      bd.style.setProperty('--u', r.unit + 'px');
    }
    setStH();
  }

  // ---------------- 第 28 輪：手機主畫面——雙指縮放、單指拖曳 ----------------
  const PZ = { s: 1, x: 0, y: 0, bw: 0, bh: 0, W: 0, H: 0, tier: 1, view: null, pts: new Map(), moved: 0, pinch: null, resT: null };
  const PZ_MAX = 4;
  function pzApply() {
    const w = PZ.bw * PZ.s, h = PZ.bh * PZ.s;
    PZ.x = w <= PZ.W ? (PZ.W - w) / 2 : Math.min(0, Math.max(PZ.W - w, PZ.x));
    PZ.y = h <= PZ.H ? (PZ.H - h) / 2 : Math.min(0, Math.max(PZ.H - h, PZ.y));
    $('#board').style.transform = `translate(${PZ.x.toFixed(1)}px,${PZ.y.toFixed(1)}px) scale(${PZ.s.toFixed(3)})`;
    const z0 = $('.zoombtns .z0'); if (z0) z0.hidden = PZ.s <= 1.01;
  }
  function pzZoom(ns, px, py) {
    ns = Math.min(PZ_MAX, Math.max(1, ns));
    const lx = (px - PZ.x) / PZ.s, ly = (py - PZ.y) / PZ.s;
    PZ.s = ns; PZ.x = px - lx * ns; PZ.y = py - ly * ns;
    pzApply();
    clearTimeout(PZ.resT);
    PZ.resT = setTimeout(() => { const t = pzTier(PZ.s); if (t !== PZ.tier) { PZ.tier = t; fitStage(); } }, 250);   // 放大後提高畫布解析度
  }
  const pzTier = s => (s > 2.4 ? 3 : s > 1.4 ? 2 : 1);
  const PZ_DEF = { shop: 1.5, prep: 1.3, battle: 1.3, aprep: 1.3, abyss: 1.2 };
  function pzReset(def) { PZ.s = 1; PZ.tier = 1; PZ.x = PZ.y = 0; PZ.want = def || 0; }
  function pzLocal(e) { const r = $('#boardScroll').getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; }
  function pzBind() {
    const sc = $('#boardScroll'), mob = () => $('#stage').classList.contains('mobile');
    sc.addEventListener('pointerdown', e => {
      if (!mob()) return;
      if (!PZ.pts.size) PZ.moved = 0;
      PZ.pts.set(e.pointerId, pzLocal(e));
      if (PZ.pts.size === 2) {
        const [a, b] = [...PZ.pts.values()];
        PZ.pinch = { d: Math.hypot(a[0] - b[0], a[1] - b[1]) || 1, s: PZ.s };
        PZ.moved = 99;
      }
    });
    sc.addEventListener('pointermove', e => {
      if (!mob() || !PZ.pts.has(e.pointerId)) return;
      const prev = PZ.pts.get(e.pointerId), cur = pzLocal(e);
      PZ.pts.set(e.pointerId, cur);
      if (PZ.pts.size >= 2 && PZ.pinch) {
        const [a, b] = [...PZ.pts.values()];
        const d = Math.hypot(a[0] - b[0], a[1] - b[1]), mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2;
        // 先跟著中點平移，再以中點縮放
        PZ.x += (cur[0] - prev[0]) / 2; PZ.y += (cur[1] - prev[1]) / 2;
        pzZoom(PZ.pinch.s * d / PZ.pinch.d, mx, my);
      } else if (PZ.pts.size === 1) {
        PZ.moved += Math.abs(cur[0] - prev[0]) + Math.abs(cur[1] - prev[1]);
        if (PZ.moved > 8 && PZ.s > 1.01) { PZ.x += cur[0] - prev[0]; PZ.y += cur[1] - prev[1]; pzApply(); }
      }
    });
    const up = e => { PZ.pts.delete(e.pointerId); if (PZ.pts.size < 2) PZ.pinch = null; };
    sc.addEventListener('pointerup', up); sc.addEventListener('pointercancel', up);
    // 拖曳／雙指之後的 click 不算點擊（避免誤放家具、誤選）
    sc.addEventListener('click', e => { if (mob() && PZ.moved > 8) { e.stopPropagation(); e.preventDefault(); } }, true);
    sc.addEventListener('wheel', e => { if (!mob()) return; e.preventDefault(); const [x, y] = pzLocal(e); pzZoom(PZ.s * (e.deltaY < 0 ? 1.15 : 1 / 1.15), x, y); }, { passive: false });
    // 雙擊：放大／還原
    let lastTap = 0;
    sc.addEventListener('pointerup', e => {
      if (!mob() || PZ.moved > 8 || e.pointerType !== 'touch') return;
      const now = performance.now();
      if (now - lastTap < 300 && !(UI.view === 'shop' && UI.tool)) { const [x, y] = pzLocal(e); if (PZ.s > 1.01) { pzReset(); fitStage(); } else pzZoom(2, x, y); lastTap = 0; }
      else lastTap = now;
    });
  }

  // ---------------- 第 28 輪：手機下方面板（拉動調整高度：小／中／大） ----------------
  const SHEETS = ['min', 'half', 'full'];
  function sheetH(k) {
    const vh = window.innerHeight, hud = $('.hud').offsetHeight;
    return k === 'min' ? 132 : k === 'full' ? Math.round((vh - hud) * 0.82) : Math.round((vh - hud) * 0.46);
  }
  function setSheet(k, px) {
    if (k) { G.settings.sheet = k; saveSettings(); }
    const cur = G.settings.sheet || 'min';
    document.documentElement.style.setProperty('--sheetH', (px != null ? px : sheetH(cur)) + 'px');
    const lb = $('#sheetLbl'); if (lb) lb.textContent = cur === 'full' ? '▼ 收起面板' : cur === 'half' ? '▲ 展開　▼ 收小' : '▲ 拉起面板';
    if (px == null) requestAnimationFrame(fitStage);
  }
  const sheetUp = k => { if (SHEETS.indexOf(G.settings.sheet || 'min') < SHEETS.indexOf(k)) setSheet(k); };
  function sheetBind() {
    const bar = $('.sheetbar'); let st = null;
    bar.addEventListener('pointerdown', e => { st = { y: e.clientY, h: $('#panel').offsetHeight, moved: 0 }; bar.setPointerCapture(e.pointerId); });
    bar.addEventListener('pointermove', e => {
      if (!st) return;
      st.moved = Math.max(st.moved, Math.abs(e.clientY - st.y));
      if (st.moved > 6) setSheet(null, Math.max(sheetH('min'), Math.min(sheetH('full'), st.h - (e.clientY - st.y))));
    });
    bar.addEventListener('pointerup', e => {
      if (!st) return;
      const h = st.h - (e.clientY - st.y), moved = st.moved; st = null;
      if (moved <= 6) { const i = SHEETS.indexOf(G.settings.sheet || 'min'); setSheet(SHEETS[(i + 1) % 3]); return; }
      setSheet(SHEETS.slice().sort((a, b) => Math.abs(sheetH(a) - h) - Math.abs(sheetH(b) - h))[0]);
    });
    bar.addEventListener('pointercancel', () => { st = null; setSheet(); });
  }
  let stH = -1;
  function setStH() {   // 手機懸浮店面的高度：分頁列黏在它下面
    const st = $('#stage'), h = st.classList.contains('mobile') && st.classList.contains('float') ? st.offsetHeight : 0;
    if (h !== stH) { stH = h; document.documentElement.style.setProperty('--stH', h + 'px'); }
  }

  // ---------------- 主迴圈 ----------------
  let last = performance.now(), dynT = 0, saveT = 0, abyssSt = null;
  function frame(now) {
    const dt = Math.min(0.1, (now - last) / 1000); last = now;
    if (G.S && !modalOpen) {
      let rem = dt * UI.speed;
      while (rem > 1e-6) { const h = Math.min(0.05, rem); G.sim.step(h); rem -= h; }
    }
    if (G.S) {
      if (UI.view === 'shop' || UI.view === 'mkt') D.render(now);
      else if (UI.view === 'map') D.renderMap(now, UI.rival);
      else if (UI.view === 'prep' || UI.view === 'aprep') D.renderBattle(now, prepScene());
      else if (UI.view === 'abyss') {
        if (G.abyss.run) { G.abyss.step(Math.min(0.1, dt) * UI.speed); D.renderAbyss(now, G.abyss.run); }
        const st = G.abyss.run && G.abyss.run.state;
        if (st !== abyssSt) { abyssSt = st; renderPanel(); save(); }   // 清空／全滅：更新側欄＋主畫面按鈕、存檔（獎金已入帳）
      }
      else if (BP) { stepBattle(dt); D.renderBattle(now, battleScene()); }
    }
    hud(); cam(dt);
    dynT += dt; saveT += dt;
    if (dynT > 0.3 && G.S) { dynT = 0; dynUpdate(); }
    if (saveT > 5) { saveT = 0; save(); }
    requestAnimationFrame(frame);
  }

  function init() {
    $('#stage').style.setProperty('--space', `url(${D.spaceBg()})`);
    document.addEventListener('click', onClick);
    document.addEventListener('change', onChange);
    document.addEventListener('input', e => {
      if (e.target.id === 'ownerName') { const el = $('#ownerPrev'); if (el) el.textContent = e.target.value.trim() || MeowI18n.t('店長'); return; }
      if (e.target.id !== 'bgmVol') return;
      G.settings.bgmVol = +e.target.value; $('#bgmVolN').textContent = e.target.value; saveSettings();
    });
    // 點 modal 外面的暗處關掉（開店畫面除外：一定要選陣營）
    $('#modal').addEventListener('click', e => { if (e.target.id === 'modal' && G.S && !$('#modalBody .fgrid') && !$('#modalBody [data-ownerok]')) closeModal(); });
    const cv = $('#cv');
    D.init(cv);
    cv.addEventListener('click', onCanvasClick); // 用 click：手機滑動畫面時不會誤觸
    cv.addEventListener('pointermove', onCanvasMove);
    cv.addEventListener('pointerleave', e => { if (UI.tool && !UI.pend && e.pointerType !== 'touch') D.hover = null; });   // 觸控：手指離開不清掉預覽
    window.addEventListener('resize', () => { setSheet(); fitStage(); });
    pzBind(); sheetBind(); setSheet();
    if (window.ResizeObserver) { let t = null; new ResizeObserver(() => { clearTimeout(t); t = setTimeout(fitStage, 60); }).observe($('#boardScroll')); }
    document.addEventListener('keydown', e => {
      if (['SELECT', 'TEXTAREA', 'INPUT'].includes(e.target.tagName) && e.target.id !== 'rename') return;
      if (e.target.id === 'rename') { if (e.key === 'Enter') { const b = document.querySelector('[data-rename]'); if (b) b.click(); } return; }
      if (e.key === 'Escape') setTool(null);
      if (e.key === ' ' && !modalOpen) { UI.speed = UI.speed ? 0 : 1; e.preventDefault(); }
    });
    window.addEventListener('beforeunload', save);
    document.addEventListener('visibilitychange', () => { if (document.hidden) save(); });
    // 第 23 輪：試營運階段變化
    G.on('tut', n => {
      toast(n === 2 ? '🎉 試營運成功！點「建造」看看' : n === 3 ? '「員工」「招募」開放了！' : '🎉 全部功能開放：收購戰鬥、行銷投放、貓狗改造、財報');
      save(); renderPanel();
    });
    // 打烊：不跳視窗，直接記進財報
    G.on('dayEnd', rec => {
      save();
      toast(`第 ${rec.day} 天結算：淨利 ${money(rec.net)}${rec.rivalHit ? `，行銷打掉對手 $${rec.rivalHit}` : ''}（看「財報」）`);
      if ((UI.view === 'shop' && (UI.tab === 'fin' || UI.tab === 'hire')) || UI.view === 'mkt' || UI.view === 'map') renderPanel();
    });
    $('[data-settings]').innerHTML = `${ic('gear')} 設定`;
    // 點左上店名（玩家名稱）→ 斗內作者視窗
    $('.brand').addEventListener('click', () => {
      if (!G.DONATE_URL || !G.S) return;
      modal(`<div class="mhead"><h2>支持作者</h2><button class="sm" data-closemodal>關閉</button></div>
        <p>喜歡這款遊戲的話，請作者喝一杯養樂多，繼續支持創作開發！</p>
        <a class="donate" href="${G.DONATE_URL}" target="_blank" rel="noopener noreferrer">PayPal 斗內作者</a>${G.OTHER_GAMES}`);
    });
    $('#hCoin').src = D.iconURL('coin', 2); $('#hStar').src = D.iconURL('star', 2);
    applyCg();
    if (loadSave()) { renderPanel(); setBrand(); if (!G.S.owner) askOwner(); }   // 舊存檔沒有店主名字：補問一次
    else showStart();
    if (G.BGM) G.BGM.init();
    requestAnimationFrame(frame);
  }
  init();
})();
