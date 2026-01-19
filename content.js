// easyTrans Content Script
// 双击显示小图标，点击图标后显示翻译弹窗

(function() {
  'use strict';

  let triggerIcon = null;
  let popup = null;
  let isPopupVisible = false;
  let isTriggerVisible = false;
  let currentSelectedText = '';
  let popupOpacity = 1.0; // 默认90%不透明度
  let hoverTimer = null; // 悬停计时器

  // 多语言文本
  const i18n = {
    'zh': {
      translate: '翻译',
      close: '关闭',
      copy: '复制',
      copied: '已复制!',
      copyResult: '复制翻译结果',
      translating: '翻译中...',
      notFound: '未找到翻译',
      failed: '翻译失败'
    },
    'zh-CN': {
      translate: '翻译',
      close: '关闭',
      copy: '复制',
      copied: '已复制!',
      copyResult: '复制翻译结果',
      translating: '翻译中...',
      notFound: '未找到翻译',
      failed: '翻译失败'
    },
    'zh-TW': {
      translate: '翻譯',
      close: '關閉',
      copy: '複製',
      copied: '已複製!',
      copyResult: '複製翻譯結果',
      translating: '翻譯中...',
      notFound: '未找到翻譯',
      failed: '翻譯失敗'
    },
    'en': {
      translate: 'Translate',
      close: 'Close',
      copy: 'Copy',
      copied: 'Copied!',
      copyResult: 'Copy translation',
      translating: 'Translating...',
      notFound: 'No translation found',
      failed: 'Translation failed'
    },
    'ja': {
      translate: '翻訳',
      close: '閉じる',
      copy: 'コピー',
      copied: 'コピーしました!',
      copyResult: '翻訳をコピー',
      translating: '翻訳中...',
      notFound: '翻訳が見つかりません',
      failed: '翻訳に失敗しました'
    },
    'ko': {
      translate: '번역',
      close: '닫기',
      copy: '복사',
      copied: '복사됨!',
      copyResult: '번역 복사',
      translating: '번역 중...',
      notFound: '번역을 찾을 수 없습니다',
      failed: '번역 실패'
    },
    'fr': {
      translate: 'Traduire',
      close: 'Fermer',
      copy: 'Copier',
      copied: 'Copié!',
      copyResult: 'Copier la traduction',
      translating: 'Traduction...',
      notFound: 'Traduction non trouvée',
      failed: 'Échec de la traduction'
    },
    'de': {
      translate: 'Übersetzen',
      close: 'Schließen',
      copy: 'Kopieren',
      copied: 'Kopiert!',
      copyResult: 'Übersetzung kopieren',
      translating: 'Übersetze...',
      notFound: 'Keine Übersetzung gefunden',
      failed: 'Übersetzung fehlgeschlagen'
    },
    'es': {
      translate: 'Traducir',
      close: 'Cerrar',
      copy: 'Copiar',
      copied: '¡Copiado!',
      copyResult: 'Copiar traducción',
      translating: 'Traduciendo...',
      notFound: 'No se encontró traducción',
      failed: 'Error de traducción'
    },
    'pt': {
      translate: 'Traduzir',
      close: 'Fechar',
      copy: 'Copiar',
      copied: 'Copiado!',
      copyResult: 'Copiar tradução',
      translating: 'Traduzindo...',
      notFound: 'Tradução não encontrada',
      failed: 'Falha na tradução'
    },
    'ru': {
      translate: 'Перевести',
      close: 'Закрыть',
      copy: 'Копировать',
      copied: 'Скопировано!',
      copyResult: 'Копировать перевод',
      translating: 'Перевод...',
      notFound: 'Перевод не найден',
      failed: 'Ошибка перевода'
    }
  };

  // 获取当前语言
  function getLocale() {
    const uiLang = chrome.i18n?.getUILanguage?.() || navigator.language || 'en';
    if (i18n[uiLang]) return uiLang;
    const langPrefix = uiLang.split('-')[0];
    if (i18n[langPrefix]) return langPrefix;
    return 'en';
  }

  // 获取本地化文本
  function t(key) {
    const locale = getLocale();
    return i18n[locale]?.[key] || i18n['en'][key] || key;
  }

  // 加载透明度设置（返回Promise以便等待完成）
  function loadOpacitySetting() {
    return new Promise((resolve) => {
      chrome.storage.sync.get({ popupOpacity: 1.0 }, (items) => {
        popupOpacity = items.popupOpacity;
        resolve(popupOpacity);
      });
    });
  }

  // 监听设置变化
  chrome.storage.onChanged.addListener((changes, namespace) => {
    if (namespace === 'sync' && changes.popupOpacity) {
      popupOpacity = changes.popupOpacity.newValue;
      // 只在弹窗可见时更新透明度
      if (popup && isPopupVisible) {
        popup.style.opacity = popupOpacity;
      }
    }
  });

  // 初始化时加载设置
  loadOpacitySetting();

  // 创建触发图标（小图标）
  function createTriggerIcon() {
    const icon = document.createElement('div');
    icon.id = 'easytrans-trigger';
    icon.innerHTML = '<span class="easytrans-trigger-text">Yi</span>';
    icon.title = `easyTrans ${t('translate')}`;
    document.body.appendChild(icon);

    // 触发翻译弹窗
    function triggerTranslation() {
      if (currentSelectedText && isTriggerVisible) {
        const rect = icon.getBoundingClientRect();
        showPopup(rect.left + window.scrollX+10, rect.top + window.scrollY + 10, currentSelectedText);
        hideTriggerIcon();
      }
    }

    // 点击立即触发
    icon.addEventListener('click', (e) => {
      e.stopPropagation();
      e.preventDefault();
      clearHoverTimer();
      triggerTranslation();
    });

    // 鼠标进入开始计时
    icon.addEventListener('mouseenter', () => {
      clearHoverTimer();
      hoverTimer = setTimeout(() => {
        triggerTranslation();
      }, 100);
    });

    // 鼠标离开取消计时
    icon.addEventListener('mouseleave', () => {
      clearHoverTimer();
    });

    return icon;
  }

  // 清除悬停计时器
  function clearHoverTimer() {
    if (hoverTimer) {
      clearTimeout(hoverTimer);
      hoverTimer = null;
    }
  }

  // 创建翻译弹窗元素
  function createPopup() {
    const popupEl = document.createElement('div');
    popupEl.id = 'easytrans-popup';
    // 初始隐藏，透明度在显示时统一设置
    popupEl.style.display = 'none';
    popupEl.innerHTML = `
      <div class="easytrans-header">
        <span class="easytrans-title">
          <span class="easytrans-logo">Yi</span>
        </span>
        <div class="easytrans-actions">
          <button class="easytrans-copy" title="${t('copyResult')}">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect>
              <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path>
            </svg>
          </button>
          <button class="easytrans-close" title="${t('close')}">&times;</button>
        </div>
      </div>
      <div class="easytrans-content">
        <div class="easytrans-original"></div>
        <div class="easytrans-divider"></div>
        <div class="easytrans-result">
          <div class="easytrans-loading">${t('translating')}</div>
          <div class="easytrans-translation"></div>
          <div class="easytrans-phonetic"></div>
          <div class="easytrans-pos"></div>
        </div>
      </div>
    `;
    document.body.appendChild(popupEl);

    // 关闭按钮事件
    popupEl.querySelector('.easytrans-close').addEventListener('click', hidePopup);

    // 复制按钮事件
    popupEl.querySelector('.easytrans-copy').addEventListener('click', copyTranslation);

    // 阻止弹窗内的点击事件冒泡
    popupEl.addEventListener('mousedown', (e) => e.stopPropagation());
    popupEl.addEventListener('mouseup', (e) => e.stopPropagation());
    popupEl.addEventListener('dblclick', (e) => e.stopPropagation());

    return popupEl;
  }

  // 显示触发图标
  function showTriggerIcon(x, y, text) {
    if (!triggerIcon) {
      triggerIcon = createTriggerIcon();
    }

    currentSelectedText = text;

    const iconSize = 28;
    const padding = 5;

    let left = x + padding;
    let top = y + padding + 10;

    if (left + iconSize > window.innerWidth + window.scrollX) {
      left = x - iconSize - padding;
    }

    if (top + iconSize > window.innerHeight + window.scrollY) {
      top = y - iconSize - padding;
    }

    left = Math.max(window.scrollX + padding, left);
    top = Math.max(window.scrollY + padding, top);

    triggerIcon.style.left = left + 'px';
    triggerIcon.style.top = top + 'px';
    triggerIcon.style.display = 'flex';
    isTriggerVisible = true;
  }

  // 隐藏触发图标
  function hideTriggerIcon() {
    clearHoverTimer();
    if (triggerIcon) {
      triggerIcon.style.display = 'none';
      isTriggerVisible = false;
    }
  }

  // 显示弹窗
  async function showPopup(x, y, text) {
    if (!popup) {
      popup = createPopup();
    }

    // 设置原文
    popup.querySelector('.easytrans-original').textContent = text;

    // 显示加载状态
    popup.querySelector('.easytrans-loading').textContent = t('translating');
    popup.querySelector('.easytrans-loading').style.display = 'flex';
    popup.querySelector('.easytrans-translation').textContent = '';
    popup.querySelector('.easytrans-phonetic').textContent = '';
    popup.querySelector('.easytrans-pos').textContent = '';
    popup.querySelector('.easytrans-translation').classList.remove('easytrans-error');

    // 先设置为不可见但显示，以便测量尺寸
    popup.style.opacity = '0';
    popup.style.display = 'block';

    // 获取弹窗实际尺寸
    const popupRect = popup.getBoundingClientRect();
    const popupWidth = popupRect.width;
    const popupHeight = popupRect.height;
    const padding = 10;

    let left = x;
    let top = y;

    if (left + popupWidth > window.innerWidth + window.scrollX - padding) {
      left = window.innerWidth + window.scrollX - popupWidth - padding;
    }

    if (top + popupHeight > window.innerHeight + window.scrollY - padding) {
      top = y - popupHeight - padding;
    }

    left = Math.max(window.scrollX + padding, left);
    top = Math.max(window.scrollY + padding, top);

    popup.style.left = left + 'px';
    popup.style.top = top + 'px';

    // 设置最终透明度并显示（一次性设置，避免闪烁）
    popup.style.opacity = popupOpacity;
    isPopupVisible = true;

    // 发送翻译请求
    chrome.runtime.sendMessage(
      { type: 'translate', text: text },
      (response) => {
        if (response && response.success) {
          displayTranslation(response.result);
        } else {
          displayError(response?.error || t('failed'));
        }
      }
    );
  }

  // 隐藏弹窗
  function hidePopup() {
    if (popup) {
      popup.style.display = 'none';
      isPopupVisible = false;
    }
  }

  // 隐藏所有
  function hideAll() {
    hideTriggerIcon();
    hidePopup();
    currentSelectedText = '';
  }

  // 显示翻译结果
  function displayTranslation(result) {
    if (!popup) return;

    popup.querySelector('.easytrans-loading').style.display = 'none';
    popup.querySelector('.easytrans-translation').textContent = result.translation || t('notFound');

    if (result.phonetic) {
      popup.querySelector('.easytrans-phonetic').textContent = `[${result.phonetic}]`;
    }

    if (result.pos) {
      popup.querySelector('.easytrans-pos').textContent = result.pos;
    }
  }

  // 显示错误
  function displayError(error) {
    if (!popup) return;

    popup.querySelector('.easytrans-loading').style.display = 'none';
    popup.querySelector('.easytrans-translation').textContent = error;
    popup.querySelector('.easytrans-translation').classList.add('easytrans-error');
  }

  // 复制翻译结果
  function copyTranslation() {
    const translation = popup.querySelector('.easytrans-translation').textContent;
    if (translation) {
      navigator.clipboard.writeText(translation).then(() => {
        const btn = popup.querySelector('.easytrans-copy');
        btn.classList.add('copied');
        setTimeout(() => {
          btn.classList.remove('copied');
        }, 1000);
      });
    }
  }

  // 检查选中的文本并显示触发图标
  function checkSelectionAndShowTrigger(e) {
    const selection = window.getSelection();
    const selectedText = selection.toString().trim();

    if (selectedText && selectedText.length > 0 && selectedText.length <= 100) {
      hidePopup();
      showTriggerIcon(e.pageX, e.pageY, selectedText);
    }
  }

  // 监听双击事件
  document.addEventListener('dblclick', (e) => {
    if ((popup && popup.contains(e.target)) || (triggerIcon && triggerIcon.contains(e.target))) {
      return;
    }

    setTimeout(() => {
      checkSelectionAndShowTrigger(e);
    }, 10);
  });

  // 跟踪鼠标是否在拖拽选择
  let isSelecting = false;
  let mouseDownTarget = null;

  // 监听鼠标按下
  document.addEventListener('mousedown', (e) => {
    if ((triggerIcon && triggerIcon.contains(e.target)) || (popup && popup.contains(e.target))) {
      return;
    }

    // 隐藏已有的触发图标和弹窗
    if (isTriggerVisible || isPopupVisible) {
      hideAll();
    }

    // 记录开始选择
    isSelecting = true;
    mouseDownTarget = e.target;
  });

  // 监听鼠标松开 - 检测拖拽选择
  document.addEventListener('mouseup', (e) => {
    if ((triggerIcon && triggerIcon.contains(e.target)) || (popup && popup.contains(e.target))) {
      return;
    }

    if (!isSelecting) return;
    isSelecting = false;

    // 延迟检查，确保选择已完成
    setTimeout(() => {
      const selection = window.getSelection();
      const selectedText = selection.toString().trim();

      // 只有当有选中文本时才显示触发图标
      if (selectedText && selectedText.length > 0 && selectedText.length <= 100) {
        // 排除双击选择的情况（双击事件会单独处理）
        // 检查是否是拖拽选择（选中文本长度大于0）
        checkSelectionAndShowTrigger(e);
      }
    }, 10);
  });

  // 监听Escape键
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      hideAll();
    }
  });

  // 监听滚动
  window.addEventListener('scroll', () => {
    if (isTriggerVisible || isPopupVisible) {
      hideAll();
    }
  }, { passive: true });

})();
