// ============================================================================
// yuzuki-Memory-kai standalone UI & Worldbook patch module.
// Keeps upstream ui/memory-window.js, styles/memory.css, and
// config/worldbook-manager.js untouched for clean upstream upgrades.
// ============================================================================
(function () {
    'use strict';

    const YuzukiMemory = window.YuzukiMemory = window.YuzukiMemory || {};
    if (YuzukiMemory.KaiUiPatch?.installed) return;

    const ROOT_ID = 'yzm-memory-root';
    const PATCH_STYLE_ID = 'yzm-kai-ui-patch-css';
    const PATCH_SETTINGS_KEY = 'yzm_kai_ui_patch_settings';
    const LEGACY_PLUGIN_SETTINGS_KEY = 'yzm_memory_global_plugin_settings';
    const MULTI_LINE_BOOK_KEYWORDS = ['yuzuki_记忆表格变量', 'yuzuki', '记忆表格变量', 'yuki'];
    const MULTI_LINE_ENTRY_KEYWORD = '多线剧情';

    const DEFAULT_PATCH_SETTINGS = {
        showAvatars: true,
        showPrimaryLocation: true,
        showPrimaryStatus: true,
        showPrimaryItemStatus: true,
        showCharacterPickerLocation: true,
        showStatusPickerMeta: true,
        showItemPickerStatus: true,
    };

    const PICKER_TABLE_CONFIGS = {
        character_profile: {
            id: 'character_profile',
            name: '角色档案',
            unit: '人',
            primarySettingKey: 'showPrimaryLocation',
            pickerSettingKey: 'showCharacterPickerLocation',
            primaryHiddenClass: 'yzm-primary-location-hidden',
            pickerHiddenClass: 'yzm-character-picker-location-hidden',
            hideLabel: '隐藏位置',
            showLabel: '显示位置',
            visibleIcon: 'fa-location-dot',
            hiddenIcon: 'fa-map-pin',
        },
        character_status: {
            id: 'character_status',
            name: '角色状态',
            unit: '人',
            primarySettingKey: 'showPrimaryStatus',
            pickerSettingKey: 'showStatusPickerMeta',
            primaryHiddenClass: 'yzm-primary-status-hidden',
            pickerHiddenClass: 'yzm-status-picker-meta-hidden',
            hideLabel: '隐藏状态',
            showLabel: '显示状态',
            visibleIcon: 'fa-heart-pulse',
            hiddenIcon: 'fa-eye-slash',
        },
        item_tracking: {
            id: 'item_tracking',
            name: '物品追踪',
            unit: '项',
            primarySettingKey: 'showPrimaryItemStatus',
            pickerSettingKey: 'showItemPickerStatus',
            primaryHiddenClass: 'yzm-primary-item-status-hidden',
            pickerHiddenClass: 'yzm-item-picker-status-hidden',
            hideLabel: '隐藏状态',
            showLabel: '显示状态',
            visibleIcon: 'fa-tag',
            hiddenIcon: 'fa-eye-slash',
        },
    };

    const TABLE_NAME_TO_ID = {
        角色档案: 'character_profile',
        角色状态: 'character_status',
        物品追踪: 'item_tracking',
    };

    let syncScheduled = false;
    let bodyObserver = null;
    let rootObserver = null;
    let observedRoot = null;

    function isMobileLayout() {
        return typeof window.matchMedia === 'function'
            && window.matchMedia('(max-width: 760px) and (pointer: coarse)').matches;
    }

    function normalizeSearchText(value) {
        return String(value || '')
            .normalize('NFKC')
            .toLocaleLowerCase('zh-CN')
            .replace(/\s+/g, ' ')
            .trim();
    }

    function safeString(value) {
        return String(value || '').trim();
    }

    function uniqueStrings(values = []) {
        const seen = new Set();
        const result = [];
        values.forEach((value) => {
            const text = safeString(value);
            if (!text || seen.has(text)) return;
            seen.add(text);
            result.push(text);
        });
        return result;
    }

    function isTruthyFlag(value) {
        if (value === true || value === 1) return true;
        if (typeof value === 'string') return ['true', '1', 'yes', 'on', 'enabled', 'checked'].includes(value.trim().toLowerCase());
        return false;
    }

    function isFalsyFlag(value) {
        if (value === false || value === 0) return true;
        if (typeof value === 'string') return ['false', '0', 'no', 'off', 'disabled', 'unchecked'].includes(value.trim().toLowerCase());
        return false;
    }

    function isWorldEntryEnabled(entry) {
        if (typeof entry === 'string') return true;
        if (!entry || typeof entry !== 'object') return false;
        if (isTruthyFlag(entry.disable) || isTruthyFlag(entry.disabled)) return false;
        if (Object.prototype.hasOwnProperty.call(entry, 'enabled') && isFalsyFlag(entry.enabled)) return false;
        if (Object.prototype.hasOwnProperty.call(entry, 'active') && isFalsyFlag(entry.active)) return false;
        return true;
    }

    function getRawEntries(entries) {
        if (Array.isArray(entries)) return entries;
        if (entries && typeof entries === 'object') return Object.values(entries);
        return [];
    }

    function hasWorldEntries(entries) {
        return getRawEntries(entries).length > 0;
    }

    function normalizeWorldInfoData(data) {
        if (!data) return null;
        if (Array.isArray(data)) return { entries: data };
        if (data.entries) return data;
        if (data.character_book?.entries) return data.character_book;
        if (data.data?.entries) return data.data;
        return null;
    }

    // ------------------------------------------------------------------------
    // 1. Stylesheet injection
    // ------------------------------------------------------------------------
    function ensurePatchStylesheet() {
        if (typeof document === 'undefined') return;
        if (document.getElementById(PATCH_STYLE_ID)) return;
        const link = document.createElement('link');
        link.id = PATCH_STYLE_ID;
        link.rel = 'stylesheet';
        const url = new URL('patches/kai-ui-patch.css', YuzukiMemory.baseUrl || './');
        if (YuzukiMemory.version) url.searchParams.set('v', `${YuzukiMemory.version}-kai`);
        link.href = url.href;
        document.head.appendChild(link);
    }

    // ------------------------------------------------------------------------
    // 2. Patch settings persistence
    // ------------------------------------------------------------------------
    function readRawSettingObject(key) {
        try {
            const stored = YuzukiMemory.GlobalSettings?.get?.(key, null);
            if (stored && typeof stored === 'object') return stored;
        } catch (_error) {
            // Fall back to localStorage.
        }
        try {
            const raw = localStorage.getItem(key);
            if (!raw) return null;
            const parsed = JSON.parse(raw);
            return parsed && typeof parsed === 'object' ? parsed : null;
        } catch (_error) {
            return null;
        }
    }

    function getPatchSettings() {
        const stored = readRawSettingObject(PATCH_SETTINGS_KEY) || {};
        const legacy = readRawSettingObject(LEGACY_PLUGIN_SETTINGS_KEY) || {};
        const result = {};
        Object.keys(DEFAULT_PATCH_SETTINGS).forEach((key) => {
            if (typeof stored[key] === 'boolean') result[key] = stored[key];
            else if (typeof legacy[key] === 'boolean') result[key] = legacy[key];
            else result[key] = DEFAULT_PATCH_SETTINGS[key];
        });
        return result;
    }

    function savePatchSettings(nextSettings) {
        const normalized = {};
        Object.keys(DEFAULT_PATCH_SETTINGS).forEach((key) => {
            normalized[key] = typeof nextSettings?.[key] === 'boolean'
                ? nextSettings[key]
                : DEFAULT_PATCH_SETTINGS[key];
        });
        try {
            if (typeof YuzukiMemory.GlobalSettings?.set === 'function') {
                YuzukiMemory.GlobalSettings.set(PATCH_SETTINGS_KEY, normalized);
            } else {
                localStorage.setItem(PATCH_SETTINGS_KEY, JSON.stringify(normalized));
            }
        } catch (error) {
            console.warn('[yuzuki-Memory-kai] Failed to save UI patch settings.', error);
        }
        return normalized;
    }

    function updatePatchSetting(key, value) {
        if (!(key in DEFAULT_PATCH_SETTINGS)) return getPatchSettings();
        const current = getPatchSettings();
        const next = savePatchSettings({ ...current, [key]: value === true });
        applyAllVisibilityClasses(document.getElementById(ROOT_ID), next);
        return next;
    }

    // ------------------------------------------------------------------------
    // 3. WorldbookManager runtime patch (multi-line plot entry toggle)
    // ------------------------------------------------------------------------
    function installWorldbookPatch() {
        const manager = YuzukiMemory.WorldbookManager;
        if (!manager || manager._yzmKaiWorldbookPatched) return;
        manager._yzmKaiWorldbookPatched = true;

        function getAssociatedWorldbookNames(worldModule = null) {
            const context = typeof manager._getContext === 'function' ? manager._getContext() : null;
            const names = [];
            if (Array.isArray(worldModule?.selected_world_info)) names.push(...worldModule.selected_world_info);
            if (Array.isArray(window.selected_world_info)) names.push(...window.selected_world_info);
            if (context?.chatMetadata?.world_info) names.push(context.chatMetadata.world_info);
            const characters = typeof manager._getCurrentCharacters === 'function' ? manager._getCurrentCharacters() : [];
            characters.forEach((character) => {
                const primaryWorld = character?.data?.extensions?.world || character?.extensions?.world;
                if (primaryWorld) names.push(primaryWorld);
                const extraWorlds = character?.data?.extensions?.extra_worlds || character?.extensions?.extra_worlds;
                if (Array.isArray(extraWorlds)) names.push(...extraWorlds);
            });
            return uniqueStrings(names);
        }

        function rankWorldbooks(books = [], bookKeywords = [], associatedNames = []) {
            const list = Array.isArray(books) ? books : [];
            const keywords = (Array.isArray(bookKeywords) ? bookKeywords : [bookKeywords])
                .map((keyword) => normalizeSearchText(keyword))
                .filter(Boolean);
            const associatedSet = new Set(associatedNames.map((name) => normalizeSearchText(name)).filter(Boolean));
            return [...list].sort((left, right) => {
                const score = (book) => {
                    const name = normalizeSearchText(book?.name);
                    let value = 0;
                    if (book?.source !== 'character') value += 2;
                    if (associatedSet.has(name)) value += 20;
                    if (keywords.some((kw) => name === kw)) value += 16;
                    else if (keywords.some((kw) => name.includes(kw))) value += 10;
                    return value;
                };
                return score(right) - score(left);
            });
        }

        function findMatchingRawEntries(data, entryKeyword = '') {
            const target = normalizeSearchText(entryKeyword);
            if (!target || !data) return [];
            return getRawEntries(data.entries).filter((entry) => {
                if (!entry || typeof entry !== 'object') return false;
                const titleText = normalizeSearchText(entry.comment || entry.name || entry.title || '');
                if (titleText.includes(target)) return true;
                const keys = [
                    ...(Array.isArray(entry.key) ? entry.key : [entry.key]),
                    ...(Array.isArray(entry.keysecondary) ? entry.keysecondary : [entry.keysecondary]),
                ];
                return keys.some((key) => normalizeSearchText(key).includes(target));
            });
        }

        async function loadRawWorldbookData(book) {
            if (!book) return null;
            const name = safeString(book.name);
            let data = null;
            if (book.source !== 'character' && typeof manager._loadWorldInfoViaFrontendModule === 'function') {
                data = normalizeWorldInfoData(await manager._loadWorldInfoViaFrontendModule(name));
            }
            if (!hasWorldEntries(data?.entries) && book.source !== 'character' && typeof fetch === 'function') {
                try {
                    const headers = { 'Content-Type': 'application/json' };
                    const context = typeof manager._getContext === 'function' ? manager._getContext() : null;
                    if (typeof context?.getRequestHeaders === 'function') {
                        Object.assign(headers, context.getRequestHeaders());
                    }
                    const response = await fetch('/api/worldinfo/get', {
                        method: 'POST',
                        headers,
                        body: JSON.stringify({ name }),
                    });
                    if (response.ok) {
                        data = normalizeWorldInfoData(await response.json());
                    }
                } catch (_error) {
                    // Ignore fetch fallback errors.
                }
            }
            const embeddedData = normalizeWorldInfoData(book.embeddedWorldInfo);
            if (!hasWorldEntries(data?.entries) && hasWorldEntries(embeddedData?.entries)) {
                data = embeddedData;
            }
            return data && hasWorldEntries(data.entries) ? data : null;
        }

        async function findWorldbookWithEntry(bookKeywords = MULTI_LINE_BOOK_KEYWORDS, entryKeyword = MULTI_LINE_ENTRY_KEYWORD) {
            const worldModule = typeof manager._loadWorldInfoModule === 'function'
                ? await manager._loadWorldInfoModule()
                : null;
            const books = typeof manager.fetchAllAvailableWorldBooks === 'function'
                ? await manager.fetchAllAvailableWorldBooks()
                : [];
            if (!books.length) {
                return { book: null, data: null, matched: [], error: '未读取到任何可用世界书' };
            }
            const associatedNames = getAssociatedWorldbookNames(worldModule);
            const ranked = rankWorldbooks(books, bookKeywords, associatedNames);
            for (const book of ranked) {
                const data = await loadRawWorldbookData(book);
                if (!data) continue;
                const matched = findMatchingRawEntries(data, entryKeyword);
                if (matched.length) {
                    return { book, data, matched, error: '' };
                }
            }
            return {
                book: null,
                data: null,
                matched: [],
                error: `未在关联世界书中找到「${entryKeyword}」条目`,
            };
        }

        manager.getWorldbookEntryActiveState = async function (
            bookKeyword = MULTI_LINE_BOOK_KEYWORDS,
            entryKeyword = MULTI_LINE_ENTRY_KEYWORD,
        ) {
            const { book, matched, error } = await findWorldbookWithEntry(bookKeyword, entryKeyword);
            if (!book || !matched.length) {
                return { found: false, enabled: false, bookName: book?.name || '', matchCount: 0, error };
            }
            return {
                found: true,
                enabled: matched.some((entry) => isWorldEntryEnabled(entry)),
                bookName: book.name,
                matchCount: matched.length,
                error: '',
            };
        };

        manager.setWorldbookEntryActiveState = async function (
            bookKeyword = MULTI_LINE_BOOK_KEYWORDS,
            entryKeyword = MULTI_LINE_ENTRY_KEYWORD,
            enabled = true,
        ) {
            const { book, data, error } = await findWorldbookWithEntry(bookKeyword, entryKeyword);
            if (!book || !data) {
                return { success: false, enabled: false, bookName: book?.name || '', matchCount: 0, error };
            }
            const cloned = JSON.parse(JSON.stringify(data));
            delete cloned._readSource;
            const matched = findMatchingRawEntries(cloned, entryKeyword);
            if (!matched.length) {
                return {
                    success: false,
                    enabled: false,
                    bookName: book.name,
                    matchCount: 0,
                    error: `在世界书「${book.name}」中未找到「${entryKeyword}」条目`,
                };
            }
            const nextEnabled = enabled === true;
            matched.forEach((entry) => {
                entry.disable = !nextEnabled;
                if (Object.prototype.hasOwnProperty.call(entry, 'disabled')) entry.disabled = !nextEnabled;
                if (Object.prototype.hasOwnProperty.call(entry, 'enabled')) entry.enabled = nextEnabled;
                if (Object.prototype.hasOwnProperty.call(entry, 'active')) entry.active = nextEnabled;
            });

            const worldModule = typeof manager._loadWorldInfoModule === 'function'
                ? await manager._loadWorldInfoModule()
                : null;
            if (typeof manager._saveSummaryWorldbook === 'function') {
                await manager._saveSummaryWorldbook(book.name, cloned, worldModule);
            } else if (typeof worldModule?.saveWorldInfo === 'function') {
                await worldModule.saveWorldInfo(book.name, cloned, true);
            }
            if (window.world_info && typeof window.world_info === 'object' && window.world_info[book.name]) {
                window.world_info[book.name] = {
                    ...window.world_info[book.name],
                    ...cloned,
                };
            }
            manager._cache = null;
            manager._cacheAt = 0;
            manager._cacheContextKey = '';
            return {
                success: true,
                enabled: nextEnabled,
                bookName: book.name,
                matchCount: matched.length,
                error: '',
            };
        };
    }

    // ------------------------------------------------------------------------
    // 4. UI Helpers
    // ------------------------------------------------------------------------
    function showToast(message, type = 'info') {
        if (window.toastr && typeof window.toastr[type] === 'function') {
            window.toastr[type](message);
        } else if (window.toastr && typeof window.toastr.info === 'function') {
            window.toastr.info(message);
        } else {
            console.log(`[yuzuki-Memory-kai] ${message}`);
        }
    }

    function createIconNode(iconClassName, extraClassName = '') {
        const icon = document.createElement('i');
        icon.className = extraClassName ? `${iconClassName} ${extraClassName}` : iconClassName;
        icon.setAttribute('aria-hidden', 'true');
        return icon;
    }

    function setSwitchState(switchEl, isOn) {
        if (!switchEl) return;
        const on = isOn === true;
        switchEl.classList.toggle('yzm-config-switch-on', on);
        switchEl.setAttribute('aria-checked', String(on));
    }

    function createPatchConfigSwitch(isOn, dataAttrName, dataAttrValue) {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = isOn ? 'yzm-config-switch yzm-config-switch-on' : 'yzm-config-switch';
        button.setAttribute('role', 'switch');
        button.setAttribute('aria-checked', String(isOn === true));
        button.dataset[dataAttrName] = dataAttrValue;
        button.innerHTML = '<span class="yzm-config-switch-knob"></span>';
        return button;
    }

    function createPatchConfigRow(titleText, hintText, iconClassName, controlEl, markerValue) {
        const row = document.createElement('div');
        row.className = 'yzm-plugin-config-row';
        row.dataset.yzmKaiConfigRow = markerValue;

        const iconWrap = document.createElement('div');
        iconWrap.className = 'yzm-plugin-config-row-icon';
        iconWrap.appendChild(createIconNode(iconClassName));

        const body = document.createElement('div');
        body.className = 'yzm-plugin-config-row-body';

        const titleWrap = document.createElement('div');
        titleWrap.className = 'yzm-plugin-config-title';
        const heading = document.createElement('div');
        heading.textContent = titleText;
        const hint = document.createElement('span');
        hint.textContent = hintText;
        titleWrap.append(heading, hint);
        body.appendChild(titleWrap);

        const action = document.createElement('div');
        action.className = 'yzm-plugin-config-row-action';
        action.appendChild(controlEl);

        row.append(iconWrap, body, action);
        return row;
    }

    function getActiveTableId(root) {
        if (!root) return '';
        const workspace = root.querySelector('.yzm-workspace');
        if (workspace && (
            workspace.classList.contains('yzm-config-mode')
            || workspace.classList.contains('yzm-vector-mode')
            || workspace.classList.contains('yzm-api-mode')
            || workspace.classList.contains('yzm-trace-mode')
            || workspace.classList.contains('yzm-summary-tool-mode')
            || workspace.classList.contains('yzm-scheme-mode')
        )) {
            return '';
        }
        const activeNav = root.querySelector('.yzm-nav-table-active[data-yzm-table-id]');
        if (activeNav?.dataset?.yzmTableId) return activeNav.dataset.yzmTableId;
        const titleText = safeString(root.querySelector('.yzm-current-table-title .yzm-current-table-name')?.textContent);
        return TABLE_NAME_TO_ID[titleText] || '';
    }

    function getActivePickerConfig(root) {
        const tableId = getActiveTableId(root);
        return PICKER_TABLE_CONFIGS[tableId] || null;
    }

    function getSubtitleConfigForRoot(root) {
        return getActivePickerConfig(root) || PICKER_TABLE_CONFIGS.character_profile;
    }

    function updateAvatarToggleButton(button, showAvatars) {
        if (!button) return;
        const visible = showAvatars !== false;
        button.dataset.yzmAvatarVisible = String(visible);
        button.title = visible ? '当前显示头像，点击隐藏头像' : '当前已隐藏头像，点击显示头像';
        button.setAttribute('aria-label', button.title);
        button.setAttribute('aria-pressed', String(visible));
        button.innerHTML = `<i class="fa-solid ${visible ? 'fa-user' : 'fa-user-slash'}" aria-hidden="true"></i><span>${visible ? '隐藏头像' : '显示头像'}</span>`;
    }

    function updateDynamicSubtitleButton(button, config, showValue) {
        if (!button || !config) return;
        const visible = showValue !== false;
        button.dataset.yzmLocationVisible = String(visible);
        button.dataset.yzmSubtitleSettingKey = config.primarySettingKey;
        button.title = visible ? `当前显示，点击${config.hideLabel}` : `当前已隐藏，点击${config.showLabel}`;
        button.setAttribute('aria-label', button.title);
        button.setAttribute('aria-pressed', String(visible));
        button.innerHTML = `<i class="fa-solid ${visible ? config.visibleIcon : config.hiddenIcon}" aria-hidden="true"></i><span>${visible ? config.hideLabel : config.showLabel}</span>`;
    }

    function updatePickerSubtitleButton(button, config, showValue) {
        if (!button || !config) return;
        const visible = showValue !== false;
        button.dataset.yzmPickerLocationVisible = String(visible);
        button.dataset.yzmPickerSettingKey = config.pickerSettingKey;
        button.title = visible ? `当前显示，点击${config.hideLabel}` : `当前已隐藏，点击${config.showLabel}`;
        button.setAttribute('aria-label', button.title);
        button.setAttribute('aria-pressed', String(visible));
        button.innerHTML = `<i class="fa-solid ${visible ? config.visibleIcon : config.hiddenIcon}" aria-hidden="true"></i><span>${visible ? config.hideLabel : config.showLabel}</span>`;
    }

    function applyAllVisibilityClasses(root, settings = getPatchSettings()) {
        if (!root) return;
        const shell = root.querySelector('.yzm-shell');
        const showAvatars = settings.showAvatars !== false;
        root.classList.toggle('yzm-avatars-hidden', !showAvatars);
        shell?.classList.toggle('yzm-avatars-hidden', !showAvatars);
        updateAvatarToggleButton(root.querySelector('.yzm-avatar-toggle-button'), showAvatars);
        setSwitchState(root.querySelector('[data-yzm-kai-setting="showAvatars"]'), showAvatars);

        Object.values(PICKER_TABLE_CONFIGS).forEach((config) => {
            const primaryVisible = settings[config.primarySettingKey] !== false;
            root.classList.toggle(config.primaryHiddenClass, !primaryVisible);
            shell?.classList.toggle(config.primaryHiddenClass, !primaryVisible);
            setSwitchState(root.querySelector(`[data-yzm-kai-setting="${config.primarySettingKey}"]`), primaryVisible);

            const pickerVisible = settings[config.pickerSettingKey] !== false;
            root.classList.toggle(config.pickerHiddenClass, !pickerVisible);
            shell?.classList.toggle(config.pickerHiddenClass, !pickerVisible);
        });

        const activeConfig = getSubtitleConfigForRoot(root);
        updateDynamicSubtitleButton(
            root.querySelector('.yzm-location-toggle-button'),
            activeConfig,
            settings[activeConfig.primarySettingKey],
        );

        const pickerButton = root.querySelector('.yzm-character-picker-location-toggle');
        if (pickerButton) {
            const modalConfig = PICKER_TABLE_CONFIGS[pickerButton.dataset.yzmPickerTableId] || activeConfig;
            updatePickerSubtitleButton(pickerButton, modalConfig, settings[modalConfig.pickerSettingKey]);
        }
    }

    // ------------------------------------------------------------------------
    // 5. Top「更多」menu & Settings panel injection
    // ------------------------------------------------------------------------
    function ensureTopMoreButtons(root) {
        const moreMenu = root.querySelector('.yzm-top-more-menu');
        if (!moreMenu) return;
        const themeButton = moreMenu.querySelector('.yzm-theme-button');
        const settings = getPatchSettings();

        if (!moreMenu.querySelector('.yzm-avatar-toggle-button')) {
            const avatarBtn = document.createElement('button');
            avatarBtn.type = 'button';
            avatarBtn.className = 'yzm-top-more-item yzm-avatar-toggle-button';
            updateAvatarToggleButton(avatarBtn, settings.showAvatars);
            avatarBtn.addEventListener('click', () => {
                updatePatchSetting('showAvatars', !getPatchSettings().showAvatars);
            });
            if (themeButton && themeButton.nextSibling) {
                moreMenu.insertBefore(avatarBtn, themeButton.nextSibling);
            } else {
                moreMenu.appendChild(avatarBtn);
            }
        }

        if (!moreMenu.querySelector('.yzm-location-toggle-button')) {
            const locBtn = document.createElement('button');
            locBtn.type = 'button';
            locBtn.className = 'yzm-top-more-item yzm-location-toggle-button';
            const activeConfig = getSubtitleConfigForRoot(root);
            updateDynamicSubtitleButton(locBtn, activeConfig, settings[activeConfig.primarySettingKey]);
            locBtn.addEventListener('click', () => {
                const config = getSubtitleConfigForRoot(root);
                const current = getPatchSettings();
                updatePatchSetting(config.primarySettingKey, !current[config.primarySettingKey]);
            });
            const avatarBtn = moreMenu.querySelector('.yzm-avatar-toggle-button');
            if (avatarBtn && avatarBtn.nextSibling) {
                moreMenu.insertBefore(locBtn, avatarBtn.nextSibling);
            } else {
                moreMenu.appendChild(locBtn);
            }
        }
    }

    async function refreshMultiLinePlotSwitch(root) {
        const switchEl = root?.querySelector?.('[data-yzm-multi-line-plot-switch="true"]');
        if (!switchEl) return;
        try {
            const state = await YuzukiMemory.WorldbookManager?.getWorldbookEntryActiveState?.(
                MULTI_LINE_BOOK_KEYWORDS,
                MULTI_LINE_ENTRY_KEYWORD,
            );
            if (state?.found) {
                setSwitchState(switchEl, state.enabled === true);
            }
        } catch (error) {
            console.warn('[yuzuki-Memory-kai] Failed to read multi-line plot entry state.', error);
        }
    }

    function ensurePluginConfigRows(root) {
        const card = root.querySelector('.yzm-plugin-config-card');
        if (!card) return;
        const settings = getPatchSettings();

        if (!card.querySelector('[data-yzm-kai-config-row="multiLinePlot"]')) {
            const multiSwitch = createPatchConfigSwitch(false, 'yzmMultiLinePlotSwitch', 'true');
            multiSwitch.addEventListener('click', (event) => {
                event.preventDefault();
                event.stopPropagation();
                if (multiSwitch.disabled) return;
                const nextOn = !multiSwitch.classList.contains('yzm-config-switch-on');
                setSwitchState(multiSwitch, nextOn);
                multiSwitch.disabled = true;
                void (async () => {
                    try {
                        const result = await YuzukiMemory.WorldbookManager?.setWorldbookEntryActiveState?.(
                            MULTI_LINE_BOOK_KEYWORDS,
                            MULTI_LINE_ENTRY_KEYWORD,
                            nextOn,
                        );
                        if (!result?.success) {
                            setSwitchState(multiSwitch, !nextOn);
                            showToast(result?.error || '未在关联世界书中找到「多线剧情」条目。', 'error');
                        } else {
                            setSwitchState(multiSwitch, result.enabled === true);
                            showToast(`已${result.enabled ? '激活' : '关闭'}「${result.bookName}」中的多线剧情条目。`, 'success');
                        }
                    } catch (error) {
                        setSwitchState(multiSwitch, !nextOn);
                        showToast(`更新多线剧情条目失败：${error?.message || error}`, 'error');
                    } finally {
                        multiSwitch.disabled = false;
                    }
                })();
            });
            const multiRow = createPatchConfigRow(
                '多线剧情',
                '开启后激活关联世界书（如 yuzuki_记忆表格变量）中的「多线剧情」条目，关闭后停用该条目。',
                'fa-solid fa-code-branch',
                multiSwitch,
                'multiLinePlot',
            );
            const directorRow = card.querySelector('.yzm-plugin-config-row:has(.yzm-story-director-config-controls)');
            if (directorRow && directorRow.nextSibling) {
                card.insertBefore(multiRow, directorRow.nextSibling);
            } else {
                card.appendChild(multiRow);
            }
            void refreshMultiLinePlotSwitch(root);
        }

        const floatingIconRow = card.querySelector('.yzm-plugin-config-row:has([data-yzm-plugin-setting="enableFloatingIcon"])');

        if (!card.querySelector('[data-yzm-kai-config-row="showAvatars"]')) {
            const avatarSwitch = createPatchConfigSwitch(settings.showAvatars, 'yzmKaiSetting', 'showAvatars');
            avatarSwitch.addEventListener('click', (event) => {
                event.preventDefault();
                event.stopPropagation();
                updatePatchSetting('showAvatars', !getPatchSettings().showAvatars);
            });
            const avatarRow = createPatchConfigRow(
                '显示头像',
                '开启后在列表与详情卡片中显示头像；关闭后隐藏头像以节省空间，仍可点击详情标题编辑条目。',
                'fa-solid fa-circle-user',
                avatarSwitch,
                'showAvatars',
            );
            if (floatingIconRow && floatingIconRow.nextSibling) {
                card.insertBefore(avatarRow, floatingIconRow.nextSibling);
            } else {
                card.appendChild(avatarRow);
            }
        }

        if (!card.querySelector('[data-yzm-kai-config-row="showPrimaryLocation"]')) {
            const locSwitch = createPatchConfigSwitch(settings.showPrimaryLocation, 'yzmKaiSetting', 'showPrimaryLocation');
            locSwitch.addEventListener('click', (event) => {
                event.preventDefault();
                event.stopPropagation();
                updatePatchSetting('showPrimaryLocation', !getPatchSettings().showPrimaryLocation);
            });
            const locRow = createPatchConfigRow(
                '列表显示当前位置',
                '开启后在角色滑动列表中显示当前位置；关闭后隐藏位置信息，使滑动项更简洁。',
                'fa-solid fa-location-dot',
                locSwitch,
                'showPrimaryLocation',
            );
            const avatarRow = card.querySelector('[data-yzm-kai-config-row="showAvatars"]');
            if (avatarRow && avatarRow.nextSibling) {
                card.insertBefore(locRow, avatarRow.nextSibling);
            } else {
                card.appendChild(locRow);
            }
        }
    }

    // ------------------------------------------------------------------------
    // 6. List Picker Modal (character_profile / character_status / item_tracking)
    // ------------------------------------------------------------------------
    function loadAllProgressivePrimaryItems(root) {
        let guard = 0;
        while (guard < 25) {
            const loadMoreBtn = root.querySelector('.yzm-primary-list [data-yzm-primary-load-more]');
            if (!loadMoreBtn) break;
            loadMoreBtn.click();
            guard += 1;
        }
    }

    function openListPickerModal(root) {
        const pickerConfig = getActivePickerConfig(root);
        if (!pickerConfig) return;

        const shell = root.querySelector('.yzm-shell') || root;
        shell.querySelector('.yzm-character-grid-modal')?.remove();

        loadAllProgressivePrimaryItems(root);
        const primaryItems = Array.from(root.querySelectorAll('.yzm-primary-list .yzm-primary-item[data-yzm-record-id]'));
        const settings = getPatchSettings();

        const overlay = document.createElement('div');
        overlay.className = 'yzm-structure-modal yzm-character-grid-modal';
        overlay.dataset.yzmPickerTableId = pickerConfig.id;

        const dialog = document.createElement('section');
        dialog.className = 'yzm-structure-dialog yzm-character-grid-dialog';
        dialog.setAttribute('aria-label', `选择${pickerConfig.name}`);

        const header = document.createElement('div');
        header.className = 'yzm-structure-header';

        const titleWrap = document.createElement('div');
        titleWrap.className = 'yzm-character-picker-title-wrap';
        const title = document.createElement('strong');
        title.className = 'yzm-structure-title';
        title.textContent = pickerConfig.name;
        const count = document.createElement('span');
        count.className = 'yzm-character-picker-count';
        count.textContent = `共 ${primaryItems.length} ${pickerConfig.unit}`;
        titleWrap.append(title, count);

        const headerActions = document.createElement('div');
        headerActions.className = 'yzm-character-picker-header-actions';
        const toggleBtn = document.createElement('button');
        toggleBtn.type = 'button';
        toggleBtn.className = 'yzm-character-picker-location-toggle';
        toggleBtn.dataset.yzmPickerTableId = pickerConfig.id;
        updatePickerSubtitleButton(toggleBtn, pickerConfig, settings[pickerConfig.pickerSettingKey]);
        toggleBtn.addEventListener('click', () => {
            const current = getPatchSettings();
            updatePatchSetting(pickerConfig.pickerSettingKey, !current[pickerConfig.pickerSettingKey]);
        });
        const closeBtn = document.createElement('button');
        closeBtn.type = 'button';
        closeBtn.className = 'yzm-structure-close';
        closeBtn.setAttribute('aria-label', `关闭${pickerConfig.name}选择`);
        closeBtn.innerHTML = '<i class="fa-solid fa-xmark" aria-hidden="true"></i>';
        headerActions.append(toggleBtn, closeBtn);
        header.append(titleWrap, headerActions);

        const body = document.createElement('div');
        body.className = 'yzm-character-grid-body';

        const closeModal = () => {
            overlay.remove();
            document.removeEventListener('keydown', handleKeydown);
        };
        const handleKeydown = (event) => {
            if (event.key === 'Escape') closeModal();
        };
        overlay._yzmClose = closeModal;

        if (!primaryItems.length) {
            const empty = document.createElement('div');
            empty.className = 'yzm-character-grid-empty';
            empty.textContent = `暂无${pickerConfig.name}`;
            body.appendChild(empty);
        } else {
            const list = document.createElement('div');
            list.className = 'yzm-character-grid';
            primaryItems.forEach((sourceItem) => {
                const recordId = sourceItem.dataset.yzmRecordId || '';
                const isActive = sourceItem.classList.contains('yzm-primary-item-active');
                const isHidden = sourceItem.classList.contains('yzm-primary-item-hidden');

                const card = document.createElement('button');
                card.type = 'button';
                card.className = 'yzm-character-grid-card';
                if (isActive) card.classList.add('yzm-character-grid-card-active');
                if (isHidden) card.classList.add('yzm-character-grid-card-hidden');
                card.dataset.yzmRecordId = recordId;

                const avatar = document.createElement('div');
                avatar.className = 'yzm-character-grid-avatar';
                const sourceAvatar = sourceItem.querySelector('.yzm-primary-character-avatar, .yzm-primary-item-avatar');
                if (sourceAvatar) {
                    if (sourceAvatar.classList.contains('yzm-phone-wechat-avatar')) {
                        avatar.classList.add('yzm-phone-wechat-avatar');
                    }
                    avatar.innerHTML = sourceAvatar.innerHTML;
                } else {
                    avatar.appendChild(createIconNode(pickerConfig.id === 'item_tracking' ? 'fa-solid fa-box-open' : 'fa-solid fa-user'));
                }

                const info = document.createElement('div');
                info.className = 'yzm-character-grid-info';
                const name = document.createElement('div');
                name.className = 'yzm-character-grid-name';
                name.textContent = safeString(
                    sourceItem.querySelector('.yzm-primary-character-name, .yzm-primary-item-name')?.textContent
                    || sourceItem.textContent,
                );
                info.appendChild(name);

                if (pickerConfig.id === 'character_profile') {
                    const locText = safeString(sourceItem.querySelector('.yzm-primary-character-location')?.textContent);
                    if (locText) {
                        const location = document.createElement('div');
                        location.className = 'yzm-character-grid-location';
                        const span = document.createElement('span');
                        span.textContent = locText;
                        location.append(createIconNode('fa-solid fa-location-dot'), span);
                        info.appendChild(location);
                    }
                } else if (pickerConfig.id === 'character_status') {
                    const metaText = safeString(sourceItem.querySelector('.yzm-primary-character-meta')?.textContent);
                    const meta = document.createElement('div');
                    meta.className = 'yzm-character-grid-status-meta';
                    meta.textContent = metaText || '尚未记录状态';
                    info.appendChild(meta);
                } else if (pickerConfig.id === 'item_tracking') {
                    const sourceStatus = sourceItem.querySelector('.yzm-item-status');
                    if (sourceStatus) {
                        const status = sourceStatus.cloneNode(true);
                        status.classList.add('yzm-character-grid-item-status');
                        info.appendChild(status);
                    }
                }

                card.append(avatar, info);
                card.addEventListener('click', () => {
                    const escaped = typeof CSS !== 'undefined' && typeof CSS.escape === 'function'
                        ? CSS.escape(recordId)
                        : recordId.replace(/"/g, '\\"');
                    const targetItem = root.querySelector(`.yzm-primary-list .yzm-primary-item[data-yzm-record-id="${escaped}"]`) || sourceItem;
                    targetItem?.click?.();
                    closeModal();
                    targetItem?.scrollIntoView?.({ block: 'nearest', inline: 'center', behavior: 'smooth' });
                });

                list.appendChild(card);
            });
            body.appendChild(list);
        }

        dialog.append(header, body);
        overlay.appendChild(dialog);
        shell.appendChild(overlay);

        closeBtn.onclick = closeModal;
        overlay.addEventListener('click', (event) => {
            if (event.target === overlay) closeModal();
        });
        dialog.addEventListener('click', (event) => event.stopPropagation());
        document.addEventListener('keydown', handleKeydown);
    }

    function syncClickableTableTitle(root) {
        const title = root.querySelector('.yzm-current-table-title');
        if (!title) return;
        const pickerConfig = getActivePickerConfig(root);
        const enabled = Boolean(pickerConfig);

        title.classList.toggle('yzm-current-table-title-clickable', enabled);
        const existingCaret = title.querySelector('.yzm-current-table-caret');
        if (enabled && !existingCaret) {
            title.appendChild(createIconNode('fa-solid fa-chevron-down', 'yzm-current-table-caret'));
        } else if (!enabled && existingCaret) {
            existingCaret.remove();
        }

        if (enabled) {
            title.setAttribute('role', 'button');
            title.setAttribute('tabindex', '0');
            title.title = `点击打开${pickerConfig.name}列表选择`;
            title.setAttribute('aria-label', `点击打开${pickerConfig.name}列表选择`);
        } else {
            title.removeAttribute('role');
            title.removeAttribute('tabindex');
            title.removeAttribute('title');
            title.removeAttribute('aria-label');
        }

        if (title.dataset.yzmKaiPickerBound !== 'true') {
            title.dataset.yzmKaiPickerBound = 'true';
            const handleOpen = (event) => {
                if (!getActivePickerConfig(root)) return;
                event.preventDefault();
                event.stopPropagation();
                openListPickerModal(root);
            };
            title.addEventListener('click', handleOpen);
            title.addEventListener('keydown', (event) => {
                if (event.key === 'Enter' || event.key === ' ') handleOpen(event);
            });
        }
    }

    // ------------------------------------------------------------------------
    // 7. Character profile Age + Gender pairing & Mobile helpers
    // ------------------------------------------------------------------------
    function pairCharacterAgeGender(root) {
        const fields = root.querySelector('.yzm-character-fields');
        if (!fields || fields.querySelector('.yzm-character-field-pair')) return;

        const rows = Array.from(fields.children).filter((el) => el.classList.contains('yzm-character-field'));
        const findField = (label) => rows.find((row) => safeString(row.querySelector('.yzm-character-field-label')?.textContent) === label);
        const ageField = findField('年龄');
        const genderField = findField('性别');
        if (!ageField || !genderField) return;

        const pair = document.createElement('div');
        pair.className = 'yzm-character-field-pair';
        fields.insertBefore(pair, ageField);
        pair.append(ageField, genderField);

        const rowCount = Array.from(fields.children).filter((el) => (
            el.classList.contains('yzm-character-field') || el.classList.contains('yzm-character-field-pair')
        )).length;
        fields.style.setProperty('--yzm-character-field-count', String(Math.max(rowCount, 1)));
    }

    function bindMobileAndAvatarHiddenHelpers(root) {
        const shell = root.querySelector('.yzm-shell');
        if (shell && isMobileLayout()) {
            shell.classList.remove('yzm-primary-icon-mode', 'yzm-primary-compact-mode', 'yzm-primary-tight-mode');
        }

        const primaryToggle = root.querySelector('.yzm-primary-toggle');
        if (primaryToggle && primaryToggle.dataset.yzmKaiResizeGuard !== 'true') {
            primaryToggle.dataset.yzmKaiResizeGuard = 'true';
            primaryToggle.addEventListener('pointerdown', (event) => {
                if (!isMobileLayout()) return;
                event.stopImmediatePropagation();
            }, true);
        }

        const primaryList = root.querySelector('.yzm-primary-list');
        if (primaryList && primaryList.dataset.yzmKaiHorizontalLoad !== 'true') {
            primaryList.dataset.yzmKaiHorizontalLoad = 'true';
            primaryList.addEventListener('scroll', () => {
                if (!isMobileLayout()) return;
                const remaining = primaryList.scrollWidth - primaryList.scrollLeft - primaryList.clientWidth;
                if (remaining > 160) return;
                primaryList.querySelector('[data-yzm-primary-load-more]')?.click?.();
            }, { passive: true });
        }

        if (root.dataset.yzmKaiAvatarHiddenEditBound !== 'true') {
            root.dataset.yzmKaiAvatarHiddenEditBound = 'true';
            root.addEventListener('click', (event) => {
                if (!root.classList.contains('yzm-avatars-hidden')) return;
                const target = event.target instanceof Element ? event.target : null;
                const titleEl = target?.closest('.yzm-character-name-text, .yzm-character-status-name, .yzm-item-detail-name, .yzm-world-detail-name, .yzm-summary-title, .yzm-generic-table-title');
                if (!titleEl) return;
                const avatar = root.querySelector('.yzm-character-avatar, .yzm-character-status-avatar, .yzm-item-avatar, .yzm-world-avatar, .yzm-summary-avatar, .yzm-generic-table-avatar');
                if (avatar) {
                    event.preventDefault();
                    event.stopPropagation();
                    avatar.click();
                }
            });
        }
    }

    // ------------------------------------------------------------------------
    // 8. Sync loop & Observer
    // ------------------------------------------------------------------------
    function syncRoot(root = document.getElementById(ROOT_ID)) {
        if (!root) return;
        ensurePatchStylesheet();
        installWorldbookPatch();
        ensureTopMoreButtons(root);
        ensurePluginConfigRows(root);
        syncClickableTableTitle(root);
        pairCharacterAgeGender(root);
        bindMobileAndAvatarHiddenHelpers(root);
        applyAllVisibilityClasses(root, getPatchSettings());
        attachRootObserver(root);
    }

    function scheduleSync(root = document.getElementById(ROOT_ID)) {
        if (syncScheduled) return;
        syncScheduled = true;
        const runner = () => {
            syncScheduled = false;
            syncRoot(root || document.getElementById(ROOT_ID));
        };
        if (typeof window.requestAnimationFrame === 'function') {
            window.requestAnimationFrame(runner);
        } else {
            window.setTimeout(runner, 16);
        }
    }

    function attachRootObserver(root) {
        if (!root || observedRoot === root || typeof MutationObserver !== 'function') return;
        rootObserver?.disconnect?.();
        observedRoot = root;
        rootObserver = new MutationObserver(() => scheduleSync(root));
        rootObserver.observe(root, { childList: true, subtree: true, attributes: true, attributeFilter: ['class', 'hidden'] });
    }

    function bootstrap() {
        ensurePatchStylesheet();
        installWorldbookPatch();
        const existingRoot = document.getElementById(ROOT_ID);
        if (existingRoot) {
            syncRoot(existingRoot);
        } else if (typeof MutationObserver === 'function' && document.body) {
            bodyObserver = new MutationObserver(() => {
                const root = document.getElementById(ROOT_ID);
                if (root) {
                    bodyObserver?.disconnect?.();
                    bodyObserver = null;
                    syncRoot(root);
                }
            });
            bodyObserver.observe(document.body, { childList: true });
        }
        window.addEventListener('resize', () => scheduleSync(), { passive: true });
    }

    if (typeof document !== 'undefined') {
        if (document.readyState === 'loading') {
            document.addEventListener('DOMContentLoaded', bootstrap, { once: true });
        } else {
            bootstrap();
        }
    }

    YuzukiMemory.KaiUiPatch = {
        installed: true,
        syncRoot,
        getPatchSettings,
        updatePatchSetting,
        openListPickerModal,
    };
})();
