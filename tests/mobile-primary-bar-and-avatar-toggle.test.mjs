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
