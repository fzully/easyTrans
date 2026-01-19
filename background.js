// easyTrans Background Service Worker
// 分层词典架构：核心词典(内存) + 扩展词典(IndexedDB)

import { dictionary } from './dictionary.js';

// IndexedDB 配置
const DB_NAME = 'easyTransDict';
const DB_VERSION = 1;
const STORE_NAME = 'words';

let db = null;
let extendedDictLoaded = false;

// 初始化 IndexedDB
async function initDB() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      db = request.result;
      resolve(db);
    };

    request.onupgradeneeded = (event) => {
      const database = event.target.result;
      if (!database.objectStoreNames.contains(STORE_NAME)) {
        const store = database.createObjectStore(STORE_NAME, { keyPath: 'word' });
        store.createIndex('word', 'word', { unique: true });
      }
    };
  });
}

// 检查扩展词典是否已加载
async function isExtendedDictLoaded() {
  if (!db) await initDB();

  return new Promise((resolve) => {
    const transaction = db.transaction([STORE_NAME], 'readonly');
    const store = transaction.objectStore(STORE_NAME);
    const countRequest = store.count();

    countRequest.onsuccess = () => {
      resolve(countRequest.result > 0);
    };
    countRequest.onerror = () => resolve(false);
  });
}

// 加载扩展词典到 IndexedDB
async function loadExtendedDict() {
  if (extendedDictLoaded) return;

  const alreadyLoaded = await isExtendedDictLoaded();
  if (alreadyLoaded) {
    extendedDictLoaded = true;
    console.log('扩展词典已存在于 IndexedDB');
    return;
  }

  console.log('开始加载扩展词典到 IndexedDB...');

  try {
    // 获取扩展词典文件
    const response = await fetch(chrome.runtime.getURL('dictionary-extended.json'));
    const entries = await response.json();

    console.log(`准备导入 ${entries.length} 个词条...`);

    // 批量写入 IndexedDB
    const BATCH_SIZE = 5000;
    for (let i = 0; i < entries.length; i += BATCH_SIZE) {
      const batch = entries.slice(i, i + BATCH_SIZE);
      await writeBatch(batch);

      if (i % 50000 === 0) {
        console.log(`已导入 ${i} / ${entries.length}`);
      }
    }

    extendedDictLoaded = true;
    console.log('扩展词典加载完成！');
  } catch (error) {
    console.error('加载扩展词典失败:', error);
  }
}

// 批量写入数据库
async function writeBatch(entries) {
  return new Promise((resolve, reject) => {
    const transaction = db.transaction([STORE_NAME], 'readwrite');
    const store = transaction.objectStore(STORE_NAME);

    for (const entry of entries) {
      store.put(entry);
    }

    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error);
  });
}

// 从 IndexedDB 查询词条
async function queryExtendedDict(word) {
  if (!db || !extendedDictLoaded) return null;

  return new Promise((resolve) => {
    const transaction = db.transaction([STORE_NAME], 'readonly');
    const store = transaction.objectStore(STORE_NAME);
    const request = store.get(word);

    request.onsuccess = () => {
      const result = request.result;
      if (result) {
        resolve({
          translation: result.translation,
          phonetic: result.phonetic || '',
          pos: '(扩展词典)'
        });
      } else {
        resolve(null);
      }
    };
    request.onerror = () => resolve(null);
  });
}

// 监听来自 content script 的消息
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.type === 'translate') {
    handleTranslate(request.text)
      .then(result => sendResponse({ success: true, result }))
      .catch(error => sendResponse({ success: false, error: error.message }));
    return true;
  }

  if (request.type === 'loadExtendedDict') {
    loadExtendedDict()
      .then(() => sendResponse({ success: true }))
      .catch(error => sendResponse({ success: false, error: error.message }));
    return true;
  }

  if (request.type === 'getStatus') {
    sendResponse({
      coreWords: Object.keys(dictionary.enToCn).length,
      extendedLoaded: extendedDictLoaded
    });
    return true;
  }
});

// 处理翻译请求
async function handleTranslate(text) {
  const trimmedText = text.trim().toLowerCase();
  const language = detectLanguage(text);

  if (language === 'zh') {
    return translateChineseToEnglish(trimmedText, text);
  } else {
    return await translateEnglishToChinese(trimmedText, text);
  }
}

// 检测文本语言
function detectLanguage(text) {
  const chineseRegex = /[\u4e00-\u9fa5]/;
  return chineseRegex.test(text) ? 'zh' : 'en';
}

