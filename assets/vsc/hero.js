/*
 * vsc-hero.js — 背景动效
 *
 * 根据 VS Code 官网首页 hero 背景动效移植。
 * 原实现被打包进 985 KB 的 index.js（React + jQuery 站点），这里的做法是：
 *   - GLSL 着色器逐字保留（圆班渐变 / 9-tap 高斯模糊 / 波形扰动 /
 *     二进制 ASCII 背景 / 圆内 ASCII），见下方 VERT / FRAG_* 常量；
 *   - 三组圆的参数、glyph 集、模糊强度、动画速度、彩蛋 "HAPPY_CODING!"
 *     与原文件相同（index.js 中 new Tt({...}) 的配置）；
 *   - 渲染管线与 uniform 语义按原 render() 逐 pass 搬过来；
 *   - 去掉与原站点耦合的部分：React/jQuery、截图函数、video 控件、
 *     debugMode 分支、移动端滚动保护、DOM fade-in 由 CSS 负责。
 * 公开接口：window.__vscHero = { pause, resume, renderOnce }
 */
(function () {
  'use strict';

  var VERT = '#version 300 es\n' +
    'in vec2 a_position;\n' +
    'out vec2 v_uv;\n' +
    '\n' +
    'void main() {\n' +
    '\tv_uv = (a_position + 1.0) * 0.5;\n' +
    '\tgl_Position = vec4(a_position, 0.0, 1.0);\n' +
    '}\n';

  /* 圆：中心→中间→边缘三段渐变的椭圆 */
  var FRAG_CIRCLE = '#version 300 es\n' +
    '\tprecision highp float;\n' +
    '\t\n' +
    '\tin vec2 v_uv;\n' +
    '\tout vec4 fragColor;\n' +
    '\t\n' +
    '\tuniform vec2 u_resolution;\n' +
    '\tuniform vec2 u_circlePos;\n' +
    '\tuniform vec2 u_circleSize;\n' +
    '\tuniform vec3 u_centerColor;\n' +
    '\tuniform vec3 u_middleColor;\n' +
    '\tuniform vec3 u_edgeColor;\n' +
    '\t\n' +
    '\tvoid main() {\n' +
    '\t\t// Convert UV to pixel coordinates\n' +
    '\t\tvec2 pixelPos = v_uv * u_resolution;\n' +
    '\t\t\n' +
    '\t\t// Calculate distance from circle center\n' +
    '\t\tvec2 center = u_circlePos;\n' +
    '\t\tvec2 radius = u_circleSize * 0.5;\n' +
    '\t\t\n' +
    '\t\t// Create ellipse\n' +
    '\t\tvec2 dist = (pixelPos - center) / radius;\n' +
    '\t\tfloat circle = length(dist);\n' +
    '\t\t\n' +
    '\t\tif (circle <= 1.0) {\n' +
    '\t\t\tvec3 finalColor;\n' +
    '\t\t\t\n' +
    '\t\t\t// Smooth transition between three colors\n' +
    '\t\t\tif (circle <= 0.5) {\n' +
    '\t\t\t\t// Center to middle transition (0.0 to 0.5)\n' +
    '\t\t\t\tfloat t = smoothstep(0.0, 0.5, circle);\n' +
    '\t\t\t\tfinalColor = mix(u_centerColor, u_middleColor, t);\n' +
    '\t\t\t} else {\n' +
    '\t\t\t\t// Middle to edge transition (0.5 to 1.0)\n' +
    '\t\t\t\tfloat t = smoothstep(0.5, 1.0, circle);\n' +
    '\t\t\t\tfinalColor = mix(u_middleColor, u_edgeColor, t);\n' +
    '\t\t\t}\n' +
    '\t\t\t\n' +
    '\t\t\t// Add antialiasing by smoothly fading alpha near the edge\n' +
    '\t\t\tfloat alpha = 1.0 - smoothstep(0.95, 1.0, circle);\n' +
    '\t\t\tfragColor = vec4(finalColor, alpha);\n' +
    '\t\t} else {\n' +
    '\t\t\tdiscard;\n' +
    '\t\t}\n' +
    '\t}\n';

  /* 9-tap 高斯模糊（两趟，横向 + 纵向） */
  var FRAG_BLUR = '#version 300 es\n' +
    '\tprecision highp float;\n' +
    '\t\n' +
    '\tin vec2 v_uv;\n' +
    '\tout vec4 fragColor;\n' +
    '\t\n' +
    '\tuniform sampler2D u_texture;\n' +
    '\tuniform vec2 u_resolution;\n' +
    '\tuniform vec2 u_direction;\n' +
    '\tuniform float u_blurSize;\n' +
    '\tuniform bool u_isDarkMode;\n' +
    '\t\n' +
    '\tvoid main() {\n' +
    '\t\tvec2 texelSize = 1.0 / u_resolution;\n' +
    '\t\tvec3 color = vec3(0.0);\n' +
    '\t\tfloat alpha = 0.0;\n' +
    '\t\tfloat totalWeight = 0.0;\n' +
    '\t\t\n' +
    '\t\t// Set background color based on theme\n' +
    '\t\tvec3 backgroundColor = u_isDarkMode ? vec3(0.0) : vec3(1.0); // Black for dark mode, white for light mode\n' +
    '\t\t\n' +
    '\t\t// 9-tap gaussian blur\n' +
    '\t\tfloat weights[9] = float[](\n' +
    '\t\t\t0.05, 0.09, 0.12, 0.15, 0.16, 0.15, 0.12, 0.09, 0.05\n' +
    '\t\t);\n' +
    '\t\t\n' +
    '\t\tfor (int i = 0; i < 9; i++) {\n' +
    '\t\t\tfloat offset = float(i - 4) * u_blurSize;\n' +
    '\t\t\tvec2 samplePos = v_uv + u_direction * offset * texelSize;\n' +
    '\t\t\tvec4 texSample = texture(u_texture, samplePos);\n' +
    '\t\t\t\n' +
    '\t\t\t// Mix with theme-appropriate background for transparent areas\n' +
    '\t\t\tvec3 effectiveColor = mix(backgroundColor, texSample.rgb, texSample.a);\n' +
    '\t\t\t\n' +
    '\t\t\t// Weight the contribution\n' +
    '\t\t\tfloat weight = weights[i];\n' +
    '\t\t\tcolor += effectiveColor * weight;\n' +
    '\t\t\talpha += texSample.a * weight;\n' +
    '\t\t\ttotalWeight += weight;\n' +
    '\t\t}\n' +
    '\t\t\n' +
    '\t\t// Normalize\n' +
    '\t\tif (totalWeight > 0.0) {\n' +
    '\t\t\tcolor /= totalWeight;\n' +
    '\t\t\talpha /= totalWeight;\n' +
    '\t\t}\n' +
    '\t\t\n' +
    '\t\tfragColor = vec4(color, alpha);\n' +
    '\t}\n';

  /* 波形扰动：让圆形边缘不断流动、变形 */
  var FRAG_DISTORT = '#version 300 es\n' +
    '\tprecision highp float;\n' +
    '\t\n' +
    '\tin vec2 v_uv;\n' +
    '\tout vec4 fragColor;\n' +
    '\t\n' +
    '\tuniform sampler2D u_texture;\n' +
    '\tuniform vec2 u_resolution;\n' +
    '\tuniform float u_time;\n' +
    '\tuniform float u_animationSpeed;\n' +
    '\t\n' +
    '\tvoid main() {\n' +
    '\t\tvec2 uv = v_uv;\n' +
    '\t\t\n' +
    '\t\t// Create massive distortion that dramatically affects the circles (speed controlled by uniform)\n' +
    '\t\tfloat wave1 = sin(uv.x * 4.0 + u_time * u_animationSpeed * 0.6) * 0.08;\n' +
    '\t\tfloat wave2 = cos(uv.y * 3.0 + u_time * u_animationSpeed * 0.5) * 0.12;\n' +
    '\t\tfloat wave3 = sin((uv.x + uv.y) * 2.5 + u_time * u_animationSpeed * 0.8) * 0.10;\n' +
    '\t\t\n' +
    '\t\t// Add dramatic circular motion that will heavily distort circles (speed controlled by uniform)\n' +
    '\t\tfloat circle1 = sin(length(uv - vec2(0.3, 0.7)) * 6.0 + u_time * u_animationSpeed * 0.7) * 0.15;\n' +
    '\t\tfloat circle2 = cos(length(uv - vec2(0.7, 0.3)) * 5.0 + u_time * u_animationSpeed * 0.56) * 0.18;\n' +
    '\t\t\n' +
    '\t\t// Add some turbulence for extra chaos (speed controlled by uniform)\n' +
    '\t\tfloat turbulence = sin(uv.x * 8.0 + u_time * u_animationSpeed * 1.0) * cos(uv.y * 7.0 + u_time * u_animationSpeed * 0.9) * 0.06;\n' +
    '\t\t\n' +
    '\t\tvec2 distortedUV = uv + vec2(\n' +
    '\t\t\twave1 + wave3 + circle1 + turbulence,\n' +
    '\t\t\twave2 + wave3 + circle2 + turbulence\n' +
    '\t\t);\n' +
    '\t\t\n' +
    '\t\tfragColor = texture(u_texture, distortedUV);\n' +
    '\t}\n';

  /* 背景层：整屏 0/1 二进制网格，圆形区域让位；彩蛋字符覆盖在随机位置 */
  var FRAG_BG_ASCII = '#version 300 es\n' +
    '\tprecision highp float;\n' +
    '\t\n' +
    '\tin vec2 v_uv;\n' +
    '\tout vec4 fragColor;\n' +
    '\t\n' +
    '\tuniform sampler2D u_circleTexture;\n' +
    '\tuniform sampler2D u_glyphTexture;\n' +
    '\tuniform vec2 u_gridSize;\n' +
    '\tuniform float u_glyphCount;\n' +
    '\tuniform float u_time;\n' +
    '\tuniform vec3 u_backgroundColor;\n' +
    '\tuniform float u_backgroundAlpha;\n' +
    '\tuniform bool u_isDarkMode;\n' +
    '\t\n' +
    '\t// Easter egg uniforms\n' +
    '\tuniform bool u_easterEggActive;\n' +
    '\tuniform vec2 u_easterEggPos;\n' +
    '\tuniform float u_easterEggIndices[13]; // For "HAPPY_CODING!" (13 characters)\n' +
    '\tuniform vec3 u_easterEggColor; // Configurable easter egg color\n' +
    '\tuniform float u_easterEggAlpha; // Configurable easter egg alpha\n' +
    '\t\n' +
    '\tvoid main() {\n' +
    '\t\t// Check circle content using the distorted texture\n' +
    '\t\tvec4 circleColor = texture(u_circleTexture, v_uv);\n' +
    '\t\t\n' +
    '\t\t// Calculate luminance for theme-aware detection\n' +
    '\t\tfloat luminance = dot(circleColor.rgb, vec3(0.299, 0.587, 0.114));\n' +
    '\t\t\n' +
    '\t\t// Theme-aware circle detection:\n' +
    '\t\t// Dark mode: bright areas = circles, dark areas = background\n' +
    '\t\t// Light mode: dark areas = circles, bright areas = background\n' +
    '\t\tfloat circlePresence;\n' +
    '\t\tif (u_isDarkMode) {\n' +
    '\t\t\t// In dark mode, higher luminance = more circle presence\n' +
    '\t\t\tcirclePresence = smoothstep(0.1, 0.3, luminance);\n' +
    '\t\t} else {\n' +
    '\t\t\t// In light mode, lower luminance = more circle presence  \n' +
    '\t\t\tcirclePresence = smoothstep(0.3, 0.1, luminance);\n' +
    '\t\t}\n' +
    '\t\t\n' +
    '\t\t// Calculate grid position\n' +
    '\t\tvec2 gridPos = floor(v_uv * u_gridSize);\n' +
    '\t\t\n' +
    '\t\t// Check for easter egg override first\n' +
    '\t\tfloat glyphIndex = -1.0;\n' +
    '\t\tbool isEasterEggChar = false;\n' +
    '\t\tif (u_easterEggActive) {\n' +
    '\t\t\tvec2 eggStart = u_easterEggPos;\n' +
    '\t\t\tvec2 eggEnd = eggStart + vec2(13.0, 0.0); // 13 characters wide\n' +
    '\t\t\t\n' +
    '\t\t\t// Check if current grid position is within easter egg bounds\n' +
    '\t\t\tif (gridPos.y == eggStart.y && gridPos.x >= eggStart.x && gridPos.x < eggEnd.x) {\n' +
    '\t\t\t\tint charIndex = int(gridPos.x - eggStart.x);\n' +
    '\t\t\t\tif (charIndex >= 0 && charIndex < 13) {\n' +
    '\t\t\t\t\tglyphIndex = u_easterEggIndices[charIndex];\n' +
    '\t\t\t\t\tisEasterEggChar = true;\n' +
    '\t\t\t\t}\n' +
    '\t\t\t}\n' +
    '\t\t}\n' +
    '\t\t\n' +
    '\t\t// If no easter egg override, use regular binary pattern\n' +
    '\t\tif (glyphIndex < 0.0) {\n' +
    '\t\t\t// Create a stable random pattern based on grid position\n' +
    '\t\t\tfloat basePattern = fract(sin(dot(gridPos, vec2(12.9898, 78.233))) * 43758.5453);\n' +
    '\t\t\t\n' +
    '\t\t\t// Add time-based toggles at random locations\n' +
    '\t\t\tfloat randomSeed = fract(sin(dot(gridPos, vec2(41.123, 37.789))) * 12345.6789);\n' +
    '\t\t\tfloat togglePattern = sin(u_time * 0.15 + randomSeed * 100.0);\n' +
    '\t\t\tfloat shouldToggle = step(0.985, abs(togglePattern)); // About 1.5% chance to toggle\n' +
    '\t\t\t\n' +
    '\t\t\t// Choose between 0 (index 4) and 1 (index 5)\n' +
    '\t\t\tfloat binaryChoice = basePattern;\n' +
    '\t\t\tif (shouldToggle > 0.5) {\n' +
    '\t\t\t\tbinaryChoice = 1.0 - binaryChoice; // Toggle the choice\n' +
    '\t\t\t}\n' +
    '\t\t\t\n' +
    '\t\t\t// Choose between 0 (index 4) and 1 (index 5) - correct glyph indices\n' +
    '\t\t\tglyphIndex = binaryChoice > 0.5 ? 5.0 : 4.0; // 1 or 0\n' +
    '\t\t}\n' +
    '\t\t\n' +
    '\t\t// Calculate position within the current grid cell\n' +
    '\t\tvec2 cellPos = fract(v_uv * u_gridSize);\n' +
    '\t\t\n' +
    '\t\t// Calculate UV coordinates for the glyph texture\n' +
    '\t\tvec2 glyphUV = vec2(\n' +
    '\t\t\t(cellPos.x + glyphIndex) / u_glyphCount,\n' +
    '\t\t\t1.0 - cellPos.y\n' +
    '\t\t);\n' +
    '\t\t\n' +
    '\t\t// Sample the glyph texture\n' +
    '\t\tvec4 glyphSample = texture(u_glyphTexture, glyphUV);\n' +
    '\t\tfloat glyphAlpha = glyphSample.r;\n' +
    '\t\t\n' +
    '\t\t// Use configurable color for easter egg characters, background color for others\n' +
    '\t\tvec3 finalColor = isEasterEggChar ? u_easterEggColor : u_backgroundColor;\n' +
    '\t\t\n' +
    '\t\t// Reduce opacity where there are circles to avoid conflicts\n' +
    '\t\t// Use a gentler transition to avoid harsh cutoffs\n' +
    '\t\tfloat circleMultiplier = 1.0 - smoothstep(0.05, 0.25, circlePresence);\n' +
    '\t\t\n' +
    '\t\t// Use configurable alpha for easter egg characters\n' +
    '\t\tfloat alpha = isEasterEggChar ? \n' +
    '\t\t\tglyphAlpha * u_easterEggAlpha :  // Easter egg chars with configurable alpha\n' +
    '\t\t\tglyphAlpha * u_backgroundAlpha * circleMultiplier;\n' +
    '\t\t\n' +
    '\t\t// Only discard if alpha is extremely low to avoid gaps\n' +
    '\t\tif (alpha < 0.01) {\n' +
    '\t\t\tdiscard;\n' +
    '\t\t}\n' +
    '\t\t\n' +
    '\t\tfragColor = vec4(finalColor, alpha);\n' +
    '\t}\n';

  /* 圆内层：用 ASCII 字符重建圆的颜色，字符大小随亮度变化 */
  var FRAG_CIRCLE_ASCII = '#version 300 es\n' +
    '\tprecision highp float;\n' +
    '\t\n' +
    '\tin vec2 v_uv;\n' +
    '\tout vec4 fragColor;\n' +
    '\t\n' +
    '\tuniform sampler2D u_texture;\n' +
    '\tuniform sampler2D u_glyphTexture;\n' +
    '\tuniform vec2 u_gridSize;\n' +
    '\tuniform float u_glyphCount;\n' +
    '\tuniform int u_nonEasterEggGlyphCount;\n' +
    '\tuniform bool u_isDarkMode;\n' +
    '\t\n' +
    '\tvoid main() {\n' +
    '\t\t// Calculate grid position\n' +
    '\t\tvec2 gridUV = floor(v_uv * u_gridSize) / u_gridSize;\n' +
    '\t\t\n' +
    '\t\t// Sample the original image at the grid cell center\n' +
    '\t\tvec4 cellColor = texture(u_texture, gridUV + (1.0 / u_gridSize) * 0.5);\n' +
    '\t\t\n' +
    '\t\t// Calculate luminance\n' +
    '\t\tfloat luminance = dot(cellColor.rgb, vec3(0.299, 0.587, 0.114));\n' +
    '\t\t\n' +
    '\t\t// Theme-aware circle detection:\n' +
    '\t\t// Dark mode: render ASCII in bright areas (where circles are)\n' +
    '\t\t// Light mode: render ASCII in dark areas (where circles are)\n' +
    '\t\tfloat circleThreshold;\n' +
    '\t\tif (u_isDarkMode) {\n' +
    '\t\t\t// In dark mode, render ASCII where luminance is higher (bright circles)\n' +
    '\t\t\tcircleThreshold = 0.1;\n' +
    '\t\t\tif (luminance < circleThreshold) {\n' +
    '\t\t\t\tdiscard; // Skip dark areas in dark mode\n' +
    '\t\t\t}\n' +
    '\t\t} else {\n' +
    '\t\t\t// In light mode, render ASCII where luminance is lower (dark circles)\n' +
    '\t\t\tcircleThreshold = 0.3;\n' +
    '\t\t\tif (luminance > circleThreshold) {\n' +
    '\t\t\t\tdiscard; // Skip bright areas in light mode\n' +
    '\t\t\t}\n' +
    '\t\t}\n' +
    '\t\t\n' +
    '\t\t// Apply gamma correction based on theme\n' +
    '\t\tfloat correctedLuminance;\n' +
    '\t\tif (u_isDarkMode) {\n' +
    '\t\t\t// For dark mode, keep luminance as-is since we want bright chars in bright areas\n' +
    '\t\t\tcorrectedLuminance = pow(max(luminance, circleThreshold), 0.6);\n' +
    '\t\t} else {\n' +
    '\t\t\t// For light mode, invert luminance mapping since dark areas should get bright chars\n' +
    '\t\t\tcorrectedLuminance = pow(max(1.0 - luminance, 1.0 - circleThreshold), 0.6);\n' +
    '\t\t}\n' +
    '\t\t\n' +
    '\t\t// Map to character range - only use non-easter egg characters\n' +
    '\t\t// Dynamically determined to avoid conflicts with easter egg letters\n' +
    '\t\tfloat originalGlyphCount = float(u_nonEasterEggGlyphCount);\n' +
    '\t\tfloat glyphIndex = floor(correctedLuminance * (originalGlyphCount - 4.0)) + 4.0;\n' +
    '\t\tglyphIndex = min(glyphIndex, originalGlyphCount - 1.0);\n' +
    '\t\t\n' +
    '\t\t// Calculate position within the current grid cell\n' +
    '\t\tvec2 cellPos = fract(v_uv * u_gridSize);\n' +
    '\t\t\n' +
    '\t\t// Calculate UV coordinates for the glyph texture\n' +
    '\t\tvec2 glyphUV = vec2(\n' +
    '\t\t\t(cellPos.x + glyphIndex) / u_glyphCount,\n' +
    '\t\t\t1.0 - cellPos.y\n' +
    '\t\t);\n' +
    '\t\t\n' +
    '\t\t// Sample the glyph texture\n' +
    '\t\tvec4 glyphSample = texture(u_glyphTexture, glyphUV);\n' +
    '\t\tfloat glyphAlpha = glyphSample.r;\n' +
    '\t\t\n' +
    '\t\t// Use the original circle colors with enhanced intensity\n' +
    '\t\tvec3 finalColor = cellColor.rgb * 1.5;\n' +
    '\t\t\n' +
    '\t\t// Smooth alpha transition\n' +
    '\t\tfloat luminanceAlpha;\n' +
    '\t\tif (u_isDarkMode) {\n' +
    '\t\t\tluminanceAlpha = smoothstep(circleThreshold, circleThreshold + 0.06, luminance);\n' +
    '\t\t} else {\n' +
    '\t\t\tluminanceAlpha = smoothstep(circleThreshold, circleThreshold - 0.06, luminance);\n' +
    '\t\t}\n' +
    '\t\t\n' +
    '\t\tfloat alpha = glyphAlpha * 0.8 * luminanceAlpha;\n' +
    '\t\t\n' +
    '\t\tfragColor = vec4(finalColor, alpha);\n' +
    '\t}\n';

  /* ---------- 原 index.js 的构造参数（逐项照抄） ---------- */
  var OPTIONS = {
    animationSpeed: 0.3,
    blurIntensity: 40,
    fontSize: 16,
    glyphArray: ['.', '·', ':', ';', '0', '1', '=', '%', '*', '#', '@'],
    backgroundAscii: {
      lightTheme: { color: '#031152', alpha: 0.4 },
      darkTheme: { color: '#797d97', alpha: 0.35 }
    },
    circleConfigs: [
      {
        position: { x: 0.3, y: 0.65 },
        size: { width: 920, height: 940 },
        lightTheme: { centerColor: '#149e7c', middleColor: '#141b9e', edgeColor: '#141b9e' },
        darkTheme: { centerColor: '#205899', middleColor: '#6b9cff', edgeColor: '#5ab5ff' },
        animationParams: { speed: 0.8, phase: 0.2, amplitude: { x: 12, y: 14 } }
      },
      {
        position: { x: 0.72, y: 0.25 },
        size: { width: 950, height: 960 },
        lightTheme: { centerColor: '#149e7c', middleColor: '#141b9e', edgeColor: '#141b9e' },
        darkTheme: { centerColor: '#205899', middleColor: '#6b9cff', edgeColor: '#5ab5ff' },
        animationParams: { speed: 1, phase: 0.8, amplitude: { x: 16, y: 15 } }
      },
      {
        position: { x: 0.15, y: 0.28 },
        size: { width: 840, height: 860 },
        lightTheme: { centerColor: '#149e7c', middleColor: '#141b9e', edgeColor: '#141b9e' },
        darkTheme: { centerColor: '#205899', middleColor: '#6b9cff', edgeColor: '#5ab5ff' },
        animationParams: { speed: 1.1, phase: 1.2, amplitude: { x: 13, y: 16 } }
      }
    ],
    easterEgg: {
      message: 'HAPPY_CODING!',
      displayDuration: 10000,
      timeBetweenEggs: 100,
      lightTheme: { color: '#031152', alpha: 0.45 },
      darkTheme: { color: '#797d97', alpha: 0.4 }
    }
  };

  function hexToRgb(hex) {
    var m = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
    return m ? {
      r: parseInt(m[1], 16) / 255,
      g: parseInt(m[2], 16) / 255,
      b: parseInt(m[3], 16) / 255
    } : null;
  }

  function Shader(gl, vertSrc, fragSrc) {
    this.gl = gl;
    var vs = this._compile(gl.VERTEX_SHADER, vertSrc);
    var fs = this._compile(gl.FRAGMENT_SHADER, fragSrc);
    var p = gl.createProgram();
    gl.attachShader(p, vs);
    gl.attachShader(p, fs);
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
      throw new Error('link: ' + gl.getProgramInfoLog(p));
    }
    this.program = p;
  }
  Shader.prototype._compile = function (type, src) {
    var gl = this.gl, s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
      var log = gl.getShaderInfoLog(s);
      gl.deleteShader(s);
      throw new Error('shader: ' + log);
    }
    return s;
  };
  Shader.prototype.use = function () { this.gl.useProgram(this.program); };
  Shader.prototype.attr = function (n) { return this.gl.getAttribLocation(this.program, n); };
  Shader.prototype.u = function (n) { return this.gl.getUniformLocation(this.program, n); };

  function makeTarget(gl, w, h) {
    var fb = gl.createFramebuffer();
    var tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    return { framebuffer: fb, texture: tex };
  }

  var CELL = 32; // 原文件 createGlyphTexture 中字体图集的单元边长

  function createGlyphTexture(gl, glyphArray) {
    var canvas = document.createElement('canvas');
    var ctx = canvas.getContext('2d');
    canvas.width = CELL * glyphArray.length;
    canvas.height = CELL;
    ctx.fillStyle = 'black';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = 'white';
    ctx.font = (0.8 * CELL) + 'px "Cascadia Code", Consolas, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    glyphArray.forEach(function (g, i) {
      ctx.fillText(g, i * CELL + CELL / 2, CELL / 2);
    });
    var tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, canvas);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return { texture: tex, glyphCount: glyphArray.length, glyphArray: glyphArray };
  }

  /* 彩蛋管理器（原 vt 类，行为一致） */
  function EasterEgg(cfg, baseGlyphs) {
    this.message = cfg.message;
    this.isActive = false;
    this.displayDuration = cfg.displayDuration;
    this.timeBetweenEggs = cfg.timeBetweenEggs;
    this.lastTriggerTime = 0;
    this.position = { x: 0, y: 0 };
    this.messageLength = this.message.length;
    this.lightTheme = cfg.lightTheme;
    this.darkTheme = cfg.darkTheme;
    this.lightTheme.colorRgb = hexToRgb(this.lightTheme.color);
    this.darkTheme.colorRgb = hexToRgb(this.darkTheme.color);
    this.color = this.lightTheme.colorRgb;
    this.alpha = this.lightTheme.alpha;
    this.glyphArray = baseGlyphs.slice();
    var self = this;
    Array.from(new Set(this.message.split(''))).forEach(function (ch) {
      if (self.glyphArray.indexOf(ch) === -1) { self.glyphArray.push(ch); }
    });
  }
  EasterEgg.prototype.updateTheme = function (dark) {
    this.color = dark ? this.darkTheme.colorRgb : this.lightTheme.colorRgb;
    this.alpha = dark ? this.darkTheme.alpha : this.lightTheme.alpha;
  };
  EasterEgg.prototype.shouldTrigger = function (t) {
    return !this.isActive && t - this.lastTriggerTime > this.timeBetweenEggs;
  };
  EasterEgg.prototype.trigger = function (t, grid) {
    var self = this;
    this.isActive = true;
    this.lastTriggerTime = t;
    var maxX = Math.max(0, grid.x - this.messageLength);
    var maxY = Math.max(0, grid.y - 1);
    this.position = {
      x: Math.floor(Math.random() * (maxX + 1)),
      y: Math.floor(Math.random() * (maxY + 1))
    };
    setTimeout(function () { self.isActive = false; }, this.displayDuration);
  };
  EasterEgg.prototype.glyphIndex = function (ch) { return this.glyphArray.indexOf(ch); };
  EasterEgg.prototype.nonEggRange = function () {
    var msg = Array.from(new Set(this.message.split('')));
    var last = -1;
    for (var i = 0; i < this.glyphArray.length; i++) {
      if (msg.indexOf(this.glyphArray[i]) === -1) { last = i; }
    }
    return last + 1;
  };

  function animateCircle(gl, shader, canvas, speed, time, c) {
    var pos = c.position, size = c.size;
    var x = canvas.width * pos.x + Math.sin(time * speed * c.animationParams.speed) * c.animationParams.amplitude.x;
    var y = canvas.height * pos.y + Math.cos(time * speed * c.animationParams.speed * c.animationParams.phase) * c.animationParams.amplitude.y;
    gl.uniform2f(shader.u('u_circlePos'), x, y);
    gl.uniform2f(shader.u('u_circleSize'), size.width, size.height);
    gl.uniform3f(shader.u('u_centerColor'), c.centerColor.r, c.centerColor.g, c.centerColor.b);
    gl.uniform3f(shader.u('u_middleColor'), c.middleColor.r, c.middleColor.g, c.middleColor.b);
    gl.uniform3f(shader.u('u_edgeColor'), c.edgeColor.r, c.edgeColor.g, c.edgeColor.b);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }

  function Boot(canvas, opts) {
    this.canvas = canvas;
    this.opts = opts;
    this.gl = canvas.getContext('webgl2', { alpha: true, premultipliedAlpha: false });
    if (!this.gl) { return; }

    this.easterEgg = new EasterEgg(opts.easterEgg, opts.glyphArray);
    this.glyphArray = this.easterEgg.glyphArray.slice();
    this.nonEggRange = this.easterEgg.nonEggRange();
    this.animationSpeed = opts.animationSpeed;
    this.blurIntensity = opts.blurIntensity;
    this.fontSize = opts.fontSize;
    this.isDark = !document.documentElement.classList.contains('theme-light');
    this.easterEgg.updateTheme(this.isDark);
    this.circleConfigs = opts.circleConfigs.map(function (c) {
      var copy = JSON.parse(JSON.stringify(c));
      copy.darkThemeColors = {
        centerColor: hexToRgb(c.darkTheme.centerColor),
        middleColor: hexToRgb(c.darkTheme.middleColor),
        edgeColor: hexToRgb(c.darkTheme.edgeColor)
      };
      copy.lightThemeColors = {
        centerColor: hexToRgb(c.lightTheme.centerColor),
        middleColor: hexToRgb(c.lightTheme.middleColor),
        edgeColor: hexToRgb(c.lightTheme.edgeColor)
      };
      return copy;
    });
    this.randomize();

    this.isPaused = true;
    this.rafId = null;
    this.timeOffset = 0;
    this.lastPause = 0;
    this.reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    this.size();
    this.shaders();
    this.buffers();
    this.targets();
    this.bindResize();
    this.bindTheme();
    this.bindVisibility();

    if (this.reduced) {
      this.render(0);
    } else {
      this.resume();
    }
  }

  /* 原 applyRandomVariations：每次载入圆的大小/位置/速度在 ±35% 内随机 */
  Boot.prototype.randomize = function () {
    this.circleConfigs.forEach(function (c) {
      var r1 = Math.random(), r2 = Math.random(), r3 = Math.random(), r4 = Math.random();
      var r5 = Math.random(), r6 = Math.random(), r7 = Math.random(), r8 = Math.random();
      c.position = {
        x: Math.max(0.05, Math.min(0.95, c.position.x + 0.4 * (r1 - 0.5))),
        y: Math.max(0.05, Math.min(0.95, c.position.y + 0.4 * (r2 - 0.5)))
      };
      c.size = { width: c.size.width * (0.65 + 0.7 * r3), height: c.size.height * (0.65 + 0.7 * r4) };
      c.animationParams = Object.assign({}, c.animationParams, {
        speed: c.animationParams.speed * (0.2 + 2.3 * r5),
        phase: c.animationParams.phase + 2 * (2 * r6 - 1),
        amplitude: {
          x: c.animationParams.amplitude.x * (0.5 + 1.5 * r7),
          y: c.animationParams.amplitude.y * (0.5 + 1.5 * r8)
        }
      });
    });
  };

  Boot.prototype.size = function () {
    var dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    var w = window.innerWidth;
    var h = window.innerHeight;
    this.canvas.width = Math.round(w * dpr);
    this.canvas.height = Math.round(h * dpr);
    this.canvas.style.width = w + 'px';
    this.canvas.style.height = h + 'px';
    this.gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    this.gridSize = Math.round(h / this.fontSize);
    this.gridX = this.gridSize * (w / h);
  };

  Boot.prototype.shaders = function () {
    var gl = this.gl;
    this.circleShader = new Shader(gl, VERT, FRAG_CIRCLE);
    this.blurShader = new Shader(gl, VERT, FRAG_BLUR);
    this.distortionShader = new Shader(gl, VERT, FRAG_DISTORT);
    this.bgAsciiShader = new Shader(gl, VERT, FRAG_BG_ASCII);
    this.circleAsciiShader = new Shader(gl, VERT, FRAG_CIRCLE_ASCII);
  };

  Boot.prototype.buffers = function () {
    var gl = this.gl;
    var quad = new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]);
    this.quad = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.quad);
    gl.bufferData(gl.ARRAY_BUFFER, quad, gl.STATIC_DRAW);
    var g = createGlyphTexture(gl, this.glyphArray);
    this.glyphTexture = g.texture;
    this.glyphCount = g.glyphCount;
  };

  Boot.prototype.targets = function () {
    this.circleTarget && this.dropTargets();
    var w = this.canvas.width, h = this.canvas.height;
    this.circleTarget = makeTarget(this.gl, w, h);
    this.blur1 = makeTarget(this.gl, w, h);
    this.blur2 = makeTarget(this.gl, w, h);
    this.distortTarget = makeTarget(this.gl, w, h);
  };

  Boot.prototype.dropTargets = function () {
    var gl = this.gl;
    [this.circleTarget, this.blur1, this.blur2, this.distortTarget].forEach(function (t) {
      if (!t) { return; }
      gl.deleteFramebuffer(t.framebuffer);
      gl.deleteTexture(t.texture);
    });
  };

  Boot.prototype.bindQuad = function (shader) {
    var gl = this.gl;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.quad);
    var loc = shader.attr('a_position');
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
  };

  Boot.prototype.bindResize = function () {
    var self = this, t;
    window.addEventListener('resize', function () {
      clearTimeout(t);
      t = setTimeout(function () {
        self.size();
        self.targets();
        if (self.isPaused) { self.render(self.reduced ? 0 : performance.now()); }
      }, 150);
    });
  };

  Boot.prototype.bindTheme = function () {
    var self = this;
    try {
      new MutationObserver(function () {
        var dark = !document.documentElement.classList.contains('theme-light');
        if (dark === self.isDark) { return; }
        self.isDark = dark;
        self.easterEgg.updateTheme(dark);
      }).observe(document.documentElement, { attributeFilter: ['class', 'data-theme'] });
    } catch (e) { /* MutationObserver 不可用时忽略 */ }
  };

  Boot.prototype.bindVisibility = function () {
    var self = this;
    document.addEventListener('visibilitychange', function () {
      if (document.hidden) { self.pause(); } else { self.resume(); }
    });
    window.addEventListener('pagehide', function () { self.pause(); });
    window.addEventListener('pageshow', function () { self.resume(); });
  };

  Boot.prototype.pause = function () {
    if (this.isPaused) { return; }
    this.isPaused = true;
    this.lastPause = performance.now();
    if (this.rafId) { cancelAnimationFrame(this.rafId); this.rafId = null; }
  };

  Boot.prototype.resume = function () {
    if (!this.isPaused || this.reduced) { return; }
    this.isPaused = false;
    var pausedFor = performance.now() - this.lastPause;
    if (this.lastPause) { this.timeOffset += pausedFor; }
    var self = this;
    var tick = function (t) {
      if (self.isPaused) { self.rafId = null; return; }
      self.render(t);
      self.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  };

  Boot.prototype.render = function (now) {
    if (!this.gl || this.gl.isContextLost()) { return; }
    var gl = this.gl;
    var canvas = this.canvas;
    var t = 0.001 * (now - this.timeOffset);

    /* 1. 圆 */
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.circleTarget.framebuffer);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    this.circleShader.use();
    this.bindQuad(this.circleShader);
    gl.uniform2f(this.circleShader.u('u_resolution'), canvas.width, canvas.height);
    var themeKey = this.isDark ? 'darkThemeColors' : 'lightThemeColors';
    var self = this;
    this.circleConfigs.forEach(function (c) {
      var col = c[themeKey];
      animateCircle(gl, self.circleShader, canvas, self.animationSpeed, t, {
        position: c.position,
        size: c.size,
        animationParams: c.animationParams,
        centerColor: col.centerColor,
        middleColor: col.middleColor,
        edgeColor: col.edgeColor
      });
    });
    gl.disable(gl.BLEND);

    /* 2. 横向模糊 */
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.blur1.framebuffer);
    gl.clear(gl.COLOR_BUFFER_BIT);
    this.blurShader.use();
    this.bindQuad(this.blurShader);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.circleTarget.texture);
    gl.uniform1i(this.blurShader.u('u_texture'), 0);
    gl.uniform2f(this.blurShader.u('u_resolution'), canvas.width, canvas.height);
    gl.uniform2f(this.blurShader.u('u_direction'), 1, 0);
    gl.uniform1f(this.blurShader.u('u_blurSize'), this.blurIntensity);
    gl.uniform1i(this.blurShader.u('u_isDarkMode'), this.isDark ? 1 : 0);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

    /* 3. 纵向模糊 */
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.blur2.framebuffer);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.bindTexture(gl.TEXTURE_2D, this.blur1.texture);
    gl.uniform2f(this.blurShader.u('u_direction'), 0, 1);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

    /* 4. 扰动 */
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.distortTarget.framebuffer);
    gl.clear(gl.COLOR_BUFFER_BIT);
    this.distortionShader.use();
    this.bindQuad(this.distortionShader);
    gl.bindTexture(gl.TEXTURE_2D, this.blur2.texture);
    gl.uniform1i(this.distortionShader.u('u_texture'), 0);
    gl.uniform2f(this.distortionShader.u('u_resolution'), canvas.width, canvas.height);
    gl.uniform1f(this.distortionShader.u('u_time'), t);
    gl.uniform1f(this.distortionShader.u('u_animationSpeed'), this.animationSpeed);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

    /* 5. 二进制背景 + 彩蛋 */
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    this.bgAsciiShader.use();
    this.bindQuad(this.bgAsciiShader);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.distortTarget.texture);
    gl.uniform1i(this.bgAsciiShader.u('u_circleTexture'), 0);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, this.glyphTexture);
    gl.uniform1i(this.bgAsciiShader.u('u_glyphTexture'), 1);
    var gridW = this.gridX, gridH = this.gridSize;
    gl.uniform2f(this.bgAsciiShader.u('u_gridSize'), gridW, gridH);
    gl.uniform1f(this.bgAsciiShader.u('u_glyphCount'), this.glyphCount);
    gl.uniform1f(this.bgAsciiShader.u('u_time'), t);
    gl.uniform1i(this.bgAsciiShader.u('u_isDarkMode'), this.isDark ? 1 : 0);
    var bg = this.isDark ? this.opts.backgroundAscii.darkTheme : this.opts.backgroundAscii.lightTheme;
    var bgCol = hexToRgb(bg.color);
    gl.uniform3f(this.bgAsciiShader.u('u_backgroundColor'), bgCol.r, bgCol.g, bgCol.b);
    gl.uniform1f(this.bgAsciiShader.u('u_backgroundAlpha'), bg.alpha);

    var egg = this.easterEgg;
    var eggT = 1000 * t;
    if (egg.shouldTrigger(eggT)) { egg.trigger(eggT, { x: gridW, y: gridH }); }
    gl.uniform1i(this.bgAsciiShader.u('u_easterEggActive'), egg.isActive ? 1 : 0);
    if (egg.isActive) {
      gl.uniform2f(this.bgAsciiShader.u('u_easterEggPos'), egg.position.x, egg.position.y);
      var indices = new Float32Array(13);
      for (var i = 0; i < egg.message.length; i++) { indices[i] = egg.glyphIndex(egg.message[i]); }
      gl.uniform1fv(this.bgAsciiShader.u('u_easterEggIndices'), indices);
      gl.uniform3f(this.bgAsciiShader.u('u_easterEggColor'), egg.color.r, egg.color.g, egg.color.b);
      gl.uniform1f(this.bgAsciiShader.u('u_easterEggAlpha'), egg.alpha);
    }
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    gl.disable(gl.BLEND);

    /* 6. 圆内 ASCII */
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    this.circleAsciiShader.use();
    this.bindQuad(this.circleAsciiShader);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.distortTarget.texture);
    gl.uniform1i(this.circleAsciiShader.u('u_texture'), 0);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, this.glyphTexture);
    gl.uniform1i(this.circleAsciiShader.u('u_glyphTexture'), 1);
    gl.uniform2f(this.circleAsciiShader.u('u_gridSize'), gridW, gridH);
    gl.uniform1f(this.circleAsciiShader.u('u_glyphCount'), this.glyphCount);
    gl.uniform1i(this.circleAsciiShader.u('u_nonEasterEggGlyphCount'), this.nonEggRange);
    gl.uniform1i(this.circleAsciiShader.u('u_isDarkMode'), this.isDark ? 1 : 0);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    gl.disable(gl.BLEND);
  };

  Boot.prototype.setTheme = function (dark) {
    this.isDark = dark;
    this.easterEgg.updateTheme(dark);
    if (this.isPaused) { this.render(performance.now() - this.timeOffset); }
  };

  function init() {
    var canvas = document.getElementById('vsc-hero-canvas');
    if (!canvas) { return; }
    /* ?static 用于截图与弱设备：不初始化 WebGL，页面其余部分不变 */
    if (/(?:^|[?&])static(?:[=&]|$)/.test(location.search)) { return; }
    var boot;
    try {
      boot = new Boot(canvas, OPTIONS);
      if (!boot.gl) { canvas.classList.add('is-dead'); return; }
    } catch (err) {
      if (window.console) { console.warn('[vsc-hero] ' + err.message); }
      canvas.classList.add('is-dead');
      return;
    }
    canvas.classList.add('is-live');
    window.__vscHero = {
      pause: function () { boot.pause(); },
      resume: function () { boot.resume(); },
      renderOnce: function (t) { boot.render(t || 0); },
      setTheme: function (dark) { boot.setTheme(dark); }
    };
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
