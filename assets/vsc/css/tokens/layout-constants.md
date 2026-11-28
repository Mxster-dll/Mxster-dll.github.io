# JS/TS 布局常量提取（1.133.0）

浮动卡片布局不只是 CSS：部件的几何（外边距、内边距、高度、外槽翻倍）由 JS 布局代码
与 CSS 同步维护。这些数值同样从 1.133.0 源码提取，供复刻时保持代码侧与 CSS 侧一致。

## 卡片外边距（layoutService.ts）

```ts
// src/vs/workbench/services/layout/browser/layoutService.ts
export const FLOATING_PANEL_MARGIN = 4;          // line 64：卡片外边距（前导 4px）
export const FLOATING_PANEL_INNER_MARGIN = 2;    // line 72：卡片尾部边距（2px）
```

- 相邻卡片缝隙 = 4 + 2 = **6px**（对应 `--vscode-spacing-size60`）；
- 卡片位于窗口最外侧时，对应边外边距翻倍为 **8px**（`FLOATING_PANEL_MARGIN * 2`，
  对应 `--vscode-spacing-size40 * 2`，见 layoutService.ts:285-314 的
  `getFloatingPaneCompositeVerticalMargins` / `getFloatingEditorVerticalMargins`）。

## 部件标题高度（part.ts）

```ts
// src/vs/workbench/browser/part.ts
private static readonly AREA_HEIGHT_STYLE_OVERRIDE = 32;   // line 222
```

Modern UI 开启时部件标题从默认 35px 收窄为 **32px**（padding.css 中 `.part > .title { height: 32px }` 与之对应）。

## 其他度量常量

| 常量 | 值 | 来源 |
|---|---|---|
| `LayoutSettings.MODERN_UI` | `'workbench.experimental.modernUI'` | layoutService.ts:54（设置 id） |
| `SCROLLBAR_OVERRIDE_SIZE` | 8 | styleOverrides.contribution.ts:15 |
| `NOTIFICATION_ROW_OVERRIDE_HEIGHT` | 34 | styleOverrides.contribution.ts:18 |
| `PANE_HEADER_OVERRIDE_SIZE` | 28 | styleOverrides.contribution.ts:21 |
| `AGENTS_FLOATING_PANEL_GAP` | 5 | src/vs/sessions/common/layoutConstants.ts:6（Agents 窗口专用） |

## 运行时行为（CSS 无法提取的部分）

- `.part.*` 的坐标/尺寸（top/left/width/height）由 layout.ts 按窗口尺寸内联计算并写入
  style 属性——提取 CSS 里没有这些值；
- 编辑器 part 的 `_contentRightInset`（editorPart.ts:254）等内边距由 JS 计算；
- `--modern-ui-shell-background` 在 1.133.0 源码中**没有静态定义**（grep 无结果），
  由运行时注入；CSS 侧自带 fallback
  `var(--modern-ui-shell-background, var(--vscode-titleBar-activeBackground))`
  （floatingPanels.css:143），不定义它也可正常回退。
