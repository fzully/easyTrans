# EasyTrans - Chrome Translation Extension

A Chrome extension for offline Chinese-English translation using Manifest V3 and a layered dictionary architecture for fast word/phrase lookup without network requests.

## Features

- **Offline Translation**: No internet connection required
- **Fast Lookup**: Layered dictionary system for quick translations
- **Text Selection**: Hover over text to see translations
- **Popup Interface**: Extension settings and configuration
- **Manifest V3**: Modern Chrome extension architecture

## Installation

1. Download or clone this repository
2. Open Chrome and go to `chrome://extensions/`
3. Enable "Developer mode" in the top right
4. Click "Load unpacked" button
5. Select the `easyTrans` folder from this repository

## Usage

1. After installation, visit any webpage
2. Select text you want to translate
3. Hover over the selected text to see the translation popup
4. Click the popup to keep it visible

## Architecture

### Component Communication Flow
```
User selects text → Content Script (content.js)
                        ↓
                   Shows translation trigger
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

## Development

### File Structure
- `manifest.json` - Extension configuration (Manifest V3)
- `background.js` - Service Worker: translation logic, IndexedDB management, message handling
- `content.js` - Injected into pages: text selection detection, trigger icon, translation popup
- `content.css` - Popup and trigger icon styles
- `dictionary.js` - Core dictionary data (ES module export)
- `popup.html/js/css` - Extension popup UI for settings
- `icons/` - Extension icons in various sizes

### After Code Changes
- Content script changes: Refresh the target webpage
- Background script changes: Click "Update" on `chrome://extensions/` or reload extension
- Popup changes: Close and reopen the popup

## Dictionary Data Source

Core dictionary derived from [ECDICT](https://github.com/skywind3000/ECDICT) via [ismartcoding/endict](https://github.com/ismartcoding/endict) (MIT License).

## License

MIT License