// 英文翻译到中文（分层查询）
async function translateEnglishToChinese(normalizedText, originalText) {
  // 1. 先查核心词典（内存，最快）
  if (dictionary.enToCn[normalizedText]) {
    return dictionary.enToCn[normalizedText];
  }

  // 2. 尝试去除标点符号后匹配
  const cleanText = normalizedText.replace(/[.,!?;:'"()-]/g, '').trim();
  if (cleanText !== normalizedText && dictionary.enToCn[cleanText]) {
    return dictionary.enToCn[cleanText];
  }

  // 3. 词形还原后查核心词典
  const baseForm = getBaseForm(normalizedText);
  if (baseForm !== normalizedText && dictionary.enToCn[baseForm]) {
    const result = { ...dictionary.enToCn[baseForm] };
    result.translation = result.translation + ' (原形: ' + baseForm + ')';
    return result;
  }

  // 4. 查扩展词典（IndexedDB）
  const extResult = await queryExtendedDict(normalizedText);
  if (extResult) {
    return extResult;
  }

  // 5. 词形还原后查扩展词典
  if (baseForm !== normalizedText) {
    const extBaseResult = await queryExtendedDict(baseForm);
    if (extBaseResult) {
      extBaseResult.translation = extBaseResult.translation + ' (原形: ' + baseForm + ')';
      return extBaseResult;
    }
  }

  // 6. 对于短语，逐词翻译
  if (normalizedText.includes(' ')) {
    const words = normalizedText.split(/\s+/);
    const translations = [];
    for (const word of words) {
      const cleanWord = word.replace(/[.,!?;:'"()-]/g, '');
      if (dictionary.enToCn[cleanWord]) {
        translations.push(dictionary.enToCn[cleanWord].translation);
      } else {
        const extWord = await queryExtendedDict(cleanWord);
        if (extWord) {
          translations.push(extWord.translation);
        } else {
          translations.push(cleanWord);
        }
      }
    }
    return {
      translation: translations.join(' '),
      pos: '短语（逐词翻译）'
    };
  }

  return {
    translation: '未找到翻译',
    pos: ''
  };
}

// 中文翻译到英文
function translateChineseToEnglish(normalizedText, originalText) {
  // 直接匹配
  if (dictionary.cnToEn[normalizedText]) {
    return dictionary.cnToEn[normalizedText];
  }

  // 对于多字词，尝试逐字翻译
  if (normalizedText.length > 1) {
    const translations = [];
    for (const char of normalizedText) {
      if (dictionary.cnToEn[char]) {
        translations.push(dictionary.cnToEn[char].translation);
      }
    }
    if (translations.length > 0) {
      return {
        translation: translations.join(', '),
        pos: '逐字翻译'
      };
    }
  }

  return {
    translation: 'No translation found',
    pos: ''
  };
}

// 词形还原
function getBaseForm(word) {
  // 处理常见的英语词尾变化
  if (word.endsWith('ing')) {
    const base1 = word.slice(0, -3);
    const base2 = word.slice(0, -3) + 'e';
    // 双写辅音字母的情况：running -> run
    const base3 = word.slice(0, -4);
    if (dictionary.enToCn[base1]) return base1;
    if (dictionary.enToCn[base2]) return base2;
    if (base3.length >= 2 && dictionary.enToCn[base3]) return base3;
  }
  if (word.endsWith('ed')) {
    const base1 = word.slice(0, -2);
    const base2 = word.slice(0, -1);
    const base3 = word.slice(0, -2) + 'e';
    const base4 = word.slice(0, -3); // stopped -> stop
    if (dictionary.enToCn[base1]) return base1;
    if (dictionary.enToCn[base2]) return base2;
    if (dictionary.enToCn[base3]) return base3;
    if (base4.length >= 2 && dictionary.enToCn[base4]) return base4;
  }
  if (word.endsWith('ies')) {
    const base = word.slice(0, -3) + 'y';
    if (dictionary.enToCn[base]) return base;
  }
  if (word.endsWith('es') && !word.endsWith('ies')) {
    const base1 = word.slice(0, -2);
    const base2 = word.slice(0, -1);
    if (dictionary.enToCn[base1]) return base1;
    if (dictionary.enToCn[base2]) return base2;
  }
  if (word.endsWith('s') && !word.endsWith('ss') && !word.endsWith('es')) {
    const base = word.slice(0, -1);
    if (dictionary.enToCn[base]) return base;
  }
  if (word.endsWith('er')) {
    const base1 = word.slice(0, -2);
    const base2 = word.slice(0, -1);
    const base3 = word.slice(0, -3); // bigger -> big
    if (dictionary.enToCn[base1]) return base1;
    if (dictionary.enToCn[base2]) return base2;
    if (base3.length >= 2 && dictionary.enToCn[base3]) return base3;
  }
  if (word.endsWith('est')) {
    const base1 = word.slice(0, -3);
    const base2 = word.slice(0, -2);
    const base3 = word.slice(0, -4); // biggest -> big
    if (dictionary.enToCn[base1]) return base1;
    if (dictionary.enToCn[base2]) return base2;
    if (base3.length >= 2 && dictionary.enToCn[base3]) return base3;
  }
  if (word.endsWith('ly')) {
    const base = word.slice(0, -2);
    if (dictionary.enToCn[base]) return base;
  }

  return word;
}

// 安装时初始化
chrome.runtime.onInstalled.addListener(async () => {
  console.log('easyTrans 翻译插件已安装');
  console.log(`核心词典: ${Object.keys(dictionary.enToCn).length} 英文词条`);

  // 初始化数据库
  await initDB();

  // 可选：后台加载扩展词典
  // loadExtendedDict();
});

// 启动时初始化数据库
initDB().then(() => {
  isExtendedDictLoaded().then(loaded => {
    extendedDictLoaded = loaded;
    if (loaded) {
      console.log('扩展词典已就绪');
    }
  });
});
