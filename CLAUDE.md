# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

easyTrans is a Chrome extension for offline Chinese-English translation. It uses Manifest V3 and a layered dictionary architecture for fast word/phrase lookup without network requests.

## Architecture

### Component Communication Flow
```
User selects text → Content Script (content.js)
                         ↓
                    Shows Yi trigger icon
                         ↓
                    User hovers/clicks
                         ↓
              chrome.runtime.sendMessage({ type: 'translate' })
                         ↓
              Background Service Worker (background.js)
                         ↓
              Dictionary lookup (layered)
                         ↓
              Response back to Content Script
                         ↓
              Display translation popup
```

### Layered Dictionary System
1. **Core Dictionary (memory)** - `dictionary.js` (~6MB, 50k entries) - Loaded at startup, fastest lookup
2. **Extended Dictionary (IndexedDB)** - `dictionary-extended.json` (optional) - Lazy-loaded for additional entries

### Translation Lookup Priority
1. Direct match in core dictionary
2. Punctuation-stripped match
3. Lemmatization (word base form) + core dictionary
4. Extended dictionary (IndexedDB)
5. Lemmatization + extended dictionary
6. Word-by-word translation for phrases

### Key Files
- `manifest.json` - Extension config (Manifest V3)
- `background.js` - Service Worker: translation logic, IndexedDB management, message handling
- `content.js` - Injected into pages: text selection detection, trigger icon, translation popup
- `content.css` - Popup and trigger icon styles
- `dictionary.js` - Core dictionary data (ES module export)
- `popup.html/js/css` - Extension popup UI for settings

## Development

### Loading the Extension
1. Open Chrome → `chrome://extensions/`
2. Enable "Developer mode"
3. Click "Load unpacked"
4. Select the `easyTrans` folder

### After Code Changes
- Content script changes: Refresh the target webpage
- Background script changes: Click "Update" on `chrome://extensions/` or reload extension
- Popup changes: Close and reopen the popup

### No Build Step Required
This is a vanilla JS Chrome extension with no bundler or transpilation.

## Code Patterns

### Message Passing
Content script sends messages to background:
```javascript
chrome.runtime.sendMessage({ type: 'translate', text: text }, (response) => {
  // response.success, response.result
});
```

### Storage API
User settings stored via `chrome.storage.sync`:
```javascript
chrome.storage.sync.get({ popupOpacity: 0.9 }, (items) => { ... });
chrome.storage.sync.set({ popupOpacity: value });
```

### Internationalization
Content script has built-in i18n object with translations for: zh, zh-CN, zh-TW, en, ja, ko, fr, de, es, pt, ru

## Dictionary Data Source

Core dictionary derived from [ECDICT](https://github.com/skywind3000/ECDICT) via [ismartcoding/endict](https://github.com/ismartcoding/endict) (MIT License).
