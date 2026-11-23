// 喵汪星人吸貓擼狗店：語言選單與介面翻譯
(function () {
  'use strict';
  const STORE = 'meowoof_lang';
  const locales = ['zh-Hant', 'zh-Hans', 'ja', 'en', 'ko'];
  let lang = localStorage.getItem(STORE) || 'zh-Hant';
  if (!locales.includes(lang)) lang = 'zh-Hant';
  const originalText = new WeakMap();
  const originalAttrs = new WeakMap();
  const attrs = ['title', 'placeholder', 'aria-label', 'alt'];
  const han = /\p{Script=Han}/u;
  const escape = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const catalogs = Object.fromEntries(Object.entries(window.MeowLocales).map(([locale, words]) => {
    const patterns = Object.entries(words).filter(([key]) => key.includes('§')).map(([key, value]) => {
      const parts = key.split('§');
      return { key, value, anchor: parts.reduce((best, part) => part.length > best.length ? part : best, ''),
        re: new RegExp('^' + parts.map(escape).join('(.*?)') + '$') };
    }).sort((a, b) => b.key.replace(/§/g, '').length - a.key.replace(/§/g, '').length);
    return [locale, { words, patterns, cache: new Map() }];
  }));

  function translateCore(core, catalog, target) {
    if (!han.test(core)) return core;
    const { words, patterns, cache } = catalog;
    if (Object.hasOwn(words, core)) return words[core];
    if (cache.has(core)) return cache.get(core);
    let out;
    for (const { anchor, re, value } of patterns) {
      if (!core.includes(anchor)) continue;
      const match = re.exec(core);
      if (!match) continue;
      out = value.replace(/§(\d+)§/g, (_, index) => translateCore(match[Number(index) + 1], catalog, target));
      break;
    }
    if (out === undefined && core.startsWith('：')) {
      out = (target === 'zh-Hans' ? '：' : ': ') + translateCore(core.slice(1).trim(), catalog, target);
    }
    if (out === undefined) {
      // Some renderers join log entries or place emphasis inside a sentence.
      out = core.replace(/[\p{Script=Han}]+(?:[，。！？、：／（）][\p{Script=Han}]+)*/gu, run => {
        if (Object.hasOwn(words, run)) return words[run];
        return run.replace(/\p{Script=Han}+/gu, part => Object.hasOwn(words, part) ? words[part] : part);
      });
    }
    if (cache.size >= 1000) cache.clear();
    cache.set(core, out);
    return out;
  }
  function translateText(text, target = lang) {
    const catalog = catalogs[target];
    if (!catalog || typeof text !== 'string' || !text.trim()) return text;
    const lead = text.match(/^\s*/)[0], tail = text.match(/\s*$/)[0];
    const core = text.trim().replace(/\s+/g, ' ');
    return lead + translateCore(core, catalog, target) + tail;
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
    const labels = { 'zh-Hans': ' 的撸猫撸狗店', en: '’s Petting Shop', ja: 'のふれあいショップ', ko: '의 반려동물 카페' };
    return owner + (labels[lang] || ' 的吸貓擼狗店');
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
