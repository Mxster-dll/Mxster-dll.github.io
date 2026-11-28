# surface.* 卡片颜色 token（1.133.0 摘录）

来源：`src/vs/workbench/common/theme.ts`（registerColor，主题服务会把它输出为 `--vscode-surface-*` CSS 变量）。

## surface.background

```ts
registerColor('surface.background', {
	dark: SIDE_BAR_BACKGROUND,      // 深色 = 侧栏背景
	light: editorBackground,        // 浅色 = 编辑器背景
	hcDark: SIDE_BAR_BACKGROUND,
	hcLight: SIDE_BAR_BACKGROUND
}, "Background color of framed container surfaces (\"cards\"), such as the floating workbench panels in the modern layout.");
```

## surface.foreground

```ts
registerColor('surface.foreground', SIDE_BAR_FOREGROUND, ...);
```

## surface.border

```ts
registerColor('surface.border', {
	dark: transparent(foreground, 0.1),   // 前景色 10% 透明
	light: transparent(foreground, 0.1),
	hcDark: contrastBorder,
	hcLight: contrastBorder
}, ...);
```

## 默认主题下的实际取值（内置 Dark Modern / Light Modern）

| Token | Dark Modern | Light Modern |
|---|---|---|
| `--vscode-surface-background` | `#252526`（= sideBar.background） | `#FFFFFF`（= editor.background） |
| `--vscode-surface-foreground` | `#CCCCCC` | `#333333` |
| `--vscode-surface-border` | `rgba(204, 204, 204, 0.1)` | `rgba(51, 51, 51, 0.1)` |

## 相关的 Agents 窗口面板 token（供参考，src/vs/sessions/common/theme.ts）

- `agentsPanel.background`：Agents 窗口里卡片面板（聊天/文件/终端）的背景色；
- `agentsPanel.foreground` = `SIDE_BAR_FOREGROUND`；
- `agentsPanel.border`：卡片边框色。

floating-panels.css 里多处写成
`var(--vscode-surface-border, var(--vscode-widget-border, transparent))` 的兜底链，
说明 surface token 是可被主题覆盖的、更"现代"的卡片边框来源。
