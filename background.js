const BING_WALLPAPER_ENDPOINT = 'https://www.bing.com/HPImageArchive.aspx';
const WALLPAPER_TIMEOUT_MS = 10000;

function normalizeBingImage(item) {
  if (!item || (!item.url && !item.urlbase)) throw new Error('empty image');
  const path = item.url || `${item.urlbase}_1920x1080.jpg`;
  const imageUrl = new URL(path, 'https://www.bing.com');
  if (imageUrl.protocol !== 'https:' || !['www.bing.com', 'cn.bing.com'].includes(imageUrl.hostname)) {
    throw new Error('invalid image origin');
  }
  return {
    imageUrl: imageUrl.href,
    copyright: item.copyright || '微软 Bing 壁纸',
  };
}

async function fetchBingImages(mkt = 'zh-CN') {
  const endpoint = `${BING_WALLPAPER_ENDPOINT}?format=js&idx=0&n=8&mkt=${encodeURIComponent(mkt)}`;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), WALLPAPER_TIMEOUT_MS);
  try {
    const response = await fetch(endpoint, { cache: 'no-store', signal: controller.signal });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const data = await response.json();
    if (!Array.isArray(data.images) || !data.images.length) throw new Error('empty image');
    return data.images;
  } catch (error) {
    if (controller.signal.aborted) throw new Error('wallpaper timeout');
    throw error;
  } finally {
    clearTimeout(timeout);
  }
}

async function fetchBingWallpaper(mkt = 'zh-CN') {
  const images = await fetchBingImages(mkt);
  return normalizeBingImage(images[0]);
}

async function fetchRandomBingWallpaper(mkt = 'zh-CN', excludeUrl = '') {
  const images = (await fetchBingImages(mkt)).map(normalizeBingImage);
  const pool = images.filter(item => item.imageUrl !== excludeUrl);
  const source = pool.length ? pool : images;
  return source[Math.floor(Math.random() * source.length)];
}

async function fetchWallpaperLibrary(count = 8, mkt = 'zh-CN') {
  const images = await fetchBingImages(mkt);
  return images.slice(0, Math.max(1, Math.min(Number(count) || 8, 8))).map((item) => {
    const image = normalizeBingImage(item);
    const thumbnail = new URL(image.imageUrl);
    thumbnail.searchParams.set('w', '320');
    thumbnail.searchParams.set('h', '180');
    return {
      id: item.urlbase || image.imageUrl,
      title: item.copyright || item.title || image.copyright,
      imageUrl: image.imageUrl,
      thumbUrl: thumbnail.href,
    };
  });
}

if (typeof chrome !== 'undefined' && chrome.runtime?.onMessage) {
  chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (!message?.type?.startsWith('bt_')) return false;
    let task;
    if (message.type === 'bt_random_bing_wallpaper') {
      task = fetchRandomBingWallpaper(message.mkt, message.excludeUrl);
    } else if (message.type === 'bt_fetch_bing_wallpaper') {
      task = fetchBingWallpaper(message.mkt);
    } else if (message.type === 'bt_fetch_wallpaper_library') {
      task = fetchWallpaperLibrary(message.count, message.mkt);
    } else if (message.type === 'bt_open_bookmark_manager') {
      const target = message.browser === 'edge' ? 'edge://favorites/' : 'chrome://bookmarks/';
      task = new Promise((resolve, reject) => {
        chrome.tabs.create({ url: target }, () => {
          const error = chrome.runtime.lastError;
          if (error) reject(new Error(error.message));
          else resolve({ opened: true });
        });
      });
    } else {
      return false;
    }
    task
      .then(data => sendResponse({ ok: true, data }))
      .catch(error => sendResponse({ ok: false, message: error.message || 'fetch failed' }));
    return true;
  });
}
