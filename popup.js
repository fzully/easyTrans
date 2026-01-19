// easyTrans Popup 脚本

document.addEventListener('DOMContentLoaded', () => {
  const translateInput = document.getElementById('translateInput');
  const translateBtn = document.getElementById('translateBtn');
  const translateResult = document.getElementById('translateResult');
  const enableTranslate = document.getElementById('enableTranslate');
  const autoDetect = document.getElementById('autoDetect');
  const defaultDirection = document.getElementById('defaultDirection');
  const totalTranslationsEl = document.getElementById('totalTranslations');
  const coreWordsEl = document.getElementById('coreWords');
  const extendedStatusEl = document.getElementById('extendedStatus');
  const loadExtendedBtn = document.getElementById('loadExtendedBtn');
  const dictNoteEl = document.getElementById('dictNote');

  // 加载设置和状态
  loadSettings();
  loadDictStatus();

  // 翻译按钮点击
  translateBtn.addEventListener('click', doTranslate);

  // 输入框回车翻译
  translateInput.addEventListener('keypress', (e) => {
    if (e.key === 'Enter') {
      doTranslate();
    }
  });

  // 设置变更保存
  enableTranslate.addEventListener('change', saveSettings);
  autoDetect.addEventListener('change', saveSettings);
  defaultDirection.addEventListener('change', saveSettings);

  // 加载扩展词典按钮
  loadExtendedBtn.addEventListener('click', loadExtendedDict);

  // 执行翻译
  function doTranslate() {
    const text = translateInput.value.trim();
    if (!text) return;

    translateResult.innerHTML = '<span style="color: #888;">翻译中...</span>';
    translateResult.classList.add('show');

    chrome.runtime.sendMessage({ type: 'translate', text }, (response) => {
      if (response && response.success) {
        const result = response.result;
        let html = `<div class="result-text">${escapeHtml(result.translation)}</div>`;

        const infoParts = [];
        if (result.phonetic) {
          infoParts.push(`[${result.phonetic}]`);
        }
        if (result.pos) {
          infoParts.push(result.pos);
        }

        if (infoParts.length > 0) {
          html += `<div class="result-info">${infoParts.join(' ')}</div>`;
        }

        translateResult.innerHTML = html;

        // 更新统计
        updateStats();
      } else {
        translateResult.innerHTML = `<span style="color: #d93025;">${response?.error || '翻译失败'}</span>`;
      }
    });
  }

  // 加载词典状态
  function loadDictStatus() {
    chrome.runtime.sendMessage({ type: 'getStatus' }, (response) => {
      if (response) {
        coreWordsEl.textContent = formatNumber(response.coreWords) + ' 词';
        if (response.extendedLoaded) {
          extendedStatusEl.textContent = '已加载';
          extendedStatusEl.style.color = '#34a853';
          loadExtendedBtn.textContent = '扩展词典已加载';
          loadExtendedBtn.disabled = true;
          loadExtendedBtn.style.opacity = '0.9';
        } else {
          extendedStatusEl.textContent = '未加载';
          extendedStatusEl.style.color = '#888';
        }
      }
    });
  }

  // 加载扩展词典
  function loadExtendedDict() {
    loadExtendedBtn.disabled = true;
    loadExtendedBtn.textContent = '加载中...';
    dictNoteEl.textContent = '正在加载 300 万词条，请稍候...';
    dictNoteEl.style.color = '#1a73e8';

    chrome.runtime.sendMessage({ type: 'loadExtendedDict' }, (response) => {
      if (response && response.success) {
        extendedStatusEl.textContent = '已加载';
        extendedStatusEl.style.color = '#34a853';
        loadExtendedBtn.textContent = '扩展词典已加载';
        dictNoteEl.textContent = '扩展词典加载完成！';
        dictNoteEl.style.color = '#34a853';
      } else {
        loadExtendedBtn.disabled = false;
        loadExtendedBtn.textContent = '加载扩展词典 (300万词)';
        dictNoteEl.textContent = '加载失败: ' + (response?.error || '未知错误');
        dictNoteEl.style.color = '#d93025';
      }
    });
  }

  // 加载设置
  function loadSettings() {
    chrome.storage.sync.get({
      enabled: true,
      autoDetect: true,
      direction: 'auto',
      totalTranslations: 0
    }, (items) => {
      enableTranslate.checked = items.enabled;
      autoDetect.checked = items.autoDetect;
      defaultDirection.value = items.direction;
      totalTranslationsEl.textContent = items.totalTranslations;
    });
  }

  // 保存设置
  function saveSettings() {
    chrome.storage.sync.set({
      enabled: enableTranslate.checked,
      autoDetect: autoDetect.checked,
      direction: defaultDirection.value
    });
  }

  // 更新统计
  function updateStats() {
    chrome.storage.sync.get({ totalTranslations: 0 }, (items) => {
      const newCount = items.totalTranslations + 1;
      chrome.storage.sync.set({ totalTranslations: newCount });
      totalTranslationsEl.textContent = newCount;
    });
  }

  // 格式化数字
  function formatNumber(num) {
    if (num >= 10000) {
      return (num / 10000).toFixed(1) + '万';
    }
    return num.toLocaleString();
  }

  // HTML转义
  function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
  }
});
