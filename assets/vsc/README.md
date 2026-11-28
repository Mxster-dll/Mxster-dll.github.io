# assets/vsc — 提取物与站点层

这个目录分两部分，维护时不要混。

## 1. 提取物（逐字未改，勿编辑）

来源：VS Code 1.133.0，经 `vscode-modern-ui` skill 的 `resources/assets/` 拷贝。

| 路径 | 内容 |
|---|---|
| `css/tokens/tokens.css` | 尺寸 token（spacing / cornerRadius / 字号） |
| `css/tokens/colors.css` | Dark Modern + Light Modern 主题变量（带来源行号） |
| `css/floating-panels.css` | 浮动卡片（Modern UI）核心覆盖 |
| `css/style-override/*` | Modern UI 覆盖层 14 个模块 |
| `components/*.css` | 9 个部件完整样式链（base + override 拼接） |
| `codicon/*` | codicon 图标字体 0.0.46-30 |

升级方式：整目录替换，不要手改。站点的改动一律写在 `site.css` / `site.js`。

## 2. 站点层（可改）

| 文件 | 作用 |
|---|---|
| `site.css` | 工作台外壳的玻璃化、业务组件（项目卡 / 文章行 / 荣誉条 / 命令面板 / 终端）的仿照样式 |
| `site.js` | 主题、标签与大纲联动、缩略图、命令面板、终端、计数、入场动画 |
| `hero.js` | 背景动效 |

### hero.js 的来源

根据 VS Code 官网首页 hero 背景动效移植：

- 5 个片元着色器（圆渐变 / 9-tap 高斯模糊 / 波形扰动 / 二进制背景 / 圆内 ASCII）逐字保留；
- 三组圆的参数、glyph 集 `.` `·` `:` `;` `0` `1` `=` `%` `*` `#` `@`、`fontSize 16`、
  `blurIntensity 40`、`animationSpeed 0.3`、彩蛋 `HAPPY_CODING!` 与原配置一致；
- 渲染管线按原 `render()` 的 pass 顺序：圆 → 横模糊 → 纵模糊 → 扰动 → 二进制层 + 彩蛋 → 圆内 ASCII；
- 原文件是把这套代码打包进 985 KB 的 `index.js`（含 React 站点、jQuery、市场扩展查询、
  截图函数、video 控件、debugMode 分支），这里只取动效相关部分，其余全部丢弃。

新增的能力（非原文件内容）：

- `?static` 查询参数：不初始化 WebGL，用于截图与弱设备；
- `window.__vscHero = { pause, resume, renderOnce, setTheme }`；
- `setTheme(dark)` 与站点深浅色切换联动（原实现只跟随 `prefers-color-scheme` 与 `data-theme`）；
- 设备像素比上限 1.5（原实现用完整 dpr，高分屏上 4 张全屏 FBO 显存开销过大）。
