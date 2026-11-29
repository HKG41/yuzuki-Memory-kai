import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '..');
const memoryWindowSource = fs.readFileSync(path.join(repoRoot, 'ui', 'memory-window.js'), 'utf8');
const memoryCssSource = fs.readFileSync(path.join(repoRoot, 'styles', 'memory.css'), 'utf8');

test('mobile layout stacks primary pane above table frame with horizontal scrolling', () => {
    const mobileBlockIndex = memoryCssSource.lastIndexOf('@media (max-width: 760px) and (pointer: coarse)');
    assert.notEqual(mobileBlockIndex, -1);
    const mobileBlock = memoryCssSource.slice(mobileBlockIndex);

    assert.match(mobileBlock, /#yzm-memory-root \.yzm-workspace-content \{[^}]*grid-template-columns:\s*minmax\(0, 1fr\);[^}]*grid-template-rows:\s*auto 10px minmax\(0, 1fr\);/);
    assert.match(mobileBlock, /#yzm-memory-root \.yzm-primary-list:not\(\[hidden\]\)[\s\S]*?flex-direction:\s*row;[\s\S]*?flex-wrap:\s*nowrap;[\s\S]*?overflow-x:\s*auto;[\s\S]*?touch-action:\s*pan-x;/);
    assert.match(mobileBlock, /#yzm-memory-root \.yzm-primary-toggle i \{[^}]*transform:\s*rotate\(90deg\);/);
    assert.match(memoryWindowSource, /if \(mode === 'mobile' && options\.area === 'primary'\) return;/);
    assert.match(memoryWindowSource, /const remaining = isMobileLayout\(\)\s*\?\s*primaryList\.scrollWidth - primaryList\.scrollLeft - primaryList\.clientWidth/);
});

test('avatar visibility toggle is persisted in settings and synced with root classes and controls', () => {
    assert.match(memoryWindowSource, /showAvatars:\s*true,/);
    assert.match(memoryWindowSource, /showAvatars:\s*typeof source\.showAvatars === 'boolean' \? source\.showAvatars : DEFAULT_PLUGIN_SETTINGS\.showAvatars,/);
    assert.match(memoryWindowSource, /createPluginConfigRow\('显示头像'[\s\S]*?createConfigSwitch\(settings\.showAvatars,\s*'showAvatars'\)/);
    assert.match(memoryWindowSource, /createAvatarToggleButton\(shell,\s*'yzm-top-more-item yzm-avatar-toggle-button'\)/);
    assert.match(memoryWindowSource, /root\.classList\.toggle\('yzm-avatars-hidden',\s*!visible\)/);
    assert.match(memoryCssSource, /#yzm-memory-root\.yzm-avatars-hidden \.yzm-primary-character-avatar[\s\S]*?#yzm-memory-root\.yzm-avatars-hidden \.yzm-character-avatar[\s\S]*?display:\s*none\s*!important;/);
});

test('character profile header opens list character picker modal with independent location toggle', () => {
    assert.match(memoryWindowSource, /function syncCurrentTableTitleBadge\(title, table\)/);
    assert.match(memoryWindowSource, /yzm-current-table-title-clickable/);
    assert.match(memoryWindowSource, /function openCharacterGridModal\(root\)/);
    assert.match(memoryWindowSource, /showCharacterPickerLocation:\s*true,/);
    assert.match(memoryWindowSource, /yzm-character-picker-location-toggle/);
    assert.match(memoryWindowSource, /root\.classList\.toggle\('yzm-character-picker-location-hidden',\s*!visible\)/);
    assert.match(memoryWindowSource, /setActiveRecordId\(table\.id, record\.id\);[\s\S]*?renderTableWorkspace\(root\);[\s\S]*?closeModal\(\);/);
    assert.match(memoryCssSource, /#yzm-memory-root \.yzm-character-grid \{[^}]*display:\s*flex;[^}]*flex-direction:\s*column;/);
    assert.match(memoryCssSource, /#yzm-memory-root \.yzm-character-grid-card-active \{[^}]*background:\s*var\(--yzm-surface-strong\);[^}]*border-color:\s*var\(--yzm-border\);/);
    assert.match(memoryCssSource, /#yzm-memory-root\.yzm-character-picker-location-hidden \.yzm-character-grid-location \{[^}]*display:\s*none\s*!important;/);
});

test('primary location toggle only affects primary list and centers names on mobile', () => {
    assert.match(memoryWindowSource, /showPrimaryLocation:\s*true,/);
    assert.match(memoryWindowSource, /createPluginConfigRow\('列表显示当前位置'[\s\S]*?createConfigSwitch\(settings\.showPrimaryLocation,\s*'showPrimaryLocation'\)/);
    assert.match(memoryWindowSource, /createPrimaryLocationToggleButton\(shell,\s*'yzm-top-more-item yzm-location-toggle-button'\)/);
    assert.match(memoryWindowSource, /root\.classList\.toggle\('yzm-primary-location-hidden',\s*!visible\)/);
    assert.match(memoryCssSource, /#yzm-memory-root\.yzm-primary-location-hidden \.yzm-primary-character-location \{[^}]*display:\s*none\s*!important;/);
    assert.match(memoryCssSource, /#yzm-memory-root\.yzm-primary-location-hidden \.yzm-primary-character-name \{[^}]*text-align:\s*center;/);
});

test('character profile pairs age and gender fields on the same row', () => {
    assert.match(memoryWindowSource, /const ageColumn = mainColumns\.find\(\(col\) => cleanColumnName\(col\) === '年龄'\);/);
    assert.match(memoryWindowSource, /const genderColumn = mainColumns\.find\(\(col\) => cleanColumnName\(col\) === '性别'\);/);
    assert.match(memoryWindowSource, /pair\.className = 'yzm-character-field-pair';/);
    assert.match(memoryCssSource, /#yzm-memory-root \.yzm-character-field-pair \{[^}]*display:\s*grid;[^}]*grid-template-columns:\s*repeat\(2, minmax\(0, 1fr\)\);/);
});
