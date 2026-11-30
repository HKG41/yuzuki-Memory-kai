# yuzuki-Memory-kai 独立补丁包

本目录包含所有针对原版 [gaigai315/yuzuki-Memory](https://github.com/gaigai315/yuzuki-Memory) 的 UI 与交互增强改动，**不修改任何原版业务文件**（`ui/memory-window.js`、`styles/memory.css`、`config/worldbook-manager.js` 均与原版保持完全一致）。

## 文件说明

- `patches/kai-ui-patch.js`：独立运行时补丁脚本，负责：
  - 动态加载 `patches/kai-ui-patch.css`
  - 注入头像开关、动态位置/状态开关、多线剧情世界书开关
  - 为角色档案 / 角色状态 / 物品追踪提供列表式快速选择弹窗与独立位置/状态开关
  - 角色档案年龄与性别同行合并、移动端横向懒加载与折叠条防误拖
  - 向 `YuzukiMemory.WorldbookManager` 挂载关联世界书条目读写方法
- `patches/kai-ui-patch.css`：独立样式补丁，覆盖移动端上下布局、居中紧凑折叠按钮、PC 端标题防重叠、头像/位置/状态隐藏样式及物品状态前置排版。

## 原版升级后如何重新套用补丁

### 方式一：通过 Git 合并上游（推荐）

由于所有改动都在 `patches/` 目录内，仅在 `index.js` 中增加了一行模块加载，合并上游通常零冲突：

```powershell
git fetch upstream
git merge upstream/main
git push origin main
```

### 方式二：手动套用到全新的原版目录

1. 将整个 `patches/` 文件夹复制到新版 `yuzuki-Memory` 根目录。
2. 打开 `index.js`，在 `FEATURE_MODULES` 数组末尾追加一行：
   ```js
   'patches/kai-ui-patch.js',
   ```
3. 在酒馆中强制刷新页面（`Ctrl + F5`）即可生效。
