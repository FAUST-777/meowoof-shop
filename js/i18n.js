// 貓狗店 2 語言選單與介面翻譯
(function () {
  'use strict';
  const STORE = 'meowoof_lang';
  const maps = {
    'zh-Hans': {
      '喵汪星人吸貓擼狗店':'喵汪星人撸猫撸狗店','店面':'店面','收購戰鬥':'收购战斗','行銷投放':'营销投放','貓狗改造':'猫狗改造',
      '店況':'店况','建造':'建造','員工':'员工','招募':'招募','財報':'财报','設定':'设置','經營數據':'经营数据',
      '第':'第','天':'天','暫停（空白鍵）':'暂停（空格键）','縮小':'缩小','放大':'放大','看全部':'查看全部',
      '金流':'现金流','現金':'现金','今日營收':'今日营收','今日戰鬥':'今日战斗','今日支出':'今日支出','預估淨利':'预计净利',
      '成本':'成本','每日薪水':'每日薪水','家具資產':'家具资产','累計支出':'累计支出','營運':'运营','日均賺':'日均赚','昨日淨利':'昨日净利','平均客單':'平均客单','分店日收':'分店日收',
      '評價':'评价','店內客人':'店内客人','等待／排隊':'等待／排队','今日服務':'今日服务','廣告':'广告',
      '怎麼玩':'怎么玩','店長提醒':'店长提醒','一切順利！':'一切顺利！','新店試營運':'新店试营业',
      '建構模式':'建造模式','進入建構模式':'进入建造模式','結束建構，開門營業':'结束建造，开门营业','擺家具':'摆放家具','取消':'取消','拆除（退一半錢）':'拆除（退一半钱）',
      '店面裝潢':'店面装修','恢復預設':'恢复默认','基本':'基本','北歐':'北欧','蒸氣':'蒸汽','科技':'科技','古典':'古典',
      '招募新夥伴':'招募新伙伴','換一批':'换一批','免費':'免费','聘用':'聘用','解僱':'解雇','服務':'服务','結帳':'结账',
      '摸摸力':'撸宠力','體力':'体力','恢復':'恢复','無特技':'无特技','薪水':'薪水','疲勞':'疲劳',
      '音樂':'音乐','背景音樂':'背景音乐','音量':'音量','支持作者':'支持作者','PayPal 斗內作者':'PayPal 赞助作者','作者聯絡信箱':'作者联系邮箱',
      '存檔':'存档','下載存檔檔案':'下载存档文件','複製存檔代碼':'复制存档代码','匯入（換裝置）':'导入（更换设备）',
      '選擇存檔檔案':'选择存档文件','讀取代碼':'读取代码','確定匯入':'确定导入','神秘模式':'神秘模式','啟動':'启动',
      '重置遊戲':'重置游戏','重置遊戲紀錄':'重置游戏记录','關閉':'关闭','確定':'确定','返回':'返回','繼續':'继续',
      '選擇你的陣營':'选择你的阵营','店主名字':'店主名字','開張！':'开张！','喵星聯邦':'喵星联邦','汪星帝國':'汪星帝国','毛球同盟':'毛球同盟',
      '世界地圖':'世界地图','挑戰':'挑战','已收購':'已收购','南極深淵':'南极深渊','開始挑戰':'开始挑战','戰鬥':'战斗','勝利':'胜利','失敗':'失败','退出':'退出',
      '我方':'我方','敵方':'敌方','回合':'回合','技能':'技能','天賦':'天赋','等級':'等级','攻':'攻','防':'防',
      '行銷':'营销','投放廣告':'投放广告','貓狗改造所':'猫狗改造所','改名':'改名','訓練':'训练','換裝':'换装',
      '語言':'语言','請選擇語言':'请选择语言','載入中…':'加载中…','已儲存':'已保存','錢不夠':'钱不够'
    },
    en: {
      '喵汪星人吸貓擼狗店':'MeowWoof Petting Shop','店面':'Shop','收購戰鬥':'Takeover Battle','行銷投放':'Marketing','貓狗改造':'Pet Training',
      '店況':'Overview','建造':'Build','員工':'Staff','招募':'Hire','財報':'Finances','設定':'Settings','經營數據':'Business Data',
      '第':'Day','天':'','暫停（空白鍵）':'Pause (Space)','縮小':'Zoom out','放大':'Zoom in','看全部':'Fit all',
      '金流':'Cash Flow','現金':'Cash','今日營收':'Revenue Today','今日戰鬥':'Battle Today','今日支出':'Spending Today','預估淨利':'Estimated Net',
      '成本':'Costs','每日薪水':'Daily Wages','家具資產':'Furniture Assets','累計支出':'Total Spending','營運':'Operations','日均賺':'Daily Average','昨日淨利':'Yesterday Net','平均客單':'Average Ticket','分店日收':'Branch Income',
      '評價':'Rating','店內客人':'Customers','等待／排隊':'Waiting / Queue','今日服務':'Served Today','廣告':'Ads',
      '怎麼玩':'How to Play','店長提醒':'Manager Notes','一切順利！':'Everything is running smoothly!','新店試營運':'Trial Opening',
      '建構模式':'Build Mode','進入建構模式':'Enter Build Mode','結束建構，開門營業':'Finish Building and Open','擺家具':'Place Furniture','取消':'Cancel','拆除（退一半錢）':'Remove (50% refund)',
      '店面裝潢':'Shop Interior','恢復預設':'Restore Defaults','基本':'Basic','北歐':'Nordic','蒸氣':'Steampunk','科技':'Futuristic','古典':'Classic',
      '招募新夥伴':'Recruit New Staff','換一批':'Reroll','免費':'Free','聘用':'Hire','解僱':'Dismiss','服務':'Service','結帳':'Cashier',
      '摸摸力':'Petting','體力':'Stamina','恢復':'Recovery','無特技':'No Trait','薪水':'Wage','疲勞':'Fatigue',
      '音樂':'Music','背景音樂':'Background Music','音量':'Volume','支持作者':'Support the Creator','PayPal 斗內作者':'Support via PayPal','作者聯絡信箱':'Creator Contact Email',
      '存檔':'Save Data','下載存檔檔案':'Download Save File','複製存檔代碼':'Copy Save Code','匯入（換裝置）':'Import (New Device)',
      '選擇存檔檔案':'Choose Save File','讀取代碼':'Read Code','確定匯入':'Confirm Import','神秘模式':'Secret Mode','啟動':'Activate',
      '重置遊戲':'Reset Game','重置遊戲紀錄':'Reset Game Data','關閉':'Close','確定':'Confirm','返回':'Back','繼續':'Continue',
      '選擇你的陣營':'Choose Your Faction','店主名字':'Owner Name','開張！':'Open Shop!','喵星聯邦':'Meow Federation','汪星帝國':'Woof Empire','毛球同盟':'Fluff Alliance',
      '世界地圖':'World Map','挑戰':'Challenge','已收購':'Acquired','南極深淵':'Antarctic Abyss','開始挑戰':'Start Challenge','戰鬥':'Battle','勝利':'Victory','失敗':'Defeat','退出':'Exit',
      '我方':'Allies','敵方':'Enemies','回合':'Turn','技能':'Skill','天賦':'Talent','等級':'Level','攻':'ATK','防':'DEF',
      '行銷':'Marketing','投放廣告':'Run Ad','貓狗改造所':'Pet Lab','改名':'Rename','訓練':'Train','換裝':'Outfit',
      '語言':'Language','請選擇語言':'Choose Language','載入中…':'Loading…','已儲存':'Saved','錢不夠':'Not enough money'
    },
    ja: {
      '喵汪星人吸貓擼狗店':'ニャンワン星人ふれあいショップ','店面':'店舗','收購戰鬥':'買収バトル','行銷投放':'マーケティング','貓狗改造':'ペット育成',
      '店況':'店舗情報','建造':'建築','員工':'スタッフ','招募':'採用','財報':'収支報告','設定':'設定','經營數據':'経営データ',
      '第':'第','天':'日目','暫停（空白鍵）':'一時停止（スペース）','縮小':'縮小','放大':'拡大','看全部':'全体表示',
      '金流':'キャッシュフロー','現金':'所持金','今日營收':'本日の売上','今日戰鬥':'本日のバトル','今日支出':'本日の支出','預估淨利':'予想純利益',
      '成本':'コスト','每日薪水':'日給','家具資產':'家具資産','累計支出':'累計支出','營運':'運営','日均賺':'日平均利益','昨日淨利':'昨日の純利益','平均客單':'平均客単価','分店日收':'支店日収',
      '評價':'評価','店內客人':'店内のお客','等待／排隊':'待機／行列','今日服務':'本日の接客','廣告':'広告',
      '怎麼玩':'遊び方','店長提醒':'店長へのお知らせ','一切順利！':'順調です！','新店試營運':'新店舗お試し営業',
      '建構模式':'建築モード','進入建構模式':'建築モードに入る','結束建構，開門營業':'建築を終了して営業開始','擺家具':'家具を配置','取消':'キャンセル','拆除（退一半錢）':'撤去（半額返金）',
      '店面裝潢':'店舗内装','恢復預設':'初期設定に戻す','基本':'基本','北歐':'北欧','蒸氣':'スチーム','科技':'未来','古典':'クラシック',
      '招募新夥伴':'新しい仲間を採用','換一批':'候補を更新','免費':'無料','聘用':'採用','解僱':'解雇','服務':'接客','結帳':'会計',
      '摸摸力':'ふれあい力','體力':'スタミナ','恢復':'回復','無特技':'特技なし','薪水':'給料','疲勞':'疲労',
      '音樂':'音楽','背景音樂':'BGM','音量':'音量','支持作者':'作者を応援','PayPal 斗內作者':'PayPalで作者を応援','作者聯絡信箱':'作者への連絡メール',
      '存檔':'セーブ','下載存檔檔案':'セーブファイルをダウンロード','複製存檔代碼':'セーブコードをコピー','匯入（換裝置）':'インポート（端末移行）',
      '選擇存檔檔案':'セーブファイルを選択','讀取代碼':'コードを読み込む','確定匯入':'インポートする','神秘模式':'シークレットモード','啟動':'起動',
      '重置遊戲':'ゲームをリセット','重置遊戲紀錄':'ゲームデータをリセット','關閉':'閉じる','確定':'決定','返回':'戻る','繼續':'続ける',
      '選擇你的陣營':'陣営を選択','店主名字':'オーナー名','開張！':'オープン！','喵星聯邦':'ニャン星連邦','汪星帝國':'ワン星帝国','毛球同盟':'モフモフ同盟',
      '世界地圖':'ワールドマップ','挑戰':'挑戦','已收購':'買収済み','南極深淵':'南極アビス','開始挑戰':'挑戦開始','戰鬥':'バトル','勝利':'勝利','失敗':'敗北','退出':'退出',
      '我方':'味方','敵方':'敵','回合':'ターン','技能':'スキル','天賦':'才能','等級':'レベル','攻':'攻撃','防':'防御',
      '行銷':'マーケティング','投放廣告':'広告を出す','貓狗改造所':'ペット育成所','改名':'名前変更','訓練':'訓練','換裝':'着せ替え',
      '語言':'言語','請選擇語言':'言語を選択','載入中…':'読み込み中…','已儲存':'保存しました','錢不夠':'お金が足りません'
    },
    ko: {
      '喵汪星人吸貓擼狗店':'야옹멍멍 외계인 쓰담숍','店面':'매장','收購戰鬥':'인수 전투','行銷投放':'마케팅','貓狗改造':'펫 육성',
      '店況':'매장 현황','建造':'건설','員工':'직원','招募':'채용','財報':'재무 보고','設定':'설정','經營數據':'경영 데이터',
      '第':'제','天':'일','暫停（空白鍵）':'일시정지(스페이스)','縮小':'축소','放大':'확대','看全部':'전체 보기',
      '金流':'현금 흐름','現金':'보유 현금','今日營收':'오늘 매출','今日戰鬥':'오늘 전투','今日支出':'오늘 지출','預估淨利':'예상 순이익',
      '成本':'비용','每日薪水':'일일 급여','家具資產':'가구 자산','累計支出':'누적 지출','營運':'운영','日均賺':'일평균 수익','昨日淨利':'어제 순이익','平均客單':'평균 객단가','分店日收':'지점 일수익',
      '評價':'평점','店內客人':'매장 손님','等待／排隊':'대기／줄서기','今日服務':'오늘 응대','廣告':'광고',
      '怎麼玩':'게임 방법','店長提醒':'점장 알림','一切順利！':'모두 순조로워요!','新店試營運':'신규 매장 시범 운영',
      '建構模式':'건설 모드','進入建構模式':'건설 모드 시작','結束建構，開門營業':'건설 종료 후 영업 시작','擺家具':'가구 배치','取消':'취소','拆除（退一半錢）':'철거(절반 환불)',
      '店面裝潢':'매장 인테리어','恢復預設':'기본값 복원','基本':'기본','北歐':'북유럽','蒸氣':'스팀','科技':'미래','古典':'클래식',
      '招募新夥伴':'새 동료 채용','換一批':'후보 새로고침','免費':'무료','聘用':'채용','解僱':'해고','服務':'서비스','結帳':'계산',
      '摸摸力':'쓰담 능력','體力':'체력','恢復':'회복','無特技':'특기 없음','薪水':'급여','疲勞':'피로',
      '音樂':'음악','背景音樂':'배경 음악','音量':'음량','支持作者':'제작자 후원','PayPal 斗內作者':'PayPal로 제작자 후원','作者聯絡信箱':'제작자 이메일',
      '存檔':'저장','下載存檔檔案':'저장 파일 다운로드','複製存檔代碼':'저장 코드 복사','匯入（換裝置）':'가져오기(기기 이동)',
      '選擇存檔檔案':'저장 파일 선택','讀取代碼':'코드 읽기','確定匯入':'가져오기 확인','神秘模式':'시크릿 모드','啟動':'시작',
      '重置遊戲':'게임 초기화','重置遊戲紀錄':'게임 기록 초기화','關閉':'닫기','確定':'확인','返回':'뒤로','繼續':'계속',
      '選擇你的陣營':'진영 선택','店主名字':'점주 이름','開張！':'오픈!','喵星聯邦':'야옹 연방','汪星帝國':'멍멍 제국','毛球同盟':'복슬복슬 동맹',
      '世界地圖':'세계 지도','挑戰':'도전','已收購':'인수 완료','南極深淵':'남극 심연','開始挑戰':'도전 시작','戰鬥':'전투','勝利':'승리','失敗':'패배','退出':'나가기',
      '我方':'아군','敵方':'적군','回合':'턴','技能':'스킬','天賦':'재능','等級':'레벨','攻':'공격','防':'방어',
      '行銷':'마케팅','投放廣告':'광고 집행','貓狗改造所':'펫 육성소','改名':'이름 변경','訓練':'훈련','換裝':'꾸미기',
      '語言':'언어','請選擇語言':'언어 선택','載入中…':'불러오는 중…','已儲存':'저장되었습니다','錢不夠':'돈이 부족합니다'
    }
  };
  const locales = ['zh-Hant', 'zh-Hans', 'ja', 'en', 'ko'];
  let lang = localStorage.getItem(STORE) || 'zh-Hant';
  if (!locales.includes(lang)) lang = 'zh-Hant';
  const originalText = new WeakMap();
  const originalAttrs = new WeakMap();
  const attrs = ['title', 'placeholder', 'aria-label', 'alt'];
  const rx = {
    ja: [[/第 (\d+) 天/g,'$1日目'],[/員工 (\d+) 隻/g,'スタッフ $1匹'],[/客人/g,'お客'],[/收購/g,'買収'],[/等待/g,'待機'],[/排隊/g,'行列']],
    ko: [[/第 (\d+) 天/g,'$1일차'],[/員工 (\d+) 隻/g,'직원 $1마리'],[/客人/g,'손님'],[/收購/g,'인수'],[/等待/g,'대기'],[/排隊/g,'줄서기']]
  };
  const han = /\p{Script=Han}/u;
  const english = Object.assign(Object.create(null), maps.en, window.MeowEnglish);
  const escape = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const patterns = Object.entries(english).filter(([key]) => key.includes('§')).map(([key, value]) => {
    const parts = key.split('§');
    return { key, value, anchor: parts.reduce((best, part) => part.length > best.length ? part : best, ''),
      re: new RegExp('^' + parts.map(escape).join('(.*?)') + '$') };
  }).sort((a, b) => b.key.replace(/§/g, '').length - a.key.replace(/§/g, '').length);
  const enCache = new Map();

  function toEnglish(core) {
    if (!han.test(core)) return core;
    if (Object.hasOwn(english, core)) return english[core];
    if (enCache.has(core)) return enCache.get(core);
    let out;
    for (const { anchor, re, value } of patterns) {
      if (!core.includes(anchor)) continue;
      const match = re.exec(core);
      if (!match) continue;
      out = value.replace(/§(\d+)§/g, (_, index) => toEnglish(match[Number(index) + 1]));
      break;
    }
    if (out === undefined && core.startsWith('：')) {
      out = ': ' + toEnglish(core.slice(1).trim());
    }
    if (out === undefined) {
      // Some renderers concatenate battle events or put emphasis inside a sentence.
      out = core.replace(/[\p{Script=Han}]+(?:[，。！？、：／（）][\p{Script=Han}]+)*/gu, run => {
        if (Object.hasOwn(english, run)) return english[run];
        return run.replace(/\p{Script=Han}+/gu, part => Object.hasOwn(english, part) ? english[part] : part);
      });
    }
    if (enCache.size >= 1000) enCache.clear();
    enCache.set(core, out);
    return out;
  }
  function translateText(text, target = lang) {
    if (target === 'zh-Hant' || typeof text !== 'string' || !text.trim()) return text;
    const lead = text.match(/^\s*/)[0], tail = text.match(/\s*$/)[0];
    const core = text.trim().replace(/\s+/g, ' ');
    let out = target === 'en' ? toEnglish(core) : maps[target]?.[core] ?? core;
    for (const [pattern, value] of rx[target] || []) out = out.replace(pattern, value);
    return lead + out + tail;
  }

  function updateText(node) {
    if (!node.parentElement || node.parentElement.closest('script,style,#langSelect,textarea,[data-i18n-ignore]')) return;
    const last = originalText.get(node);
    const source = last && node.data === last.display ? last.source : node.data;
    if (!han.test(source)) return;
    const display = translateText(source);
    originalText.set(node, { source, display });
    if (node.data !== display) node.data = display;
  }
  function updateAttr(el, attr) {
    if (el.closest('[data-i18n-ignore]')) return;
    const value = el.getAttribute(attr);
    if (value === null) { originalAttrs.get(el)?.delete(attr); return; }
    const memo = originalAttrs.get(el) || new Map();
    const last = memo.get(attr);
    const source = last && value === last.display ? last.source : value;
    if (!han.test(source)) { memo.delete(attr); return; }
    const display = translateText(source);
    memo.set(attr, { source, display });
    originalAttrs.set(el, memo);
    if (display !== value) el.setAttribute(attr, display);
  }
  const attrSelector = attrs.map(a => '[' + a + ']').join(',');
  function walk(root) {
    if (root.nodeType === Node.TEXT_NODE) { updateText(root); return; }
    if (root.nodeType !== Node.ELEMENT_NODE) return;
    if (root.matches('#langSelect')) root.value = lang;
    for (const select of root.querySelectorAll('#langSelect')) select.value = lang;
    for (const attr of attrs) if (root.hasAttribute(attr)) updateAttr(root, attr);
    for (const el of root.querySelectorAll(attrSelector)) {
      for (const attr of attrs) if (el.hasAttribute(attr)) updateAttr(el, attr);
    }
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) updateText(walker.currentNode);
  }
  function shopTitle(owner) {
    if (!owner) return translateText('喵汪星人吸貓擼狗店');
    return lang === 'en' ? owner + '’s Petting Shop' : owner + ' 的吸貓擼狗店';
  }
  function apply() {
    document.documentElement.lang = lang;
    walk(document.body);
    document.title = shopTitle(window.G?.S?.owner);
    const brand = document.querySelector('.brand');
    if (brand) brand.textContent = document.title;
    const owner = document.querySelector('#ownerPrev');
    if (owner) owner.textContent = document.querySelector('#ownerName')?.value.trim() || translateText('店長');
  }
  function setLang(value) {
    if (!locales.includes(value)) return;
    lang = value;
    localStorage.setItem(STORE, value);
    apply();
  }
  document.addEventListener('change', e => { if (e.target.id === 'langSelect') setLang(e.target.value); });
  const observer = new MutationObserver(records => {
    const added = new Set();
    for (const record of records) {
      if (record.type === 'characterData') updateText(record.target);
      else if (record.type === 'attributes') updateAttr(record.target, record.attributeName);
      else for (const node of record.addedNodes) if (node.isConnected) added.add(node);
    }
    for (const node of added) walk(node);
  });
  function init() {
    apply();
    observer.observe(document.body, { childList: true, characterData: true, attributes: true, attributeFilter: attrs, subtree: true });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
  window.MeowI18n = { setLang, get lang() { return lang; }, apply, t: translateText, shopTitle };
})();
