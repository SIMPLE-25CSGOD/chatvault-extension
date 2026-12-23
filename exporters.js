// ChatVault v2.0 Multi-Format Exporter & Publication-Grade PDF Renderer
// 100% local, zero external CDN dependencies, Chrome MV3 CSP compliant.

export function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

export function slugify(title) {
  const clean = String(title || 'chat')
    .trim()
    .replace(/[\\/:*?"<>|]+/g, '')
    .replace(/\s+/g, '-')
    .slice(0, 56)
  return clean || 'chatvault-export'
}

export function filterMessages(chat, options = {}) {
  const list = Array.isArray(chat?.messages) ? chat.messages : []
  const selectedIds = options.selectedIds instanceof Set ? options.selectedIds : null
  const roleFilter = options.roleFilter || 'all'
  return list.filter((m, idx) => {
    const id = m.id ?? idx
    if (selectedIds && !selectedIds.has(id)) return false
    if (roleFilter === 'assistant' && m.role !== 'Assistant') return false
    if (roleFilter === 'user' && m.role !== 'User') return false
    return true
  })
}

export function toMarkdown(chat, options = {}) {
  const title = (options.customTitle || chat.title || 'AI Conversation').trim()
  const includeMeta = options.includeMeta !== false
  const includeThinking = Boolean(options.includeThinking)
  const msgs = filterMessages(chat, options)

  const lines = [`# ${title}`, '']
  if (includeMeta) {
    lines.push(
      `> **Platform:** ${chat.platform} | **Exported:** ${(chat.exportedAt || new Date().toISOString()).slice(0, 16).replace('T', ' ')} | **Messages:** ${msgs.length}`,
    )
    if (chat.url) lines.push(`> **Source:** ${chat.url}`)
    lines.push('')
  }

  msgs.forEach((m, idx) => {
    lines.push(`## ${idx + 1}. ${m.role}`, '')
    if (includeThinking && m.thinking) {
      lines.push('<details>', '<summary>Thinking Process</summary>', '', m.thinking.trim(), '', '</details>', '')
    }
    lines.push((m.content || '').trim(), '', '---', '')
  })

  return lines.join('\n').replace(/\n{3,}/g, '\n\n').trim() + '\n'
}

export function toTxt(chat, options = {}) {
  const title = (options.customTitle || chat.title || 'AI Conversation').trim()
  const includeMeta = options.includeMeta !== false
  const includeThinking = Boolean(options.includeThinking)
  const msgs = filterMessages(chat, options)

  const lines = [title, '='.repeat(Math.min(60, Math.max(12, title.length)))]
  if (includeMeta) {
    lines.push(`Platform: ${chat.platform} | Exported: ${(chat.exportedAt || '').slice(0, 10)} | Messages: ${msgs.length}`)
    if (chat.url) lines.push(`Source: ${chat.url}`)
  }
  lines.push('')

  msgs.forEach((m, idx) => {
    lines.push(`[${idx + 1}] ${m.role.toUpperCase()}`)
    if (includeThinking && m.thinking) {
      lines.push('--- Thinking ---', m.thinking.trim(), '----------------')
    }
    lines.push((m.content || '').trim(), '', '----------------------------------------', '')
  })

  return lines.join('\n')
}

export function toCsv(chat, options = {}) {
  const includeThinking = Boolean(options.includeThinking)
  const msgs = filterMessages(chat, options)
  const csvEsc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`
  const header = includeThinking ? ['index', 'role', 'thinking', 'content'] : ['index', 'role', 'content']
  const rows = [header.join(',')]
  msgs.forEach((m, idx) => {
    const cols = includeThinking
      ? [idx + 1, m.role, m.thinking || '', m.content || '']
      : [idx + 1, m.role, m.content || '']
    rows.push(cols.map(csvEsc).join(','))
  })
  return '\uFEFF' + rows.join('\r\n')
}

export function toJson(chat, options = {}) {
  const title = (options.customTitle || chat.title || 'AI Conversation').trim()
  const includeThinking = Boolean(options.includeThinking)
  const msgs = filterMessages(chat, options).map((m, idx) => {
    const item = { index: idx + 1, role: m.role, content: m.content }
    if (includeThinking && m.thinking) item.thinking = m.thinking
    return item
  })
  return JSON.stringify(
    {
      generator: 'ChatVault v2.0',
      platform: chat.platform,
      title,
      url: chat.url || '',
      exportedAt: chat.exportedAt || new Date().toISOString(),
      messageCount: msgs.length,
      messages: msgs,
    },
    null,
    2,
  )
}

// Lightweight, deterministic Markdown -> HTML renderer (tables, fenced code, math blocks, headings, lists, blockquotes)
export function renderMarkdownToHtml(md) {
  const text = String(md || '').replace(/\r\n/g, '\n')
  const codeBlocks = []

  // Extract fenced code blocks first so internal syntax is untouched
  let safe = text.replace(/```([a-zA-Z0-9_+-]*)\n([\s\S]*?)```/g, (_m, lang, body) => {
    const token = `@@CODEBLOCK_${codeBlocks.length}@@`
    const langTag = lang ? `<div class="code-lang">${escapeHtml(lang)}</div>` : ''
    codeBlocks.push(`<div class="code-wrap">${langTag}<pre><code>${escapeHtml(body.replace(/\n$/, ''))}</code></pre></div>`)
    return `\n${token}\n`
  })

  // Extract display math blocks $$...$$
  const mathBlocks = []
  safe = safe.replace(/\$\$([\s\S]+?)\$\$/g, (_m, expr) => {
    const token = `@@MATHBLOCK_${mathBlocks.length}@@`
    mathBlocks.push(`<div class="math-block">${escapeHtml(expr.trim())}</div>`)
    return `\n${token}\n`
  })

  const lines = safe.split('\n')
  const out = []
  let i = 0

  const renderInline = (raw) => {
    let s = escapeHtml(raw)
    // Inline code
    s = s.replace(/`([^`]+)`/g, '<code class="inline-code">$1</code>')
    // Inline math $...$
    s = s.replace(/\$([^\n$]+?)\$/g, '<span class="math-inline">$1</span>')
    // Bold & italic
    s = s.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    s = s.replace(/\*([^*]+)\*/g, '<em>$1</em>')
    // Links [text](url)
    s = s.replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>')
    return s
  }

  while (i < lines.length) {
    const line = lines[i]
    const trimmed = line.trim()

    if (!trimmed) {
      i += 1
      continue
    }

    if (/^@@(CODEBLOCK|MATHBLOCK)_\d+@@$/.test(trimmed)) {
      out.push(trimmed)
      i += 1
      continue
    }

    // Horizontal rule
    if (/^(-{3,}|\*{3,}|_{3,})$/.test(trimmed)) {
      out.push('<hr />')
      i += 1
      continue
    }

    // Headings
    const hMatch = trimmed.match(/^(#{1,6})\s+(.+)$/)
    if (hMatch) {
      const level = Math.min(6, hMatch[1].length + 1)
      out.push(`<h${level}>${renderInline(hMatch[2])}</h${level}>`)
      i += 1
      continue
    }

    // GFM Table
    if (trimmed.includes('|') && i + 1 < lines.length && /^\s*\|?[\s:-]+\|[\s|:-]*$/.test(lines[i + 1])) {
      const splitRow = (r) =>
        r
          .trim()
          .replace(/^\|/, '')
          .replace(/\|$/, '')
          .split('|')
          .map((c) => c.trim())
      const headers = splitRow(lines[i])
      i += 2
      const bodyRows = []
      while (i < lines.length && lines[i].trim().includes('|') && lines[i].trim() !== '') {
        bodyRows.push(splitRow(lines[i]))
        i += 1
      }
      const thead = `<thead><tr>${headers.map((h) => `<th>${renderInline(h)}</th>`).join('')}</tr></thead>`
      const tbody = `<tbody>${bodyRows
        .map((r) => `<tr>${headers.map((_, idx) => `<td>${renderInline(r[idx] || '')}</td>`).join('')}</tr>`)
        .join('')}</tbody>`
      out.push(`<div class="table-scroll"><table>${thead}${tbody}</table></div>`)
      continue
    }

    // Blockquote
    if (trimmed.startsWith('>')) {
      const qLines = []
      while (i < lines.length && lines[i].trim().startsWith('>')) {
        qLines.push(lines[i].trim().replace(/^>\s?/, ''))
        i += 1
      }
      out.push(`<blockquote>${qLines.map(renderInline).join('<br />')}</blockquote>`)
      continue
    }

    // Unordered list
    if (/^[-*+]\s+/.test(trimmed)) {
      const items = []
      while (i < lines.length && /^[-*+]\s+/.test(lines[i].trim())) {
        items.push(`<li>${renderInline(lines[i].trim().replace(/^[-*+]\s+/, ''))}</li>`)
        i += 1
      }
      out.push(`<ul>${items.join('')}</ul>`)
      continue
    }

    // Ordered list
    if (/^\d+\.\s+/.test(trimmed)) {
      const items = []
      while (i < lines.length && /^\d+\.\s+/.test(lines[i].trim())) {
        items.push(`<li>${renderInline(lines[i].trim().replace(/^\d+\.\s+/, ''))}</li>`)
        i += 1
      }
      out.push(`<ol>${items.join('')}</ol>`)
      continue
    }

    // Paragraph
    const pLines = [trimmed]
    i += 1
    while (
      i < lines.length &&
      lines[i].trim() &&
      !/^(#{1,6}\s|[-*+]\s|\d+\.\s|>|@@(CODEBLOCK|MATHBLOCK)_\d+@@|-{3,}$)/.test(lines[i].trim())
    ) {
      if (lines[i].includes('|') && i + 1 < lines.length && /^\s*\|?[\s:-]+\|/.test(lines[i + 1])) break
      pLines.push(lines[i].trim())
      i += 1
    }
    out.push(`<p>${pLines.map(renderInline).join('<br />')}</p>`)
  }

  let html = out.join('\n')
  codeBlocks.forEach((block, idx) => {
    html = html.replace(`@@CODEBLOCK_${idx}@@`, block)
  })
  mathBlocks.forEach((block, idx) => {
    html = html.replace(`@@MATHBLOCK_${idx}@@`, block)
  })
  return html
}

const THEMES = {
  light: {
    pageBg: '#ffffff',
    text: '#0f172a',
    muted: '#64748b',
    border: '#e2e8f0',
    userBg: '#f8fafc',
    assistantBg: '#ffffff',
    codeBg: '#0f172a',
    codeFg: '#e2e8f0',
    inlineCodeBg: '#f1f5f9',
    accent: '#0f766e',
    thinkBg: '#f8fafc',
  },
  sepia: {
    pageBg: '#fbf8f1',
    text: '#2c2219',
    muted: '#786655',
    border: '#e7dcc8',
    userBg: '#f5efe2',
    assistantBg: '#fdfbf6',
    codeBg: '#27221d',
    codeFg: '#f5efe2',
    inlineCodeBg: '#efe7d6',
    accent: '#9a3412',
    thinkBg: '#f3ebd9',
  },
  dark: {
    pageBg: '#0b1120',
    text: '#e2e8f0',
    muted: '#94a3b8',
    border: '#1e293b',
    userBg: '#131d33',
    assistantBg: '#0f172a',
    codeBg: '#020617',
    codeFg: '#e2e8f0',
    inlineCodeBg: '#1e293b',
    accent: '#2dd4bf',
    thinkBg: '#111827',
  },
}

export function buildPublicationHtml(chat, options = {}) {
  const title = (options.customTitle || chat.title || 'AI Conversation').trim()
  const themeKey = THEMES[options.theme] ? options.theme : 'light'
  const t = THEMES[themeKey]
  const pageSize = options.pageSize === 'Letter' ? 'Letter' : 'A4'
  const fontPx = options.fontScale === 'sm' ? 12.5 : options.fontScale === 'lg' ? 15.5 : 14
  const includeMeta = options.includeMeta !== false
  const includeToc = Boolean(options.includeToc)
  const includeThinking = Boolean(options.includeThinking)
  const pageBreakPerTurn = Boolean(options.pageBreakPerTurn)
  const autoPrint = Boolean(options.autoPrint)
  const msgs = filterMessages(chat, options)

  const tocHtml = includeToc
    ? `<nav class="toc">
        <div class="toc-title">Table of Contents (${msgs.length} messages)</div>
        <ol>
          ${msgs
            .map((m, idx) => {
              const preview = (m.content || '').replace(/\s+/g, ' ').slice(0, 72)
              return `<li><a href="#turn-${idx + 1}"><span class="toc-role">${escapeHtml(m.role)}</span> ${escapeHtml(preview)}${(m.content || '').length > 72 ? '…' : ''}</a></li>`
            })
            .join('')}
        </ol>
      </nav>`
    : ''

  const bodyHtml = msgs
    .map((m, idx) => {
      const isUser = m.role === 'User'
      const breakClass = pageBreakPerTurn && idx > 0 && isUser ? ' page-break' : ''
      const thinkingHtml =
        includeThinking && m.thinking
          ? `<div class="thinking-box"><div class="thinking-label">Thinking Process</div>${renderMarkdownToHtml(m.thinking)}</div>`
          : ''
      return `
        <article id="turn-${idx + 1}" class="turn ${isUser ? 'turn-user' : 'turn-assistant'}${breakClass}">
          <div class="turn-head">
            <span class="role-pill ${isUser ? 'role-user' : 'role-assistant'}">${escapeHtml(m.role)}</span>
            <span class="turn-idx">#${idx + 1}</span>
          </div>
          ${thinkingHtml}
          <div class="turn-body">${renderMarkdownToHtml(m.content)}</div>
        </article>
      `
    })
    .join('')

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${escapeHtml(title)} — ChatVault</title>
  <style>
    @page { size: ${pageSize}; margin: 16mm 15mm; }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      padding: 28px 18px 48px;
      background: ${t.pageBg};
      color: ${t.text};
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", "Noto Sans CJK SC", "Yu Gothic", "Malgun Gothic", sans-serif;
      font-size: ${fontPx}px;
      line-height: 1.65;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    .doc { max-width: 820px; margin: 0 auto; }
    .toolbar {
      display: flex; justify-content: space-between; align-items: center; gap: 10px;
      padding: 10px 14px; margin-bottom: 20px; border-radius: 10px;
      border: 1px solid ${t.border}; background: ${t.userBg};
    }
    .toolbar button {
      background: ${t.accent}; color: #fff; border: none; padding: 7px 14px;
      border-radius: 7px; font-weight: 700; cursor: pointer; font-size: 13px;
    }
    .doc-header { border-bottom: 2px solid ${t.border}; padding-bottom: 14px; margin-bottom: 22px; }
    .doc-title { margin: 0 0 6px; font-size: 1.75em; line-height: 1.25; }
    .doc-meta { font-size: 0.85em; color: ${t.muted}; word-break: break-all; }
    .toc {
      border: 1px solid ${t.border}; background: ${t.userBg}; border-radius: 10px;
      padding: 14px 18px; margin-bottom: 22px;
    }
    .toc-title { font-weight: 700; margin-bottom: 8px; font-size: 0.92em; text-transform: uppercase; letter-spacing: 0.04em; color: ${t.muted}; }
    .toc ol { margin: 0; padding-left: 18px; font-size: 0.88em; }
    .toc li { margin: 4px 0; }
    .toc a { color: ${t.text}; text-decoration: none; }
    .toc-role { font-weight: 700; color: ${t.accent}; margin-right: 4px; }
    .turn {
      border: 1px solid ${t.border}; border-radius: 12px; padding: 15px 18px;
      margin-bottom: 16px; background: ${t.assistantBg}; break-inside: avoid-page;
    }
    .turn-user { background: ${t.userBg}; }
    .turn-head { display: flex; justify-content: space-between; align-items: center; margin-bottom: 10px; }
    .role-pill {
      display: inline-block; padding: 2px 9px; border-radius: 999px;
      font-size: 0.78em; font-weight: 800; letter-spacing: 0.03em; text-transform: uppercase;
    }
    .role-user { background: ${t.accent}; color: #fff; }
    .role-assistant { background: ${t.border}; color: ${t.text}; }
    .turn-idx { font-size: 0.78em; color: ${t.muted}; font-family: ui-monospace, monospace; }
    .thinking-box {
      border-left: 3px solid ${t.accent}; background: ${t.thinkBg};
      padding: 10px 12px; border-radius: 6px; margin-bottom: 12px; font-size: 0.9em; color: ${t.muted};
    }
    .thinking-label { font-weight: 700; font-size: 0.82em; text-transform: uppercase; margin-bottom: 6px; color: ${t.accent}; }
    .turn-body p { margin: 0 0 10px; }
    .turn-body p:last-child { margin-bottom: 0; }
    .turn-body h2, .turn-body h3, .turn-body h4 { margin: 14px 0 8px; line-height: 1.3; }
    .turn-body ul, .turn-body ol { margin: 6px 0 10px; padding-left: 22px; }
    .turn-body blockquote {
      margin: 10px 0; padding: 6px 12px; border-left: 3px solid ${t.accent};
      color: ${t.muted}; background: ${t.userBg}; border-radius: 0 6px 6px 0;
    }
    .code-wrap { margin: 10px 0; border-radius: 8px; overflow: hidden; background: ${t.codeBg}; }
    .code-lang {
      padding: 4px 10px; font-size: 0.75em; font-family: ui-monospace, monospace;
      color: #94a3b8; border-bottom: 1px solid rgba(255,255,255,0.08); text-transform: lowercase;
    }
    .code-wrap pre { margin: 0; padding: 11px 13px; overflow-x: auto; color: ${t.codeFg}; font-size: 0.88em; line-height: 1.5; }
    .code-wrap code { font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; }
    .inline-code {
      background: ${t.inlineCodeBg}; padding: 1px 5px; border-radius: 4px;
      font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-size: 0.88em;
    }
    .math-block {
      margin: 10px 0; padding: 10px 14px; border-radius: 8px; background: ${t.userBg};
      border: 1px dashed ${t.border}; font-family: Cambria, "Times New Roman", serif;
      text-align: center; overflow-x: auto;
    }
    .math-inline { font-family: Cambria, "Times New Roman", serif; font-style: italic; }
    .table-scroll { overflow-x: auto; margin: 10px 0; }
    table { width: 100%; border-collapse: collapse; font-size: 0.9em; }
    th, td { border: 1px solid ${t.border}; padding: 7px 10px; text-align: left; }
    th { background: ${t.userBg}; font-weight: 700; }
    a { color: ${t.accent}; }
    hr { border: 0; border-top: 1px solid ${t.border}; margin: 14px 0; }
    .doc-footer { margin-top: 28px; text-align: center; font-size: 0.8em; color: ${t.muted}; }
    .page-break { break-before: page; page-break-before: always; }
    @media print {
      body { padding: 0; }
      .toolbar { display: none !important; }
      .turn { break-inside: auto; }
      .code-wrap pre { white-space: pre-wrap; word-break: break-word; }
    }
  </style>
</head>
<body>
  <div class="doc">
    <div class="toolbar">
      <span><strong>ChatVault PDF Studio</strong> · ${escapeHtml(themeKey.toUpperCase())} · ${escapeHtml(pageSize)} · ${msgs.length} messages</span>
      <button onclick="window.print()">Save / Print PDF</button>
    </div>
    <header class="doc-header">
      <h1 class="doc-title">${escapeHtml(title)}</h1>
      ${
        includeMeta
          ? `<div class="doc-meta">${escapeHtml(chat.platform)} · Exported ${escapeHtml((chat.exportedAt || '').slice(0, 16).replace('T', ' '))} · ${msgs.length} messages${chat.url ? ` · ${escapeHtml(chat.url)}` : ''}</div>`
          : ''
      }
    </header>
    ${tocHtml}
    ${bodyHtml}
    <footer class="doc-footer">Exported locally with ChatVault — 100% private, zero server upload.</footer>
  </div>
  ${autoPrint ? '<script>window.addEventListener("load",()=>setTimeout(()=>window.print(),250))</script>' : ''}
</body>
</html>`
}
