// ===== 主题切换 =====
  const appVersion = document.getElementById('appVersion');
  const backToTop = document.getElementById('backToTop');
  const manifestVersion = typeof chrome !== 'undefined' && chrome.runtime?.getManifest
    ? chrome.runtime.getManifest().version
    : '';
  if (appVersion && manifestVersion) appVersion.textContent = `v${manifestVersion}`;

  const themeToggle = document.getElementById('themeToggle');
  const uiThemeStorageKey = 'bt_ui_theme';
  function loadUiTheme() {
    try {
      const saved = localStorage.getItem(uiThemeStorageKey);
      if (saved === 'dark' || saved === 'light') return saved;
    } catch {
      // Continue with the system preference when storage is unavailable.
    }
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }
  function applyUiTheme(theme) {
    const normalized = theme === 'dark' ? 'dark' : 'light';
    document.body.setAttribute('data-theme', normalized);
    themeToggle.setAttribute('aria-pressed', String(normalized === 'dark'));
    themeToggle.setAttribute('aria-label', t(normalized === 'dark' ? 'action.themeToLight' : 'action.themeToDark'));
  }
  // Shared, select-only comboboxes. Native selects retain the existing value/change contract,
  // but are hidden and never open a platform menu. Lists stay inside their modal's focus scope.
  let openCustomSelect = null;
  const customSelects = new Map();
  function closeCustomSelect(restoreFocus = false) {
    if (!openCustomSelect) return;
    const { trigger, menu } = openCustomSelect;
    openCustomSelect = null;
    menu.hidden = true;
    trigger.setAttribute('aria-expanded', 'false');
    trigger.removeAttribute('aria-activedescendant');
    if (restoreFocus) trigger.focus();
  }
  function syncCustomSelect(select) { customSelects.get(select)?.sync(); }
  document.querySelectorAll('select[data-custom-select]').forEach(select => {
    const trigger = document.createElement('button');
    trigger.type = 'button';
    trigger.id = `${select.id}Trigger`;
    trigger.className = 'custom-select-trigger';
    trigger.setAttribute('role', 'combobox');
    trigger.setAttribute('aria-haspopup', 'listbox');
    trigger.setAttribute('aria-expanded', 'false');
    trigger.innerHTML = '<span></span><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>';
    const label = select.labels[0];
    if (label) {
      label.id ||= `${select.id}Label`;
      trigger.setAttribute('aria-labelledby', label.id);
      label.addEventListener('click', event => { event.preventDefault(); trigger.focus(); });
    }
    const description = select.getAttribute('aria-describedby');
    if (description) trigger.setAttribute('aria-describedby', description);
    const menu = document.createElement('div');
    menu.id = `${select.id}Listbox`;
    menu.className = 'custom-select-menu';
    menu.setAttribute('role', 'listbox');
    if (label) menu.setAttribute('aria-labelledby', label.id);
    menu.hidden = true;
    trigger.setAttribute('aria-controls', menu.id);
    select.hidden = true;
    select.after(trigger);
    select.closest('[role="dialog"]').append(menu);
    let activeIndex = -1;
    let search = '';
    let searchTime = 0;
    const options = () => [...select.options];
    const enabled = () => options().map((option, index) => option.disabled ? -1 : index).filter(index => index >= 0);
    const position = () => {
      const rect = trigger.getBoundingClientRect();
      const width = Math.min(rect.width, window.innerWidth - 16);
      const below = window.innerHeight - rect.bottom - 14;
      const above = rect.top - 14;
      const upwards = below < Math.min(menu.scrollHeight, 240) && above > below;
      menu.style.width = `${width}px`;
      menu.style.maxHeight = `${Math.max(44, Math.min(280, upwards ? above : below))}px`;
      menu.style.left = `${Math.max(8, Math.min(rect.left, window.innerWidth - width - 8))}px`;
      menu.style.top = `${upwards ? Math.max(8, rect.top - menu.offsetHeight - 6) : rect.bottom + 6}px`;
    };
    const highlight = index => {
      activeIndex = index;
      [...menu.children].forEach((item, i) => item.classList.toggle('is-active', i === index));
      if (index < 0) return;
      const item = menu.children[index];
      trigger.setAttribute('aria-activedescendant', item.id);
      if (item.offsetTop < menu.scrollTop) menu.scrollTop = item.offsetTop;
      else if (item.offsetTop + item.offsetHeight > menu.scrollTop + menu.clientHeight) menu.scrollTop = item.offsetTop + item.offsetHeight - menu.clientHeight;
    };
    const sync = () => {
      trigger.firstElementChild.textContent = select.selectedOptions[0]?.textContent || '';
      trigger.disabled = select.disabled;
      menu.replaceChildren(...options().map((option, index) => {
        const item = document.createElement('div');
        item.id = `${menu.id}-${index}`;
        item.className = 'custom-select-option';
        item.dataset.index = index;
        item.setAttribute('role', 'option');
        item.setAttribute('aria-selected', String(option.selected));
        item.setAttribute('aria-disabled', String(option.disabled));
        item.textContent = option.textContent;
        return item;
      }));
      if (openCustomSelect?.trigger === trigger) {
        if (select.disabled || !trigger.getClientRects().length) closeCustomSelect();
        else { position(); highlight(activeIndex); }
      }
    };
    const open = () => {
      closeCustomSelect();
      sync();
      menu.hidden = false;
      openCustomSelect = { trigger, menu, position };
      trigger.setAttribute('aria-expanded', 'true');
      position();
      highlight(select.selectedIndex >= 0 && !select.options[select.selectedIndex].disabled ? select.selectedIndex : (enabled()[0] ?? -1));
    };
    const choose = index => {
      if (!select.options[index] || select.options[index].disabled) return;
      const changed = select.selectedIndex !== index;
      closeCustomSelect(true);
      select.selectedIndex = index;
      if (changed) select.dispatchEvent(new Event('change', { bubbles: true }));
      sync(); // Also reflect business validation/rollback from the existing change handler.
    };
    trigger.addEventListener('click', () => openCustomSelect?.trigger === trigger ? closeCustomSelect(true) : open());
    trigger.addEventListener('keydown', event => {
      const isOpen = openCustomSelect?.trigger === trigger;
      if (event.key === 'Escape' && isOpen) {
        event.preventDefault(); event.stopPropagation(); closeCustomSelect(true); return;
      }
      if (event.key === 'Tab') { closeCustomSelect(); return; }
      if (['Enter', ' '].includes(event.key)) {
        event.preventDefault();
        if (isOpen) choose(activeIndex); else open();
        return;
      }
      if (['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) {
        event.preventDefault();
        if (!isOpen) open();
        const indices = enabled();
        if (event.key === 'Home') highlight(indices[0] ?? -1);
        else if (event.key === 'End') highlight(indices.at(-1) ?? -1);
        else if (isOpen && indices.length) highlight(indices[(indices.indexOf(activeIndex) + (event.key === 'ArrowDown' ? 1 : -1) + indices.length) % indices.length]);
        return;
      }
      if (event.key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey) {
        event.preventDefault();
        search = Date.now() - searchTime > 700 ? event.key : search + event.key;
        searchTime = Date.now();
        if (!isOpen) open();
        const match = enabled().find(index => select.options[index].textContent.toLocaleLowerCase().startsWith(search.toLocaleLowerCase()));
        if (match !== undefined) highlight(match);
      }
    });
    menu.addEventListener('pointerdown', event => event.preventDefault());
    menu.addEventListener('pointermove', event => {
      const item = event.target.closest('[role="option"]');
      if (item && item.getAttribute('aria-disabled') !== 'true') highlight(Number(item.dataset.index));
    });
    menu.addEventListener('click', event => {
      const item = event.target.closest('[role="option"]');
      if (item) choose(Number(item.dataset.index));
    });
    select.addEventListener('change', sync);
    new MutationObserver(sync).observe(select, { subtree: true, childList: true, characterData: true, attributes: true });
    customSelects.set(select, { sync, trigger });
    sync();
  });
  document.addEventListener('pointerdown', event => {
    if (openCustomSelect && !openCustomSelect.trigger.contains(event.target) && !openCustomSelect.menu.contains(event.target)) closeCustomSelect();
  }, true);
  document.addEventListener('focusin', event => {
    if (openCustomSelect && event.target !== openCustomSelect.trigger) closeCustomSelect();
  });
  window.addEventListener('resize', () => openCustomSelect?.position());
  document.addEventListener('scroll', event => {
    if (openCustomSelect && !openCustomSelect.menu.contains(event.target)) closeCustomSelect();
  }, true);

  // ===== / 唤起搜索 =====
  document.addEventListener('keydown', (e) => {
    if (e.key !== '/') return;
    const activeElement = document.activeElement;
    const isEditing = activeElement?.matches('input, textarea, select') || activeElement?.isContentEditable;
    const hasOpenDialog = document.querySelector('[role="dialog"].is-open');
    if (isEditing || hasOpenDialog) return;
    e.preventDefault();
    document.querySelector('.search input')?.focus();
  });

  // ===== 搜索 =====
  localStorage.removeItem('bt_search_engines');
  localStorage.removeItem('bt_active_search_engine');

  const supportedLanguages = {
    zh: { locale: 'zh-CN', label: '简体中文' },
    'zh-TW': { locale: 'zh-HK', label: '繁體中文' },
    en: { locale: 'en', label: 'English' },
    hi: { locale: 'hi', label: 'हिन्दी' },
    de: { locale: 'de', label: 'Deutsch' },
  };
  function isSupportedLanguage(language) {
    return Object.prototype.hasOwnProperty.call(supportedLanguages, language);
  }
  function browserLanguage() {
    for (const locale of navigator.languages || [navigator.language]) {
      const tag = String(locale || '').toLowerCase();
      const base = tag.split('-')[0];
      if (base === 'zh') return /(?:^|-)hant(?:-|$)|^zh-(tw|hk|mo)(?:-|$)/.test(tag) ? 'zh-TW' : 'zh';
      if (isSupportedLanguage(base)) return base;
    }
    return 'en';
  }
  const defaultLanguageSettings = { language: browserLanguage() };
  function loadLanguageSettings() {
    try {
      const saved = JSON.parse(localStorage.getItem('bt_language_settings') || '{}');
      return { language: isSupportedLanguage(saved.language) ? saved.language : defaultLanguageSettings.language };
    } catch {
      return { ...defaultLanguageSettings };
    }
  }
  let languageSettings = loadLanguageSettings();

  // ===== 页面布局（独立保存，兼容没有布局配置的旧版本） =====
  const layoutStorageKey = 'bt_page_layout';
  // Keep slot 11 empty to preserve the existing positional translation keys.
  const layoutCopy = {
    zh: ['布局设置', '经典导航', '全景收藏', '侧边栏与收藏列表', '时钟、搜索与收藏夹全景', '点击立即切换并保存。壁纸保持当前设置。', '收藏夹最小列宽（100–600 px）', '自定义显示', '早上好，主人 👋', '下午好，主人 👋', '晚上好，主人 👋', '', '暂无显示的收藏夹，请通过“自定义显示”选择。', '向前移动', '向后移动', '拖动卡片排序，或聚焦卡片标题后按 Alt + 方向键排序。', '返回', '布局设置无法保存，请检查浏览器存储后重试。', '已保存', '收藏夹为空', '已移动 {name}', '搜索书签、网址或输入网址…'],
    'zh-TW': ['版面設定', '經典導覽', '全景收藏', '側邊欄與收藏清單', '時鐘、搜尋與收藏夾全景', '按一下立即切換並儲存。桌布維持目前設定。', '收藏夾最小欄寬（100–600 px）', '自訂顯示', '早安，主人 👋', '午安，主人 👋', '晚上好，主人 👋', '', '尚未顯示收藏夾，請透過「自訂顯示」選擇。', '向前移動', '向後移動', '拖曳卡片排序，或聚焦卡片標題後按 Alt + 方向鍵排序。', '返回', '無法儲存版面設定，請檢查瀏覽器儲存空間後重試。', '已儲存', '收藏夾為空', '已移動 {name}', '搜尋書籤、網址或輸入網址…'],
    en: ['Layout', 'Classic Navigation', 'Panoramic Collection', 'Sidebar and bookmark list', 'Clock, search and folder overview', 'Changes apply and save immediately. Your wallpaper stays the same.', 'Minimum folder column width (100–600 px)', 'Customize display', 'Good morning, friend 👋', 'Good afternoon, friend 👋', 'Good evening, friend 👋', '', 'No folders shown. Choose folders in “Customize display”.', 'Move earlier', 'Move later', 'Drag a card to reorder, or focus its heading and press Alt + an arrow key.', 'Back', 'Could not save layout settings. Check browser storage and try again.', 'Saved', 'This folder is empty', 'Moved {name}', 'Search bookmarks, websites or enter a URL…'],
    hi: ['लेआउट', 'क्लासिक नेविगेशन', 'पैनोरमिक संग्रह', 'साइडबार और बुकमार्क सूची', 'घड़ी, खोज और फ़ोल्डर अवलोकन', 'बदलाव तुरंत लागू और सहेजे जाते हैं। वॉलपेपर नहीं बदलता।', 'फ़ोल्डर कॉलम की न्यूनतम चौड़ाई (100–600 px)', 'प्रदर्शन अनुकूलित करें', 'सुप्रभात, मित्र 👋', 'नमस्कार, मित्र 👋', 'शुभ संध्या, मित्र 👋', '', 'कोई फ़ोल्डर दिखाई नहीं दे रहा। “प्रदर्शन अनुकूलित करें” में चुनें।', 'पहले ले जाएँ', 'बाद में ले जाएँ', 'क्रम बदलने के लिए कार्ड खींचें या शीर्षक पर फ़ोकस करके Alt + तीर कुंजी दबाएँ।', 'वापस', 'लेआउट सहेजा नहीं जा सका। ब्राउज़र संग्रहण जाँचकर पुनः प्रयास करें।', 'सहेजा गया', 'यह फ़ोल्डर खाली है', '{name} का क्रम बदला', 'बुकमार्क, वेबसाइट खोजें या URL दर्ज करें…'],
    de: ['Layout', 'Klassische Navigation', 'Panorama-Sammlung', 'Seitenleiste und Lesezeichenliste', 'Uhr, Suche und Ordnerübersicht', 'Änderungen werden sofort angewendet und gespeichert. Ihr Hintergrundbild bleibt erhalten.', 'Minimale Ordnerspaltenbreite (100–600 px)', 'Anzeige anpassen', 'Guten Morgen 👋', 'Guten Tag 👋', 'Guten Abend 👋', '', 'Keine Ordner sichtbar. Wählen Sie Ordner unter „Anzeige anpassen“.', 'Nach vorne verschieben', 'Nach hinten verschieben', 'Ziehen Sie eine Karte oder fokussieren Sie die Überschrift und drücken Sie Alt + eine Pfeiltaste.', 'Zurück', 'Layout konnte nicht gespeichert werden. Prüfen Sie den Browserspeicher und versuchen Sie es erneut.', 'Gespeichert', 'Dieser Ordner ist leer', '{name} verschoben', 'Lesezeichen, Websites suchen oder URL eingeben…'],
  };
  const layoutDrawerCopy = {
    zh: ['打开开关在下方显示收藏夹卡片，关闭则隐藏。与经典导航共享显示设置，不会删除收藏夹。', '已显示的收藏夹卡片', '开启显示所有收藏夹卡片，关闭隐藏全部卡片。'],
    'zh-TW': ['開啟開關在下方顯示收藏夾卡片，關閉則隱藏。與經典導覽共用顯示設定，不會刪除收藏夾。', '已顯示的收藏夾卡片', '開啟顯示所有收藏夾卡片，關閉隱藏全部卡片。'],
    en: ['Turn on folders to show their cards below. Visibility is shared with Classic Navigation. Your bookmarks are not deleted.', 'Folder cards shown', 'Turn on to show all folder cards, or off to hide them all.'],
    hi: ['नीचे फ़ोल्डर कार्ड दिखाने के लिए स्विच चालू करें। दृश्यता क्लासिक नेविगेशन के साथ साझा है। बुकमार्क हटाए नहीं जाते।', 'दिखाए गए फ़ोल्डर कार्ड', 'सभी फ़ोल्डर कार्ड दिखाने के लिए चालू या छिपाने के लिए बंद करें।'],
    de: ['Aktivieren Sie Ordner, um ihre Karten unten anzuzeigen. Die Sichtbarkeit gilt auch für die klassische Navigation. Lesezeichen werden nicht gelöscht.', 'Sichtbare Ordnerkarten', 'Aktivieren zeigt alle Ordnerkarten an, Deaktivieren blendet alle aus.'],
  };
  function layoutDrawerText(key) {
    if (layoutSettings.mode !== 'panorama') return t(key);
    const index = {'drawer.desc':0, 'drawer.topCounter':1, 'drawer.displayAllDesc':2}[key];
    return index === undefined ? t(key) : (layoutDrawerCopy[languageSettings.language] || layoutDrawerCopy.en)[index];
  }
  function syncLayoutDrawer() {
    document.querySelector('.drawer-desc').textContent = layoutDrawerText('drawer.desc');
    document.querySelector('.drawer-bulk-desc').textContent = layoutDrawerText('drawer.displayAllDesc');
    document.getElementById('panoramaDefaultStateRow').hidden = layoutSettings.mode !== 'panorama';
    document.getElementById('panoramaDefaultStateLabel').textContent = t('drawer.homeDefaultState');
    document.getElementById('panoramaDefaultStateHint').textContent = t('drawer.homeDefaultHint');
    const defaultState = document.getElementById('panoramaDefaultState');
    defaultState.value = layoutSettings.defaultFolderState;
    defaultState.options[0].textContent = t('drawer.defaultExpanded');
    defaultState.options[1].textContent = t('drawer.defaultCollapsed');
    syncCustomSelect(defaultState);
    updateCounter();
  }
  function lt(index, vars = {}) {
    const text = (layoutCopy[languageSettings.language] || layoutCopy.en)[index];
    return Object.entries(vars).reduce((value, [key, replacement]) => value.replaceAll(`{${key}}`, String(replacement)), text);
  }
  function normalizeLayoutSettings(source = {}) {
    const ids = value => Array.isArray(value) ? [...new Set(value.filter(id => typeof id === 'string').slice(0, 10000))] : [];
    const width = source?.minColumnWidth;
    return { mode: source?.mode === 'panorama' ? 'panorama' : 'classic', minColumnWidth: Number.isInteger(width) && width >= 100 && width <= 600 ? width : 200, defaultFolderState: source?.defaultFolderState === 'collapsed' ? 'collapsed' : 'expanded', cardOrder: ids(source?.cardOrder), collapsedFolderIds: ids(source?.collapsedFolderIds), expandedRootFolderIds: ids(source?.expandedRootFolderIds), expandedFolderIds: ids(source?.expandedFolderIds) };
  }
  function loadLayoutSettings() {
    try { return normalizeLayoutSettings(JSON.parse(localStorage.getItem(layoutStorageKey) || '{}')); }
    catch { return normalizeLayoutSettings(); }
  }
  let layoutSettings = loadLayoutSettings();
  const panoramaGrid = document.getElementById('panoramaGrid');
  let bookmarkLoadState = 'loading';
  let panoramaDragId = '';
  const panoramaFolderIcon = '<svg class="panorama-folder-icon" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M2 6a2 2 0 0 1 2-2h5l2 2h9a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V6Z" fill="#8bafff"/><path d="M2 10a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V10Z" fill="#4265ff"/><path d="M4 9h16" stroke="#d6e2ff"/></svg>';
  const panoramaOpenFolderIcon = '<svg class="panorama-folder-icon is-open" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M2 6a2 2 0 0 1 2-2h5l2 2h9a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V6Z" fill="#8bafff"/><path d="M6 10h16a1 1 0 0 1 .96 1.28l-2.5 8A1 1 0 0 1 19.5 20H3a1 1 0 0 1-.96-1.28l3-8A1 1 0 0 1 6 10Z" fill="#4265ff"/><path d="M6 11h15" stroke="#d6e2ff"/></svg>';

  const i18n = {
    zh: {
      'settings.title': '设置',
      'document.title': 'TroveTab · 新标签页',
      'settings.searchPlaceholder': '搜索设置项',
      'settings.searchResults': '搜索结果',
      'settings.noResults': '没有匹配的设置项',
      'settings.save': '保存',
      'settings.reset': '重置为默认值',
      'settings.close': '关闭',
      'settings.back': '返回',
      'nav.theme': '主题色',
      'nav.language': '语言',
      'nav.sidebar': '侧边栏',
      'nav.search': '搜索框',
      'nav.filters': '分类标签',
      'nav.list': '收藏列表样式',
      'nav.cards': '收藏卡片',
      'nav.wallpaper': '壁纸',
      'nav.importExport': '导入导出',
      'nav.about': '关于',
      'section.theme': '主题色设置',
      'section.language': '语言',
      'section.searchBox': '搜索框样式',
      'section.filters': '分类标签样式',
      'section.list': '收藏列表样式设置',
      'section.sidebar': '侧边栏设置',
      'section.cards': '收藏卡片设置',
      'section.wallpaperSource': '壁纸来源',
      'section.currentWallpaper': '当前壁纸',
      'section.recommendedWallpaper': '推荐壁纸',
      'section.importExport': '导入导出',
      'section.privacy': '隐私',
      'field.themeColor': '主题色',
      'color.hue': '色相',
      'color.surface': '调整主题色的饱和度和亮度',
      'color.surfaceValue': '饱和度 {saturation}%，亮度 {brightness}%',
      'field.interfaceLanguage': '界面语言',
      'field.radius': '圆角尺寸',
      'field.bgOpacity': '背景透明度',
      'field.height': '高度',
      'field.width': '宽度',
      'field.x': '水平位置',
      'field.y': '垂直位置',
      'field.gap': '间距',
      'field.columns': '每行卡片数量',
      'field.cardHeight': '卡片高度',
      'field.rowGap': '行间距',
      'field.columnGap': '列间距',
      'field.marginLeft': '左侧边距',
      'field.marginRight': '右侧边距',
      'field.marginTop': '上侧边距',
      'field.menuLayout': '菜单布局',
      'field.openTarget': '点击打开方式',
      'field.newFolderDefaultVisible': '新增文件夹默认显示',
      'field.cardBlur': '背景模糊',
      'language.zh': '中文',
      'language.en': 'English',
      'layout.vertical': '竖向图标',
      'layout.expanded': '横向列表',
      'target.current': '当前标签页',
      'target.new': '新标签页',
      'default.value': '默认 {value}',
      'summary.browserSearch': '浏览器默认搜索引擎',
      'summary.list': '{columns} 列 · 高 {height}px · 间距 {rowGap}/{columnGap}px',
      'summary.filters': '{width}×{height}px · 间距 {gap}px',
      'summary.sidebar': '{layout} · 背景透明度 {opacity}% · 新文件夹{newFolder}',
      'summary.cards': '{target} · 背景透明度 {opacity}% · 模糊 {blur}px',
      'summary.newFolder.show': '显示',
      'summary.newFolder.hide': '隐藏',
      'summary.language.zh': '中文',
      'summary.language.en': 'English',
      'search.placeholder': '使用浏览器默认搜索引擎或搜索收藏夹...',
      'search.noResult': '没有找到「{query}」',
      'search.enterToSearch': '按 Enter 使用浏览器默认搜索引擎搜索。',
      'content.all': '全部收藏',
      'content.count': '共 {count} 个链接',
      'content.bookmarkCount': '{count} 个收藏',
      'content.recent': '最近收藏',
      'content.recentMeta': '按收藏时间排序的最近链接',
      'content.folderFallback': '收藏夹',
      'content.rootFallback': '收藏夹栏',
      'empty.folder': '这个文件夹还是空的',
      'empty.folderDesc': '在浏览器里把网址收藏到这个文件夹，刷新即可看到。',
      'empty.noBookmarks': '收藏夹还是空的',
      'empty.noBookmarksDesc': '浏览器原生收藏夹里没有可展示的网址。',
      'empty.noBrowser': '未连接浏览器收藏夹',
      'empty.noBrowserDesc': '请从 Chrome / Edge 扩展管理页加载本目录，而不是直接打开 HTML 文件。',
      'empty.loadFailed': '读取收藏夹失败',
      'empty.permission': '请检查扩展是否拥有 bookmarks 权限。',
      'quick.all': '全部',
      'quick.recent': '最近收藏',
      'view.switch': '视图切换',
      'view.grid': '网格视图',
      'view.list': '列表视图',
      'footer': 'TroveTab · 你的收藏夹，就是你的新标签页',
      'backToTop.label': '回到顶部',
      'context.openAll': '打开全部书签',
      'context.emptyFolder': '此文件夹中没有可打开的书签。',
      'context.confirmOpenAll': '将打开“{name}”及子文件夹中的 {count} 个网页，是否继续？',
      'context.openingBookmarks': '正在打开 {opened}/{total}…',
      'context.openBookmarksFailed': '已打开 {opened} 个标签页，{failed} 个未能打开。',
      'context.readFolderFailed': '无法读取此文件夹的书签，请刷新后重试。',
      'context.manageBookmarks': '管理收藏夹',
      'context.settings': '设置',
      'refresh.title': '确认刷新',
      'refresh.message': '该按钮会重新获取收藏夹内容，请确认是否继续',
      'common.yes': '是',
      'common.no': '否',
      'common.decrease': '减少',
      'common.increase': '增加',
      'common.loadMore': '加载更多（剩余 {count} 条）',
      'action.settings': '设置',
      'action.themeToDark': '将设置切换为深色',
      'action.themeToLight': '将设置切换为浅色',
      'action.refresh': '刷新收藏夹',
      'action.search': '搜索收藏夹',
      'action.page': '页面操作',
      'action.folderNav': '收藏夹文件夹',
      'action.manageFolders': '管理显示的文件夹',
      'about.desc': 'TroveTab 是一个浏览器扩展，把你的收藏夹变成美观的新标签页。收藏夹和扩展设置均在本地处理，不会上传。',
      'about.privacy': '只有在你主动使用在线壁纸时，扩展才会连接所选图片服务商获取图片。',
      'wallpaper.system': '系统默认壁纸',
      'wallpaper.upload': '自定义壁纸',
      'wallpaper.library': '推荐壁纸',
      'wallpaper.previous': '使用上一次的壁纸',
      'wallpaper.systemDesc': '使用内置默认背景，不联网。',
      'wallpaper.uploadDesc': '从本地选择一张最高 4K 的图片作为壁纸。',
      'wallpaper.previousDesc': '切换回上一次使用的壁纸。',
      'wallpaper.previousEmpty': '暂无上一次壁纸。',
      'wallpaper.previousSystem': '上一次为系统默认壁纸。',
      'wallpaper.privacy': '启用微软壁纸时仅请求 Bing 每日壁纸。',
      'wallpaper.currentSelected': '当前已选壁纸。',
      'wallpaper.currentSystem': '当前使用系统默认壁纸。',
      'wallpaper.fetch': '重新获取缩略图',
      'wallpaper.fetching': '获取中',
      'wallpaper.refreshing': '刷新中',
      'wallpaper.change': '换一张壁纸',
      'wallpaper.libraryFailed': '无法从 Bing 获取壁纸，请检查网络后重试。',
      'wallpaper.timeout': 'Bing 壁纸请求超时，请检查网络后重试。',
      'wallpaper.permission': '请点击重试并允许访问 Bing，以获取推荐壁纸。',
      'wallpaper.retry': '重试',
      'wallpaper.localBlocked': '本地预览无法抓取推荐壁纸缩略图，请加载为浏览器扩展后测试。',
      'wallpaper.bingDaily': '微软 Bing 每日壁纸',
      'wallpaper.bingTitle': 'Bing 壁纸',
      'wallpaper.bingFailed': '微软壁纸获取失败，请在扩展管理页重新加载插件后重试。',
      'wallpaper.bingCors': '本地预览会被 Bing 跨域拦截，请加载为浏览器扩展后测试。',
      'wallpaper.imageTooLarge': '图片尺寸不能超过 4K。',
      'wallpaper.fileTooLarge': '图片文件不能超过 5 MB。',
      'wallpaper.invalidImage': '无法读取该图片，请选择有效的图片文件。',
      'import.desc': '导出当前设置为 JSON 文件，或从本地 JSON 文件导入设置。',
      'import.export': '导出设置 JSON',
      'import.import': '从本地导入',
      'import.noReset': '导入导出页没有可重置项。',
      'import.exported': '已导出当前设置。',
      'import.imported': '已导入设置，点击保存后写入本地。',
      'import.invalid': 'JSON 格式不正确。',
      'import.failed': '导入失败，请检查 JSON 文件。',
      'import.readFailed': '读取文件失败，请重新选择。',
      'import.tooLarge': '设置文件不能超过 8 MB。',
      'import.unsupportedVersion': '该设置文件版本不受支持。',
      'settings.saveFailed': '设置保存失败，请缩小自定义壁纸后重试。',
      'drawer.title': '选择要显示的文件夹',
      'drawer.desc': '打开开关让文件夹出现在左侧侧边栏，关闭则隐藏，不会删除收藏夹本身。',
      'drawer.topCounter': '已显示在侧边栏',
      'drawer.counter': '已显示 {visible} / {total} 个',
      'drawer.displayAll': '显示全部',
      'drawer.displayAllDesc': '打开则启用全部收藏夹，关闭则隐藏全部收藏夹。',
      'drawer.homeDefaultState': '首页卡片默认状态',
      'drawer.defaultExpanded': '默认展开',
      'drawer.defaultCollapsed': '默认收起',
      'drawer.homeDefaultHint': '切换后应用到所有首页卡片；之后会记住手动展开或收起的状态。',
      'drawer.expand': '展开或收起文件夹',
      'drawer.hide': '隐藏文件夹',
      'drawer.show': '显示文件夹',
      'alert.bookmarkManager': '浏览器不允许扩展直接打开收藏夹管理界面，请在地址栏输入 {url}。',
      'alert.localBookmarkManager': '本地预览无法打开浏览器内置收藏夹管理界面，请加载为扩展后测试。',
    },
    en: {
      'settings.title': 'Settings',
      'document.title': 'TroveTab · New Tab',
      'settings.searchPlaceholder': 'Search settings',
      'settings.searchResults': 'Search Results',
      'settings.noResults': 'No matching settings',
      'settings.save': 'Save',
      'settings.reset': 'Reset to Defaults',
      'settings.close': 'Close',
      'settings.back': 'Back',
      'nav.theme': 'Theme Color',
      'nav.language': 'Language',
      'nav.sidebar': 'Sidebar',
      'nav.search': 'Search Box',
      'nav.filters': 'Category Tabs',
      'nav.list': 'Bookmark List Style',
      'nav.cards': 'Bookmark Cards',
      'nav.wallpaper': 'Wallpaper',
      'nav.importExport': 'Import / Export',
      'nav.about': 'About',
      'section.theme': 'Theme Color',
      'section.language': 'Language',
      'section.searchBox': 'Search Box Style',
      'section.filters': 'Category Tab Style',
      'section.list': 'Bookmark List Style',
      'section.sidebar': 'Sidebar',
      'section.cards': 'Bookmark Cards',
      'section.wallpaperSource': 'Wallpaper Source',
      'section.currentWallpaper': 'Current Wallpaper',
      'section.recommendedWallpaper': 'Recommended Wallpapers',
      'section.importExport': 'Import / Export',
      'section.privacy': 'Privacy',
      'field.themeColor': 'Theme Color',
      'color.hue': 'Hue',
      'color.surface': 'Adjust theme color saturation and brightness',
      'color.surfaceValue': 'Saturation {saturation}%, brightness {brightness}%',
      'field.interfaceLanguage': 'Interface Language',
      'field.radius': 'Corner Radius',
      'field.bgOpacity': 'Background Opacity',
      'field.height': 'Height',
      'field.width': 'Width',
      'field.x': 'Horizontal Position',
      'field.y': 'Vertical Position',
      'field.gap': 'Gap',
      'field.columns': 'Cards per Row',
      'field.cardHeight': 'Card Height',
      'field.rowGap': 'Row Gap',
      'field.columnGap': 'Column Gap',
      'field.marginLeft': 'Left Margin',
      'field.marginRight': 'Right Margin',
      'field.marginTop': 'Top Margin',
      'field.menuLayout': 'Menu Layout',
      'field.openTarget': 'Open Bookmarks In',
      'field.newFolderDefaultVisible': 'Show New Folders by Default',
      'field.cardBlur': 'Background Blur',
      'language.zh': 'Chinese',
      'language.en': 'English',
      'layout.vertical': 'Vertical Icons',
      'layout.expanded': 'Horizontal List',
      'target.current': 'Current Tab',
      'target.new': 'New Tab',
      'default.value': 'Default {value}',
      'summary.browserSearch': 'Browser default search engine',
      'summary.list': '{columns} columns · {height}px high · gaps {rowGap}/{columnGap}px',
      'summary.filters': '{width}×{height}px · gap {gap}px',
      'summary.sidebar': '{layout} · background opacity {opacity}% · new folders {newFolder}',
      'summary.cards': '{target} · background opacity {opacity}% · blur {blur}px',
      'summary.newFolder.show': 'shown',
      'summary.newFolder.hide': 'hidden',
      'summary.language.zh': 'Chinese',
      'summary.language.en': 'English',
      'search.placeholder': 'Search with the browser default engine or search bookmarks...',
      'search.noResult': 'No results for "{query}"',
      'search.enterToSearch': 'Press Enter to search with the browser default engine.',
      'content.all': 'All Bookmarks',
      'content.count': '{count} links',
      'content.bookmarkCount': '{count} bookmarks',
      'content.recent': 'Recent Bookmarks',
      'content.recentMeta': 'Recent links sorted by bookmark time',
      'content.folderFallback': 'Folder',
      'content.rootFallback': 'Bookmarks Bar',
      'empty.folder': 'This folder is empty',
      'empty.folderDesc': 'Add bookmarks to this folder in your browser, then refresh.',
      'empty.noBookmarks': 'No bookmarks yet',
      'empty.noBookmarksDesc': 'There are no displayable URLs in the browser bookmarks.',
      'empty.noBrowser': 'Browser bookmarks are unavailable',
      'empty.noBrowserDesc': 'Load this directory from Chrome / Edge extensions instead of opening the HTML file directly.',
      'empty.loadFailed': 'Failed to read bookmarks',
      'empty.permission': 'Check whether the extension has the bookmarks permission.',
      'quick.all': 'All',
      'quick.recent': 'Recent',
      'view.switch': 'View Switcher',
      'view.grid': 'Grid View',
      'view.list': 'List View',
      'footer': 'TroveTab · Your bookmarks, your new tab page',
      'backToTop.label': 'Back to top',
      'context.openAll': 'Open all bookmarks',
      'context.emptyFolder': 'This folder has no bookmarks that can be opened.',
      'context.confirmOpenAll': 'Open {count} pages from “{name}” and its subfolders?',
      'context.openingBookmarks': 'Opening {opened}/{total}…',
      'context.openBookmarksFailed': 'Opened {opened} tabs; {failed} could not be opened.',
      'context.readFolderFailed': 'Unable to read this folder. Refresh and try again.',
      'context.manageBookmarks': 'Manage Bookmarks',
      'context.settings': 'Settings',
      'refresh.title': 'Confirm Refresh',
      'refresh.message': 'This button will reload bookmark content. Continue?',
      'common.yes': 'Yes',
      'common.no': 'No',
      'common.decrease': 'Decrease',
      'common.increase': 'Increase',
      'common.loadMore': 'Load more ({count} remaining)',
      'action.settings': 'Settings',
      'action.themeToDark': 'Switch settings to dark theme',
      'action.themeToLight': 'Switch settings to light theme',
      'action.refresh': 'Refresh bookmarks',
      'action.search': 'Search bookmarks',
      'action.page': 'Page actions',
      'action.folderNav': 'Bookmark folders',
      'action.manageFolders': 'Manage visible folders',
      'about.desc': 'TroveTab turns your bookmarks into a clean new tab page. Bookmarks and extension settings are processed locally and are not uploaded.',
      'about.privacy': 'The extension connects to an image provider only when you actively use online wallpapers.',
      'wallpaper.system': 'System Default Wallpaper',
      'wallpaper.upload': 'Custom Wallpaper',
      'wallpaper.library': 'Recommended Wallpapers',
      'wallpaper.previous': 'Use Previous Wallpaper',
      'wallpaper.systemDesc': 'Use the built-in default background without network access.',
      'wallpaper.uploadDesc': 'Choose a local image up to 4K as the wallpaper.',
      'wallpaper.previousDesc': 'Switch back to the previously used wallpaper.',
      'wallpaper.previousEmpty': 'No previous wallpaper yet.',
      'wallpaper.previousSystem': 'The previous wallpaper is the system default.',
      'wallpaper.privacy': 'When Microsoft wallpapers are enabled, only the Bing daily wallpaper is requested.',
      'wallpaper.currentSelected': 'Current selected wallpaper.',
      'wallpaper.currentSystem': 'Currently using the system default wallpaper.',
      'wallpaper.fetch': 'Reload Thumbnails',
      'wallpaper.fetching': 'Loading',
      'wallpaper.refreshing': 'Refreshing',
      'wallpaper.change': 'Change Wallpaper',
      'wallpaper.libraryFailed': 'Could not load Bing wallpapers. Check your connection and try again.',
      'wallpaper.timeout': 'The Bing wallpaper request timed out. Check your connection and try again.',
      'wallpaper.permission': 'Click Retry and allow access to Bing to load recommended wallpapers.',
      'wallpaper.retry': 'Retry',
      'wallpaper.localBlocked': 'Local preview cannot fetch recommended wallpaper thumbnails. Load it as a browser extension to test.',
      'wallpaper.bingDaily': 'Microsoft Bing Daily Wallpaper',
      'wallpaper.bingTitle': 'Bing Wallpaper',
      'wallpaper.bingFailed': 'Failed to load Microsoft wallpaper. Reload the extension in the extension manager and try again.',
      'wallpaper.bingCors': 'Bing blocks local preview with CORS. Load it as a browser extension to test.',
      'wallpaper.imageTooLarge': 'Wallpaper dimensions cannot exceed 4K.',
      'wallpaper.fileTooLarge': 'Wallpaper files cannot exceed 5 MB.',
      'wallpaper.invalidImage': 'This image could not be read. Choose a valid image file.',
      'import.desc': 'Export current settings as a JSON file, or import settings from a local JSON file.',
      'import.export': 'Export Settings JSON',
      'import.import': 'Import from Local File',
      'import.noReset': 'There is nothing to reset on the import / export page.',
      'import.exported': 'Current settings exported.',
      'import.imported': 'Settings imported. Click Save to write them locally.',
      'import.invalid': 'Invalid JSON format.',
      'import.failed': 'Import failed. Check the JSON file.',
      'import.readFailed': 'Failed to read the file. Choose it again.',
      'import.tooLarge': 'Settings files cannot exceed 8 MB.',
      'import.unsupportedVersion': 'This settings file version is not supported.',
      'settings.saveFailed': 'Settings could not be saved. Use a smaller custom wallpaper and try again.',
      'drawer.title': 'Choose Folders to Show',
      'drawer.desc': 'Turn on folders to show them in the sidebar. Turn them off to hide them. Bookmarks are not deleted.',
      'drawer.topCounter': 'Shown in sidebar',
      'drawer.counter': 'Shown {visible} / {total}',
      'drawer.displayAll': 'Show All',
      'drawer.displayAllDesc': 'Turn on to enable all folders. Turn off to hide all folders.',
      'drawer.homeDefaultState': 'Default home card state',
      'drawer.defaultExpanded': 'Expanded by default',
      'drawer.defaultCollapsed': 'Collapsed by default',
      'drawer.homeDefaultHint': 'Changes apply to all home cards. Later manual changes are remembered.',
      'drawer.expand': 'Expand or collapse folder',
      'drawer.hide': 'Hide folder',
      'drawer.show': 'Show folder',
      'alert.bookmarkManager': 'The browser does not allow the extension to open the bookmark manager directly. Enter {url} in the address bar.',
      'alert.localBookmarkManager': 'Local preview cannot open the browser bookmark manager. Load it as an extension to test.',
    },
    'zh-TW': {
      'settings.title': '設定',
      'document.title': 'TroveTab · 新分頁',
      'settings.searchPlaceholder': '搜尋設定項目',
      'settings.searchResults': '搜尋結果',
      'settings.noResults': '沒有符合的設定項目',
      'settings.save': '儲存',
      'settings.reset': '還原預設值',
      'settings.close': '關閉',
      'settings.back': '返回',
      'nav.theme': '主題色',
      'nav.language': '語言',
      'nav.sidebar': '側邊欄',
      'nav.search': '搜尋框',
      'nav.filters': '分類標籤',
      'nav.list': '書籤列表樣式',
      'nav.cards': '書籤卡片',
      'nav.wallpaper': '桌布',
      'nav.importExport': '匯入與匯出',
      'nav.about': '關於',
      'section.theme': '主題色設定',
      'section.language': '語言',
      'section.searchBox': '搜尋框樣式',
      'section.filters': '分類標籤樣式',
      'section.list': '書籤列表樣式設定',
      'section.sidebar': '側邊欄設定',
      'section.cards': '書籤卡片設定',
      'section.wallpaperSource': '桌布來源',
      'section.currentWallpaper': '目前桌布',
      'section.recommendedWallpaper': '推薦桌布',
      'section.importExport': '匯入與匯出',
      'section.privacy': '私隱',
      'field.themeColor': '主題色',
      'color.hue': '色相',
      'color.surface': '調整主題色的飽和度和亮度',
      'color.surfaceValue': '飽和度 {saturation}%，亮度 {brightness}%',
      'field.interfaceLanguage': '介面語言',
      'field.radius': '圓角大小',
      'field.bgOpacity': '背景透明度',
      'field.height': '高度',
      'field.width': '寬度',
      'field.x': '水平位置',
      'field.y': '垂直位置',
      'field.gap': '間距',
      'field.columns': '每行卡片數量',
      'field.cardHeight': '卡片高度',
      'field.rowGap': '行間距',
      'field.columnGap': '列間距',
      'field.marginLeft': '左側邊距',
      'field.marginRight': '右側邊距',
      'field.marginTop': '上側邊距',
      'field.menuLayout': '選單佈局',
      'field.openTarget': '書籤開啟方式',
      'field.newFolderDefaultVisible': '預設顯示新增資料夾',
      'field.cardBlur': '背景模糊',
      'language.zh': '簡體中文',
      'language.en': 'English',
      'layout.vertical': '直向圖示',
      'layout.expanded': '橫向列表',
      'target.current': '目前分頁',
      'target.new': '新分頁',
      'default.value': '預設 {value}',
      'summary.browserSearch': '瀏覽器預設搜尋引擎',
      'summary.list': '{columns} 列 · 高 {height}px · 間距 {rowGap}/{columnGap}px',
      'summary.filters': '{width}×{height}px · 間距 {gap}px',
      'summary.sidebar': '{layout} · 背景透明度 {opacity}% · 新資料夾{newFolder}',
      'summary.cards': '{target} · 背景透明度 {opacity}% · 模糊 {blur}px',
      'summary.newFolder.show': '顯示',
      'summary.newFolder.hide': '隱藏',
      'summary.language.zh': '簡體中文',
      'summary.language.en': 'English',
      'search.placeholder': '使用瀏覽器預設搜尋引擎或搜尋書籤...',
      'search.noResult': '找不到「{query}」',
      'search.enterToSearch': '按 Enter 使用瀏覽器預設搜尋引擎搜尋。',
      'content.all': '全部書籤',
      'content.count': '共 {count} 個連結',
      'content.bookmarkCount': '{count} 個書籤',
      'content.recent': '最近加入的書籤',
      'content.recentMeta': '按加入時間排序的最近連結',
      'content.folderFallback': '書籤資料夾',
      'content.rootFallback': '書籤列',
      'empty.folder': '這個資料夾還是空的',
      'empty.folderDesc': '在瀏覽器中將網址加入此資料夾，再重新整理即可看到。',
      'empty.noBookmarks': '尚未有書籤',
      'empty.noBookmarksDesc': '瀏覽器書籤中沒有可顯示的網址。',
      'empty.noBrowser': '未連接瀏覽器書籤',
      'empty.noBrowserDesc': '請從 Chrome / Edge 擴充功能管理頁載入此目錄。',
      'empty.loadFailed': '讀取書籤失敗',
      'empty.permission': '請檢查擴充功能是否具有 bookmarks 權限。',
      'quick.all': '全部',
      'quick.recent': '最近加入',
      'view.switch': '切換檢視',
      'view.grid': '網格檢視',
      'view.list': '列表檢視',
      'footer': 'TroveTab · 你的書籤，就是你的新分頁',
      'backToTop.label': '回到頂部',
      'context.openAll': '開啟全部書籤',
      'context.emptyFolder': '此資料夾沒有可開啟的書籤。',
      'context.confirmOpenAll': '將開啟「{name}」及子資料夾中的 {count} 個網頁，是否繼續？',
      'context.openingBookmarks': '正在開啟 {opened}/{total}…',
      'context.openBookmarksFailed': '已開啟 {opened} 個分頁，{failed} 個無法開啟。',
      'context.readFolderFailed': '無法讀取此資料夾的書籤，請重新整理後再試。',
      'context.manageBookmarks': '管理書籤',
      'context.settings': '設定',
      'refresh.title': '確認重新整理',
      'refresh.message': '此按鈕會重新載入書籤內容，是否繼續？',
      'common.yes': '是',
      'common.no': '否',
      'common.decrease': '減少',
      'common.increase': '增加',
      'common.loadMore': '載入更多（剩餘 {count} 個）',
      'action.settings': '設定',
      'action.themeToDark': '將設定切換為深色',
      'action.themeToLight': '將設定切換為淺色',
      'action.refresh': '重新整理書籤',
      'action.search': '搜尋書籤',
      'action.page': '頁面操作',
      'action.folderNav': '書籤資料夾',
      'action.manageFolders': '管理顯示的資料夾',
      'about.desc': 'TroveTab 將你的書籤變成美觀的新分頁。書籤和擴充功能設定均在本機處理，不會上傳。',
      'about.privacy': '只有在你主動使用線上桌布時，擴充功能才會連接所選圖片供應商取得圖片。',
      'wallpaper.system': '系統預設桌布',
      'wallpaper.upload': '自訂桌布',
      'wallpaper.library': '推薦桌布',
      'wallpaper.previous': '使用上一張桌布',
      'wallpaper.systemDesc': '使用內置預設背景，毋須連接網絡。',
      'wallpaper.uploadDesc': '從本機選擇一張最高 4K 的圖片作為桌布。',
      'wallpaper.previousDesc': '切換回上一次使用的桌布。',
      'wallpaper.previousEmpty': '尚未有上一張桌布。',
      'wallpaper.previousSystem': '上一次使用的是系統預設桌布。',
      'wallpaper.privacy': '啟用 Microsoft 桌布時只會取得 Bing 每日桌布。',
      'wallpaper.currentSelected': '目前選取的桌布。',
      'wallpaper.currentSystem': '目前使用系統預設桌布。',
      'wallpaper.fetch': '重新載入縮圖',
      'wallpaper.fetching': '載入中',
      'wallpaper.refreshing': '重新整理中',
      'wallpaper.change': '更換桌布',
      'wallpaper.libraryFailed': '無法載入推薦桌布縮圖，請稍後再試。',
      'wallpaper.localBlocked': '無法取得桌布縮圖，請從瀏覽器擴充功能管理頁載入。',
      'wallpaper.timeout': 'Bing 桌布請求逾時，請檢查網絡後再試。',
      'wallpaper.permission': '請按重試並允許存取 Bing，以載入推薦桌布。',
      'wallpaper.retry': '重試',
      'wallpaper.bingDaily': 'Microsoft Bing 每日桌布',
      'wallpaper.bingTitle': 'Bing 桌布',
      'wallpaper.bingFailed': '無法取得 Microsoft 桌布，請在擴充功能管理頁重新載入後再試。',
      'wallpaper.bingCors': 'Bing 拒絕跨來源請求，請從瀏覽器擴充功能管理頁載入。',
      'wallpaper.imageTooLarge': '圖片尺寸不可超過 4K。',
      'wallpaper.fileTooLarge': '圖片檔案不可超過 5 MB。',
      'wallpaper.invalidImage': '無法讀取此圖片，請選擇有效的圖片檔案。',
      'import.desc': '將目前設定匯出為 JSON 檔案，或從本機 JSON 檔案匯入設定。',
      'import.export': '匯出設定 JSON',
      'import.import': '從本機匯入',
      'import.noReset': '匯入與匯出頁沒有可還原的項目。',
      'import.exported': '已匯出目前設定。',
      'import.imported': '已匯入設定，按下儲存後寫入本機。',
      'import.invalid': 'JSON 格式不正確。',
      'import.failed': '匯入失敗，請檢查 JSON 檔案。',
      'import.readFailed': '讀取檔案失敗，請重新選擇。',
      'import.tooLarge': '設定檔案不可超過 8 MB。',
      'import.unsupportedVersion': '不支援此設定檔案版本。',
      'settings.saveFailed': '設定儲存失敗，請縮小自訂桌布後再試。',
      'drawer.title': '選擇要顯示的資料夾',
      'drawer.desc': '開啟開關讓資料夾顯示在側邊欄，關閉則隱藏，不會刪除書籤。',
      'drawer.topCounter': '已顯示在側邊欄',
      'drawer.counter': '已顯示 {visible} / {total} 個',
      'drawer.displayAll': '顯示全部',
      'drawer.displayAllDesc': '開啟以顯示全部資料夾，關閉則隱藏全部資料夾。',
      'drawer.homeDefaultState': '首頁卡片預設狀態',
      'drawer.defaultExpanded': '預設展開',
      'drawer.defaultCollapsed': '預設收合',
      'drawer.homeDefaultHint': '切換後套用至所有首頁卡片；之後會記住手動展開或收合的狀態。',
      'drawer.expand': '展開或收合資料夾',
      'drawer.hide': '隱藏資料夾',
      'drawer.show': '顯示資料夾',
      'alert.bookmarkManager': '瀏覽器不允許擴充功能直接開啟書籤管理頁，請在網址列輸入 {url}。',
      'alert.localBookmarkManager': '無法開啟瀏覽器書籤管理頁，請從擴充功能管理頁載入。',
    },
    hi: {
      'settings.title': 'सेटिंग्स',
      'document.title': 'TroveTab · नया टैब',
      'settings.searchPlaceholder': 'सेटिंग्स खोजें',
      'settings.searchResults': 'खोज परिणाम',
      'settings.noResults': 'कोई मेल खाती सेटिंग नहीं मिली',
      'settings.save': 'सहेजें',
      'settings.reset': 'डिफ़ॉल्ट पर रीसेट करें',
      'settings.close': 'बंद करें',
      'settings.back': 'वापस',
      'nav.theme': 'थीम का रंग',
      'nav.language': 'भाषा',
      'nav.sidebar': 'साइडबार',
      'nav.search': 'खोज बॉक्स',
      'nav.filters': 'श्रेणी टैब',
      'nav.list': 'बुकमार्क सूची की शैली',
      'nav.cards': 'बुकमार्क कार्ड',
      'nav.wallpaper': 'वॉलपेपर',
      'nav.importExport': 'आयात / निर्यात',
      'nav.about': 'परिचय',
      'section.theme': 'थीम का रंग',
      'section.language': 'भाषा',
      'section.searchBox': 'खोज बॉक्स की शैली',
      'section.filters': 'श्रेणी टैब की शैली',
      'section.list': 'बुकमार्क सूची की शैली',
      'section.sidebar': 'साइडबार',
      'section.cards': 'बुकमार्क कार्ड',
      'section.wallpaperSource': 'वॉलपेपर का स्रोत',
      'section.currentWallpaper': 'वर्तमान वॉलपेपर',
      'section.recommendedWallpaper': 'सुझाए गए वॉलपेपर',
      'section.importExport': 'आयात / निर्यात',
      'section.privacy': 'गोपनीयता',
      'field.themeColor': 'थीम का रंग',
      'color.hue': 'रंगत',
      'color.surface': 'थीम के रंग की संतृप्ति और चमक बदलें',
      'color.surfaceValue': 'संतृप्ति {saturation}%, चमक {brightness}%',
      'field.interfaceLanguage': 'इंटरफ़ेस की भाषा',
      'field.radius': 'कोनों की त्रिज्या',
      'field.bgOpacity': 'पृष्ठभूमि की अपारदर्शिता',
      'field.height': 'ऊँचाई',
      'field.width': 'चौड़ाई',
      'field.x': 'क्षैतिज स्थिति',
      'field.y': 'ऊर्ध्वाधर स्थिति',
      'field.gap': 'अंतर',
      'field.columns': 'प्रति पंक्ति कार्ड',
      'field.cardHeight': 'कार्ड की ऊँचाई',
      'field.rowGap': 'पंक्तियों के बीच अंतर',
      'field.columnGap': 'स्तंभों के बीच अंतर',
      'field.marginLeft': 'बायाँ हाशिया',
      'field.marginRight': 'दायाँ हाशिया',
      'field.marginTop': 'ऊपरी हाशिया',
      'field.menuLayout': 'मेनू का विन्यास',
      'field.openTarget': 'बुकमार्क कहाँ खोलें',
      'field.newFolderDefaultVisible': 'नए फ़ोल्डर डिफ़ॉल्ट रूप से दिखाएँ',
      'field.cardBlur': 'पृष्ठभूमि का धुंधलापन',
      'language.zh': 'सरलीकृत चीनी',
      'language.en': 'English',
      'layout.vertical': 'लंबवत आइकन',
      'layout.expanded': 'क्षैतिज सूची',
      'target.current': 'वर्तमान टैब',
      'target.new': 'नया टैब',
      'default.value': 'डिफ़ॉल्ट {value}',
      'summary.browserSearch': 'ब्राउज़र का डिफ़ॉल्ट खोज इंजन',
      'summary.list': '{columns} स्तंभ · ऊँचाई {height}px · अंतर {rowGap}/{columnGap}px',
      'summary.filters': '{width}×{height}px · अंतर {gap}px',
      'summary.sidebar': '{layout} · अपारदर्शिता {opacity}% · नए फ़ोल्डर {newFolder}',
      'summary.cards': '{target} · अपारदर्शिता {opacity}% · धुंधलापन {blur}px',
      'summary.newFolder.show': 'दिखाए गए',
      'summary.newFolder.hide': 'छिपाए गए',
      'summary.language.zh': 'सरलीकृत चीनी',
      'summary.language.en': 'English',
      'search.placeholder': 'ब्राउज़र के डिफ़ॉल्ट इंजन या बुकमार्क में खोजें...',
      'search.noResult': '“{query}” के लिए कोई परिणाम नहीं',
      'search.enterToSearch': 'ब्राउज़र के डिफ़ॉल्ट इंजन से खोजने के लिए Enter दबाएँ।',
      'content.all': 'सभी बुकमार्क',
      'content.count': '{count} लिंक',
      'content.bookmarkCount': '{count} बुकमार्क',
      'content.recent': 'हाल के बुकमार्क',
      'content.recentMeta': 'बुकमार्क करने के समय के अनुसार हाल के लिंक',
      'content.folderFallback': 'फ़ोल्डर',
      'content.rootFallback': 'बुकमार्क बार',
      'empty.folder': 'यह फ़ोल्डर खाली है',
      'empty.folderDesc': 'ब्राउज़र में इस फ़ोल्डर में बुकमार्क जोड़ें, फिर रिफ़्रेश करें।',
      'empty.noBookmarks': 'अभी कोई बुकमार्क नहीं है',
      'empty.noBookmarksDesc': 'ब्राउज़र के बुकमार्क में दिखाने योग्य कोई URL नहीं है।',
      'empty.noBrowser': 'ब्राउज़र के बुकमार्क उपलब्ध नहीं हैं',
      'empty.noBrowserDesc': 'इस निर्देशिका को Chrome / Edge के एक्सटेंशन प्रबंधक से लोड करें।',
      'empty.loadFailed': 'बुकमार्क पढ़ने में विफल',
      'empty.permission': 'जाँचें कि एक्सटेंशन के पास bookmarks अनुमति है।',
      'quick.all': 'सभी',
      'quick.recent': 'हाल के',
      'view.switch': 'दृश्य बदलें',
      'view.grid': 'ग्रिड दृश्य',
      'view.list': 'सूची दृश्य',
      'footer': 'TroveTab · आपके बुकमार्क, आपका नया टैब',
      'backToTop.label': 'ऊपर जाएँ',
      'context.openAll': 'सभी बुकमार्क खोलें',
      'context.emptyFolder': 'इस फ़ोल्डर में खोलने योग्य बुकमार्क नहीं हैं।',
      'context.confirmOpenAll': '“{name}” और उसके उपफ़ोल्डर के {count} पेज खोलें?',
      'context.openingBookmarks': 'खोल रहे हैं {opened}/{total}…',
      'context.openBookmarksFailed': '{opened} टैब खुले; {failed} नहीं खुल सके।',
      'context.readFolderFailed': 'यह फ़ोल्डर पढ़ा नहीं जा सका। रीफ़्रेश करके फिर कोशिश करें।',
      'context.manageBookmarks': 'बुकमार्क प्रबंधित करें',
      'context.settings': 'सेटिंग्स',
      'refresh.title': 'रिफ़्रेश की पुष्टि करें',
      'refresh.message': 'यह बटन बुकमार्क दोबारा लोड करेगा। जारी रखें?',
      'common.yes': 'हाँ',
      'common.no': 'नहीं',
      'common.decrease': 'घटाएँ',
      'common.increase': 'बढ़ाएँ',
      'common.loadMore': 'और लोड करें ({count} शेष)',
      'action.settings': 'सेटिंग्स',
      'action.themeToDark': 'सेटिंग के लिए गहरी थीम चुनें',
      'action.themeToLight': 'सेटिंग के लिए हल्की थीम चुनें',
      'action.refresh': 'बुकमार्क रिफ़्रेश करें',
      'action.search': 'बुकमार्क खोजें',
      'action.page': 'पेज की कार्रवाइयाँ',
      'action.folderNav': 'बुकमार्क फ़ोल्डर',
      'action.manageFolders': 'दिखाए गए फ़ोल्डर प्रबंधित करें',
      'about.desc': 'TroveTab आपके बुकमार्क को एक सुव्यवस्थित नए टैब पेज में बदलता है। बुकमार्क और एक्सटेंशन सेटिंग्स आपके उपकरण पर ही संसाधित होते हैं और अपलोड नहीं किए जाते।',
      'about.privacy': 'एक्सटेंशन किसी चित्र प्रदाता से तभी जुड़ता है जब आप ऑनलाइन वॉलपेपर का उपयोग करते हैं।',
      'wallpaper.system': 'सिस्टम का डिफ़ॉल्ट वॉलपेपर',
      'wallpaper.upload': 'कस्टम वॉलपेपर',
      'wallpaper.library': 'सुझाए गए वॉलपेपर',
      'wallpaper.previous': 'पिछला वॉलपेपर उपयोग करें',
      'wallpaper.systemDesc': 'बिना इंटरनेट के अंतर्निहित डिफ़ॉल्ट पृष्ठभूमि उपयोग करें।',
      'wallpaper.uploadDesc': 'वॉलपेपर के लिए उपकरण से अधिकतम 4K का चित्र चुनें।',
      'wallpaper.previousDesc': 'पिछले वॉलपेपर पर वापस जाएँ।',
      'wallpaper.previousEmpty': 'अभी कोई पिछला वॉलपेपर नहीं है।',
      'wallpaper.previousSystem': 'पिछला वॉलपेपर सिस्टम का डिफ़ॉल्ट है।',
      'wallpaper.privacy': 'Microsoft वॉलपेपर सक्षम होने पर केवल Bing का दैनिक वॉलपेपर माँगा जाता है।',
      'wallpaper.currentSelected': 'वर्तमान में चयनित वॉलपेपर।',
      'wallpaper.currentSystem': 'सिस्टम का डिफ़ॉल्ट वॉलपेपर उपयोग हो रहा है।',
      'wallpaper.fetch': 'थंबनेल दोबारा लोड करें',
      'wallpaper.fetching': 'लोड हो रहा है',
      'wallpaper.refreshing': 'रिफ़्रेश हो रहा है',
      'wallpaper.change': 'वॉलपेपर बदलें',
      'wallpaper.libraryFailed': 'वॉलपेपर के थंबनेल लोड नहीं हुए। बाद में फिर कोशिश करें।',
      'wallpaper.localBlocked': 'वॉलपेपर के थंबनेल नहीं मिल सके। इसे ब्राउज़र एक्सटेंशन के रूप में लोड करें।',
      'wallpaper.timeout': 'Bing वॉलपेपर अनुरोध का समय समाप्त हो गया। कनेक्शन जाँचें और फिर कोशिश करें।',
      'wallpaper.permission': 'सुझाए गए वॉलपेपर लोड करने के लिए फिर कोशिश करें पर क्लिक करें और Bing तक पहुँच की अनुमति दें।',
      'wallpaper.retry': 'फिर कोशिश करें',
      'wallpaper.bingDaily': 'Microsoft Bing दैनिक वॉलपेपर',
      'wallpaper.bingTitle': 'Bing वॉलपेपर',
      'wallpaper.bingFailed': 'Microsoft वॉलपेपर लोड नहीं हुआ। एक्सटेंशन प्रबंधक में एक्सटेंशन दोबारा लोड करें और फिर कोशिश करें।',
      'wallpaper.bingCors': 'Bing ने क्रॉस-ऑरिजिन अनुरोध रोक दिया। इसे ब्राउज़र एक्सटेंशन के रूप में लोड करें।',
      'wallpaper.imageTooLarge': 'चित्र का आकार 4K से अधिक नहीं हो सकता।',
      'wallpaper.fileTooLarge': 'चित्र फ़ाइल 5 MB से अधिक नहीं हो सकती।',
      'wallpaper.invalidImage': 'यह चित्र पढ़ा नहीं जा सका। एक मान्य चित्र फ़ाइल चुनें।',
      'import.desc': 'वर्तमान सेटिंग्स को JSON फ़ाइल में निर्यात करें या उपकरण की JSON फ़ाइल से आयात करें।',
      'import.export': 'सेटिंग्स JSON निर्यात करें',
      'import.import': 'उपकरण से आयात करें',
      'import.noReset': 'आयात / निर्यात पेज पर रीसेट करने के लिए कुछ नहीं है।',
      'import.exported': 'वर्तमान सेटिंग्स निर्यात हो गईं।',
      'import.imported': 'सेटिंग्स आयात हो गईं। उपकरण पर सहेजने के लिए सहेजें पर क्लिक करें।',
      'import.invalid': 'अमान्य JSON प्रारूप।',
      'import.failed': 'आयात विफल हुआ। JSON फ़ाइल जाँचें।',
      'import.readFailed': 'फ़ाइल पढ़ने में विफल। इसे दोबारा चुनें।',
      'import.tooLarge': 'सेटिंग्स फ़ाइल 8 MB से अधिक नहीं हो सकती।',
      'import.unsupportedVersion': 'इस सेटिंग्स फ़ाइल का संस्करण समर्थित नहीं है।',
      'settings.saveFailed': 'सेटिंग्स सहेजी नहीं जा सकीं। छोटा कस्टम वॉलपेपर चुनें और फिर कोशिश करें।',
      'drawer.title': 'दिखाने के लिए फ़ोल्डर चुनें',
      'drawer.desc': 'साइडबार में फ़ोल्डर दिखाने के लिए स्विच चालू करें। छिपाने के लिए बंद करें। बुकमार्क हटाए नहीं जाएँगे।',
      'drawer.topCounter': 'साइडबार में दिखाए गए',
      'drawer.counter': '{visible} / {total} दिखाए गए',
      'drawer.displayAll': 'सभी दिखाएँ',
      'drawer.displayAllDesc': 'सभी फ़ोल्डर दिखाने के लिए चालू करें। सभी छिपाने के लिए बंद करें।',
      'drawer.homeDefaultState': 'होम कार्ड की डिफ़ॉल्ट स्थिति',
      'drawer.defaultExpanded': 'डिफ़ॉल्ट रूप से खुले',
      'drawer.defaultCollapsed': 'डिफ़ॉल्ट रूप से बंद',
      'drawer.homeDefaultHint': 'बदलाव सभी होम कार्ड पर लागू होगा। बाद में हाथ से किए बदलाव याद रखे जाएँगे।',
      'drawer.expand': 'फ़ोल्डर खोलें या समेटें',
      'drawer.hide': 'फ़ोल्डर छिपाएँ',
      'drawer.show': 'फ़ोल्डर दिखाएँ',
      'alert.bookmarkManager': 'ब्राउज़र एक्सटेंशन को सीधे बुकमार्क प्रबंधक खोलने नहीं देता। पता बार में {url} दर्ज करें।',
      'alert.localBookmarkManager': 'ब्राउज़र का बुकमार्क प्रबंधक नहीं खुल सका। इसे ब्राउज़र एक्सटेंशन के रूप में लोड करें।',
    },
    de: {
      'settings.title': 'Einstellungen',
      'document.title': 'TroveTab · Neuer Tab',
      'settings.searchPlaceholder': 'Einstellungen suchen',
      'settings.searchResults': 'Suchergebnisse',
      'settings.noResults': 'Keine passenden Einstellungen',
      'settings.save': 'Speichern',
      'settings.reset': 'Standard wiederherstellen',
      'settings.close': 'Schließen',
      'settings.back': 'Zurück',
      'nav.theme': 'Designfarbe',
      'nav.language': 'Sprache',
      'nav.sidebar': 'Seitenleiste',
      'nav.search': 'Suchfeld',
      'nav.filters': 'Kategorien',
      'nav.list': 'Lesezeichenliste',
      'nav.cards': 'Lesezeichenkarten',
      'nav.wallpaper': 'Hintergrundbild',
      'nav.importExport': 'Import / Export',
      'nav.about': 'Über TroveTab',
      'section.theme': 'Designfarbe',
      'section.language': 'Sprache',
      'section.searchBox': 'Suchfeldgestaltung',
      'section.filters': 'Kategoriegestaltung',
      'section.list': 'Lesezeichenliste',
      'section.sidebar': 'Seitenleiste',
      'section.cards': 'Lesezeichenkarten',
      'section.wallpaperSource': 'Bildquelle',
      'section.currentWallpaper': 'Aktuelles Hintergrundbild',
      'section.recommendedWallpaper': 'Empfohlene Hintergrundbilder',
      'section.importExport': 'Import / Export',
      'section.privacy': 'Datenschutz',
      'field.themeColor': 'Designfarbe',
      'color.hue': 'Farbton',
      'color.surface': 'Sättigung und Helligkeit der Designfarbe anpassen',
      'color.surfaceValue': 'Sättigung {saturation}%, Helligkeit {brightness}%',
      'field.interfaceLanguage': 'Anzeigesprache',
      'field.radius': 'Eckenradius',
      'field.bgOpacity': 'Hintergrunddeckkraft',
      'field.height': 'Höhe',
      'field.width': 'Breite',
      'field.x': 'Horizontale Position',
      'field.y': 'Vertikale Position',
      'field.gap': 'Abstand',
      'field.columns': 'Karten pro Zeile',
      'field.cardHeight': 'Kartenhöhe',
      'field.rowGap': 'Zeilenabstand',
      'field.columnGap': 'Spaltenabstand',
      'field.marginLeft': 'Linker Rand',
      'field.marginRight': 'Rechter Rand',
      'field.marginTop': 'Oberer Rand',
      'field.menuLayout': 'Menüanordnung',
      'field.openTarget': 'Lesezeichen öffnen in',
      'field.newFolderDefaultVisible': 'Neue Ordner standardmäßig anzeigen',
      'field.cardBlur': 'Hintergrundunschärfe',
      'language.zh': 'Chinesisch (vereinfacht)',
      'language.en': 'English',
      'layout.vertical': 'Vertikale Symbole',
      'layout.expanded': 'Horizontale Liste',
      'target.current': 'Aktueller Tab',
      'target.new': 'Neuer Tab',
      'default.value': 'Standard: {value}',
      'summary.browserSearch': 'Standardsuchmaschine des Browsers',
      'summary.list': '{columns} Spalten · {height}px hoch · Abstände {rowGap}/{columnGap}px',
      'summary.filters': '{width}×{height}px · Abstand {gap}px',
      'summary.sidebar': '{layout} · Deckkraft {opacity}% · neue Ordner {newFolder}',
      'summary.cards': '{target} · Deckkraft {opacity}% · Unschärfe {blur}px',
      'summary.newFolder.show': 'sichtbar',
      'summary.newFolder.hide': 'ausgeblendet',
      'summary.language.zh': 'Chinesisch (vereinfacht)',
      'summary.language.en': 'English',
      'search.placeholder': 'Mit der Standardsuchmaschine oder in Lesezeichen suchen...',
      'search.noResult': 'Keine Ergebnisse für „{query}“',
      'search.enterToSearch': 'Enter drücken, um mit der Standardsuchmaschine zu suchen.',
      'content.all': 'Alle Lesezeichen',
      'content.count': '{count} Links',
      'content.bookmarkCount': '{count} Lesezeichen',
      'content.recent': 'Neue Lesezeichen',
      'content.recentMeta': 'Neue Links nach dem Zeitpunkt des Hinzufügens sortiert',
      'content.folderFallback': 'Ordner',
      'content.rootFallback': 'Lesezeichenleiste',
      'empty.folder': 'Dieser Ordner ist leer',
      'empty.folderDesc': 'Fügen Sie im Browser Lesezeichen zu diesem Ordner hinzu und aktualisieren Sie die Seite.',
      'empty.noBookmarks': 'Noch keine Lesezeichen',
      'empty.noBookmarksDesc': 'Die Browser-Lesezeichen enthalten keine anzeigbaren URLs.',
      'empty.noBrowser': 'Browser-Lesezeichen sind nicht verfügbar',
      'empty.noBrowserDesc': 'Laden Sie diesen Ordner über die Erweiterungsverwaltung von Chrome / Edge.',
      'empty.loadFailed': 'Lesezeichen konnten nicht gelesen werden',
      'empty.permission': 'Prüfen Sie, ob die Erweiterung die Berechtigung bookmarks hat.',
      'quick.all': 'Alle',
      'quick.recent': 'Neue',
      'view.switch': 'Ansicht wechseln',
      'view.grid': 'Rasteransicht',
      'view.list': 'Listenansicht',
      'footer': 'TroveTab · Ihre Lesezeichen, Ihr neuer Tab',
      'backToTop.label': 'Nach oben',
      'context.openAll': 'Alle Lesezeichen öffnen',
      'context.emptyFolder': 'Dieser Ordner enthält keine Lesezeichen, die geöffnet werden können.',
      'context.confirmOpenAll': '{count} Seiten aus „{name}“ und seinen Unterordnern öffnen?',
      'context.openingBookmarks': 'Öffnen: {opened}/{total}…',
      'context.openBookmarksFailed': '{opened} Tabs geöffnet; {failed} konnten nicht geöffnet werden.',
      'context.readFolderFailed': 'Dieser Ordner konnte nicht gelesen werden. Neu laden und erneut versuchen.',
      'context.manageBookmarks': 'Lesezeichen verwalten',
      'context.settings': 'Einstellungen',
      'refresh.title': 'Aktualisierung bestätigen',
      'refresh.message': 'Die Lesezeichen werden neu geladen. Fortfahren?',
      'common.yes': 'Ja',
      'common.no': 'Nein',
      'common.decrease': 'Verringern',
      'common.increase': 'Erhöhen',
      'common.loadMore': 'Mehr laden ({count} verbleibend)',
      'action.settings': 'Einstellungen',
      'action.themeToDark': 'Dunkles Design für Einstellungen aktivieren',
      'action.themeToLight': 'Helles Design für Einstellungen aktivieren',
      'action.refresh': 'Lesezeichen aktualisieren',
      'action.search': 'Lesezeichen suchen',
      'action.page': 'Seitenaktionen',
      'action.folderNav': 'Lesezeichenordner',
      'action.manageFolders': 'Sichtbare Ordner verwalten',
      'about.desc': 'TroveTab verwandelt Ihre Lesezeichen in eine übersichtliche Startseite für neue Tabs. Lesezeichen und Einstellungen werden lokal verarbeitet und nicht hochgeladen.',
      'about.privacy': 'Die Erweiterung verbindet sich nur mit einem Bildanbieter, wenn Sie Online-Hintergrundbilder verwenden.',
      'wallpaper.system': 'Standardhintergrund',
      'wallpaper.upload': 'Eigenes Hintergrundbild',
      'wallpaper.library': 'Empfohlene Hintergrundbilder',
      'wallpaper.previous': 'Vorheriges Hintergrundbild verwenden',
      'wallpaper.systemDesc': 'Integrierten Standardhintergrund ohne Internetzugriff verwenden.',
      'wallpaper.uploadDesc': 'Wählen Sie ein lokales Bild mit einer Auflösung von bis zu 4K.',
      'wallpaper.previousDesc': 'Zum zuletzt verwendeten Hintergrundbild wechseln.',
      'wallpaper.previousEmpty': 'Noch kein vorheriges Hintergrundbild.',
      'wallpaper.previousSystem': 'Das vorherige Bild ist der Standardhintergrund.',
      'wallpaper.privacy': 'Bei Microsoft-Hintergrundbildern wird nur das tägliche Bing-Bild angefordert.',
      'wallpaper.currentSelected': 'Aktuell ausgewähltes Hintergrundbild.',
      'wallpaper.currentSystem': 'Der Standardhintergrund wird verwendet.',
      'wallpaper.fetch': 'Vorschaubilder neu laden',
      'wallpaper.fetching': 'Wird geladen',
      'wallpaper.refreshing': 'Wird aktualisiert',
      'wallpaper.change': 'Hintergrundbild wechseln',
      'wallpaper.libraryFailed': 'Vorschaubilder konnten nicht geladen werden. Versuchen Sie es später erneut.',
      'wallpaper.localBlocked': 'Vorschaubilder sind nicht verfügbar. Laden Sie TroveTab als Browser-Erweiterung.',
      'wallpaper.timeout': 'Zeitüberschreitung bei der Bing-Bildanfrage. Prüfen Sie Ihre Verbindung und versuchen Sie es erneut.',
      'wallpaper.permission': 'Klicken Sie auf Erneut versuchen und erlauben Sie den Zugriff auf Bing, um empfohlene Hintergrundbilder zu laden.',
      'wallpaper.retry': 'Erneut versuchen',
      'wallpaper.bingDaily': 'Tägliches Microsoft Bing-Bild',
      'wallpaper.bingTitle': 'Bing-Hintergrundbild',
      'wallpaper.bingFailed': 'Microsoft-Hintergrundbild konnte nicht geladen werden. Laden Sie die Erweiterung neu und versuchen Sie es erneut.',
      'wallpaper.bingCors': 'Bing blockiert die ursprungsübergreifende Anfrage. Laden Sie TroveTab als Browser-Erweiterung.',
      'wallpaper.imageTooLarge': 'Die Bildauflösung darf 4K nicht überschreiten.',
      'wallpaper.fileTooLarge': 'Bilddateien dürfen 5 MB nicht überschreiten.',
      'wallpaper.invalidImage': 'Das Bild konnte nicht gelesen werden. Wählen Sie eine gültige Bilddatei.',
      'import.desc': 'Exportieren Sie die Einstellungen als JSON-Datei oder importieren Sie eine lokale JSON-Datei.',
      'import.export': 'Einstellungen als JSON exportieren',
      'import.import': 'Lokale Datei importieren',
      'import.noReset': 'Auf der Import-/Exportseite gibt es nichts zurückzusetzen.',
      'import.exported': 'Aktuelle Einstellungen exportiert.',
      'import.imported': 'Einstellungen importiert. Klicken Sie auf Speichern, um sie lokal zu sichern.',
      'import.invalid': 'Ungültiges JSON-Format.',
      'import.failed': 'Import fehlgeschlagen. Prüfen Sie die JSON-Datei.',
      'import.readFailed': 'Datei konnte nicht gelesen werden. Wählen Sie sie erneut.',
      'import.tooLarge': 'Einstellungsdateien dürfen 8 MB nicht überschreiten.',
      'import.unsupportedVersion': 'Diese Version der Einstellungsdatei wird nicht unterstützt.',
      'settings.saveFailed': 'Einstellungen konnten nicht gespeichert werden. Wählen Sie ein kleineres Hintergrundbild und versuchen Sie es erneut.',
      'drawer.title': 'Anzuzeigende Ordner auswählen',
      'drawer.desc': 'Aktivieren Sie Ordner, um sie in der Seitenleiste anzuzeigen. Deaktivieren blendet sie aus. Lesezeichen werden nicht gelöscht.',
      'drawer.topCounter': 'In Seitenleiste sichtbar',
      'drawer.counter': '{visible} / {total} sichtbar',
      'drawer.displayAll': 'Alle anzeigen',
      'drawer.displayAllDesc': 'Aktivieren zeigt alle Ordner an. Deaktivieren blendet alle Ordner aus.',
      'drawer.homeDefaultState': 'Standardzustand der Startseitenkarten',
      'drawer.defaultExpanded': 'Standardmäßig ausgeklappt',
      'drawer.defaultCollapsed': 'Standardmäßig eingeklappt',
      'drawer.homeDefaultHint': 'Gilt für alle Startseitenkarten. Spätere manuelle Änderungen werden gespeichert.',
      'drawer.expand': 'Ordner auf- oder zuklappen',
      'drawer.hide': 'Ordner ausblenden',
      'drawer.show': 'Ordner anzeigen',
      'alert.bookmarkManager': 'Der Browser erlaubt kein direktes Öffnen der Lesezeichenverwaltung. Geben Sie {url} in die Adressleiste ein.',
      'alert.localBookmarkManager': 'Die Lesezeichenverwaltung konnte nicht geöffnet werden. Laden Sie TroveTab als Browser-Erweiterung.',
    },
  };
  function currentLanguage() {
    return isSupportedLanguage(languageSettings.language) ? languageSettings.language : defaultLanguageSettings.language;
  }
  function t(key, vars = {}) {
    const lang = currentLanguage();
    const source = i18n[lang][key] ?? i18n.en[key] ?? key;
    return Object.entries(vars).reduce((text, [name, value]) => text.replaceAll(`{${name}}`, String(value)), source);
  }
  applyUiTheme(loadUiTheme());
  themeToggle.addEventListener('click', () => {
    const next = document.body.getAttribute('data-theme') === 'light' ? 'dark' : 'light';
    applyUiTheme(next);
    try { localStorage.setItem(uiThemeStorageKey, next); } catch { /* The visual choice still applies for this tab. */ }
  });
  function saveLanguageSettings() {
    localStorage.setItem('bt_language_settings', JSON.stringify(languageSettings));
  }
  const searchInput = document.getElementById('searchInput');
  const searchResultsSection = document.getElementById('searchResultsSection');
  const searchResultsGrid = document.getElementById('searchResultsGrid');
  const quickFilterButtons = document.querySelectorAll('[data-filter]');
  const emptyState = document.getElementById('emptyState');
  const emptyTitle = document.getElementById('emptyTitle');
  const emptyDesc = emptyState?.querySelector('.empty-desc');
  let emptyMessage = null;
  const bookmarksPanel = document.getElementById('bookmarksPanel');
  const bookmarkSections = document.getElementById('bookmarkSections');
  const contentTitle = document.getElementById('contentTitle');
  const contentMeta = document.getElementById('contentMeta');
  const contentCount = document.getElementById('contentCount');
  const viewModeButtons = document.querySelectorAll('[data-view-mode]');
  const searchEngineSummary = document.getElementById('searchEngineSummary');
  function syncSearchUI() {
    searchInput.placeholder = layoutSettings.mode === 'panorama' ? lt(21) : t('search.placeholder');
    searchEngineSummary.textContent = t('summary.browserSearch');
  }

  let allBookmarks = [];
  let searchDebounceTimer = 0;

  function matchText(item, query) {
    const q = query.toLowerCase();
    return [item.title, item.url, item.domain].some(value => String(value || '').toLowerCase().includes(q));
  }

  function hideSearchResults() {
    searchResultsSection.hidden = true;
    searchResultsGrid.innerHTML = '';
    if (emptyState) emptyState.hidden = true;
  }

  function showSearchResults(items, query) {
    removeStaticSections();
    if (bookmarksPanel) bookmarksPanel.hidden = true;
    if (emptyState) emptyState.hidden = true;
    if (!items.length) {
      searchResultsSection.hidden = true;
      searchResultsGrid.innerHTML = '';
      showEmpty('search.noResult', 'search.enterToSearch', { vars: { query } });
      contentCount.textContent = t('content.count', { count: 0 });
      return;
    }
    searchResultsGrid.innerHTML = items.map(item => bookmarkCard(item)).join('');
    searchResultsSection.hidden = false;
    contentCount.textContent = t('content.count', { count: items.length });
  }

  async function renderSearchSuggestions() {
    const query = searchInput.value.trim();
    renderPanorama();
    if (!query) {
      hideSearchResults();
      renderActiveView();
      return;
    }

    const bookmarkMatches = allBookmarks
      .filter(item => matchText(item, query))
      .slice(0, 12)
      .map(item => ({ ...item, source: 'bookmark' }));

    const seen = new Set();
    const merged = bookmarkMatches.filter(item => {
      const key = item.url || item.title;
      if (!key || seen.has(key)) return false;
      seen.add(key);
      return true;
    }).slice(0, 12);
    showSearchResults(merged, query);
  }

  searchInput.addEventListener('input', () => {
    window.clearTimeout(searchDebounceTimer);
    searchDebounceTimer = window.setTimeout(renderSearchSuggestions, 120);
  });
  searchInput.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' || e.isComposing || e.keyCode === 229) return;
    const query = searchInput.value.trim();
    if (!query) return;
    if (typeof chrome !== 'undefined' && chrome.search?.query) {
      chrome.search.query({ text: query, disposition: 'CURRENT_TAB' });
    }
  });
  syncSearchUI();

  // ===== 侧边栏文件夹切换 =====
  // 数据原型：未来对接 chrome.bookmarks 后会替换成真实文件夹元数据
  const DEFAULT_ICONS = {
    home:    `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 11.5L12 4l9 7.5"/><path d="M5 10v9a1 1 0 0 0 1 1h4v-6h4v6h4a1 1 0 0 0 1-1v-9"/></svg>`,
    work:    `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="7" height="7" rx="1.5"/><rect x="14" y="4" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/></svg>`,
    ai:      `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2v4M12 18v4M2 12h4M18 12h4M4.93 4.93l2.83 2.83M16.24 16.24l2.83 2.83M4.93 19.07l2.83-2.83M16.24 7.76l2.83-2.83"/><circle cx="12" cy="12" r="3"/></svg>`,
    reading: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 4h7a3 3 0 0 1 3 3v13"/><path d="M22 4h-7a3 3 0 0 0-3 3v13"/><path d="M2 4v15h7a3 3 0 0 1 3 3"/><path d="M22 4v15h-7a3 3 0 0 0-3 3"/></svg>`,
    design:  `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 19l7-7 3 3-7 7-3-3z"/><path d="M18 13l-1.5-7.5L2 2l3.5 14.5L13 18l5-5z"/><path d="M2 2l7.586 7.586"/><circle cx="11" cy="11" r="2"/></svg>`,
    dev:     `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="16 18 22 12 16 6"/><polyline points="8 6 2 12 8 18"/></svg>`,
    play:    `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="6" width="20" height="12" rx="3"/><circle cx="9" cy="12" r="1.5"/><circle cx="15" cy="12" r="1.5"/></svg>`,
    tools:   `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14.7 6.3a4 4 0 0 0 5 5L21 14a8 8 0 1 1-7-7z"/></svg>`,
    cooking: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 11h18l-2 8H5z"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>`,
    learning:`<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 10v6M2 10l10-5 10 5-10 5z"/><path d="M6 12v5c3 3 9 3 12 0v-5"/></svg>`,
    inspiration:`<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18h6"/><path d="M10 22h4"/><path d="M12 2a7 7 0 0 0-4 12.7c.6.5 1 1.3 1 2v1.3h6v-1.3c0-.7.4-1.5 1-2A7 7 0 0 0 12 2z"/></svg>`,
    shopping:`<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="9" cy="21" r="1"/><circle cx="20" cy="21" r="1"/><path d="M1 1h4l2.7 13.4a2 2 0 0 0 2 1.6h9.7a2 2 0 0 0 2-1.6L23 6H6"/></svg>`,
    family:  `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20.84 4.6a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.07a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.79 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/></svg>`,
    later:   `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><polyline points="12 7 12 12 15 14"/></svg>`,
    video:   `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="23 7 16 12 23 17 23 7"/><rect x="1" y="5" width="15" height="14" rx="2"/></svg>`,
    podcast: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="2" width="6" height="11" rx="3"/><path d="M5 10v2a7 7 0 0 0 14 0v-2"/><line x1="12" y1="19" x2="12" y2="22"/></svg>`,
    font:    `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="4 7 4 4 20 4 20 7"/><line x1="9" y1="20" x2="15" y2="20"/><line x1="12" y1="4" x2="12" y2="20"/></svg>`,
    subscribe:`<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 11a9 9 0 0 1 9 9"/><path d="M4 4a16 16 0 0 1 16 16"/><circle cx="5" cy="19" r="1"/></svg>`,
    api:     `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="9" y1="13" x2="15" y2="13"/><line x1="9" y1="17" x2="13" y2="17"/></svg>`,
    job:     `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="7" width="20" height="14" rx="2"/><path d="M16 7V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v2"/></svg>`,
    travel:  `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 16v-2a4 4 0 0 0-4-4H3"/><path d="M14 7l3 3-3 3"/><path d="M3 21V5a2 2 0 0 1 2-2h12"/></svg>`,
    finance: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="12" y1="1" x2="12" y2="23"/><path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/></svg>`,
    health:  `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12h4l2-7 4 14 2-7h6"/></svg>`,
    archive: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="21 8 21 21 3 21 3 8"/><rect x="1" y="3" width="22" height="5"/><line x1="10" y1="12" x2="14" y2="12"/></svg>`,
  };

  // 图标可以是：1) 预设 key  2) SVG 字符串（含 <svg） 3) Emoji/文字
  function resolveIcon(icon, fallbackKey) {
    if (!icon) return DEFAULT_ICONS[fallbackKey] || DEFAULT_ICONS.work;
    if (icon.startsWith('<svg')) return icon;
    if (DEFAULT_ICONS[icon]) return DEFAULT_ICONS[icon];
    // Emoji / 文字：包一层居中样式
    return `<span style="font-size:13px;line-height:1;user-select:none">${icon}</span>`;
  }

  let FOLDERS = [];

  const railList     = document.getElementById('railList');
  let activeFolderId = '';
  let activeQuickFilter = 'all';
  const bookmarkBatchSize = 120;
  let currentBookmarkItems = [];
  let renderedBookmarkCount = 0;
  let bookmarkLoadObserver = null;

  function hasBookmarksApi() {
    return typeof chrome !== 'undefined' && chrome.bookmarks && typeof chrome.bookmarks.getTree === 'function';
  }

  function bookmarksGetTree() {
    return new Promise((resolve, reject) => {
      chrome.bookmarks.getTree((tree) => {
        const err = chrome.runtime?.lastError;
        if (err) reject(new Error(err.message));
        else resolve(tree || []);
      });
    });
  }

  function domainOf(url) {
    try {
      return new URL(url).hostname.replace(/^www\./, '');
    } catch {
      return '';
    }
  }

  function safeBookmarkUrl(value) {
    try {
      const url = new URL(value);
      return ['http:', 'https:', 'file:', 'ftp:'].includes(url.protocol) ? url.href : '';
    } catch {
      return '';
    }
  }

  function colorFor(input) {
    const colors = ['#4F46E5', '#10A37F', '#0EA5E9', '#E11D48', '#D97706', '#64748B', '#059669', '#7C3AED'];
    let hash = 0;
    for (const char of input || '') hash = ((hash << 5) - hash + char.charCodeAt(0)) | 0;
    return colors[Math.abs(hash) % colors.length];
  }

  function escapeHtml(value) {
    return String(value ?? '').replace(/[&<>"']/g, (char) => ({
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;'
    }[char]));
  }

  function faviconUrl(url) {
    if (typeof chrome !== 'undefined' && chrome.runtime?.getURL) {
      const faviconPath = `_favicon/?pageUrl=${encodeURIComponent(url)}&size=32`;
      return chrome.runtime.getURL(faviconPath);
    }
    return '';
  }
  function formatBookmarkDate(value) {
    if (!value) return '';
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return '';
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}/${month}/${day}`;
  }

  function bookmarkCard(bookmark) {
    const safeUrl = safeBookmarkUrl(bookmark.url);
    const title = bookmark.title || domainOf(safeUrl) || bookmark.url;
    const domain = domainOf(safeUrl);
    const initial = (title.trim()[0] || domain[0] || '?').toUpperCase();
    const icon = safeUrl ? faviconUrl(safeUrl) : '';
    const iconMarkup = icon
      ? `<img src="${escapeHtml(icon)}" alt="" width="16" height="16" />`
      : escapeHtml(initial);
    const targetAttr = behaviorSettings.bookmarkOpenTarget === 'new'
      ? ' target="_blank" rel="noopener noreferrer"'
      : '';
    const date = formatBookmarkDate(bookmark.dateAdded);
    return `
      <a class="card${safeUrl ? '' : ' is-disabled'}"${safeUrl ? ` href="${escapeHtml(safeUrl)}"${targetAttr}` : ' aria-disabled="true"'}>
        <div class="card-head">
          <div class="card-favicon">${iconMarkup}</div>
          <span class="card-domain">${escapeHtml(domain)}</span>
        </div>
        <div class="card-title">${escapeHtml(title)}</div>
        ${date ? `<div class="card-foot"><span class="card-date">${date}</span></div>` : ''}
      </a>
    `;
  }

  function removeStaticSections() {
    bookmarkLoadObserver?.disconnect();
    bookmarkLoadObserver = null;
    currentBookmarkItems = [];
    renderedBookmarkCount = 0;
    bookmarkSections.innerHTML = '';
  }

  function appendBookmarkBatch() {
    const grid = bookmarkSections.querySelector('.grid');
    const loadMore = bookmarkSections.querySelector('.bookmark-load-more');
    if (!grid || !loadMore) return;
    const nextItems = currentBookmarkItems.slice(renderedBookmarkCount, renderedBookmarkCount + bookmarkBatchSize);
    grid.insertAdjacentHTML('beforeend', nextItems.map(bookmarkCard).join(''));
    renderedBookmarkCount += nextItems.length;
    const remaining = currentBookmarkItems.length - renderedBookmarkCount;
    if (remaining <= 0) {
      bookmarkLoadObserver?.disconnect();
      bookmarkLoadObserver = null;
      loadMore.remove();
      return;
    }
    loadMore.textContent = t('common.loadMore', { count: remaining });
  }

  function renderBookmarkItems(items, sectionId) {
    removeStaticSections();
    currentBookmarkItems = items;
    const section = document.createElement('section');
    section.className = 'section';
    section.dataset.folder = sectionId;
    section.innerHTML = '<div class="grid"></div><button class="bookmark-load-more" type="button"></button>';
    bookmarkSections.appendChild(section);
    section.querySelector('.bookmark-load-more').addEventListener('click', appendBookmarkBatch);
    appendBookmarkBatch();
    const loadMore = section.querySelector('.bookmark-load-more');
    if (loadMore && 'IntersectionObserver' in window) {
      bookmarkLoadObserver = new IntersectionObserver((entries) => {
        if (entries.some(entry => entry.isIntersecting)) appendBookmarkBatch();
      }, { root: document.querySelector('.container'), rootMargin: '240px' });
      bookmarkLoadObserver.observe(loadMore);
    }
  }

  function setQuickFilter(filter) {
    activeQuickFilter = filter;
    quickFilterButtons.forEach(btn => {
      const active = btn.dataset.filter === filter;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-pressed', String(active));
    });
  }

  function renderAllBookmarks() {
    contentTitle.textContent = t('content.all');
    contentMeta.textContent = t('content.rootFallback');
    contentCount.textContent = t('content.count', { count: allBookmarks.length });
    if (!allBookmarks.length) {
      showEmpty('empty.noBookmarks', 'empty.noBookmarksDesc');
      return;
    }
    renderBookmarkItems(allBookmarks, '__all');
    if (bookmarksPanel) bookmarksPanel.hidden = false;
    if (emptyState) emptyState.hidden = true;
  }

  function renderRecentBookmarks() {
    const items = [...allBookmarks]
      .sort((a, b) => Number(b.dateAdded || 0) - Number(a.dateAdded || 0))
      .slice(0, 84);
    contentTitle.textContent = t('content.recent');
    contentMeta.textContent = t('content.recentMeta');
    contentCount.textContent = t('content.count', { count: items.length });
    if (!items.length) {
      showEmpty('empty.noBookmarks', 'empty.noBookmarksDesc');
      return;
    }
    renderBookmarkItems(items, '__recent');
    if (bookmarksPanel) bookmarksPanel.hidden = false;
    if (emptyState) emptyState.hidden = true;
  }

  function flattenBookmarkFolders(tree) {
    const result = [];
    function walk(node, parents = [], depth = 0, parentId = '') {
      const children = node.children || [];
      const folderChildren = children.filter(child => !child.url);
      const isBrowserRoot = !node.title && !node.parentId;
      const currentParents = isBrowserRoot ? parents : [...parents, node.title].filter(Boolean);
      const name = node.title || t('content.folderFallback');
      const path = currentParents.join(' / ') || name;
      const bookmarks = children
        .filter(child => child.url)
        .map(child => ({
          ...child,
          folderPath: path,
        }));
      let childParentId = parentId;
      if (!isBrowserRoot) {
        result.push({
          id: node.id,
          name,
          meta: t('content.bookmarkCount', { count: bookmarks.length }),
          color: colorFor(path),
          visible: true,
          icon: 'archive',
          path,
          depth,
          parentId,
          bookmarks,
          children,
        });
        childParentId = node.id;
      }
      folderChildren.forEach(child => walk(child, currentParents, isBrowserRoot ? depth : depth + 1, childParentId));
    }
    tree.forEach(root => walk(root, [], 0));
    return result;
  }

  function updateContentHeader(folder) {
    if (!folder) return;
    contentTitle.textContent = folder.name;
    contentMeta.textContent = folder.path || folder.name;
    contentCount.textContent = t('content.count', { count: folder.bookmarks.length });
  }

  function showEmpty(title, desc, options = {}) {
    emptyMessage = { title, desc, options };
    renderPanorama();
    removeStaticSections();
    searchResultsSection.hidden = true;
    searchResultsGrid.innerHTML = '';
    if (options.clearRail) railList.innerHTML = '';
    if (emptyTitle) emptyTitle.textContent = t(title, options.vars);
    if (emptyDesc) emptyDesc.textContent = options.detail || t(desc);
    if (emptyState) emptyState.hidden = layoutSettings.mode === 'panorama' && bookmarkLoadState === 'ready' && !searchInput.value.trim();
    if (bookmarksPanel) bookmarksPanel.hidden = true;
  }

  function renderRail() {
    renderPanorama();
    railList.innerHTML = '';
    FOLDERS.filter(isFolderVisible).forEach(f => {
      const btn = document.createElement('button');
      btn.className = 'rail-item' + (activeQuickFilter === 'folder' && f.id === activeFolderId ? ' is-active' : '');
      btn.dataset.folderId = f.id;
      btn.type = 'button';
      btn.setAttribute('aria-label', f.name);
      if (activeQuickFilter === 'folder' && f.id === activeFolderId) btn.setAttribute('aria-current', 'page');
      btn.innerHTML = `
        <span class="ri-icon">${resolveIcon(f.icon, f.id)}</span>
        <span class="ri-label">${escapeHtml(f.name)}</span>
      `;
      railList.appendChild(btn);
    });
  }

  function applyFolder(id) {
    activeFolderId = id;
    const folder = FOLDERS.find(item => item.id === id);
    if (!folder) {
      setQuickFilter('all');
      renderAllBookmarks();
      return;
    }
    updateContentHeader(folder);
    renderRail();
    railList.querySelectorAll('.rail-item').forEach(it => {
      const active = it.dataset.folderId === id;
      it.classList.toggle('is-active', active);
      if (active) it.setAttribute('aria-current', 'page');
      else it.removeAttribute('aria-current');
    });
    if (!folder.bookmarks.length) {
      showEmpty('empty.folder', 'empty.folderDesc');
      return;
    }
    renderBookmarkItems(folder.bookmarks, folder.id);
    if (bookmarksPanel) bookmarksPanel.hidden = false;
    if (emptyState) emptyState.hidden = true;
  }

  function renderActiveView() {
    if (layoutSettings.mode === 'panorama' && !searchInput.value.trim() && bookmarkLoadState === 'ready') {
      renderPanorama();
      if (emptyState) emptyState.hidden = true;
      return;
    }
    if (activeQuickFilter === 'recent') renderRecentBookmarks();
    else if (activeQuickFilter === 'folder') applyFolder(activeFolderId);
    else renderAllBookmarks();
  }

  let bookmarksRefreshTimer = 0;
  let bookmarkListenersBound = false;

  async function initBookmarks(options = {}) {
    bookmarkLoadState = 'loading';
    const preserveActive = Boolean(options.preserveActive);
    const previousActiveFolderId = activeFolderId;
    removeStaticSections();
    if (!hasBookmarksApi()) {
      bookmarkLoadState = 'failed';
      renderPanorama();
      showEmpty('empty.noBrowser', 'empty.noBrowserDesc', { clearRail: true });
      return;
    }

    try {
      const tree = await bookmarksGetTree();
      FOLDERS = flattenBookmarkFolders(tree);
      bookmarkLoadState = 'ready';
      applySavedFolderVisibility();
      allBookmarks = FOLDERS.flatMap(folder => folder.bookmarks);
      if (!FOLDERS.length) {
        showEmpty('empty.noBookmarks', 'empty.noBookmarksDesc', { clearRail: true });
        return;
      }
      activeFolderId = preserveActive && FOLDERS.some(folder => folder.id === previousActiveFolderId)
        ? previousActiveFolderId
        : FOLDERS[0].id;
      renderDrawer();
      renderRail();
      renderActiveView();
      bindBookmarkListeners();
    } catch (error) {
      bookmarkLoadState = 'failed';
      renderPanorama();
      showEmpty('empty.loadFailed', 'empty.permission', { clearRail: true, detail: error.message });
    }
  }

  function scheduleBookmarksRefresh() {
    window.clearTimeout(bookmarksRefreshTimer);
    bookmarksRefreshTimer = window.setTimeout(() => {
      initBookmarks({ preserveActive: true });
    }, 180);
  }

  function bindBookmarkListeners() {
    if (bookmarkListenersBound || !hasBookmarksApi()) return;
    [
      chrome.bookmarks.onCreated,
      chrome.bookmarks.onRemoved,
      chrome.bookmarks.onChanged,
      chrome.bookmarks.onMoved,
      chrome.bookmarks.onChildrenReordered,
      chrome.bookmarks.onImportEnded,
    ].filter(Boolean).forEach(event => event.addListener(scheduleBookmarksRefresh));
    bookmarkListenersBound = true;
  }

  railList.addEventListener('click', (e) => {
    const btn = e.target.closest('.rail-item');
    if (!btn) return;
    searchInput.value = '';
    hideSearchResults();
    setQuickFilter('folder');
    applyFolder(btn.dataset.folderId);
  });

  quickFilterButtons.forEach(btn => {
    btn.addEventListener('click', () => {
      searchInput.value = '';
      hideSearchResults();
      if (btn.dataset.filter === 'recent') {
        setQuickFilter('recent');
        renderRecentBookmarks();
        return;
      }
      setQuickFilter('all');
      renderAllBookmarks();
    });
  });

  // ===== 文件夹勾选抽屉 =====
  const drawerMask    = document.getElementById('drawerMask');
  const drawerClose   = document.getElementById('drawerClose');
  const drawerDone    = document.getElementById('drawerDone');
  const drawerList    = document.getElementById('drawerList');
  const drawerCounter = document.getElementById('drawerCounter');
  const drawerTopCounter = document.getElementById('drawerTopCounter');
  const drawerDisplayAll = document.getElementById('drawerDisplayAll');
  const panoramaDefaultState = document.getElementById('panoramaDefaultState');
  const panoramaDefaultStatus = document.getElementById('panoramaDefaultStatus');
  const railAdd       = document.getElementById('railAdd');
  function loadDrawerExpanded() {
    try {
      const saved = JSON.parse(localStorage.getItem('bt_drawer_expanded') || '[]');
      if (!Array.isArray(saved)) throw new Error('invalid drawer state');
      return new Set(saved.map(String));
    } catch {
      localStorage.removeItem('bt_drawer_expanded');
      return new Set();
    }
  }
  let drawerExpanded = loadDrawerExpanded();

  function isFolderVisible(folder) {
    return folder?.visible === true || folder?.visible === 'true';
  }
  function setFolderVisible(folder, visible) {
    folder.visible = visible === true || visible === 'true';
  }
  function saveFolderVisibility() {
    const saved = {};
    FOLDERS.forEach(f => { saved[f.id] = isFolderVisible(f); });
    localStorage.setItem('bt_folder_visible', JSON.stringify(saved));
  }
  function loadFolderVisibility() {
    try {
      const saved = JSON.parse(localStorage.getItem('bt_folder_visible') || '{}');
      return saved && typeof saved === 'object' && !Array.isArray(saved) ? saved : {};
    } catch {
      return {};
    }
  }
  function applySavedFolderVisibility() {
    const saved = loadFolderVisibility();
    const hasSavedVisibility = Object.keys(saved).length > 0;
    if (!hasSavedVisibility) {
      saveFolderVisibility();
      return;
    }
    let changed = false;
    FOLDERS.forEach(folder => {
      if (Object.prototype.hasOwnProperty.call(saved, folder.id)) {
        setFolderVisible(folder, saved[folder.id]);
      } else {
        const visible = behaviorSettings.showNewFoldersInSidebar === true;
        setFolderVisible(folder, visible);
        saved[folder.id] = visible;
        changed = true;
      }
    });
    if (changed) {
      localStorage.setItem('bt_folder_visible', JSON.stringify(saved));
    }
  }
  function saveDrawerExpanded() {
    localStorage.setItem('bt_drawer_expanded', JSON.stringify([...drawerExpanded]));
  }
  function buildFolderTreeMeta() {
    const childrenById = new Map();
    const parentById = new Map();
    const stack = [];
    FOLDERS.forEach(folder => {
      const depth = folder.depth || 0;
      const inferredParent = depth > 0 ? stack[depth - 1]?.id || '' : '';
      const parentId = folder.parentId || inferredParent;
      folder._parentId = parentId;
      parentById.set(folder.id, parentId);
      if (parentId) {
        if (!childrenById.has(parentId)) childrenById.set(parentId, []);
        childrenById.get(parentId).push(folder.id);
      }
      stack[depth] = folder;
      stack.length = depth + 1;
    });
    return { childrenById, parentById };
  }
  function ensureDrawerExpandedDefaults(childrenById) {
    if (localStorage.getItem('bt_drawer_expanded')) return;
    FOLDERS.forEach(folder => {
      if (childrenById.has(folder.id)) drawerExpanded.add(folder.id);
    });
  }
  function shouldShowDrawerFolder(folder, parentById) {
    let parentId = folder._parentId;
    const ancestors = new Set([folder.id]);
    while (parentId) {
      if (ancestors.has(parentId) || !drawerExpanded.has(parentId)) return false;
      ancestors.add(parentId);
      parentId = parentById.get(parentId);
    }
    return true;
  }

  function renderRow(f, childrenById) {
    const row = document.createElement('div');
    row.className = 'drawer-row';
    const visible = isFolderVisible(f);
    row.dataset.on = String(visible);
    row.dataset.folderId = f.id;
    row.dataset.depth = f.depth || 0;
    row.dataset.expanded = drawerExpanded.has(f.id);
    const depth = f.depth || 0;
    row.style.setProperty('--depth', depth);
    const hasChildren = childrenById.has(f.id);
    const tree = `
      <div class="dr-tree">
        <button class="dr-expand${hasChildren ? '' : ' is-empty'}" type="button" aria-label="${hasChildren ? t('drawer.expand') : ''}" tabindex="${hasChildren ? '0' : '-1'}">
          ${hasChildren ? '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M9 6l6 6-6 6"/></svg>' : ''}
        </button>
        ${hasChildren ? '' : '<span class="dr-dot" aria-hidden="true"></span>'}
      </div>`;
    const folderMeta = t('content.bookmarkCount', { count: f.bookmarks.length });
    row.innerHTML = `
      ${tree}
      <div class="dr-card">
        <div class="dr-folder-icon" aria-hidden="true">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7a2 2 0 0 1 2-2h4l2 2h6a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V7z"/></svg>
        </div>
        <div class="dr-info">
          <div class="dr-name">${escapeHtml(f.name)}</div>
          <div class="dr-meta"><span class="dr-path">${escapeHtml(f.path || '')}</span> · ${escapeHtml(folderMeta)}</div>
        </div>
        <button class="dr-toggle${visible ? ' is-on' : ''}" type="button" aria-pressed="${visible}" aria-label="${visible ? t('drawer.hide') : t('drawer.show')}"></button>
      </div>
    `;
    return row;
  }

  function renderDrawer() {
    drawerList.innerHTML = '';
    const { childrenById, parentById } = buildFolderTreeMeta();
    ensureDrawerExpandedDefaults(childrenById);

    FOLDERS
      .filter(folder => shouldShowDrawerFolder(folder, parentById))
      .forEach(folder => drawerList.appendChild(renderRow(folder, childrenById)));

    updateCounter();
  }
  function updateCounter() {
    const visible = FOLDERS.filter(isFolderVisible).length;
    drawerCounter.textContent = t('drawer.counter', { visible, total: FOLDERS.length });
    drawerTopCounter.innerHTML = `${layoutDrawerText('drawer.topCounter')} <span class="dh-count">${visible}</span> / ${FOLDERS.length}`;
    const allVisible = FOLDERS.length > 0 && visible === FOLDERS.length;
    drawerDisplayAll.dataset.on = String(allVisible);
    drawerDisplayAll.setAttribute('aria-pressed', String(allVisible));
  }

  drawerDisplayAll.addEventListener('click', () => {
    const nextVisible = !FOLDERS.length || FOLDERS.some(f => !isFolderVisible(f));
    FOLDERS.forEach(f => setFolderVisible(f, nextVisible));
    saveFolderVisibility();
    renderDrawer();
    applyVisibility();
  });

  panoramaDefaultState.addEventListener('change', () => {
    if (panoramaDefaultState.value === layoutSettings.defaultFolderState) return;
    const saved = commitLayoutSettings({ ...layoutSettings, defaultFolderState: panoramaDefaultState.value, collapsedFolderIds: [], expandedRootFolderIds: [] });
    panoramaDefaultStatus.textContent = saved ? '' : lt(17);
    panoramaDefaultState.value = layoutSettings.defaultFolderState;
  });

  drawerList.addEventListener('click', (e) => {
    const row = e.target.closest('.drawer-row');
    if (!row) return;
    const id = row.dataset.folderId;
    const folder = FOLDERS.find(f => f.id === id);
    if (!folder) return;

    if (e.target.closest('.dr-toggle')) {
      setFolderVisible(folder, !isFolderVisible(folder));
      const visible = isFolderVisible(folder);
      row.dataset.on = String(visible);
      const toggle = row.querySelector('.dr-toggle');
      if (toggle) {
        toggle.classList.toggle('is-on', visible);
        toggle.setAttribute('aria-pressed', String(visible));
        toggle.setAttribute('aria-label', visible ? t('drawer.hide') : t('drawer.show'));
      }
      updateCounter();
      saveFolderVisibility();
      applyVisibility();
      return;
    }

    const { childrenById } = buildFolderTreeMeta();
    if (!childrenById.has(id)) return;
    if (drawerExpanded.has(id)) drawerExpanded.delete(id);
    else drawerExpanded.add(id);
    saveDrawerExpanded();
    renderDrawer();
  });

  function applyVisibility() {
    const stillVisible = isFolderVisible(FOLDERS.find(f => f.id === activeFolderId));
    if (activeQuickFilter === 'folder' && !stillVisible) {
      activeFolderId = FOLDERS.find(isFolderVisible)?.id || '';
      if (!activeFolderId) setQuickFilter('all');
    }
    renderRail();
    renderActiveView();
  }

  function openDrawer() {
    panoramaDefaultStatus.textContent = '';
    renderDrawer();
    drawerMask.classList.add('is-open');
    activateModal(drawerMask, drawerClose);
  }
  function closeDrawer() {
    drawerMask.classList.remove('is-open');
    deactivateModal(drawerMask, layoutSettings.mode === 'panorama' ? document.getElementById('panoramaDisplay') : railAdd);
    applyVisibility();
  }

  railAdd.addEventListener('click', openDrawer);
  drawerClose.addEventListener('click', closeDrawer);
  drawerDone.addEventListener('click', closeDrawer);
  drawerMask.addEventListener('click', (e) => { if (e.target === drawerMask) closeDrawer(); });

  // ===== 设置面板 =====
  const settingsBtn    = document.querySelector('[aria-label="设置"]');
  const settingsMask   = document.getElementById('settingsMask');
  const settingsContent = settingsMask.querySelector('.settings-content');
  const settingsSidebar = settingsMask.querySelector('.settings-sidebar');
  const settingsClose  = document.getElementById('settingsClose');
  const settingsDone   = document.getElementById('settingsDone');
  const settingsSaveStatus = document.getElementById('settingsSaveStatus');
  const settingsReset  = document.getElementById('settingsReset');
  const settingsTitle  = document.getElementById('settingsTitle');
  const settingsBack   = document.getElementById('settingsBack');
  const settingsSearchInput = document.getElementById('settingsSearchInput');
  const settingsSearchView = document.getElementById('settingsSearchView');
  const settingsSearchResults = document.getElementById('settingsSearchResults');
  const settingsMainView = document.getElementById('settingsMainView');
  const aboutEntry = document.getElementById('aboutEntry');
  const themeStyleDetailView = document.getElementById('themeStyleDetailView');
  const themeStyleEntry = document.getElementById('themeStyleEntry');
  const themeStyleSummary = document.getElementById('themeStyleSummary');
  const languageDetailView = document.getElementById('languageDetailView');
  const languageEntry = document.getElementById('languageEntry');
  const languageSummary = document.getElementById('languageSummary');
  const searchEngineDetailView = document.getElementById('searchEngineDetailView');
  const searchEngineEntry = document.getElementById('searchEngineEntry');
  const filterStyleDetailView = document.getElementById('filterStyleDetailView');
  const filterStyleEntry = document.getElementById('filterStyleEntry');
  const filterStyleSummary = document.getElementById('filterStyleSummary');
  const listStyleDetailView = document.getElementById('listStyleDetailView');
  const listStyleEntry = document.getElementById('listStyleEntry');
  const listStyleSummary = document.getElementById('listStyleSummary');
  const sidebarStyleDetailView = document.getElementById('sidebarStyleDetailView');
  const sidebarStyleEntry = document.getElementById('sidebarStyleEntry');
  const sidebarStyleSummary = document.getElementById('sidebarStyleSummary');
  const cardStyleDetailView = document.getElementById('cardStyleDetailView');
  const cardStyleEntry = document.getElementById('cardStyleEntry');
  const cardStyleSummary = document.getElementById('cardStyleSummary');
  const wallpaperDetailView = document.getElementById('wallpaperDetailView');
  const wallpaperEntry = document.getElementById('wallpaperEntry');
  const wallpaperSummary = document.getElementById('wallpaperSummary');
  const wallpaperSourceList = document.getElementById('wallpaperSourceList');
  const wallpaperPreview = document.getElementById('wallpaperPreview');
  const wallpaperMeta = document.getElementById('wallpaperMeta');
  const wallpaperRefresh = document.getElementById('wallpaperRefresh');
  const wallpaperError = document.getElementById('wallpaperError');
  const wallpaperUploadInput = document.getElementById('wallpaperUploadInput');
  const wallpaperGrid = document.getElementById('wallpaperGrid');
  const previousWallpaperSource = document.getElementById('previousWallpaperSource');
  const previousWallpaperThumb = document.getElementById('previousWallpaperThumb');
  const importExportDetailView = document.getElementById('importExportDetailView');
  const importExportEntry = document.getElementById('importExportEntry');
  const settingsExportBtn = document.getElementById('settingsExportBtn');
  const settingsImportBtn = document.getElementById('settingsImportBtn');
  const settingsImportInput = document.getElementById('settingsImportInput');
  const settingsImportStatus = document.getElementById('settingsImportStatus');

  let activeModalMask = null;
  let activeModalTrigger = null;
  let modalInertedElements = [];
  let modalScrollPosition = 0;
  function modalFocusableElements(mask) {
    return [...mask.querySelectorAll('button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])')]
      .filter(element => !element.closest('[hidden]') && element.offsetParent !== null);
  }
  function activateModal(mask, initialFocus) {
    modalScrollPosition = window.scrollY;
    document.documentElement.classList.add('has-open-modal');
    activeModalMask = mask;
    activeModalTrigger = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    modalInertedElements = [...document.body.children].filter(element => element !== mask && !element.inert);
    modalInertedElements.forEach(element => { element.inert = true; });
    mask.setAttribute('aria-hidden', 'false');
    window.requestAnimationFrame(() => {
      const target = initialFocus || modalFocusableElements(mask)[0];
      target?.focus();
    });
  }
  function deactivateModal(mask, fallbackTrigger) {
    if (activeModalMask !== mask) return;
    closeCustomSelect();
    modalInertedElements.forEach(element => { element.inert = false; });
    modalInertedElements = [];
    mask.setAttribute('aria-hidden', 'true');
    const target = activeModalTrigger?.isConnected ? activeModalTrigger : fallbackTrigger;
    activeModalMask = null;
    activeModalTrigger = null;
    document.documentElement.classList.remove('has-open-modal');
    window.scrollTo({ top: modalScrollPosition, left: 0, behavior: 'auto' });
    target?.focus();
  }
  const listColumnsInput = document.getElementById('listColumnsInput');
  const listHeightInput = document.getElementById('listHeightInput');
  const listRowGapInput = document.getElementById('listRowGapInput');
  const listColumnGapInput = document.getElementById('listColumnGapInput');
  const listMarginLeftInput = document.getElementById('listMarginLeftInput');
  const listMarginRightInput = document.getElementById('listMarginRightInput');
  const listMarginTopInput = document.getElementById('listMarginTopInput');
  const filterRadiusInput = document.getElementById('filterRadiusInput');
  const filterGapInput = document.getElementById('filterGapInput');
  const filterWidthInput = document.getElementById('filterWidthInput');
  const filterHeightInput = document.getElementById('filterHeightInput');
  const themeColorInput = document.getElementById('themeColorInput');
  const themeColorSurface = document.getElementById('themeColorSurface');
  const themeColorCursor = document.getElementById('themeColorCursor');
  const themeColorSwatch = document.getElementById('themeColorSwatch');
  const themeHueInput = document.getElementById('themeHueInput');
  const themeHueLabel = document.getElementById('themeHueLabel');
  const themeRedInput = document.getElementById('themeRedInput');
  const themeGreenInput = document.getElementById('themeGreenInput');
  const themeBlueInput = document.getElementById('themeBlueInput');
  const languageSelect = document.getElementById('languageSelect');
  const searchRadiusInput = document.getElementById('searchRadiusInput');
  const searchBgOpacityInput = document.getElementById('searchBgOpacityInput');
  const searchHeightInput = document.getElementById('searchHeightInput');
  const searchWidthInput = document.getElementById('searchWidthInput');
  const searchXInput = document.getElementById('searchXInput');
  const searchYInput = document.getElementById('searchYInput');
  const sidebarOpacityInput = document.getElementById('sidebarOpacityInput');
  const sidebarLayoutSelect = document.getElementById('sidebarLayoutSelect');
  const newFolderVisibilityToggle = document.getElementById('newFolderVisibilityToggle');
  const bookmarkOpenTargetSelect = document.getElementById('bookmarkOpenTargetSelect');
  const cardOpacityInput = document.getElementById('cardOpacityInput');
  const cardBlurInput = document.getElementById('cardBlurInput');
  const contextMenu = document.getElementById('contextMenu');
  const contextMenuOpenAll = document.getElementById('contextMenuOpenAll');
  let contextMenuFolderId = '';
  let openingBookmarks = false;
  let bookmarkOpenProgress = { opened: 0, total: 0 };
  const contextMenuTabs = document.getElementById('contextMenuTabs');
  const contextMenuSettings = document.getElementById('contextMenuSettings');
  const refreshBtn = document.getElementById('refreshBtn');
  const refreshConfirmMask = document.getElementById('refreshConfirmMask');
  const refreshConfirmYes = document.getElementById('refreshConfirmYes');
  const refreshConfirmNo = document.getElementById('refreshConfirmNo');

  document.querySelectorAll('.default-note').forEach((note) => {
    const tip = note.textContent.trim();
    note.dataset.tip = tip;
    note.textContent = '?';
    note.setAttribute('role', 'button');
    note.setAttribute('tabindex', '0');
    note.setAttribute('aria-label', tip);
  });

  function getSettingLabelText(label) {
    const clone = label.cloneNode(true);
    clone.querySelectorAll('.default-note').forEach(note => note.remove());
    return clone.textContent.trim();
  }
  let settingsSearchIndex = [];
  const pageLayoutDetailView = document.getElementById('pageLayoutDetailView');
  const pageLayoutEntry = document.getElementById('pageLayoutEntry');
  const settingsSearchViewMap = [
    [pageLayoutDetailView, 'page-layout', 'layout.settings'],
    [themeStyleDetailView, 'theme-style', 'nav.theme'],
    [languageDetailView, 'language', 'nav.language'],
    [searchEngineDetailView, 'search-engine', 'nav.search'],
    [filterStyleDetailView, 'filter-style', 'nav.filters'],
    [listStyleDetailView, 'list-style', 'nav.list'],
    [sidebarStyleDetailView, 'sidebar-style', 'nav.sidebar'],
    [cardStyleDetailView, 'card-style', 'nav.cards'],
    [wallpaperDetailView, 'wallpaper', 'nav.wallpaper'],
    [importExportDetailView, 'import-export', 'nav.importExport'],
  ];
  function rebuildSettingsSearchIndex() {
    settingsSearchIndex = [
      { name: t('nav.about'), path: t('nav.about'), view: 'main' },
      { name: t('section.privacy'), path: t('nav.about'), view: 'main' },
      { name: t('nav.language'), path: t('nav.language'), view: 'language' },
      { name: t('import.import'), path: t('nav.importExport'), view: 'import-export' },
      { name: t('import.export'), path: t('nav.importExport'), view: 'import-export' },
    ];
    settingsSearchViewMap.forEach(([viewEl, view, pathKey]) => {
      const path = pathKey === 'layout.settings' ? lt(0) : t(pathKey);
      viewEl.querySelectorAll('.settings-label').forEach(label => {
        const name = label.textContent.trim();
        if (name && name !== path) settingsSearchIndex.push({ name, path, view });
      });
      viewEl.querySelectorAll('.list-style-row label').forEach(label => {
        const name = getSettingLabelText(label);
        if (name) settingsSearchIndex.push({ name, path, view, targetId: label.getAttribute('for') || '' });
      });
    });
  }

  const defaultListStyle = {
    viewMode: 'list',
    columns: 8,
    height: 68,
    rowGap: 4,
    columnGap: 4,
    marginLeft: 32,
    marginRight: 12,
    marginTop: 8,
    filterRadius: 20,
    filterGap: 8,
    filterWidth: 118,
    filterHeight: 44,
  };
  let listStyle = loadListStyle();
  const defaultThemeStyle = { color: '#4F46E5' };
  let themeStyle = loadThemeStyle();
  let themePickerHsv = rgbToHsv(hexToRgb(themeStyle.color));
  const defaultSearchBoxStyle = { radius: 16, bgOpacity: 100, height: 56, width: 1240, x: 32, y: 38 };
  const maxSearchBoxWidth = 1800;
  let searchBoxStyle = loadSearchBoxStyle();
  const defaultAppearanceStyle = { sidebarLayout: 'vertical', sidebarOpacity: 42, cardOpacity: 92, cardBlur: 18 };
  let appearanceStyle = loadAppearanceStyle();
  const defaultBehaviorSettings = {
    bookmarkOpenTarget: 'current',
    showNewFoldersInSidebar: false,
  };
  let behaviorSettings = loadBehaviorSettings();
  let activeSettingsView = 'main';
  let settingsSnapshot = null;
  let settingsDirty = false;
  const defaultWallpaperSettings = {
    source: 'system',
    mkt: 'zh-CN',
    imageUrl: '',
    copyright: '',
    fetchedOn: '',
    previous: null,
  };
  const defaultWallpaperImage = getComputedStyle(document.documentElement).getPropertyValue('--bg-image').trim();
  const maxWallpaperEdge = 3840;
  const maxWallpaperPixels = 3840 * 2160;
  const maxWallpaperFileBytes = 5 * 1024 * 1024;
  const maxWallpaperDataUrlLength = 7 * 1024 * 1024;
  const maxSettingsImportBytes = 8 * 1024 * 1024;
  let wallpaperSettings = loadWallpaperSettings();
  let wallpaperLibraryItems = [];
  let wallpaperLibraryLoading = false;
  function isWallpaperWithin4k(width, height) {
    return width > 0
      && height > 0
      && Math.max(width, height) <= maxWallpaperEdge
      && width * height <= maxWallpaperPixels;
  }

  function clampNumber(value, min, max, fallback) {
    const parsed = Number(value);
    if (!Number.isFinite(parsed)) return fallback;
    return Math.min(max, Math.max(min, parsed));
  }
  function normalizeHexColor(value, fallback = defaultThemeStyle.color) {
    const color = String(value || '').trim();
    return /^#[0-9a-fA-F]{6}$/.test(color) ? color.toUpperCase() : fallback;
  }
  function hexToRgb(hex) {
    const clean = normalizeHexColor(hex).slice(1);
    return [
      parseInt(clean.slice(0, 2), 16),
      parseInt(clean.slice(2, 4), 16),
      parseInt(clean.slice(4, 6), 16),
    ];
  }
  function rgbToHex([r, g, b]) {
    return `#${[r, g, b].map(value => Math.round(value).toString(16).padStart(2, '0')).join('')}`.toUpperCase();
  }
  function rgbToHsv([r, g, b]) {
    const red = r / 255;
    const green = g / 255;
    const blue = b / 255;
    const max = Math.max(red, green, blue);
    const min = Math.min(red, green, blue);
    const delta = max - min;
    let hue = 0;
    if (delta) {
      if (max === red) hue = 60 * (((green - blue) / delta) % 6);
      else if (max === green) hue = 60 * ((blue - red) / delta + 2);
      else hue = 60 * ((red - green) / delta + 4);
    }
    if (hue < 0) hue += 360;
    return {
      h: hue,
      s: max ? (delta / max) * 100 : 0,
      v: max * 100,
    };
  }
  function hsvToRgb({ h, s, v }) {
    const saturation = s / 100;
    const brightness = v / 100;
    const chroma = brightness * saturation;
    const segment = ((h % 360) + 360) % 360 / 60;
    const secondary = chroma * (1 - Math.abs((segment % 2) - 1));
    const offset = brightness - chroma;
    let rgb = [0, 0, 0];
    if (segment < 1) rgb = [chroma, secondary, 0];
    else if (segment < 2) rgb = [secondary, chroma, 0];
    else if (segment < 3) rgb = [0, chroma, secondary];
    else if (segment < 4) rgb = [0, secondary, chroma];
    else if (segment < 5) rgb = [secondary, 0, chroma];
    else rgb = [chroma, 0, secondary];
    return rgb.map(value => Math.round((value + offset) * 255));
  }
  function loadThemeStyle() {
    try {
      const saved = JSON.parse(localStorage.getItem('bt_theme_style') || '{}');
      return { color: normalizeHexColor(saved.color) };
    } catch {
      return { ...defaultThemeStyle };
    }
  }
  function saveThemeStyle() {
    localStorage.setItem('bt_theme_style', JSON.stringify(themeStyle));
  }
  function syncThemeStyleInputs(syncPickerFromColor = true) {
    const rgb = hexToRgb(themeStyle.color);
    if (syncPickerFromColor) {
      const nextHsv = rgbToHsv(rgb);
      if (nextHsv.s === 0) nextHsv.h = themePickerHsv.h;
      themePickerHsv = nextHsv;
    }
    const hueColor = rgbToHex(hsvToRgb({ h: themePickerHsv.h, s: 100, v: 100 }));
    themeColorInput.value = themeStyle.color;
    themeHueInput.value = String(Math.round(themePickerHsv.h));
    themeRedInput.value = String(rgb[0]);
    themeGreenInput.value = String(rgb[1]);
    themeBlueInput.value = String(rgb[2]);
    themeColorSwatch.style.background = themeStyle.color;
    themeColorCursor.style.left = `${themePickerHsv.s}%`;
    themeColorCursor.style.top = `${100 - themePickerHsv.v}%`;
    themeColorSurface.setAttribute('aria-valuenow', String(Math.round(themePickerHsv.v)));
    themeColorSurface.setAttribute('aria-valuetext', t('color.surfaceValue', {
      saturation: Math.round(themePickerHsv.s),
      brightness: Math.round(themePickerHsv.v),
    }));
    document.body.style.setProperty('--theme-picker-hue-color', hueColor);
    themeStyleSummary.textContent = themeStyle.color;
  }
  function applyThemeStyle(syncPickerFromColor = true) {
    const [r, g, b] = hexToRgb(themeStyle.color);
    document.body.style.setProperty('--brand', themeStyle.color);
    document.body.style.setProperty('--brand-rgb', `${r}, ${g}, ${b}`);
    document.body.style.setProperty('--brand-hover', themeStyle.color);
    document.body.style.setProperty('--brand-soft', `rgba(${r}, ${g}, ${b}, 0.14)`);
    syncThemeStyleInputs(syncPickerFromColor);
  }
  function updateThemeFromPicker() {
    themeStyle = { color: rgbToHex(hsvToRgb(themePickerHsv)) };
    markSettingsDirty();
    applyThemeStyle(false);
  }
  function updateThemeFromSurface(event) {
    const rect = themeColorSurface.getBoundingClientRect();
    themePickerHsv = {
      ...themePickerHsv,
      s: clampNumber(((event.clientX - rect.left) / rect.width) * 100, 0, 100, themePickerHsv.s),
      v: clampNumber((1 - (event.clientY - rect.top) / rect.height) * 100, 0, 100, themePickerHsv.v),
    };
    updateThemeFromPicker();
  }
  function updateThemeFromHexInput() {
    if (!/^#[0-9a-fA-F]{6}$/.test(themeColorInput.value.trim())) return;
    themeStyle = { color: normalizeHexColor(themeColorInput.value) };
    markSettingsDirty();
    applyThemeStyle();
  }
  function updateThemeFromRgbInputs() {
    const rgb = [themeRedInput, themeGreenInput, themeBlueInput].map(input => Number(input.value));
    if (!rgb.every(value => Number.isInteger(value) && value >= 0 && value <= 255)) return;
    themeStyle = { color: rgbToHex(rgb) };
    markSettingsDirty();
    applyThemeStyle();
  }
  function loadListStyle() {
    try {
      const saved = JSON.parse(localStorage.getItem('bt_list_style') || '{}');
      const normalized = {
        viewMode: saved.viewMode === 'grid' || saved.viewMode === 'list' ? saved.viewMode : defaultListStyle.viewMode,
        columns: clampNumber(saved.columns, 1, 8, defaultListStyle.columns),
        height: clampNumber(saved.height, 64, 180, defaultListStyle.height),
        rowGap: clampNumber(saved.rowGap, 0, 48, defaultListStyle.rowGap),
        columnGap: clampNumber(saved.columnGap, 0, 48, defaultListStyle.columnGap),
        marginLeft: clampNumber(saved.marginLeft, 0, 320, defaultListStyle.marginLeft),
        marginRight: clampNumber(saved.marginRight, 0, 320, defaultListStyle.marginRight),
        marginTop: clampNumber(saved.marginTop, 0, 240, defaultListStyle.marginTop),
        filterRadius: clampNumber(saved.filterRadius, 0, 40, defaultListStyle.filterRadius),
        filterGap: clampNumber(saved.filterGap, 0, 48, defaultListStyle.filterGap),
        filterWidth: clampNumber(saved.filterWidth, 72, 220, defaultListStyle.filterWidth),
        filterHeight: clampNumber(saved.filterHeight, 32, 72, defaultListStyle.filterHeight),
      };
      if (localStorage.getItem('bt_home_panel_layout_version') !== '2') {
        normalized.marginLeft = defaultListStyle.marginLeft;
        normalized.marginRight = defaultListStyle.marginRight;
        normalized.marginTop = defaultListStyle.marginTop;
        localStorage.setItem('bt_list_style', JSON.stringify({ ...saved, ...normalized }));
        localStorage.setItem('bt_home_panel_layout_version', '2');
      }
      return normalized;
    } catch {
      return { ...defaultListStyle };
    }
  }
  function saveListStyle() {
    localStorage.setItem('bt_list_style', JSON.stringify(listStyle));
  }
  function syncListStyleInputs() {
    listColumnsInput.value = listStyle.columns;
    listHeightInput.value = listStyle.height;
    listRowGapInput.value = listStyle.rowGap;
    listColumnGapInput.value = listStyle.columnGap;
    listMarginLeftInput.value = listStyle.marginLeft;
    listMarginRightInput.value = listStyle.marginRight;
    listMarginTopInput.value = listStyle.marginTop;
    filterRadiusInput.value = listStyle.filterRadius;
    filterGapInput.value = listStyle.filterGap;
    filterWidthInput.value = listStyle.filterWidth;
    filterHeightInput.value = listStyle.filterHeight;
    viewModeButtons.forEach(button => {
      const active = button.dataset.viewMode === listStyle.viewMode;
      button.classList.toggle('is-active', active);
      button.setAttribute('aria-pressed', String(active));
    });
    listStyleSummary.textContent = t('summary.list', {
      columns: listStyle.columns,
      height: listStyle.height,
      rowGap: listStyle.rowGap,
      columnGap: listStyle.columnGap,
    });
    filterStyleSummary.textContent = t('summary.filters', {
      width: listStyle.filterWidth,
      height: listStyle.filterHeight,
      gap: listStyle.filterGap,
    });
  }
  function applyListStyle() {
    document.body.dataset.cardView = listStyle.viewMode;
    document.documentElement.style.setProperty('--bt-card-columns', listStyle.columns);
    document.documentElement.style.setProperty('--bt-card-height', `${listStyle.height}px`);
    document.documentElement.style.setProperty('--bt-card-row-gap', `${listStyle.rowGap}px`);
    document.documentElement.style.setProperty('--bt-card-column-gap', `${listStyle.columnGap}px`);
    document.documentElement.style.setProperty('--bt-list-margin-left', `${listStyle.marginLeft}px`);
    document.documentElement.style.setProperty('--bt-list-margin-right', `${listStyle.marginRight}px`);
    document.documentElement.style.setProperty('--bt-list-margin-top', `${listStyle.marginTop}px`);
    document.documentElement.style.setProperty('--bt-filter-radius', `${listStyle.filterRadius}px`);
    document.documentElement.style.setProperty('--bt-filter-gap', `${listStyle.filterGap}px`);
    document.documentElement.style.setProperty('--bt-filter-width', `${listStyle.filterWidth}px`);
    document.documentElement.style.setProperty('--bt-filter-height', `${listStyle.filterHeight}px`);
    syncListStyleInputs();
  }
  function updateViewMode(mode, persist = true) {
    listStyle = {
      ...listStyle,
      viewMode: mode === 'list' ? 'list' : 'grid',
    };
    applyListStyle();
    if (persist) saveListStyle();
  }
  function updateListStyleFromInputs() {
    listStyle = {
      viewMode: listStyle.viewMode,
      columns: clampNumber(listColumnsInput.value, 1, 8, defaultListStyle.columns),
      height: clampNumber(listHeightInput.value, 64, 180, defaultListStyle.height),
      rowGap: clampNumber(listRowGapInput.value, 0, 48, defaultListStyle.rowGap),
      columnGap: clampNumber(listColumnGapInput.value, 0, 48, defaultListStyle.columnGap),
      marginLeft: clampNumber(listMarginLeftInput.value, 0, 320, defaultListStyle.marginLeft),
      marginRight: clampNumber(listMarginRightInput.value, 0, 320, defaultListStyle.marginRight),
      marginTop: clampNumber(listMarginTopInput.value, 0, 240, defaultListStyle.marginTop),
      filterRadius: clampNumber(filterRadiusInput.value, 0, 40, defaultListStyle.filterRadius),
      filterGap: clampNumber(filterGapInput.value, 0, 48, defaultListStyle.filterGap),
      filterWidth: clampNumber(filterWidthInput.value, 72, 220, defaultListStyle.filterWidth),
      filterHeight: clampNumber(filterHeightInput.value, 32, 72, defaultListStyle.filterHeight),
    };
    markSettingsDirty();
    applyListStyle();
  }
  function loadAppearanceStyle() {
    try {
      const saved = JSON.parse(localStorage.getItem('bt_appearance_style') || '{}');
      return {
        sidebarLayout: saved.sidebarLayout === 'expanded' ? 'expanded' : 'vertical',
        sidebarOpacity: clampNumber(saved.sidebarOpacity, 0, 100, defaultAppearanceStyle.sidebarOpacity),
        cardOpacity: clampNumber(saved.cardOpacity, 0, 100, defaultAppearanceStyle.cardOpacity),
        cardBlur: clampNumber(saved.cardBlur, 0, 48, defaultAppearanceStyle.cardBlur),
      };
    } catch {
      return { ...defaultAppearanceStyle };
    }
  }
  function saveAppearanceStyle() {
    localStorage.setItem('bt_appearance_style', JSON.stringify(appearanceStyle));
  }
  function loadBehaviorSettings() {
    try {
      const saved = JSON.parse(localStorage.getItem('bt_behavior_settings') || '{}');
      return {
        bookmarkOpenTarget: saved.bookmarkOpenTarget === 'new' ? 'new' : 'current',
        showNewFoldersInSidebar: saved.showNewFoldersInSidebar === true,
      };
    } catch {
      return { ...defaultBehaviorSettings };
    }
  }
  function saveBehaviorSettings() {
    localStorage.setItem('bt_behavior_settings', JSON.stringify(behaviorSettings));
  }
  function syncBehaviorInputs() {
    bookmarkOpenTargetSelect.value = behaviorSettings.bookmarkOpenTarget;
    syncCustomSelect(bookmarkOpenTargetSelect);
    newFolderVisibilityToggle.dataset.on = String(behaviorSettings.showNewFoldersInSidebar);
    newFolderVisibilityToggle.setAttribute('aria-pressed', String(behaviorSettings.showNewFoldersInSidebar));
  }
  function applyBehaviorSettings() {
    syncBehaviorInputs();
    syncAppearanceStyleInputs();
    if (FOLDERS.length) {
      renderRail();
      renderActiveView();
    }
  }
  function updateBehaviorSettingsFromInputs() {
    behaviorSettings = {
      bookmarkOpenTarget: bookmarkOpenTargetSelect.value === 'new' ? 'new' : 'current',
      showNewFoldersInSidebar: newFolderVisibilityToggle.dataset.on === 'true',
    };
    markSettingsDirty();
    applyBehaviorSettings();
  }
  function syncLanguageInputs() {
    if (languageSelect) languageSelect.value = currentLanguage();
    syncCustomSelect(languageSelect);
    if (languageSummary) languageSummary.textContent = supportedLanguages[currentLanguage()].label;
  }
  function updateLanguageSettingsFromInputs() {
    languageSettings = { language: isSupportedLanguage(languageSelect.value) ? languageSelect.value : currentLanguage() };
    markSettingsDirty();
    applyLanguageSettings();
  }
  function syncAppearanceStyleInputs() {
    sidebarLayoutSelect.value = appearanceStyle.sidebarLayout;
    syncCustomSelect(sidebarLayoutSelect);
    sidebarOpacityInput.value = appearanceStyle.sidebarOpacity;
    cardOpacityInput.value = appearanceStyle.cardOpacity;
    cardBlurInput.value = appearanceStyle.cardBlur;
    sidebarStyleSummary.textContent = t('summary.sidebar', {
      layout: t(appearanceStyle.sidebarLayout === 'expanded' ? 'layout.expanded' : 'layout.vertical'),
      opacity: appearanceStyle.sidebarOpacity,
      newFolder: t(behaviorSettings.showNewFoldersInSidebar ? 'summary.newFolder.show' : 'summary.newFolder.hide'),
    });
    cardStyleSummary.textContent = t('summary.cards', {
      target: t(behaviorSettings.bookmarkOpenTarget === 'new' ? 'target.new' : 'target.current'),
      opacity: appearanceStyle.cardOpacity,
      blur: appearanceStyle.cardBlur,
    });
  }
  function applyAppearanceStyle() {
    document.body.dataset.railLayout = appearanceStyle.sidebarLayout;
    document.documentElement.style.setProperty('--bt-sidebar-bg-opacity', String(appearanceStyle.sidebarOpacity / 100));
    document.documentElement.style.setProperty('--bt-card-bg-opacity', String(appearanceStyle.cardOpacity / 100));
    document.documentElement.style.setProperty('--bt-card-bg-blur', `${appearanceStyle.cardBlur}px`);
    syncAppearanceStyleInputs();
  }
  function updateAppearanceStyleFromInputs() {
    appearanceStyle = {
      sidebarLayout: sidebarLayoutSelect.value === 'expanded' ? 'expanded' : 'vertical',
      sidebarOpacity: clampNumber(sidebarOpacityInput.value, 0, 100, defaultAppearanceStyle.sidebarOpacity),
      cardOpacity: clampNumber(cardOpacityInput.value, 0, 100, defaultAppearanceStyle.cardOpacity),
      cardBlur: clampNumber(cardBlurInput.value, 0, 48, defaultAppearanceStyle.cardBlur),
    };
    markSettingsDirty();
    applyAppearanceStyle();
  }
  function loadSearchBoxStyle() {
    try {
      const saved = JSON.parse(localStorage.getItem('bt_search_box_style') || '{}');
      const normalized = {
        radius: clampNumber(saved.radius, 0, 32, defaultSearchBoxStyle.radius),
        bgOpacity: clampNumber(saved.bgOpacity, 0, 100, defaultSearchBoxStyle.bgOpacity),
        height: clampNumber(saved.height, 52, 120, defaultSearchBoxStyle.height),
        width: clampNumber(saved.width, 360, maxSearchBoxWidth, defaultSearchBoxStyle.width),
        x: clampNumber(saved.x, 0, 720, defaultSearchBoxStyle.x),
        y: clampNumber(saved.y, 0, 160, defaultSearchBoxStyle.y),
      };
      if (localStorage.getItem('bt_search_toolbar_layout_version') !== '2') {
        normalized.radius = defaultSearchBoxStyle.radius;
        normalized.height = defaultSearchBoxStyle.height;
        normalized.width = defaultSearchBoxStyle.width;
        normalized.x = defaultSearchBoxStyle.x;
        normalized.y = defaultSearchBoxStyle.y;
        localStorage.setItem('bt_search_box_style', JSON.stringify({ ...saved, ...normalized }));
        localStorage.setItem('bt_search_toolbar_layout_version', '2');
      }
      return normalized;
    } catch {
      return { ...defaultSearchBoxStyle };
    }
  }
  function saveSearchBoxStyle() {
    localStorage.setItem('bt_search_box_style', JSON.stringify(searchBoxStyle));
  }
  function syncSearchBoxStyleInputs() {
    searchRadiusInput.value = searchBoxStyle.radius;
    searchBgOpacityInput.value = searchBoxStyle.bgOpacity;
    searchHeightInput.value = searchBoxStyle.height;
    searchWidthInput.value = searchBoxStyle.width;
    searchXInput.value = searchBoxStyle.x;
    searchYInput.value = searchBoxStyle.y;
  }
  function applySearchBoxStyle() {
    document.documentElement.style.setProperty('--bt-search-radius', `${searchBoxStyle.radius}px`);
    document.documentElement.style.setProperty('--bt-search-bg-opacity', String(searchBoxStyle.bgOpacity / 100));
    document.documentElement.style.setProperty('--bt-search-height', `${searchBoxStyle.height}px`);
    document.documentElement.style.setProperty('--bt-search-width', `${searchBoxStyle.width}px`);
    document.documentElement.style.setProperty('--bt-search-x', `${searchBoxStyle.x}px`);
    document.documentElement.style.setProperty('--bt-search-y', `${searchBoxStyle.y}px`);
    syncSearchBoxStyleInputs();
  }
  function updateSearchBoxStyleFromInputs() {
    searchBoxStyle = {
      radius: clampNumber(searchRadiusInput.value, 0, 32, defaultSearchBoxStyle.radius),
      bgOpacity: clampNumber(searchBgOpacityInput.value, 0, 100, defaultSearchBoxStyle.bgOpacity),
      height: clampNumber(searchHeightInput.value, 52, 120, defaultSearchBoxStyle.height),
      width: clampNumber(searchWidthInput.value, 360, maxSearchBoxWidth, defaultSearchBoxStyle.width),
      x: clampNumber(searchXInput.value, 0, 720, defaultSearchBoxStyle.x),
      y: clampNumber(searchYInput.value, 0, 160, defaultSearchBoxStyle.y),
    };
    markSettingsDirty();
    applySearchBoxStyle();
  }
  function resetSearchSettings() {
    searchBoxStyle = { ...defaultSearchBoxStyle };
    markSettingsDirty();
    applySearchBoxStyle();
    syncSearchUI();
  }
  function todayKey() {
    const now = new Date();
    const year = now.getFullYear();
    const month = String(now.getMonth() + 1).padStart(2, '0');
    const day = String(now.getDate()).padStart(2, '0');
    return `${year}${month}${day}`;
  }
  function loadWallpaperSettings() {
    try {
      const saved = JSON.parse(localStorage.getItem('bt_wallpaper_settings') || '{}');
      const imageUrl = normalizeWallpaperImageUrl(saved.imageUrl);
      const source = normalizeWallpaperSource(saved.source);
      return {
        ...defaultWallpaperSettings,
        source: source === 'system' || imageUrl ? source : 'system',
        imageUrl,
        copyright: typeof saved.copyright === 'string' ? saved.copyright : '',
        fetchedOn: typeof saved.fetchedOn === 'string' ? saved.fetchedOn : '',
        previous: normalizeWallpaperSnapshot(saved.previous),
      };
    } catch {
      return { ...defaultWallpaperSettings };
    }
  }
  function saveWallpaperSettings() {
    localStorage.setItem('bt_wallpaper_settings', JSON.stringify(wallpaperSettings));
  }
  function cssUrl(url) {
    return `url("${url.replace(/"/g, '%22')}")`;
  }
  function normalizeWallpaperSource(source) {
    if (source === 'bing') return 'library';
    return ['system', 'upload', 'library', 'previous'].includes(source) ? source : 'system';
  }
  function normalizeWallpaperImageUrl(value) {
    if (typeof value !== 'string' || !value || value.length > maxWallpaperDataUrlLength) return '';
    if (/^data:image\/(?:png|jpe?g|webp|gif|avif);base64,[a-z0-9+/=\s]+$/i.test(value)) return value;
    try {
      const url = new URL(value);
      const allowedHosts = new Set(['www.bing.com', 'cn.bing.com', 'picsum.photos']);
      return url.protocol === 'https:' && allowedHosts.has(url.hostname) ? url.href : '';
    } catch {
      return '';
    }
  }
  function normalizeWallpaperSnapshot(snapshot) {
    if (!snapshot || typeof snapshot !== 'object' || Array.isArray(snapshot)) return null;
    return {
      source: normalizeWallpaperSource(snapshot.source),
      imageUrl: normalizeWallpaperImageUrl(snapshot.imageUrl),
      copyright: typeof snapshot.copyright === 'string' ? snapshot.copyright : '',
      fetchedOn: typeof snapshot.fetchedOn === 'string' ? snapshot.fetchedOn : '',
    };
  }
  function currentWallpaperSnapshot() {
    return normalizeWallpaperSnapshot(wallpaperSettings);
  }
  function isSameWallpaper(first, second) {
    if (!first || !second) return false;
    if (!first.imageUrl && !second.imageUrl) return true;
    return first.imageUrl === second.imageUrl;
  }
  function selectWallpaper(nextWallpaper, displaySource = null) {
    const next = normalizeWallpaperSnapshot(nextWallpaper);
    const current = currentWallpaperSnapshot();
    if (!next) return false;
    const nextSource = displaySource || next.source;
    if (isSameWallpaper(current, next)) {
      if (wallpaperSettings.source === nextSource) return false;
      wallpaperSettings = { ...wallpaperSettings, ...next, source: nextSource };
      return true;
    }
    wallpaperSettings = {
      ...wallpaperSettings,
      ...next,
      source: nextSource,
      previous: current,
    };
    return true;
  }
  function selectPreviousWallpaper() {
    const previous = normalizeWallpaperSnapshot(wallpaperSettings.previous);
    if (!previous) return false;
    const current = currentWallpaperSnapshot();
    wallpaperSettings = {
      ...wallpaperSettings,
      ...previous,
      source: 'previous',
      previous: current,
    };
    return true;
  }
  function setWallpaperError(message = '') {
    wallpaperError.textContent = message;
    wallpaperError.hidden = !message;
  }
  function syncWallpaperSettings() {
    wallpaperSourceList.querySelectorAll('[data-wallpaper-source]').forEach(btn => {
      const active = btn.dataset.wallpaperSource === wallpaperSettings.source;
      btn.dataset.active = String(active);
      btn.setAttribute('aria-pressed', String(active));
    });
    wallpaperSummary.textContent = wallpaperSettings.source === 'system'
      ? t('wallpaper.system')
      : wallpaperSettings.source === 'upload'
        ? t('wallpaper.upload')
        : wallpaperSettings.source === 'previous'
          ? t('wallpaper.previous')
          : t('wallpaper.library');
    const previous = normalizeWallpaperSnapshot(wallpaperSettings.previous);
    previousWallpaperSource.disabled = !previous;
    const previousDesc = previousWallpaperSource.querySelector('.settings-choice-desc');
    if (previous?.imageUrl) {
      previousWallpaperThumb.style.backgroundImage = cssUrl(previous.imageUrl);
      previousDesc.textContent = previous.copyright || t('wallpaper.previousDesc');
    } else if (previous) {
      previousWallpaperThumb.style.backgroundImage = defaultWallpaperImage;
      previousDesc.textContent = t('wallpaper.previousSystem');
    } else {
      previousWallpaperThumb.style.removeProperty('background-image');
      previousDesc.textContent = t('wallpaper.previousEmpty');
    }
    renderWallpaperGrid();
    if (wallpaperSettings.source !== 'system' && wallpaperSettings.imageUrl) {
      wallpaperPreview.style.backgroundImage = cssUrl(wallpaperSettings.imageUrl);
      wallpaperMeta.textContent = wallpaperSettings.copyright || t('wallpaper.currentSelected');
    } else {
      wallpaperPreview.style.removeProperty('background-image');
      wallpaperMeta.textContent = t('wallpaper.currentSystem');
    }
  }
  function setText(target, value) {
    const el = typeof target === 'string' ? document.querySelector(target) : target;
    if (el) el.textContent = value;
  }
  function setNavTitle(entry, text) {
    setText(entry?.querySelector('.settings-nav-title'), text);
  }
  function setSectionLabel(view, index, text) {
    const label = view?.querySelectorAll('.settings-label')[index];
    setText(label, text);
  }
  function setFieldLabel(inputId, text) {
    const label = document.querySelector(`label[for="${inputId}"]`);
    if (!label) return;
    const note = label.querySelector('.default-note');
    const textNode = Array.from(label.childNodes).find(node => node.nodeType === Node.TEXT_NODE);
    if (textNode) textNode.nodeValue = text;
    else label.insertBefore(document.createTextNode(text), note || label.firstChild);
  }
  function setDefaultTip(inputId, value) {
    const note = document.querySelector(`label[for="${inputId}"] .default-note`);
    if (!note) return;
    const tip = t('default.value', { value });
    note.dataset.tip = tip;
    note.setAttribute('aria-label', tip);
  }
  function setSelectOptionText(select, value, text) {
    const option = select?.querySelector(`option[value="${value}"]`);
    if (option) option.textContent = text;
  }
  function updateSettingsStaticText() {
    document.documentElement.lang = supportedLanguages[currentLanguage()].locale;
    document.title = t('document.title');
    settingsMask.setAttribute('aria-label', t('settings.title'));
    settingsSidebar.setAttribute('aria-label', t('settings.title'));
    settingsBtn.setAttribute('aria-label', t('action.settings'));
    document.querySelector('.search')?.setAttribute('aria-label', t('action.search'));
    document.querySelector('.top-actions')?.setAttribute('aria-label', t('action.page'));
    document.querySelector('.rail')?.setAttribute('aria-label', t('action.folderNav'));
    railAdd.setAttribute('aria-label', t('action.manageFolders'));
    railAdd.setAttribute('title', t('action.manageFolders'));
    refreshBtn.setAttribute('aria-label', t('action.refresh'));
    drawerMask.setAttribute('aria-label', t('drawer.title'));
    drawerClose.setAttribute('aria-label', t('settings.close'));
    applyUiTheme(document.body.getAttribute('data-theme'));
    settingsTitle.textContent = t('settings.title');
    settingsSearchInput.placeholder = t('settings.searchPlaceholder');
    settingsClose.setAttribute('aria-label', t('settings.close'));
    settingsBack.setAttribute('aria-label', t('settings.back'));
    settingsDone.textContent = t('settings.save');
    settingsReset.textContent = t('settings.reset');
    setNavTitle(themeStyleEntry, t('nav.theme'));
    setNavTitle(languageEntry, t('nav.language'));
    setNavTitle(sidebarStyleEntry, t('nav.sidebar'));
    setNavTitle(searchEngineEntry, t('nav.search'));
    setNavTitle(filterStyleEntry, t('nav.filters'));
    setNavTitle(listStyleEntry, t('nav.list'));
    setNavTitle(cardStyleEntry, t('nav.cards'));
    setNavTitle(wallpaperEntry, t('nav.wallpaper'));
    setNavTitle(importExportEntry, t('nav.importExport'));
    setNavTitle(aboutEntry, t('nav.about'));
    setSectionLabel(settingsSearchView, 0, t('settings.searchResults'));
    setSectionLabel(settingsMainView, 0, t('nav.about'));
    setSectionLabel(settingsMainView, 1, t('section.privacy'));
    setSectionLabel(themeStyleDetailView, 0, t('section.theme'));
    setSectionLabel(languageDetailView, 0, t('section.language'));
    setSectionLabel(searchEngineDetailView, 0, t('section.searchBox'));
    setSectionLabel(filterStyleDetailView, 0, t('section.filters'));
    setSectionLabel(listStyleDetailView, 0, t('section.list'));
    setSectionLabel(sidebarStyleDetailView, 0, t('section.sidebar'));
    setSectionLabel(cardStyleDetailView, 0, t('section.cards'));
    setSectionLabel(wallpaperDetailView, 0, t('section.currentWallpaper'));
    setSectionLabel(wallpaperDetailView, 1, t('section.wallpaperSource'));
    setSectionLabel(wallpaperDetailView, 2, t('section.recommendedWallpaper'));
    setSectionLabel(importExportDetailView, 0, t('section.importExport'));
    setText(settingsMainView.querySelector('.settings-desc'), t('about.desc'));
    setText(settingsMainView.querySelector('.settings-privacy span'), t('about.privacy'));
    setText(importExportDetailView.querySelector('.settings-desc'), t('import.desc'));
    setText(settingsExportBtn, t('import.export'));
    setText(settingsImportBtn, t('import.import'));
    themeHueLabel.textContent = t('color.hue');
    themeColorSurface.setAttribute('aria-label', t('color.surface'));
    themeHueInput.setAttribute('aria-label', t('color.hue'));
    syncThemeStyleInputs(false);
    setFieldLabel('languageSelect', t('field.interfaceLanguage'));
    setFieldLabel('searchRadiusInput', t('field.radius'));
    setFieldLabel('searchBgOpacityInput', t('field.bgOpacity'));
    setFieldLabel('searchHeightInput', t('field.height'));
    setFieldLabel('searchWidthInput', t('field.width'));
    setFieldLabel('searchXInput', t('field.x'));
    setFieldLabel('searchYInput', t('field.y'));
    setFieldLabel('filterRadiusInput', t('field.radius'));
    setFieldLabel('filterGapInput', t('field.gap'));
    setFieldLabel('filterWidthInput', t('field.width'));
    setFieldLabel('filterHeightInput', t('field.height'));
    setFieldLabel('listColumnsInput', t('field.columns'));
    setFieldLabel('listHeightInput', t('field.cardHeight'));
    setFieldLabel('listRowGapInput', t('field.rowGap'));
    setFieldLabel('listColumnGapInput', t('field.columnGap'));
    setFieldLabel('listMarginLeftInput', t('field.marginLeft'));
    setFieldLabel('listMarginRightInput', t('field.marginRight'));
    setFieldLabel('listMarginTopInput', t('field.marginTop'));
    setFieldLabel('sidebarLayoutSelect', t('field.menuLayout'));
    setFieldLabel('sidebarOpacityInput', t('field.bgOpacity'));
    setFieldLabel('newFolderVisibilityToggle', t('field.newFolderDefaultVisible'));
    setFieldLabel('bookmarkOpenTargetSelect', t('field.openTarget'));
    setFieldLabel('cardOpacityInput', t('field.bgOpacity'));
    setFieldLabel('cardBlurInput', t('field.cardBlur'));
    setDefaultTip('searchRadiusInput', `${defaultSearchBoxStyle.radius}px`);
    setDefaultTip('searchBgOpacityInput', `${defaultSearchBoxStyle.bgOpacity}%`);
    setDefaultTip('searchHeightInput', `${defaultSearchBoxStyle.height}px`);
    setDefaultTip('searchWidthInput', `${defaultSearchBoxStyle.width}px`);
    setDefaultTip('searchXInput', `${defaultSearchBoxStyle.x}px`);
    setDefaultTip('searchYInput', `${defaultSearchBoxStyle.y}px`);
    setDefaultTip('filterRadiusInput', `${defaultListStyle.filterRadius}px`);
    setDefaultTip('filterGapInput', `${defaultListStyle.filterGap}px`);
    setDefaultTip('filterWidthInput', `${defaultListStyle.filterWidth}px`);
    setDefaultTip('filterHeightInput', `${defaultListStyle.filterHeight}px`);
    setDefaultTip('listColumnsInput', defaultListStyle.columns);
    setDefaultTip('listHeightInput', `${defaultListStyle.height}px`);
    setDefaultTip('listRowGapInput', `${defaultListStyle.rowGap}px`);
    setDefaultTip('listColumnGapInput', `${defaultListStyle.columnGap}px`);
    setDefaultTip('listMarginLeftInput', `${defaultListStyle.marginLeft}px`);
    setDefaultTip('listMarginRightInput', `${defaultListStyle.marginRight}px`);
    setDefaultTip('listMarginTopInput', `${defaultListStyle.marginTop}px`);
    setDefaultTip('sidebarOpacityInput', `${defaultAppearanceStyle.sidebarOpacity}%`);
    setDefaultTip('cardOpacityInput', `${defaultAppearanceStyle.cardOpacity}%`);
    setDefaultTip('cardBlurInput', `${defaultAppearanceStyle.cardBlur}px`);
    Object.entries(supportedLanguages).forEach(([language, { label }]) => {
      setSelectOptionText(languageSelect, language, label);
    });
    setSelectOptionText(sidebarLayoutSelect, 'vertical', t('layout.vertical'));
    setSelectOptionText(sidebarLayoutSelect, 'expanded', t('layout.expanded'));
    setSelectOptionText(bookmarkOpenTargetSelect, 'current', t('target.current'));
    setSelectOptionText(bookmarkOpenTargetSelect, 'new', t('target.new'));
    setText('[data-filter="all"] span', t('quick.all'));
    setText('[data-filter="recent"] span', t('quick.recent'));
    document.querySelector('.quick-filters')?.setAttribute('aria-label', t('nav.filters'));
    document.querySelector('.view-toggle')?.setAttribute('aria-label', t('view.switch'));
    document.querySelector('[data-view-mode="grid"]')?.setAttribute('aria-label', t('view.grid'));
    document.querySelector('[data-view-mode="list"]')?.setAttribute('aria-label', t('view.list'));
    quickFilterButtons.forEach(button => button.setAttribute('aria-pressed', String(button.dataset.filter === activeQuickFilter)));
    viewModeButtons.forEach(button => button.setAttribute('aria-pressed', String(button.classList.contains('is-active'))));
    backToTop.setAttribute('aria-label', t('backToTop.label'));
    backToTop.setAttribute('title', t('backToTop.label'));
    setText('.footer > span', '');
    const footer = document.querySelector('.footer > span');
    if (footer) footer.innerHTML = `<span class="copyright-mark">©</span> ${escapeHtml(t('footer'))}`;
    setText(contextMenuTabs?.querySelector('span'), t('context.manageBookmarks'));
    setText(contextMenuSettings?.querySelector('span'), t('context.settings'));
    syncOpenAllMenuItem();
    setText('#refreshConfirmTitle', t('refresh.title'));
    setText('#refreshConfirmMask .confirm-message', t('refresh.message'));
    setText(refreshConfirmYes, t('common.yes'));
    setText(refreshConfirmNo, t('common.no'));
    document.querySelectorAll('.stepper-btn[data-step="-1"]').forEach(btn => btn.setAttribute('aria-label', t('common.decrease')));
    document.querySelectorAll('.stepper-btn[data-step="1"]').forEach(btn => btn.setAttribute('aria-label', t('common.increase')));
    const wallpaperChoices = wallpaperSourceList.querySelectorAll('[data-wallpaper-source]');
    wallpaperChoices.forEach((choice) => {
      const source = choice.dataset.wallpaperSource;
      if (source === 'system') {
        setText(choice.querySelector('.settings-choice-title'), t('wallpaper.system'));
        setText(choice.querySelector('.settings-choice-desc'), t('wallpaper.systemDesc'));
      } else if (source === 'upload') {
        setText(choice.querySelector('.settings-choice-title'), t('wallpaper.upload'));
        setText(choice.querySelector('.settings-choice-desc'), t('wallpaper.uploadDesc'));
      } else if (source === 'previous') {
        setText(choice.querySelector('.settings-choice-title'), t('wallpaper.previous'));
        setText(choice.querySelector('.settings-choice-desc'), t('wallpaper.previousDesc'));
      }
    });
    setText(wallpaperDetailView.querySelector('.settings-privacy span'), t('wallpaper.privacy'));
    if (!wallpaperRefresh.disabled) wallpaperRefresh.textContent = t('wallpaper.fetch');
    const drawer = document.querySelector('.folder-drawer');
    setText(drawer?.querySelector('.drawer-head h3'), t('drawer.title'));
    setText(drawer?.querySelector('.drawer-desc'), layoutDrawerText('drawer.desc'));
    setText(drawer?.querySelector('.drawer-bulk-title'), t('drawer.displayAll'));
    setText(drawer?.querySelector('.drawer-bulk-desc'), layoutDrawerText('drawer.displayAllDesc'));
    setText(drawerDone, t('settings.save'));
  }
  function applyLanguageSettings() {
    syncLanguageInputs();
    applyPageLayout();
    updateSettingsStaticText();
    rebuildSettingsSearchIndex();
    syncSearchUI();
    applyListStyle();
    applyAppearanceStyle();
    syncWallpaperSettings();
    updateCounter();
    if (FOLDERS.length) {
      renderRail();
      renderActiveView();
      renderDrawer();
    } else {
      contentCount.textContent = t('content.count', { count: allBookmarks.length });
      if (emptyMessage && !emptyState.hidden) {
        showEmpty(emptyMessage.title, emptyMessage.desc, emptyMessage.options);
      }
    }
    if (settingsSearchInput.value.trim()) renderSettingsSearchResults();
  }
  function applyWallpaper() {
    if (wallpaperSettings.source !== 'system' && wallpaperSettings.imageUrl) {
      document.documentElement.style.setProperty('--bg-image', cssUrl(wallpaperSettings.imageUrl));
    } else {
      document.documentElement.style.removeProperty('--bg-image');
    }
    syncWallpaperSettings();
  }
  function resetListSettings() {
    listStyle = {
      ...defaultListStyle,
      filterRadius: listStyle.filterRadius,
      filterGap: listStyle.filterGap,
      filterWidth: listStyle.filterWidth,
      filterHeight: listStyle.filterHeight,
    };
    markSettingsDirty();
    applyListStyle();
  }
  function resetFilterSettings() {
    listStyle = {
      ...listStyle,
      filterRadius: defaultListStyle.filterRadius,
      filterGap: defaultListStyle.filterGap,
      filterWidth: defaultListStyle.filterWidth,
      filterHeight: defaultListStyle.filterHeight,
    };
    markSettingsDirty();
    applyListStyle();
  }
  function resetThemeSettings() {
    themeStyle = { ...defaultThemeStyle };
    markSettingsDirty();
    applyThemeStyle();
  }
  function resetLanguageSettings() {
    languageSettings = { ...defaultLanguageSettings };
    markSettingsDirty();
    applyLanguageSettings();
  }
  function resetAppearanceSettings() {
    appearanceStyle = { ...defaultAppearanceStyle };
    if (activeSettingsView === 'sidebar-style') {
      behaviorSettings = {
        ...behaviorSettings,
        showNewFoldersInSidebar: defaultBehaviorSettings.showNewFoldersInSidebar,
      };
    }
    if (activeSettingsView === 'card-style') {
      behaviorSettings = {
        ...behaviorSettings,
        bookmarkOpenTarget: defaultBehaviorSettings.bookmarkOpenTarget,
      };
    }
    markSettingsDirty();
    applyAppearanceStyle();
    if (activeSettingsView === 'sidebar-style' || activeSettingsView === 'card-style') applyBehaviorSettings();
  }
  function resetBehaviorSettings() {
    behaviorSettings = { ...defaultBehaviorSettings };
    markSettingsDirty();
    applyBehaviorSettings();
  }
  function resetWallpaperSettings() {
    wallpaperSettings = { ...defaultWallpaperSettings };
    markSettingsDirty();
    setWallpaperError('');
    applyWallpaper();
  }
  function resetCurrentSettings() {
    if (activeSettingsView === 'page-layout') commitLayoutSettings(normalizeLayoutSettings());
    else if (activeSettingsView === 'theme-style') resetThemeSettings();
    else if (activeSettingsView === 'language') resetLanguageSettings();
    else if (activeSettingsView === 'search-engine') resetSearchSettings();
    else if (activeSettingsView === 'filter-style') resetFilterSettings();
    else if (activeSettingsView === 'list-style') resetListSettings();
    else if (activeSettingsView === 'sidebar-style' || activeSettingsView === 'card-style') resetAppearanceSettings();
    else if (activeSettingsView === 'wallpaper') resetWallpaperSettings();
    else if (activeSettingsView === 'import-export') setImportExportStatus(t('import.noReset'));
    else {
      commitLayoutSettings(normalizeLayoutSettings());
      resetSearchSettings();
      resetThemeSettings();
      resetLanguageSettings();
      resetListSettings();
      resetFilterSettings();
      resetAppearanceSettings();
      resetBehaviorSettings();
      resetWallpaperSettings();
    }
  }
  function captureSettingsSnapshot() {
    return {
      layoutSettings: normalizeLayoutSettings(layoutSettings),
      themeStyle: { ...themeStyle },
      searchBoxStyle: { ...searchBoxStyle },
      listStyle: { ...listStyle },
      appearanceStyle: { ...appearanceStyle },
      behaviorSettings: { ...behaviorSettings },
      languageSettings: { ...languageSettings },
      wallpaperSettings: { ...wallpaperSettings },
    };
  }
  function setImportExportStatus(message = '', isError = false) {
    settingsImportStatus.textContent = message;
    settingsImportStatus.hidden = !message;
    settingsImportStatus.classList.toggle('is-error', isError);
  }
  function normalizeImportedSettings(payload) {
    if (Object.prototype.hasOwnProperty.call(payload || {}, 'schemaVersion') && payload.schemaVersion !== 1) {
      throw new Error(t('import.unsupportedVersion'));
    }
    const source = payload?.settings && typeof payload.settings === 'object' ? payload.settings : payload;
    if (!source || typeof source !== 'object' || Array.isArray(source)) {
      throw new Error(t('import.invalid'));
    }
    const importedWallpaperImageUrl = normalizeWallpaperImageUrl(source.wallpaperSettings?.imageUrl);
    const importedWallpaperSource = normalizeWallpaperSource(source.wallpaperSettings?.source);
    return {
      layoutSettings: normalizeLayoutSettings(source.layoutSettings),
      themeStyle: {
        color: normalizeHexColor(source.themeStyle?.color),
      },
      searchBoxStyle: {
        radius: clampNumber(source.searchBoxStyle?.radius, 0, 32, defaultSearchBoxStyle.radius),
        bgOpacity: clampNumber(source.searchBoxStyle?.bgOpacity, 0, 100, defaultSearchBoxStyle.bgOpacity),
        height: clampNumber(source.searchBoxStyle?.height, 52, 120, defaultSearchBoxStyle.height),
        width: clampNumber(source.searchBoxStyle?.width, 360, maxSearchBoxWidth, defaultSearchBoxStyle.width),
        x: clampNumber(source.searchBoxStyle?.x, 0, 720, defaultSearchBoxStyle.x),
        y: clampNumber(source.searchBoxStyle?.y, 0, 160, defaultSearchBoxStyle.y),
      },
      listStyle: {
        viewMode: source.listStyle?.viewMode === 'list' ? 'list' : 'grid',
        columns: clampNumber(source.listStyle?.columns, 1, 8, defaultListStyle.columns),
        height: clampNumber(source.listStyle?.height, 64, 180, defaultListStyle.height),
        rowGap: clampNumber(source.listStyle?.rowGap, 0, 48, defaultListStyle.rowGap),
        columnGap: clampNumber(source.listStyle?.columnGap, 0, 48, defaultListStyle.columnGap),
        marginLeft: clampNumber(source.listStyle?.marginLeft, 0, 320, defaultListStyle.marginLeft),
        marginRight: clampNumber(source.listStyle?.marginRight, 0, 320, defaultListStyle.marginRight),
        marginTop: clampNumber(source.listStyle?.marginTop, 0, 240, defaultListStyle.marginTop),
        filterRadius: clampNumber(source.listStyle?.filterRadius, 0, 40, defaultListStyle.filterRadius),
        filterGap: clampNumber(source.listStyle?.filterGap, 0, 48, defaultListStyle.filterGap),
        filterWidth: clampNumber(source.listStyle?.filterWidth, 72, 220, defaultListStyle.filterWidth),
        filterHeight: clampNumber(source.listStyle?.filterHeight, 32, 72, defaultListStyle.filterHeight),
      },
      appearanceStyle: {
        sidebarLayout: source.appearanceStyle?.sidebarLayout === 'expanded' ? 'expanded' : 'vertical',
        sidebarOpacity: clampNumber(source.appearanceStyle?.sidebarOpacity, 0, 100, defaultAppearanceStyle.sidebarOpacity),
        cardOpacity: clampNumber(source.appearanceStyle?.cardOpacity, 0, 100, defaultAppearanceStyle.cardOpacity),
        cardBlur: clampNumber(source.appearanceStyle?.cardBlur, 0, 48, defaultAppearanceStyle.cardBlur),
      },
      behaviorSettings: {
        bookmarkOpenTarget: source.behaviorSettings?.bookmarkOpenTarget === 'new' ? 'new' : 'current',
        showNewFoldersInSidebar: source.behaviorSettings?.showNewFoldersInSidebar === true,
      },
      languageSettings: {
        language: isSupportedLanguage(source.languageSettings?.language) ? source.languageSettings.language : currentLanguage(),
      },
      wallpaperSettings: {
        ...defaultWallpaperSettings,
        source: importedWallpaperSource === 'system' || importedWallpaperImageUrl ? importedWallpaperSource : 'system',
        imageUrl: importedWallpaperImageUrl,
        copyright: typeof source.wallpaperSettings?.copyright === 'string' ? source.wallpaperSettings.copyright : '',
        fetchedOn: typeof source.wallpaperSettings?.fetchedOn === 'string' ? source.wallpaperSettings.fetchedOn : '',
        previous: normalizeWallpaperSnapshot(source.wallpaperSettings?.previous),
      },
    };
  }
  function applyImportedSettings(imported) {
    layoutSettings = normalizeLayoutSettings(imported.layoutSettings);
    applyPageLayout();
    themeStyle = { ...imported.themeStyle };
    searchBoxStyle = { ...imported.searchBoxStyle };
    listStyle = { ...imported.listStyle };
    appearanceStyle = { ...imported.appearanceStyle };
    behaviorSettings = { ...imported.behaviorSettings };
    languageSettings = { ...imported.languageSettings };
    wallpaperSettings = { ...imported.wallpaperSettings };
    markSettingsDirty();
    applyThemeStyle();
    applySearchBoxStyle();
    applyListStyle();
    applyAppearanceStyle();
    applyBehaviorSettings();
    applyLanguageSettings();
    applyWallpaper();
    syncSearchUI();
  }
  function exportSettingsJson() {
    const payload = {
      app: 'TroveTab',
      schemaVersion: 1,
      exportedAt: new Date().toISOString(),
      settings: captureSettingsSnapshot(),
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `trovetab-settings-${todayKey()}.json`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    setImportExportStatus(t('import.exported'));
  }
  function markSettingsDirty() {
    if (settingsMask.classList.contains('is-open')) settingsDirty = true;
  }
  function restoreSettingsSnapshot() {
    if (!settingsSnapshot) return;
    layoutSettings = normalizeLayoutSettings(settingsSnapshot.layoutSettings);
    applyPageLayout();
    themeStyle = { ...settingsSnapshot.themeStyle };
    searchBoxStyle = { ...settingsSnapshot.searchBoxStyle };
    listStyle = { ...settingsSnapshot.listStyle };
    appearanceStyle = { ...settingsSnapshot.appearanceStyle };
    behaviorSettings = { ...settingsSnapshot.behaviorSettings };
    languageSettings = { ...settingsSnapshot.languageSettings };
    wallpaperSettings = { ...settingsSnapshot.wallpaperSettings };
    applyThemeStyle();
    applySearchBoxStyle();
    applyListStyle();
    applyAppearanceStyle();
    applyBehaviorSettings();
    applyLanguageSettings();
    applyWallpaper();
    syncSearchUI();
  }
  function persistSettings() {
    const writes = [
      [layoutStorageKey, layoutSettings],
      ['bt_search_box_style', searchBoxStyle],
      ['bt_theme_style', themeStyle],
      ['bt_list_style', listStyle],
      ['bt_appearance_style', appearanceStyle],
      ['bt_behavior_settings', behaviorSettings],
      ['bt_language_settings', languageSettings],
      ['bt_wallpaper_settings', wallpaperSettings],
    ];
    let previous = [];
    try {
      previous = writes.map(([key]) => [key, localStorage.getItem(key)]);
      writes.forEach(([key, value]) => localStorage.setItem(key, JSON.stringify(value)));
      settingsDirty = false;
      settingsSnapshot = captureSettingsSnapshot();
      settingsSaveStatus.textContent = '';
      return true;
    } catch {
      previous.forEach(([key, value]) => {
        try {
          if (value === null) localStorage.removeItem(key);
          else localStorage.setItem(key, value);
        } catch { /* Keep the modal open and report the failure below. */ }
      });
      settingsSaveStatus.textContent = t('settings.saveFailed');
      return false;
    }
  }
  function renderWallpaperGrid() {
    if (!wallpaperGrid) return;
    wallpaperGrid.innerHTML = wallpaperLibraryItems.map(item => `
      <button class="wallpaper-thumb" type="button" title="${escapeHtml(item.title || '')}" aria-pressed="${item.imageUrl === wallpaperSettings.imageUrl}" data-wallpaper-id="${escapeHtml(item.id)}" data-active="${item.imageUrl === wallpaperSettings.imageUrl}">
        <img src="${escapeHtml(item.thumbUrl || item.imageUrl)}" alt="" loading="lazy" referrerpolicy="no-referrer">
      </button>
    `).join('');
  }
  function sendRuntimeMessage(message, timeoutMs = 0) {
    return new Promise((resolve, reject) => {
      const timeout = timeoutMs ? setTimeout(() => reject(new Error('wallpaper timeout')), timeoutMs) : null;
      chrome.runtime.sendMessage(message, (response) => {
        clearTimeout(timeout);
        const error = chrome.runtime.lastError;
        if (error) reject(new Error(error.message));
        else resolve(response);
      });
    });
  }
  const bingWallpaperOrigins = [
    'https://www.bing.com/*',
    'https://cn.bing.com/*',
  ];
  async function ensureWallpaperPermissions(origins, requestPermission = true) {
    if (typeof chrome === 'undefined' || !chrome.permissions || location.protocol !== 'chrome-extension:') return false;
    // Request directly during the retry click so the browser retains the user gesture.
    if (requestPermission) return chrome.permissions.request({ origins });
    return chrome.permissions.contains({ origins });
  }
  async function requestWallpaperLibrary(requestPermission = false) {
    if (typeof chrome !== 'undefined' && chrome.runtime?.sendMessage && location.protocol === 'chrome-extension:') {
      if (!await ensureWallpaperPermissions(bingWallpaperOrigins, requestPermission)) throw new Error('wallpaper permission denied');
      const response = await sendRuntimeMessage({
        type: 'bt_fetch_wallpaper_library',
        count: 8,
        mkt: wallpaperSettings.mkt,
      }, 12000);
      if (!response?.ok) throw new Error(response?.message || 'library fetch failed');
      return response.data || [];
    }
    throw new Error('local preview blocked');
  }
  async function loadWallpaperLibrary(requestPermission = false) {
    if (wallpaperLibraryLoading) return;
    wallpaperLibraryLoading = true;
    let failed = false;
    setWallpaperError('');
    wallpaperRefresh.disabled = true;
    wallpaperRefresh.textContent = t('wallpaper.fetching');
    if (wallpaperGrid) wallpaperGrid.setAttribute('aria-busy', 'true');
    try {
      const items = await requestWallpaperLibrary(requestPermission);
      if (!Array.isArray(items) || !items.length) throw new Error('empty library');
      wallpaperLibraryItems = items;
      renderWallpaperGrid();
    } catch (error) {
      failed = true;
      const key = error.message === 'wallpaper timeout' ? 'wallpaper.timeout'
        : error.message === 'wallpaper permission denied' ? 'wallpaper.permission'
        : 'wallpaper.libraryFailed';
      setWallpaperError(t(location.protocol === 'chrome-extension:' ? key : 'wallpaper.localBlocked'));
    } finally {
      wallpaperLibraryLoading = false;
      if (wallpaperGrid) wallpaperGrid.setAttribute('aria-busy', 'false');
      wallpaperRefresh.disabled = false;
      wallpaperRefresh.textContent = t(failed ? 'wallpaper.retry' : 'wallpaper.fetch');
    }
  }
  async function requestBingWallpaperData(random = false) {
    if (typeof chrome !== 'undefined' && chrome.runtime?.sendMessage && location.protocol === 'chrome-extension:') {
      if (!await ensureWallpaperPermissions(bingWallpaperOrigins)) throw new Error('wallpaper permission denied');
      const response = await sendRuntimeMessage({
          type: random ? 'bt_random_bing_wallpaper' : 'bt_fetch_bing_wallpaper',
          mkt: wallpaperSettings.mkt,
          excludeUrl: wallpaperSettings.imageUrl,
      }, 12000);
      if (!response?.ok) throw new Error(response?.message || 'background fetch failed');
      return response.data;
    }
    throw new Error('background unavailable');
  }
  async function fetchBingWallpaper(force = false, persist = true) {
    if (wallpaperSettings.source !== 'library') return;
    if (!force && wallpaperSettings.imageUrl && wallpaperSettings.fetchedOn === todayKey()) {
      applyWallpaper();
      return;
    }
    setWallpaperError('');
    wallpaperRefresh.disabled = true;
    wallpaperRefresh.textContent = t('wallpaper.refreshing');
    try {
      const data = await requestBingWallpaperData(force);
      selectWallpaper({
        source: 'library',
        imageUrl: data.imageUrl,
        copyright: data.copyright || t('wallpaper.bingDaily'),
        fetchedOn: todayKey(),
      });
      if (persist) saveWallpaperSettings();
      else markSettingsDirty();
      applyWallpaper();
    } catch {
      const message = location.protocol === 'chrome-extension:'
        ? t('wallpaper.bingFailed')
        : t('wallpaper.bingCors');
      setWallpaperError(message);
      applyWallpaper();
    } finally {
      wallpaperRefresh.disabled = false;
      wallpaperRefresh.textContent = t('wallpaper.change');
    }
  }
  applyListStyle();
  applyThemeStyle();
  applySearchBoxStyle();
  applyAppearanceStyle();
  applyBehaviorSettings();
  applyWallpaper();
  applyLanguageSettings();

  function setSettingsActiveEntry(view) {
    [
      [pageLayoutEntry, 'page-layout'],
      [aboutEntry, 'main'],
      [themeStyleEntry, 'theme-style'],
      [languageEntry, 'language'],
      [searchEngineEntry, 'search-engine'],
      [filterStyleEntry, 'filter-style'],
      [listStyleEntry, 'list-style'],
      [sidebarStyleEntry, 'sidebar-style'],
      [cardStyleEntry, 'card-style'],
      [wallpaperEntry, 'wallpaper'],
      [importExportEntry, 'import-export'],
    ].forEach(([entry, key]) => {
      entry.classList.toggle('is-active', key === view);
    });
  }
  function highlightSettingMatch(text, query) {
    const source = String(text);
    const keyword = query.trim();
    if (!keyword) return escapeHtml(source);
    const lowerSource = source.toLowerCase();
    const lowerKeyword = keyword.toLowerCase();
    let cursor = 0;
    let html = '';
    let index = lowerSource.indexOf(lowerKeyword, cursor);
    while (index !== -1) {
      html += escapeHtml(source.slice(cursor, index));
      html += `<mark class="settings-highlight">${escapeHtml(source.slice(index, index + keyword.length))}</mark>`;
      cursor = index + keyword.length;
      index = lowerSource.indexOf(lowerKeyword, cursor);
    }
    html += escapeHtml(source.slice(cursor));
    return html;
  }
  function renderSettingsSearchResults() {
    const query = settingsSearchInput.value.trim();
    if (!query) {
      settingsSearchView.hidden = true;
      showSettingsView(activeSettingsView || 'main');
      return;
    }
    const lowerQuery = query.toLowerCase();
    const results = settingsSearchIndex.filter(item => item.name.toLowerCase().includes(lowerQuery));
    settingsMainView.hidden = true;
    themeStyleDetailView.hidden = true;
    languageDetailView.hidden = true;
    searchEngineDetailView.hidden = true;
    filterStyleDetailView.hidden = true;
    listStyleDetailView.hidden = true;
    sidebarStyleDetailView.hidden = true;
    cardStyleDetailView.hidden = true;
    wallpaperDetailView.hidden = true;
    pageLayoutDetailView.hidden = true;
    importExportDetailView.hidden = true;
    settingsSearchView.hidden = false;
    setSettingsActiveEntry('');
    if (!results.length) {
      settingsSearchResults.innerHTML = `<div class="settings-no-results">${t('settings.noResults')}</div>`;
      return;
    }
    settingsSearchResults.innerHTML = results.map((item, index) => `
      <button class="settings-search-result" type="button" data-result-index="${index}">
        <span class="settings-result-title">${highlightSettingMatch(item.name, query)}</span>
        <span class="settings-result-path">${escapeHtml(item.path)}</span>
      </button>
    `).join('');
    settingsSearchResults.querySelectorAll('.settings-search-result').forEach((button, index) => {
      const item = results[index];
      button.addEventListener('click', () => {
        settingsSearchInput.value = '';
        if (item.view === 'wallpaper') showWallpaperSettings();
        else showSettingsView(item.view);
        const sourceTarget = item.targetId ? document.getElementById(item.targetId) : null;
        const target = customSelects.get(sourceTarget)?.trigger || sourceTarget;
        if (target) {
          target.scrollIntoView({ block: 'center', behavior: 'smooth' });
          window.setTimeout(() => target.focus?.(), 120);
        }
      });
    });
  }
  function showSettingsView(view) {
    activeSettingsView = view;
    settingsTitle.textContent = t('settings.title');
    settingsBack.hidden = true;
    settingsSearchView.hidden = true;
    settingsMainView.hidden = view !== 'main';
    themeStyleDetailView.hidden = view !== 'theme-style';
    languageDetailView.hidden = view !== 'language';
    searchEngineDetailView.hidden = view !== 'search-engine';
    filterStyleDetailView.hidden = view !== 'filter-style';
    listStyleDetailView.hidden = view !== 'list-style';
    sidebarStyleDetailView.hidden = view !== 'sidebar-style';
    cardStyleDetailView.hidden = view !== 'card-style';
    wallpaperDetailView.hidden = view !== 'wallpaper';
    pageLayoutDetailView.hidden = view !== 'page-layout';
    importExportDetailView.hidden = view !== 'import-export';
    setSettingsActiveEntry(view);
  }
  function showSettingsMain() {
    showSettingsView('main');
  }
  function showThemeStyleSettings() {
    showSettingsView('theme-style');
  }
  function showLanguageSettings() {
    showSettingsView('language');
  }
  function showSearchEngineSettings() {
    showSettingsView('search-engine');
  }
  function showFilterStyleSettings() {
    showSettingsView('filter-style');
  }
  function showListStyleSettings() {
    showSettingsView('list-style');
  }
  function showSidebarStyleSettings() {
    showSettingsView('sidebar-style');
  }
  function showCardStyleSettings() {
    showSettingsView('card-style');
  }
  function showWallpaperSettings() {
    showSettingsView('wallpaper');
    syncWallpaperSettings();
    if (!wallpaperLibraryItems.length) loadWallpaperLibrary();
  }
  function showImportExportSettings() {
    showSettingsView('import-export');
    setImportExportStatus('');
  }
  function openSettings(view = 'main') {
    if (!settingsMask.classList.contains('is-open')) {
      settingsSnapshot = captureSettingsSnapshot();
      settingsDirty = false;
    }
    settingsSaveStatus.textContent = '';
    settingsMask.classList.add('is-open');
    activateModal(settingsMask, settingsSearchInput);
    if (view === 'theme-style') showThemeStyleSettings();
    else if (view === 'language') showLanguageSettings();
    else if (view === 'search-engine') showSearchEngineSettings();
    else if (view === 'filter-style') showFilterStyleSettings();
    else if (view === 'list-style') showListStyleSettings();
    else if (view === 'sidebar-style') showSidebarStyleSettings();
    else if (view === 'card-style') showCardStyleSettings();
    else if (view === 'wallpaper') showWallpaperSettings();
    else if (view === 'import-export') showImportExportSettings();
    else showSettingsMain();
  }
  function closeSettings() {
    settingsMask.classList.remove('is-open');
    deactivateModal(settingsMask, settingsBtn);
    settingsDirty = false;
    settingsSnapshot = null;
    settingsSearchInput.value = '';
    showSettingsMain();
  }
  function requestCloseSettings() {
    if (settingsDirty && !persistSettings()) return;
    closeSettings();
  }
  function closeSettingsWithSave() {
    if (!persistSettings()) return;
    closeSettings();
  }

  settingsBtn.addEventListener('click', () => openSettings());
  settingsSearchInput.addEventListener('input', renderSettingsSearchResults);
  settingsBack.addEventListener('click', showSettingsMain);
  aboutEntry.addEventListener('click', showSettingsMain);
  themeStyleEntry.addEventListener('click', showThemeStyleSettings);
  languageEntry.addEventListener('click', showLanguageSettings);
  searchEngineEntry.addEventListener('click', showSearchEngineSettings);
  filterStyleEntry.addEventListener('click', showFilterStyleSettings);
  listStyleEntry.addEventListener('click', showListStyleSettings);
  sidebarStyleEntry.addEventListener('click', showSidebarStyleSettings);
  cardStyleEntry.addEventListener('click', showCardStyleSettings);
  wallpaperEntry.addEventListener('click', showWallpaperSettings);
  importExportEntry.addEventListener('click', showImportExportSettings);
  settingsExportBtn.addEventListener('click', exportSettingsJson);
  settingsImportBtn.addEventListener('click', () => settingsImportInput.click());
  settingsImportInput.addEventListener('change', () => {
    const file = settingsImportInput.files?.[0];
    if (!file) return;
    if (file.size > maxSettingsImportBytes) {
      setImportExportStatus(t('import.tooLarge'), true);
      settingsImportInput.value = '';
      return;
    }
    const reader = new FileReader();
    reader.addEventListener('load', () => {
      try {
        const imported = normalizeImportedSettings(JSON.parse(String(reader.result || '{}')));
        applyImportedSettings(imported);
        setImportExportStatus(t('import.imported'));
      } catch (error) {
        setImportExportStatus(error.message || t('import.failed'), true);
      } finally {
        settingsImportInput.value = '';
      }
    });
    reader.addEventListener('error', () => {
      setImportExportStatus(t('import.readFailed'), true);
      settingsImportInput.value = '';
    });
    reader.readAsText(file);
  });
  wallpaperSourceList.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-wallpaper-source]');
    if (!btn || btn.disabled) return;
    if (btn.dataset.wallpaperSource === 'upload') {
      wallpaperUploadInput.click();
      return;
    }
    const changed = btn.dataset.wallpaperSource === 'previous'
      ? selectPreviousWallpaper()
      : selectWallpaper({ source: 'system', imageUrl: '', copyright: '', fetchedOn: '' });
    if (!changed) return;
    markSettingsDirty();
    applyWallpaper();
  });
  wallpaperGrid.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-wallpaper-id]');
    if (!btn) return;
    const item = wallpaperLibraryItems.find(entry => entry.id === btn.dataset.wallpaperId);
    if (!item) return;
    const changed = selectWallpaper({
      source: 'library',
      imageUrl: item.imageUrl,
      copyright: item.title || t('wallpaper.bingTitle'),
      fetchedOn: todayKey(),
    });
    if (!changed) return;
    markSettingsDirty();
    applyWallpaper();
  });
  wallpaperUploadInput.addEventListener('change', async () => {
    const file = wallpaperUploadInput.files?.[0];
    if (!file) return;
    setWallpaperError('');
    if (!/^image\/(?:png|jpe?g|webp|gif|avif)$/i.test(file.type)) {
      setWallpaperError(t('wallpaper.invalidImage'));
      wallpaperUploadInput.value = '';
      return;
    }
    if (file.size > maxWallpaperFileBytes) {
      setWallpaperError(t('wallpaper.fileTooLarge'));
      wallpaperUploadInput.value = '';
      return;
    }
    let bitmap;
    try {
      bitmap = await createImageBitmap(file);
      if (!isWallpaperWithin4k(bitmap.width, bitmap.height)) {
        setWallpaperError(t('wallpaper.imageTooLarge'));
        wallpaperUploadInput.value = '';
        return;
      }
    } catch {
      setWallpaperError(t('wallpaper.invalidImage'));
      wallpaperUploadInput.value = '';
      return;
    } finally {
      bitmap?.close();
    }
    const reader = new FileReader();
    reader.addEventListener('load', () => {
      const changed = selectWallpaper({
        source: 'upload',
        imageUrl: String(reader.result || ''),
        copyright: file.name,
        fetchedOn: todayKey(),
      });
      if (!changed) {
        wallpaperUploadInput.value = '';
        return;
      }
      markSettingsDirty();
      applyWallpaper();
      wallpaperUploadInput.value = '';
    });
    reader.addEventListener('error', () => {
      setWallpaperError(t('wallpaper.invalidImage'));
      wallpaperUploadInput.value = '';
    });
    reader.readAsDataURL(file);
  });
  wallpaperRefresh.addEventListener('click', () => loadWallpaperLibrary(true));
  languageSelect.addEventListener('change', updateLanguageSettingsFromInputs);
  bookmarkOpenTargetSelect.addEventListener('change', updateBehaviorSettingsFromInputs);
  newFolderVisibilityToggle.addEventListener('click', () => {
    newFolderVisibilityToggle.dataset.on = String(newFolderVisibilityToggle.dataset.on !== 'true');
    updateBehaviorSettingsFromInputs();
  });
  themeColorSurface.addEventListener('pointerdown', (event) => {
    themeColorSurface.setPointerCapture(event.pointerId);
    updateThemeFromSurface(event);
  });
  themeColorSurface.addEventListener('pointermove', (event) => {
    if (themeColorSurface.hasPointerCapture(event.pointerId)) updateThemeFromSurface(event);
  });
  themeColorSurface.addEventListener('keydown', (event) => {
    const step = event.shiftKey ? 5 : 1;
    const next = { ...themePickerHsv };
    if (event.key === 'ArrowLeft') next.s -= step;
    else if (event.key === 'ArrowRight') next.s += step;
    else if (event.key === 'ArrowDown') next.v -= step;
    else if (event.key === 'ArrowUp') next.v += step;
    else return;
    event.preventDefault();
    themePickerHsv = {
      ...next,
      s: clampNumber(next.s, 0, 100, themePickerHsv.s),
      v: clampNumber(next.v, 0, 100, themePickerHsv.v),
    };
    updateThemeFromPicker();
  });
  themeHueInput.addEventListener('input', () => {
    themePickerHsv = { ...themePickerHsv, h: Number(themeHueInput.value) };
    updateThemeFromPicker();
  });
  themeColorInput.addEventListener('input', updateThemeFromHexInput);
  themeColorInput.addEventListener('blur', () => { themeColorInput.value = themeStyle.color; });
  [themeRedInput, themeGreenInput, themeBlueInput].forEach((input) => {
    input.addEventListener('input', updateThemeFromRgbInputs);
    input.addEventListener('blur', () => syncThemeStyleInputs(false));
  });
  [
    listColumnsInput,
    listHeightInput,
    listRowGapInput,
    listColumnGapInput,
    listMarginLeftInput,
    listMarginRightInput,
    listMarginTopInput,
    filterRadiusInput,
    filterGapInput,
    filterWidthInput,
    filterHeightInput,
  ].forEach(input => {
    input.addEventListener('input', updateListStyleFromInputs);
    input.addEventListener('change', updateListStyleFromInputs);
  });
  viewModeButtons.forEach(button => {
    button.addEventListener('click', () => updateViewMode(button.dataset.viewMode, true));
  });
  [searchRadiusInput, searchBgOpacityInput, searchHeightInput, searchWidthInput, searchXInput, searchYInput].forEach(input => {
    input.addEventListener('input', updateSearchBoxStyleFromInputs);
    input.addEventListener('change', updateSearchBoxStyleFromInputs);
  });
  sidebarLayoutSelect.addEventListener('change', updateAppearanceStyleFromInputs);
  [sidebarOpacityInput, cardOpacityInput, cardBlurInput].forEach(input => {
    input.addEventListener('input', updateAppearanceStyleFromInputs);
    input.addEventListener('change', updateAppearanceStyleFromInputs);
  });
  let stepperHoldDelay = null;
  let stepperHoldInterval = null;
  let stepperHoldTarget = null;
  let ignoreStepperClickTimer = null;
  let ignoreNextStepperClick = false;
  let settingsSizePreviewTimer = null;
  function previewSettingsSizeChange() {
    const drawer = settingsMask.querySelector('.settings-drawer');
    if (!drawer) return;
    drawer.classList.add('is-adjusting-size');
    if (settingsSizePreviewTimer) window.clearTimeout(settingsSizePreviewTimer);
    settingsSizePreviewTimer = window.setTimeout(() => {
      drawer.classList.remove('is-adjusting-size');
      settingsSizePreviewTimer = null;
    }, 1000);
  }
  function stepNumberInput(stepper) {
    const input = stepper.parentElement?.querySelector('input[type="number"]');
    if (!input) return;
    const step = Number(input.step) || 1;
    const min = input.min === '' ? -Infinity : Number(input.min);
    const max = input.max === '' ? Infinity : Number(input.max);
    const current = Number.isFinite(Number(input.value)) ? Number(input.value) : 0;
    const direction = Number(stepper.dataset.step) || 1;
    input.value = Math.min(max, Math.max(min, current + direction * step));
    input.dispatchEvent(new Event('input', { bubbles: true }));
  }
  function stopStepperHold() {
    if (stepperHoldDelay) window.clearTimeout(stepperHoldDelay);
    if (stepperHoldInterval) window.clearInterval(stepperHoldInterval);
    if (stepperHoldTarget) {
      ignoreNextStepperClick = true;
      if (ignoreStepperClickTimer) window.clearTimeout(ignoreStepperClickTimer);
      ignoreStepperClickTimer = window.setTimeout(() => {
        ignoreNextStepperClick = false;
        ignoreStepperClickTimer = null;
      }, 160);
    }
    stepperHoldDelay = null;
    stepperHoldInterval = null;
    stepperHoldTarget = null;
  }
  settingsMask.addEventListener('pointerdown', (e) => {
    const stepper = e.target.closest('.stepper-btn');
    if (!stepper) return;
    e.preventDefault();
    stepperHoldTarget = stepper;
    stepNumberInput(stepper);
    stepperHoldDelay = window.setTimeout(() => {
      stepperHoldInterval = window.setInterval(() => stepNumberInput(stepper), 80);
    }, 350);
  });
  document.addEventListener('pointerup', stopStepperHold);
  document.addEventListener('pointercancel', stopStepperHold);
  window.addEventListener('blur', stopStepperHold);
  settingsMask.addEventListener('click', (e) => {
    const stepper = e.target.closest('.stepper-btn');
    if (!stepper) return;
    if (ignoreNextStepperClick) {
      ignoreNextStepperClick = false;
      return;
    }
    stepNumberInput(stepper);
  });
  settingsMask.addEventListener('input', (e) => {
    if (e.target.closest('.number-stepper') && e.target.matches('input[type="number"]')) {
      previewSettingsSizeChange();
    }
  });
  settingsClose.addEventListener('click', requestCloseSettings);
  settingsReset.addEventListener('click', resetCurrentSettings);
  settingsDone.addEventListener('click', closeSettingsWithSave);
  settingsMask.addEventListener('click', (e) => { if (e.target === settingsMask) requestCloseSettings(); });
  settingsMask.addEventListener('click', (e) => {
    const note = e.target.closest('.default-note');
    document.querySelectorAll('.default-note.is-open').forEach((item) => {
      if (item !== note) item.classList.remove('is-open');
    });
    if (!note) return;
    e.preventDefault();
    e.stopPropagation();
    note.classList.toggle('is-open');
  });
  settingsMask.addEventListener('keydown', (e) => {
    const note = e.target.closest('.default-note');
    if (!note || (e.key !== 'Enter' && e.key !== ' ')) return;
    e.preventDefault();
    note.click();
  });
  function setupTransientScrollbar(el) {
    let timer = 0;
    el.addEventListener('scroll', () => {
      el.classList.add('is-scrolling');
      clearTimeout(timer);
      timer = setTimeout(() => el.classList.remove('is-scrolling'), 700);
    }, { passive: true });
  }
  setupTransientScrollbar(settingsContent);
  setupTransientScrollbar(settingsSidebar);

  let contextMenuTrigger = null;
  function collectFolderBookmarkUrls(folder) {
    const urls = new Set(), seen = new Set(), stack = [folder];
    while (stack.length) {
      const node = stack.pop();
      if (!node || typeof node !== 'object' || seen.has(node)) continue;
      seen.add(node);
      if (node.url) {
        const url = safeBookmarkUrl(node.url);
        if (url) urls.add(url);
      } else if (Array.isArray(node.children)) {
        for (let i = node.children.length - 1; i >= 0; i--) stack.push(node.children[i]);
      }
    }
    return [...urls];
  }
  function folderContextForTarget(target) {
    if (!(target instanceof Element)) return null;
    const element = target.closest('.panorama-card-head, .panorama-subfolder, .rail-item, #contentTitle');
    if (!element) return null;
    const id = element.matches('.panorama-card-head') ? element.closest('[data-card-id]')?.dataset.cardId
      : element.matches('.panorama-subfolder') ? element.dataset.childFolder
      : element.matches('.rail-item') ? element.dataset.folderId
      : activeQuickFilter === 'folder' ? activeFolderId : '';
    const folder = FOLDERS.find(item => item.id === id);
    if (folder && element.matches('#contentTitle')) element.tabIndex = -1;
    return folder ? { folder, trigger: element.querySelector('.panorama-collapse') || element } : null;
  }
  function syncOpenAllMenuItem() {
    const folder = FOLDERS.find(item => item.id === contextMenuFolderId);
    const empty = !folder || (!openingBookmarks && collectFolderBookmarkUrls(folder).length === 0);
    contextMenuOpenAll.hidden = !folder;
    contextMenuOpenAll.disabled = openingBookmarks || empty;
    contextMenuOpenAll.setAttribute('aria-busy', String(openingBookmarks));
    contextMenuOpenAll.title = empty ? t('context.emptyFolder') : '';
    contextMenuOpenAll.querySelector('span').textContent = openingBookmarks
      ? t('context.openingBookmarks', bookmarkOpenProgress) : t('context.openAll');
    if (!contextMenu.hidden) {
      const rect = contextMenu.getBoundingClientRect();
      contextMenu.style.left = `${Math.max(8, Math.min(rect.left, innerWidth - rect.width - 8))}px`;
      contextMenu.style.top = `${Math.max(8, Math.min(rect.top, innerHeight - rect.height - 8))}px`;
    }
  }
  async function openAllFolderBookmarks(id) {
    if (openingBookmarks) return;
    const folder = FOLDERS.find(item => item.id === id);
    if (!folder) return;
    openingBookmarks = true;
    bookmarkOpenProgress = { opened: 0, total: collectFolderBookmarkUrls(folder).length };
    syncOpenAllMenuItem();
    let stage = 'read', urls = [], failed = 0;
    try {
      const tree = await new Promise((resolve, reject) => {
        chrome.bookmarks.getSubTree(id, result => {
          const error = chrome.runtime.lastError;
          if (error || !result?.length) reject(new Error('folder unavailable'));
          else resolve(result[0]);
        });
      });
      urls = collectFolderBookmarkUrls(tree);
      bookmarkOpenProgress.total = urls.length;
      syncOpenAllMenuItem();
      if (!urls.length) { window.alert(t('context.emptyFolder')); return; }
      if (urls.length > 20 && !window.confirm(t('context.confirmOpenAll', { name: folder.name, count: urls.length }))) return;
      stage = 'open';
      const current = await chrome.tabs.getCurrent();
      if (!current) throw new Error('current tab unavailable');
      for (const url of urls) {
        try {
          await chrome.tabs.create({ url, active: false, windowId: current.windowId, openerTabId: current.id, index: current.index + 1 + bookmarkOpenProgress.opened });
          bookmarkOpenProgress.opened++;
        } catch { failed++; }
        syncOpenAllMenuItem();
      }
      if (failed) window.alert(t('context.openBookmarksFailed', { opened: bookmarkOpenProgress.opened, failed }));
    } catch {
      window.alert(t(stage === 'read' ? 'context.readFolderFailed' : 'context.openBookmarksFailed', { opened: bookmarkOpenProgress.opened, failed: urls.length - bookmarkOpenProgress.opened }));
    } finally {
      openingBookmarks = false;
      hideContextMenu();
      syncOpenAllMenuItem();
    }
  }
  function hideContextMenu(restoreFocus = true) {
    contextMenu.hidden = true;
    if (restoreFocus && contextMenuTrigger?.isConnected) contextMenuTrigger.focus();
    contextMenuTrigger = null;
    contextMenuFolderId = '';
  }
  function showContextMenu(x, y, target = null) {
    const context = folderContextForTarget(target);
    contextMenuFolderId = context?.folder.id || '';
    contextMenuTrigger = context?.trigger || (document.activeElement instanceof HTMLElement ? document.activeElement : null);
    syncOpenAllMenuItem();
    contextMenu.hidden = false;
    const rect = contextMenu.getBoundingClientRect();
    const left = Math.min(x, window.innerWidth - rect.width - 8);
    const top = Math.min(y, window.innerHeight - rect.height - 8);
    contextMenu.style.left = `${Math.max(8, left)}px`;
    contextMenu.style.top = `${Math.max(8, top)}px`;
    [contextMenuOpenAll, contextMenuTabs, contextMenuSettings].find(item => !item.hidden && !item.disabled)?.focus();
  }
  document.addEventListener('contextmenu', (e) => {
    e.preventDefault();
    const rect = e.target instanceof Element ? e.target.getBoundingClientRect() : null;
    showContextMenu(e.clientX || rect?.left || 8, e.clientY || rect?.bottom || 8, e.target);
  });
  document.addEventListener('click', (e) => {
    if (!contextMenu.hidden && !e.target.closest('#contextMenu')) hideContextMenu(false);
  });
  window.addEventListener('scroll', () => hideContextMenu(false), true);
  contextMenu.addEventListener('keydown', (event) => {
    const items = [contextMenuOpenAll, contextMenuTabs, contextMenuSettings].filter(item => !item.hidden && !item.disabled);
    const index = items.indexOf(document.activeElement);
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      const offset = event.key === 'ArrowDown' ? 1 : -1;
      items[(index + offset + items.length) % items.length].focus();
    } else if (event.key === 'Home') {
      event.preventDefault();
      items[0].focus();
    } else if (event.key === 'End') {
      event.preventDefault();
      items.at(-1).focus();
    }
  });
  contextMenuOpenAll.addEventListener('click', () => openAllFolderBookmarks(contextMenuFolderId));

  const pageScrollContainer = document.querySelector('.container');
  function pageScrollTop() {
    return Math.max(
      window.scrollY,
      document.documentElement.scrollTop,
      document.body.scrollTop,
      pageScrollContainer?.scrollTop || 0,
    );
  }
  function updateBackToTopVisibility() {
    const isVisible = pageScrollTop() > 320;
    backToTop.classList.toggle('is-visible', isVisible);
    backToTop.tabIndex = isVisible ? 0 : -1;
  }
  function scrollPageToTop() {
    const behavior = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth';
    window.scrollTo({ top: 0, behavior });
    pageScrollContainer?.scrollTo({ top: 0, behavior });
  }
  window.addEventListener('scroll', updateBackToTopVisibility, { passive: true });
  pageScrollContainer?.addEventListener('scroll', updateBackToTopVisibility, { passive: true });
  backToTop.addEventListener('click', scrollPageToTop);
  updateBackToTopVisibility();

  contextMenuSettings.addEventListener('click', () => {
    hideContextMenu();
    openSettings();
  });
  contextMenuTabs.addEventListener('click', () => {
    hideContextMenu();
    const isEdge = /\bEdg\//.test(navigator.userAgent);
    const targetUrl = isEdge ? 'edge://favorites/' : 'chrome://bookmarks/';
    if (typeof chrome !== 'undefined' && chrome.runtime?.sendMessage && location.protocol === 'chrome-extension:') {
      sendRuntimeMessage({
        type: 'bt_open_bookmark_manager',
        browser: isEdge ? 'edge' : 'chrome',
      }).then((response) => {
        if (response?.ok) return;
        window.alert(t('alert.bookmarkManager', { url: targetUrl }));
      }).catch(() => {
        window.alert(t('alert.bookmarkManager', { url: targetUrl }));
      });
      return;
    }
    window.alert(t('alert.localBookmarkManager'));
  });

  function openRefreshConfirm() {
    refreshConfirmMask.hidden = false;
    refreshConfirmMask.classList.add('is-open');
    refreshConfirmMask.setAttribute('aria-hidden', 'false');
    activateModal(refreshConfirmMask, refreshConfirmYes);
  }
  function closeRefreshConfirm() {
    refreshConfirmMask.classList.remove('is-open');
    deactivateModal(refreshConfirmMask, refreshBtn);
    refreshConfirmMask.setAttribute('aria-hidden', 'true');
    refreshConfirmMask.hidden = true;
  }
  refreshBtn.addEventListener('click', openRefreshConfirm);
  refreshConfirmNo.addEventListener('click', closeRefreshConfirm);
  refreshConfirmYes.addEventListener('click', () => {
    closeRefreshConfirm();
    initBookmarks({ preserveActive: true });
  });
  refreshConfirmMask.addEventListener('click', (e) => {
    if (e.target === refreshConfirmMask) closeRefreshConfirm();
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Tab' && activeModalMask) {
      const focusable = modalFocusableElements(activeModalMask);
      if (!focusable.length) {
        e.preventDefault();
        return;
      }
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    }
    if (e.key === 'Escape') {
      if (refreshConfirmMask.classList.contains('is-open')) closeRefreshConfirm();
      else if (!contextMenu.hidden) hideContextMenu();
      else if (drawerMask.classList.contains('is-open')) closeDrawer();
      else if (settingsMask.classList.contains('is-open')) requestCloseSettings();
    }
  });


  function panoramaOrderedFolders(includeHidden = false) {
    const rank = new Map(layoutSettings.cardOrder.map((id, index) => [id, index]));
    return FOLDERS.filter(folder => includeHidden || isFolderVisible(folder)).map((folder, index) => ({ folder, index })).sort((a, b) => (rank.get(a.folder.id) ?? (rank.size + a.index)) - (rank.get(b.folder.id) ?? (rank.size + b.index))).map(item => item.folder);
  }
  function panoramaLink(bookmark) {
    const url = safeBookmarkUrl(bookmark.url);
    const title = bookmark.title || domainOf(url) || bookmark.url;
    const icon = url && faviconUrl(url);
    const target = behaviorSettings.bookmarkOpenTarget === 'new' ? ' target="_blank" rel="noopener noreferrer"' : '';
    return `<a class="panorama-link${url ? '' : ' is-disabled'}" ${url ? `href="${escapeHtml(url)}"${target}` : 'aria-disabled="true"'} title="${escapeHtml(title)}"><span class="panorama-link-icon">${icon ? `<img src="${escapeHtml(icon)}" alt="" loading="lazy"/>` : escapeHtml(String(title || '?')[0])}</span><span class="panorama-link-copy"><span class="panorama-link-title">${escapeHtml(title)}</span><span class="panorama-link-domain">${escapeHtml(domainOf(url))}</span></span></a>`;
  }
  function renderPanoramaChildren(children, rootId, expandedIds, ancestors, depth = 0) {
    const indent = Math.min(depth, 2) * 8;
    return children.map(child => {
      if (child.url) return `<div class="panorama-tree-link" style="padding-left:${indent}px">${panoramaLink(child)}</div>`;
      // Native trees are acyclic; guard repeated ancestor IDs in stale or malformed data too.
      if (ancestors.has(child.id)) return '';
      const expanded = expandedIds.has(child.id);
      const title = child.title || t('content.folderFallback');
      const groupId = `panorama-children-${rootId}-${child.id}`;
      const nextAncestors = new Set(ancestors).add(child.id);
      const descendants = child.children || [];
      const contents = expanded ? (descendants.length
        ? renderPanoramaChildren(descendants, rootId, expandedIds, nextAncestors, depth + 1)
        : `<p class="settings-desc panorama-folder-empty" style="padding-left:${Math.min(depth + 1, 2) * 8}px">${escapeHtml(lt(19))}</p>`) : '';
      return `<div class="panorama-branch" data-folder-id="${escapeHtml(child.id)}"><button class="panorama-subfolder" type="button" data-child-folder="${escapeHtml(child.id)}" aria-expanded="${expanded}" aria-controls="${escapeHtml(groupId)}" style="--panorama-indent:${indent}px" title="${escapeHtml(title)}">${expanded ? panoramaOpenFolderIcon : panoramaFolderIcon}<span class="panorama-link-title">${escapeHtml(title)}</span></button><div class="panorama-children" id="${escapeHtml(groupId)}"${expanded ? '' : ' hidden'}>${contents}</div></div>`;
    }).join('');
  }
  function isPanoramaRootCollapsed(id, settings = layoutSettings) {
    return settings.defaultFolderState === 'collapsed'
      ? !settings.expandedRootFolderIds.includes(id)
      : settings.collapsedFolderIds.includes(id);
  }
  function renderPanorama() {
    if (!panoramaGrid) return;
    const active = layoutSettings.mode === 'panorama';
    panoramaGrid.hidden = !active || Boolean(searchInput.value.trim());
    if (!active || panoramaGrid.hidden) return;
    if (bookmarkLoadState !== 'ready') { panoramaGrid.innerHTML = ''; return; }
    const folders = panoramaOrderedFolders();
    const expandedIds = new Set(layoutSettings.expandedFolderIds);
    panoramaGrid.innerHTML = folders.length ? folders.map(root => {
      const collapsed = isPanoramaRootCollapsed(root.id);
      const children = root.children || [];
      const contents = !collapsed ? (children.length
        ? renderPanoramaChildren(children, root.id, expandedIds, new Set([root.id]))
        : `<p class="settings-desc">${escapeHtml(lt(19))}</p>`) : '';
      return `<section class="panorama-card" draggable="true" data-card-id="${escapeHtml(root.id)}" aria-label="${escapeHtml(root.name)}"><div class="panorama-card-head"><button class="panorama-collapse" type="button" aria-expanded="${!collapsed}" title="${escapeHtml(lt(15))}">${collapsed ? panoramaFolderIcon : panoramaOpenFolderIcon}<span class="panorama-folder-title" title="${escapeHtml(root.path)}">${escapeHtml(root.name)}</span><span class="panorama-count">${children.length}</span></button></div><div class="panorama-items"${collapsed ? ' hidden' : ''}>${contents}</div></section>`;
    }).join('') : `<p class="panorama-message">${escapeHtml(lt(12))}</p>`;
    panoramaGrid.querySelectorAll('img').forEach(img => img.addEventListener('error', () => { img.replaceWith(document.createTextNode((img.closest('a')?.querySelector('.panorama-link-title')?.textContent || '?')[0])); }, { once:true }));
  }
  function updatePanoramaClock() {
    const now = new Date();
    const locale = ({ zh:'zh-CN', 'zh-TW':'zh-TW', en:'en', hi:'hi', de:'de' })[languageSettings.language] || 'en';
    document.getElementById('panoramaGreeting').textContent = lt(now.getHours() < 12 ? 8 : now.getHours() < 18 ? 9 : 10);
    const clock = document.getElementById('panoramaClock');
    clock.textContent = new Intl.DateTimeFormat(locale, {hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(now);
    clock.dateTime = now.toISOString();
    const date = document.getElementById('panoramaDate');
    date.textContent = new Intl.DateTimeFormat(locale, {month:'long',day:'numeric',weekday:'short'}).format(now);
    date.dateTime = `${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,'0')}-${String(now.getDate()).padStart(2,'0')}`;
  }
  function applyPageLayout() {
    document.body.dataset.pageLayout = layoutSettings.mode;
    document.documentElement.style.setProperty('--panorama-min-width', `${layoutSettings.minColumnWidth}px`);
    document.getElementById('pageLayoutLabel').textContent = lt(0);
    document.querySelector('#pageLayoutEntry .settings-nav-title').textContent = lt(0);
    document.getElementById('pageLayoutSummary').textContent = lt(layoutSettings.mode === 'panorama' ? 2 : 1);
    document.getElementById('pageLayoutDesc').textContent = lt(5);
    document.getElementById('panoramaColumnLabel').textContent = lt(6);
    document.getElementById('panoramaSortHint').textContent = lt(15);
    document.getElementById('panoramaColumnWidth').value = layoutSettings.minColumnWidth;
    document.querySelector('#panoramaDisplay span').textContent = lt(7);
    document.querySelectorAll('[data-page-layout-choice]').forEach(button => {
      const panorama = button.dataset.pageLayoutChoice === 'panorama';
      button.setAttribute('aria-pressed', String(button.dataset.pageLayoutChoice === layoutSettings.mode));
      button.querySelector('strong').textContent = lt(panorama ? 2 : 1);
      button.querySelector('span').textContent = lt(panorama ? 4 : 3);
    });
    updatePanoramaClock();
    syncLayoutDrawer();
    syncSearchUI();
    if (bookmarkLoadState === 'ready') {
      if (searchInput.value.trim()) renderSearchSuggestions();
      else renderActiveView();
    }
    renderPanorama();
  }
  function commitLayoutSettings(next) {
    const normalized = normalizeLayoutSettings(next);
    try { localStorage.setItem(layoutStorageKey, JSON.stringify(normalized)); }
    catch {
      document.getElementById('pageLayoutSaveStatus').textContent = lt(17);
      document.getElementById('panoramaStatus').textContent = lt(17);
      applyPageLayout();
      return false;
    }
    layoutSettings = normalized;
    // Immediate layout changes survive closing a settings dialog with other unsaved changes.
    if (settingsSnapshot) settingsSnapshot.layoutSettings = normalizeLayoutSettings(layoutSettings);
    document.getElementById('pageLayoutSaveStatus').textContent = lt(18);
    document.getElementById('panoramaStatus').textContent = '';
    applyPageLayout();
    return true;
  }
  function movePanoramaCard(id, offset, targetId = '') {
    const visible = panoramaOrderedFolders().map(folder => folder.id);
    const from = visible.indexOf(id);
    const to = targetId ? visible.indexOf(targetId) : from + offset;
    if (from < 0 || to < 0 || to >= visible.length || from === to) return;
    visible.splice(from, 1); visible.splice(to, 0, id);
    const visibleIds = new Set(visible);
    let position = 0;
    const ids = panoramaOrderedFolders(true).map(folder => visibleIds.has(folder.id) ? visible[position++] : folder.id);
    if (commitLayoutSettings({ ...layoutSettings, cardOrder: ids })) {
      panoramaGrid.querySelector(`[data-card-id="${CSS.escape(id)}"] .panorama-collapse`)?.focus();
    }
  }
  panoramaGrid.addEventListener('click', event => {
    const card = event.target.closest('[data-card-id]');
    if (!card) return;
    const id = card.dataset.cardId;
    if (event.target.closest('.panorama-collapse')) {
      const key = layoutSettings.defaultFolderState === 'collapsed' ? 'expandedRootFolderIds' : 'collapsedFolderIds';
      const overrides = new Set(layoutSettings[key]);
      overrides.has(id) ? overrides.delete(id) : overrides.add(id);
      commitLayoutSettings({...layoutSettings, [key]:[...overrides]});
      panoramaGrid.querySelector(`[data-card-id="${CSS.escape(id)}"] .panorama-collapse`)?.focus();
    } else if (event.target.closest('[data-child-folder]')) {
      const child = event.target.closest('[data-child-folder]').dataset.childFolder;
      const expanded = new Set(layoutSettings.expandedFolderIds);
      expanded.has(child) ? expanded.delete(child) : expanded.add(child);
      commitLayoutSettings({...layoutSettings, expandedFolderIds:[...expanded]});
      panoramaGrid.querySelector(`[data-card-id="${CSS.escape(id)}"] [data-child-folder="${CSS.escape(child)}"]`)?.focus();
    }
  });
  panoramaGrid.addEventListener('keydown', event => {
    if (!event.altKey || !['ArrowLeft','ArrowUp','ArrowRight','ArrowDown'].includes(event.key)) return;
    const card = event.target.closest('[data-card-id]');
    if (!card) return;
    event.preventDefault(); movePanoramaCard(card.dataset.cardId, ['ArrowLeft','ArrowUp'].includes(event.key) ? -1 : 1);
  });
  panoramaGrid.addEventListener('dragstart', event => {
    const card = event.target.closest('[data-card-id]');
    if (!card || event.target.closest('a')) { event.preventDefault(); return; }
    panoramaDragId = card.dataset.cardId; event.dataTransfer.setData('text/plain', panoramaDragId); event.dataTransfer.effectAllowed = 'move'; card.classList.add('is-dragging');
  });
  panoramaGrid.addEventListener('dragover', event => {
    const card = event.target.closest('[data-card-id]');
    if (!card || !panoramaDragId) return;
    event.preventDefault(); event.dataTransfer.dropEffect = 'move';
    panoramaGrid.querySelectorAll('.is-drop-target').forEach(item => item.classList.remove('is-drop-target'));
    card.classList.add('is-drop-target');
  });
  panoramaGrid.addEventListener('drop', event => {
    const card = event.target.closest('[data-card-id]');
    if (!card || !panoramaDragId) return;
    event.preventDefault(); movePanoramaCard(panoramaDragId, 0, card.dataset.cardId); panoramaDragId = '';
  });
  panoramaGrid.addEventListener('dragend', () => { panoramaDragId = ''; panoramaGrid.querySelectorAll('.is-dragging,.is-drop-target').forEach(card => card.classList.remove('is-dragging','is-drop-target')); });
  pageLayoutEntry.addEventListener('click', () => showSettingsView('page-layout'));
  document.getElementById('panoramaDisplay').addEventListener('click', openDrawer);
  document.querySelectorAll('[data-page-layout-choice]').forEach(button => button.addEventListener('click', () => commitLayoutSettings({...layoutSettings, mode:button.dataset.pageLayoutChoice})));
  document.getElementById('panoramaColumnWidth').addEventListener('change', event => {
    const width = event.target.valueAsNumber;
    if (!Number.isInteger(width) || width < 100 || width > 600) {
      const messages = { zh:'请输入 100 到 600 之间的整数。', 'zh-TW':'請輸入 100 到 600 之間的整數。', en:'Enter a whole number from 100 to 600.', hi:'100 से 600 के बीच पूर्णांक दर्ज करें।', de:'Geben Sie eine ganze Zahl von 100 bis 600 ein.' };
      document.getElementById('pageLayoutSaveStatus').textContent = messages[languageSettings.language] || messages.en;
      event.target.setAttribute('aria-invalid', 'true');
      return;
    }
    event.target.removeAttribute('aria-invalid');
    commitLayoutSettings({...layoutSettings, minColumnWidth:width});
  });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) updatePanoramaClock(); });
  window.setInterval(updatePanoramaClock, 1000);
  applyPageLayout();

  initBookmarks();
