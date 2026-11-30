import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '..');
const indexSource = fs.readFileSync(path.join(repoRoot, 'index.js'), 'utf8');
const patchJsSource = fs.readFileSync(path.join(repoRoot, 'patches', 'kai-ui-patch.js'), 'utf8');
const patchCssSource = fs.readFileSync(path.join(repoRoot, 'patches', 'kai-ui-patch.css'), 'utf8');

test('index.js loads the standalone kai UI patch module', () => {
    assert.match(indexSource, /'patches\/kai-ui-patch\.js',/);
});

test('mobile layout stacks primary pane above table frame with horizontal scrolling and centered compact collapse button', () => {
    const mobileBlockIndex = patchCssSource.lastIndexOf('@media (max-width: 760px) and (pointer: coarse)');
    assert.notEqual(mobileBlockIndex, -1);
    const mobileBlock = patchCssSource.slice(mobileBlockIndex);

    assert.match(mobileBlock, /#yzm-memory-root \.yzm-workspace-content \{[^}]*grid-template-columns:\s*minmax\(0, 1fr\);[^}]*grid-template-rows:\s*auto 14px minmax\(0, 1fr\);/);
    assert.match(mobileBlock, /#yzm-memory-root \.yzm-primary-toggle \{[^}]*justify-content:\s*center;[^}]*height:\s*14px;/);
    assert.match(mobileBlock, /#yzm-memory-root \.yzm-primary-toggle::before \{[^}]*left:\s*50%;[^}]*right:\s*auto;[^}]*height:\s*12px;[^}]*transform:\s*translate\(-50%, -50%\);/);
    assert.match(mobileBlock, /#yzm-memory-root \.yzm-primary-toggle i \{[^}]*left:\s*50%;[^}]*right:\s*auto;[^}]*transform:\s*translate\(-50%, -50%\) rotate\(90deg\);/);
    assert.match(mobileBlock, /#yzm-memory-root \.yzm-primary-list:not\(\[hidden\]\)[\s\S]*?flex-direction:\s*row;[\s\S]*?flex-wrap:\s*nowrap;[\s\S]*?overflow-x:\s*auto;[\s\S]*?touch-action:\s*pan-x;/);
    assert.match(patchJsSource, /primaryList\.scrollWidth - primaryList\.scrollLeft - primaryList\.clientWidth/);
});

test('avatar visibility toggle is persisted in patch settings and hides avatar nodes', () => {
    assert.match(patchJsSource, /showAvatars:\s*true,/);
    assert.match(patchJsSource, /createPatchConfigRow\(\s*'显示头像',/);
    assert.match(patchJsSource, /yzm-avatar-toggle-button/);
    assert.match(patchJsSource, /root\.classList\.toggle\('yzm-avatars-hidden',\s*!showAvatars\)/);
    assert.match(patchCssSource, /#yzm-memory-root\.yzm-avatars-hidden \.yzm-primary-character-avatar[\s\S]*?#yzm-memory-root\.yzm-avatars-hidden \.yzm-character-avatar[\s\S]*?display:\s*none\s*!important;/);
});

test('list picker modal supports character profile, character status, and item tracking with 2-line count and independent toggle', () => {
    assert.match(patchJsSource, /const PICKER_TABLE_CONFIGS = \{[\s\S]*?character_profile:[\s\S]*?character_status:[\s\S]*?item_tracking:/);
    assert.match(patchJsSource, /function openListPickerModal\(root\)/);
    assert.match(patchJsSource, /count\.className = 'yzm-character-picker-count';/);
    assert.match(patchJsSource, /showCharacterPickerLocation:\s*true,/);
    assert.match(patchJsSource, /showStatusPickerMeta:\s*true,/);
    assert.match(patchJsSource, /showItemPickerStatus:\s*true,/);
    assert.match(patchCssSource, /#yzm-memory-root \.yzm-character-picker-title-wrap \{[^}]*flex-direction:\s*column;/);
    assert.match(patchCssSource, /#yzm-memory-root \.yzm-character-grid \{[^}]*display:\s*flex;[^}]*flex-direction:\s*column;/);
    assert.match(patchCssSource, /#yzm-memory-root \.yzm-character-grid-card-active \{[^}]*background:\s*var\(--yzm-surface-strong\);[^}]*border-color:\s*var\(--yzm-border\);/);
    assert.match(patchCssSource, /#yzm-memory-root \.yzm-primary-header \.yzm-current-table-edit \{[^}]*position:\s*static;/);
});

test('primary subtitle toggle centers names on mobile, pairs age/gender, reorders item status, and patches worldbook multi-line plot toggle', () => {
    assert.match(patchCssSource, /#yzm-memory-root\.yzm-primary-location-hidden \.yzm-primary-character-name,[\s\S]*?text-align:\s*center;/);
    assert.match(patchCssSource, /#yzm-memory-root \.yzm-primary-item-card \.yzm-item-status \{[^}]*align-self:\s*center;/);
    assert.match(patchCssSource, /#yzm-memory-root \.yzm-item-detail-title \.yzm-item-status \{[^}]*order:\s*-1;/);
    assert.match(patchCssSource, /#yzm-memory-root \.yzm-character-field-pair \{[^}]*grid-template-columns:\s*repeat\(2, minmax\(0, 1fr\)\);/);
    assert.match(patchCssSource, /#yzm-memory-root \.yzm-plugin-config-row:has\(\.yzm-story-director-config-controls\)[\s\S]*?grid-column:\s*3;[^}]*grid-row:\s*1;/);
    assert.match(patchJsSource, /function pairCharacterAgeGender\(root\)/);
    assert.match(patchJsSource, /manager\.getWorldbookEntryActiveState = async function/);
    assert.match(patchJsSource, /manager\.setWorldbookEntryActiveState = async function/);
    assert.match(patchJsSource, /MULTI_LINE_BOOK_KEYWORDS = \['yuzuki_记忆表格变量', 'yuzuki', '记忆表格变量', 'yuki'\]/);
});
