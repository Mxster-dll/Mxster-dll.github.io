#!/usr/bin/env python
# -*- coding: utf-8 -*-
"""
把 content/*.md 生成为 writing/<slug>.html。
站点其余页面（首页、索引、项目、荣誉、关于）是手写的，不经过这里。
用法：python scripts/build_posts.py
"""
import io
import os
import re
import html
import json

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

# slug -> (源文件, 标题, 副题, 来源标签, 署名/日期, 上一页, 下一页, 备注)
POSTS = [
    ("wo-yu-ditan", "wo-yu-ditan.md", "《我与地坛》读后感", "READING NOTES",
     "知乎体长文 · 约 1,900 字", None, "gu-du-de-qiu",
     "原文批注“已读三遍”。"),
    ("gu-du-de-qiu", "gu-du-de-qiu.md", "《故都的秋》读后感", "READING NOTES",
     "知乎体长文 · 约 1,300 字", "wo-yu-ditan", "he-tang-yue-se",
     "从郁达夫笔下的蝉，写到自己听了十几年的蝉。"),
    ("he-tang-yue-se", "he-tang-yue-se.md", "《荷塘月色》读后感", "READING NOTES",
     "知乎体长文 · 约 1,300 字", "gu-du-de-qiu", "ji-xie-ming-yun",
     "关于爱热闹、爱冷静、爱群居与独处。"),
    ("ji-xie-ming-yun", "ji-xie-ming-yun.md", "机械命运，难解人生多问", "ESSAY",
     "议论文 · 约 1,300 字", "he-tang-yue-se", "mu-jie-wen",
     "从机械论到西西弗斯。文末保留了原卷上的涂批。"),
    ("mu-jie-wen", "mu-jie-wen.md", "墓碣文", "FICTION",
     "短篇小说 · 约 900 字", "ji-xie-ming-yun", "liu-liang",
     "一篇梦的记叙。其中数处字迹在原稿上已难辨认。"),
    ("liu-liang", "liu-liang.md", "流量、流量、流量", "SPEECH",
     "演讲稿 · 约 1,500 字", "mu-jie-wen", "qi-zhong-jian-dao",
     "原本是一次课堂演讲的稿子，保留了口播与板书的记号。"),
    ("qi-zhong-jian-dao", "qi-zhong-jian-dao.md", "期中退步检讨", "SELF-REVIEW",
     "检讨 · 约 1,400 字", "liu-liang", None,
     "写于二〇二三年夏。文中加粗的是当时抄录的句子。"),
]

TAGS = {
    "READING NOTES": "读书",
    "ESSAY": "议论",
    "FICTION": "小说",
    "SPEECH": "演讲",
    "SELF-REVIEW": "自陈",
}


def inline(text):
    """行内 Markdown：代码、粗体、斜体、链接。"""
    out = []
    # 先抽掉 code，避免内部被解析
    parts = re.split(r"(`[^`]+`)", text)
    for part in parts:
        if part.startswith("`") and part.endswith("`") and len(part) > 2:
            out.append("<code>%s</code>" % html.escape(part[1:-1]))
            continue
        s = html.escape(part)
        s = re.sub(r"\*\*(.+?)\*\*", r"<strong>\1</strong>", s)
        s = re.sub(r"(?<!\*)\*(?!\s)(.+?)(?<!\s)\*(?!\*)", r"<em>\1</em>", s)
        s = re.sub(r"\[([^\]]+)\]\(([^)]+)\)", r'<a href="\2">\1</a>', s)
        out.append(s)
    return "".join(out)


