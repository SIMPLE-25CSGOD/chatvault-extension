// ChatVault v2.0.1 Multi-Format Exporter & Magazine-Grade PDF Studio
// Zero remote code, 100% local Chrome MV3 compliant.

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
  return list.filter((m, idx) => {
    const id = m.id ?? idx
    if (selectedIds && !selectedIds.has(id)) return false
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
      `> **Platform:** ${chat.platform} | **Date:** ${(chat.exportedAt || new Date().toISOString()).slice(0, 10)} | **Messages:** ${msgs.length}`,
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
    lines.push(`Platform: ${chat.platform} | Date: ${(chat.exportedAt || '').slice(0, 10)} | Messages: ${msgs.length}`)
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
      generator: 'ChatVault v2.0.1',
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

export function renderMarkdownToHtml(md) {
  const text = String(md || '').replace(/\r\n/g, '\n')
  const codeBlocks = []

  let safe = text.replace(/```([a-zA-Z0-9_+#.-]*)\n([\s\S]*?)```/g, (_m, lang, body) => {
    const token = `@@CODEBLOCK_${codeBlocks.length}@@`
    const langTag = lang ? escapeHtml(lang) : 'code'
    codeBlocks.push(
      `<div class="code-wrap"><div class="code-bar"><span class="dots"><i></i><i></i><i></i></span><span class="code-lang">${langTag}</span></div><pre><code>${escapeHtml(body.replace(/\n$/, ''))}</code></pre></div>`,
    )
    return `\n${token}\n`
  })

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
    s = s.replace(/`([^`]+)`/g, '<code class="inline-code">$1</code>')
    s = s.replace(/\$([^\n$]+?)\$/g, '<span class="math-inline">$1</span>')
    s = s.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    s = s.replace(/\*([^*]+)\*/g, '<em>$1</em>')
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

    if (/^(-{3,}|\*{3,}|_{3,})$/.test(trimmed)) {
      out.push('<hr />')
      i += 1
      continue
    }

    const hMatch = trimmed.match(/^(#{1,6})\s+(.+)$/)
    if (hMatch) {
      const level = Math.min(6, hMatch[1].length + 1)
      out.push(`<h${level}>${renderInline(hMatch[2])}</h${level}>`)
      i += 1
      continue
    }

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

    if (trimmed.startsWith('>')) {
      const qLines = []
      while (i < lines.length && lines[i].trim().startsWith('>')) {
        qLines.push(lines[i].trim().replace(/^>\s?/, ''))
        i += 1
      }
      out.push(`<blockquote>${qLines.map(renderInline).join('<br />')}</blockquote>`)
      continue
    }

    if (/^[-*+•]\s+/.test(trimmed)) {
      const items = []
      while (i < lines.length && /^[-*+•]\s+/.test(lines[i].trim())) {
        items.push(`<li>${renderInline(lines[i].trim().replace(/^[-*+•]\s+/, ''))}</li>`)
        i += 1
      }
      out.push(`<ul>${items.join('')}</ul>`)
      continue
    }

    if (/^\d+\.\s+/.test(trimmed)) {
      const items = []
      while (i < lines.length && /^\d+\.\s+/.test(lines[i].trim())) {
        items.push(`<li>${renderInline(lines[i].trim().replace(/^\d+\.\s+/, ''))}</li>`)
        i += 1
      }
      out.push(`<ol>${items.join('')}</ol>`)
      continue
    }

    const pLines = [trimmed]
    i += 1
    while (
      i < lines.length &&
      lines[i].trim() &&
      !/^(#{1,6}\s|[-*+•]\s|\d+\.\s|>|@@(CODEBLOCK|MATHBLOCK)_\d+@@|-{3,}$)/.test(lines[i].trim())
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

export const PDF_THEMES = {
  light: {
    pageBg: '#ffffff',
    outerBg: '#f1f5f9',
    text: '#1e293b',
    heading: '#0f172a',
    muted: '#64748b',
    border: '#e2e8f0',
    userBg: '#f0fdfa',
    userAccent: '#0f766e',
    assistantBg: '#ffffff',
    codeBg: '#0f172a',
    codeFg: '#e2e8f0',
    inlineCodeBg: '#f1f5f9',
    accent: '#0f766e',
    thinkBg: '#f8fafc',
    tableAlt: '#f8fafc',
  },
  sepia: {
    pageBg: '#fcf9f2',
    outerBg: '#efe9dc',
    text: '#2f241b',
    heading: '#1f160f',
    muted: '#7a6855',
    border: '#e5dac5',
    userBg: '#f4ecdc',
    userAccent: '#9a3412',
    assistantBg: '#fcf9f2',
    codeBg: '#27211b',
    codeFg: '#f5efe2',
    inlineCodeBg: '#efe7d6',
    accent: '#9a3412',
    thinkBg: '#f3ebd9',
    tableAlt: '#f6f0e3',
  },
  dark: {
    pageBg: '#0f172a',
    outerBg: '#020617',
    text: '#e2e8f0',
    heading: '#f8fafc',
    muted: '#94a3b8',
    border: '#1e293b',
    userBg: '#132238',
    userAccent: '#2dd4bf',
    assistantBg: '#0f172a',
    codeBg: '#020617',
    codeFg: '#e2e8f0',
    inlineCodeBg: '#1e293b',
    accent: '#2dd4bf',
    thinkBg: '#111827',
    tableAlt: '#162033',
  },
}

export function buildPublicationFragment(chat, options = {}) {
  const title = (options.customTitle || chat.title || 'AI Conversation').trim()
  const themeKey = PDF_THEMES[options.theme] ? options.theme : 'light'
  const t = PDF_THEMES[themeKey]
  const pageSize = options.pageSize === 'Letter' ? 'Letter' : 'A4'
  const fontPx = options.fontScale === 'sm' ? 13 : options.fontScale === 'lg' ? 16 : 14.5
  const includeMeta = options.includeMeta !== false
  const includeToc = Boolean(options.includeToc)
  const includeThinking = Boolean(options.includeThinking)
  const pageBreakPerTurn = Boolean(options.pageBreakPerTurn)
  const msgs = filterMessages(chat, options)

  const tocHtml = includeToc
    ? `<nav class="toc">
        <div class="toc-title">Contents · ${msgs.length} Turns</div>
        <ol>
          ${msgs
            .map((m, idx) => {
              const preview = (m.content || '').replace(/\s+/g, ' ').slice(0, 76)
              return `<li><a href="#turn-${idx + 1}"><span class="toc-role">${escapeHtml(m.role === 'User' ? 'Q' : 'A')}</span> ${escapeHtml(preview)}${(m.content || '').length > 76 ? '…' : ''}</a></li>`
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
      if (isUser) {
        return `
          <section id="turn-${idx + 1}" class="turn-user${breakClass}">
            <div class="user-kicker">PROMPT #${Math.floor(idx / 2) + 1}</div>
            <div class="user-text">${renderMarkdownToHtml(m.content)}</div>
          </section>
        `
      }
      return `
        <article id="turn-${idx + 1}" class="turn-assistant${breakClass}">
          <div class="assistant-kicker"><span>${escapeHtml(chat.platform)}</span> · Response</div>
          ${thinkingHtml}
          <div class="turn-body">${renderMarkdownToHtml(m.content)}</div>
        </article>
      `
    })
    .join('')

  const css = `
    @page { size: ${pageSize}; margin: 16mm 14mm; }
    * { box-sizing: border-box; }
    .cv-sheet {
      background: ${t.pageBg};
      color: ${t.text};
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", "Noto Sans CJK SC", "Yu Gothic", sans-serif;
      font-size: ${fontPx}px;
      line-height: 1.75;
      padding: 36px 40px 44px;
      border-radius: 14px;
      border-top: 5px solid ${t.accent};
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    .doc-header { margin-bottom: 26px; padding-bottom: 18px; border-bottom: 1px solid ${t.border}; }
    .doc-kicker {
      font-size: 11px; font-weight: 800; letter-spacing: 0.1em; text-transform: uppercase;
      color: ${t.accent}; margin-bottom: 8px;
    }
    .doc-title { margin: 0 0 10px; font-size: 2em; line-height: 1.22; color: ${t.heading}; letter-spacing: -0.02em; }
    .meta-pills { display: flex; flex-wrap: wrap; gap: 8px; font-size: 12px; color: ${t.muted}; }
    .meta-pill {
      padding: 3px 10px; border-radius: 999px; background: ${t.userBg};
      border: 1px solid ${t.border}; font-weight: 600;
    }
    .toc {
      border: 1px solid ${t.border}; background: ${t.tableAlt}; border-radius: 10px;
      padding: 16px 20px; margin-bottom: 26px;
    }
    .toc-title { font-weight: 800; margin-bottom: 8px; font-size: 12px; text-transform: uppercase; letter-spacing: 0.06em; color: ${t.muted}; }
    .toc ol { margin: 0; padding-left: 20px; font-size: 0.9em; }
    .toc li { margin: 5px 0; }
    .toc a { color: ${t.text}; text-decoration: none; }
    .toc-role {
      display: inline-block; width: 18px; height: 18px; line-height: 18px; text-align: center;
      border-radius: 4px; background: ${t.accent}; color: #fff; font-size: 11px; font-weight: 800; margin-right: 6px;
    }
    .turn-user {
      margin: 22px 0 14px;
      padding: 14px 18px;
      border-left: 4px solid ${t.userAccent};
      background: ${t.userBg};
      border-radius: 0 10px 10px 0;
      break-inside: avoid-page;
    }
    .user-kicker {
      font-size: 10.5px; font-weight: 800; letter-spacing: 0.08em;
      color: ${t.userAccent}; margin-bottom: 4px;
    }
    .user-text { font-weight: 600; color: ${t.heading}; }
    .user-text p { margin: 0 0 6px; }
    .user-text p:last-child { margin-bottom: 0; }
    .turn-assistant {
      margin: 0 0 28px;
      padding: 4px 2px 18px;
      border-bottom: 1px solid ${t.border};
    }
    .turn-assistant:last-of-type { border-bottom: none; }
    .assistant-kicker {
      font-size: 11.5px; font-weight: 700; color: ${t.muted}; margin-bottom: 10px;
      text-transform: uppercase; letter-spacing: 0.05em;
    }
    .assistant-kicker span { color: ${t.accent}; font-weight: 800; }
    .thinking-box {
      border-left: 3px solid ${t.border}; background: ${t.thinkBg};
      padding: 11px 14px; border-radius: 0 8px 8px 0; margin-bottom: 14px;
      font-size: 0.9em; color: ${t.muted};
    }
    .thinking-label { font-weight: 800; font-size: 11px; text-transform: uppercase; margin-bottom: 6px; color: ${t.muted}; letter-spacing: 0.05em; }
    .turn-body p { margin: 0 0 12px; }
    .turn-body p:last-child { margin-bottom: 0; }
    .turn-body h2, .turn-body h3, .turn-body h4 {
      margin: 18px 0 8px; line-height: 1.35; color: ${t.heading}; font-weight: 800;
    }
    .turn-body ul, .turn-body ol { margin: 8px 0 14px; padding-left: 22px; }
    .turn-body li { margin: 5px 0; }
    .turn-body blockquote {
      margin: 12px 0; padding: 8px 14px; border-left: 3px solid ${t.accent};
      color: ${t.muted}; background: ${t.tableAlt}; border-radius: 0 8px 8px 0;
    }
    .code-wrap { margin: 14px 0; border-radius: 10px; overflow: hidden; background: ${t.codeBg}; border: 1px solid rgba(148,163,184,0.18); }
    .code-bar {
      display: flex; justify-content: space-between; align-items: center;
      padding: 6px 12px; background: rgba(255,255,255,0.04); border-bottom: 1px solid rgba(255,255,255,0.08);
    }
    .dots { display: inline-flex; gap: 5px; }
    .dots i { width: 8px; height: 8px; border-radius: 999px; display: inline-block; background: #475569; }
    .dots i:nth-child(1) { background: #ef4444; }
    .dots i:nth-child(2) { background: #f59e0b; }
    .dots i:nth-child(3) { background: #10b981; }
    .code-lang { font-size: 11px; font-family: ui-monospace, monospace; color: #94a3b8; text-transform: lowercase; }
    .code-wrap pre { margin: 0; padding: 13px 15px; overflow-x: auto; color: ${t.codeFg}; font-size: 0.88em; line-height: 1.55; }
    .code-wrap code { font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; }
    .inline-code {
      background: ${t.inlineCodeBg}; padding: 1px 6px; border-radius: 4px;
      font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-size: 0.88em;
    }
    .math-block {
      margin: 14px 0; padding: 12px 16px; border-radius: 8px; background: ${t.tableAlt};
      border: 1px dashed ${t.border}; font-family: Cambria, "Times New Roman", serif;
      text-align: center; overflow-x: auto;
    }
    .math-inline { font-family: Cambria, "Times New Roman", serif; font-style: italic; }
    .table-scroll { overflow-x: auto; margin: 14px 0; }
    table { width: 100%; border-collapse: collapse; font-size: 0.92em; border-radius: 8px; overflow: hidden; }
    th, td { border: 1px solid ${t.border}; padding: 8px 11px; text-align: left; }
    th { background: ${t.userBg}; color: ${t.heading}; font-weight: 800; }
    tbody tr:nth-child(even) { background: ${t.tableAlt}; }
    a { color: ${t.accent}; text-decoration: none; }
    hr { border: 0; border-top: 1px solid ${t.border}; margin: 18px 0; }
    .doc-footer {
      margin-top: 30px; padding-top: 14px; border-top: 1px solid ${t.border};
      text-align: center; font-size: 11.5px; color: ${t.muted};
    }
    .page-break { break-before: page; page-break-before: always; }
    @media print {
      .cv-sheet { padding: 0; border-radius: 0; border-top: none; box-shadow: none; }
      .code-wrap pre { white-space: pre-wrap; word-break: break-word; }
    }
  `

  const sheetHtml = `
    <div id="cvPdfSheet" class="cv-sheet">
      <header class="doc-header">
        <div class="doc-kicker">CHATVAULT EDITION · ${escapeHtml(chat.platform)}</div>
        <h1 class="doc-title">${escapeHtml(title)}</h1>
        ${
          includeMeta
            ? `<div class="meta-pills">
                <span class="meta-pill">${escapeHtml(chat.platform)}</span>
                <span class="meta-pill">${escapeHtml((chat.exportedAt || new Date().toISOString()).slice(0, 10))}</span>
                <span class="meta-pill">${msgs.length} messages</span>
              </div>`
            : ''
        }
      </header>
      ${tocHtml}
      ${bodyHtml}
      <footer class="doc-footer">Formatted locally with ChatVault · www.lexidev.store</footer>
    </div>
  `

  return { title, themeKey, outerBg: t.outerBg, pageSize, css, sheetHtml, filename: `${slugify(title)}.pdf` }
}

export function buildPublicationHtml(chat, options = {}) {
  const frag = buildPublicationFragment(chat, options)
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${escapeHtml(frag.title)} — ChatVault</title>
  <style>
    body { margin: 0; padding: 28px 16px 56px; background: ${frag.outerBg}; }
    .doc-wrap { max-width: 820px; margin: 0 auto; box-shadow: 0 12px 32px rgba(15,23,42,0.12); border-radius: 14px; }
    ${frag.css}
    @media print {
      body { padding: 0; background: #fff; }
      .doc-wrap { box-shadow: none; max-width: none; }
    }
  </style>
</head>
<body>
  <div class="doc-wrap">${frag.sheetHtml}</div>
</body>
</html>`
}