def md_to_html(md):
    """够用的子集：标题、段落、列表、引用、分割线、元信息行。"""
    lines = md.replace("\r\n", "\n").split("\n")
    blocks = []
    i = 0
    n = len(lines)
    while i < n:
        line = lines[i].rstrip()
        if not line.strip():
            i += 1
            continue
        # 元信息（签署 / 批注 / 原图）单独成块
        m_meta = re.match(r"^(签署|批注|原图|作者)：", line.strip())
        if m_meta:
            group = []
            while i < n and lines[i].strip() and re.match(r"^(签署|批注|原图|作者)：", lines[i].strip()):
                group.append(inline(lines[i].strip()))
                i += 1
            blocks.append('<p class="post-note">%s</p>' % "<br>".join(group))
            continue
        if line.startswith("### "):
            blocks.append("<h3>%s</h3>" % inline(line[4:].strip()))
            i += 1
            continue
        if line.startswith("## "):
            blocks.append("<h2>%s</h2>" % inline(line[3:].strip()))
            i += 1
            continue
        if line.startswith("# "):
            i += 1
            continue
        if line.strip() in ("---", "***"):
            blocks.append("<hr>")
            i += 1
            continue
        if line.startswith(">"):
            buf = []
            while i < n and lines[i].lstrip().startswith(">"):
                buf.append(inline(lines[i].lstrip()[1:].strip()))
                i += 1
            blocks.append("<blockquote><p>%s</p></blockquote>" % "<br>".join(buf))
            continue
        if re.match(r"^\s*(\d+\.|[-*])\s+", line):
            ordered = bool(re.match(r"^\s*\d+\.", line))
            items = []
            while i < n and re.match(r"^\s*(\d+\.|[-*])\s+", lines[i]):
                items.append(re.sub(r"^\s*(\d+\.|[-*])\s+", "", lines[i]))
                i += 1
            tag = "ol" if ordered else "ul"
            blocks.append("<%s>%s</%s>" % (
                tag,
                "".join("<li>%s</li>" % inline(x) for x in items),
                tag,
            ))
            continue
        # 普通段落：连续非空行合并
        buf = [line.strip()]
        i += 1
        while i < n and lines[i].strip() and not re.match(
                r"^(#{1,3}\s|>|\s*(\d+\.|[-*])\s|---|\*\*\*|(签署|批注|原图|作者)：)", lines[i]):
            buf.append(lines[i].strip())
            i += 1
        blocks.append("<p>%s</p>" % inline("".join(buf)))
    return "\n".join(blocks)


def wordcount(text):
    return len(re.findall(r"[一-鿿]", text))


def page(slug, title, subtitle, tag, meta, prev_slug, next_slug, body, foot, note, minutes):
    nav_prev = next_slug = ""
    by_slug = {p[0]: p for p in POSTS}
    if prev_slug:
        p = by_slug[prev_slug]
        nav_prev = ('<a href="%s.html"><span class="k">← 上一篇</span>'
                    '<span class="t">%s</span></a>' % (p[0], p[2]))
    else:
        nav_prev = '<span></span>'
    if next_slug:
        p = by_slug[next_slug]
        nav_next = ('<a class="next" href="%s.html"><span class="k">下一篇 →</span>'
                    '<span class="t">%s</span></a>' % (p[0], p[2]))
    else:
        nav_next = '<span></span>'

    return f"""<!doctype html>
<html lang="zh-CN" data-root="../" data-here="writing/">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{html.escape(title)} · Mxster</title>
<meta name="description" content="{html.escape(note)}">
<meta name="theme-color" content="#08080a">
<link rel="icon" href="../assets/favicon.svg">
<link rel="stylesheet" href="../assets/lumen.css">
</head>
<body>
<a class="skip" href="#main">跳到正文</a>
<div id="progress" aria-hidden="true"></div>
<header class="site"></header>

<main id="main">
  <div class="wrap">
    <div class="page-head">
      <nav class="crumb" aria-label="位置">
        <a href="../">首页</a><span class="sep">/</span>
        <a href="./">文章</a><span class="sep">/</span>
        <span>{html.escape(TAGS.get(tag, tag))}</span>
      </nav>
      <h1>{html.escape(title)}<em>{html.escape(subtitle)}</em></h1>
      <div class="meta">
        <span><b>{html.escape(TAGS.get(tag, tag))}</b></span>
        <span>{html.escape(meta)}</span>
        <span>约 {minutes} 分钟</span>
        <span>PERSONAL NOTES</span>
      </div>
    </div>
  </div>

  <article class="wrap-narrow prose" data-light data-radius="320">
{body}
  </article>

  <div class="wrap-narrow">
    <div class="post-foot">
      <p class="sig-line">Mxster</p>
      <p class="post-note">{html.escape(note)}</p>
    </div>
    <nav class="pager" aria-label="文章导航">
      {nav_prev}
      {nav_next}
    </nav>
  </div>
</main>

<footer class="site-foot"></footer>
<script src="../assets/lumen.js"></script>
</body>
</html>
"""


def main():
    outdir = os.path.join(ROOT, "writing")
    os.makedirs(outdir, exist_ok=True)
    manifest = []
    for slug, src, title, tag, meta, prev_slug, next_slug, note in POSTS:
        path = os.path.join(ROOT, "content", src)
        md = io.open(path, encoding="utf-8").read()
        body = md_to_html(md)
        chars = wordcount(md)
        minutes = max(2, round(chars / 400))
        out = page(slug, title, tag, tag, meta, prev_slug, next_slug, body, None, note, minutes)
        io.open(os.path.join(outdir, slug + ".html"), "w", encoding="utf-8").write(out)
        manifest.append({
            "slug": slug, "title": title, "tag": TAGS.get(tag, tag),
            "meta": meta, "chars": chars, "min": minutes, "note": note,
        })
        print("%-18s %5d 字  %d min" % (slug, chars, minutes))
    io.open(os.path.join(ROOT, "scripts", "posts.json"), "w", encoding="utf-8").write(
        json.dumps(manifest, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
