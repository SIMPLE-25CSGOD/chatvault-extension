// Self-contained DOM extractor injected via chrome.scripting.executeScript({ func: extractRichChatFromPage })
// Fixes DeepSeek nested duplicate capture, strips inline web-search citation indices (-1-3, "21 个网页"),
// cleanly separates Thinking/Reasoning blocks, and preserves rich Markdown (headings, tables, LaTeX, code).

export function extractRichChatFromPage() {
  const hostname = (window.location.hostname || '').toLowerCase()

  function detectPlatform(h) {
    if (h.includes('chatgpt.com') || h.includes('chat.openai.com')) return 'ChatGPT'
    if (h.includes('claude.ai')) return 'Claude'
    if (h.includes('gemini.google.com')) return 'Gemini'
    if (h.includes('deepseek.com')) return 'DeepSeek'
    if (h.includes('grok.com') || h.includes('x.com')) return 'Grok'
    if (h.includes('perplexity.ai')) return 'Perplexity'
    return 'AI Chat'
  }

  const CITATION_TEXT_RE = /^(\[?\d+\]?|[-–—]\d+(?:[-–—]\d+)*|\d+\s*(个网页|web\s*pages?|sources?))$/i
  const THINK_BANNER_RE = /^(已思考|已深度思考|思考过程|已阅读\s*\d+\s*个网页|Thought\s+for\s+\d+|Thinking\s+process)/i

  function cleanNoise(root) {
    // Remove standard UI controls, buttons, icons, citation badges & search chips
    root
      .querySelectorAll(
        'button, svg, style, script, nav, aside, footer, textarea, input, sup, ' +
          '[aria-hidden="true"]:not(.katex):not(.katex-display), .sr-only, ' +
          '[data-testid="copy-turn-action-button"], [data-testid="good-response-turn-action-button"], [data-testid="bad-response-turn-action-button"], ' +
          '[class*="citation"], [class*="Citation"], [class*="cite-"], [class*="reference-badge"], ' +
          '[class*="search-card"], [class*="web-search"], [class*="ds-icon"], [class*="code-block-header"], [class*="md-code-block-banner"]',
      )
      .forEach((n) => n.remove())

    // Remove inline numeric citation badges (e.g. DeepSeek "-1-3", "21 个网页") and thinking time headers
    root.querySelectorAll('span, a, div').forEach((el) => {
      if (el.children.length > 1) return
      const txt = (el.textContent || '').replace(/\s+/g, ' ').trim()
      if (!txt) return
      if (CITATION_TEXT_RE.test(txt) || (txt.length <= 36 && THINK_BANNER_RE.test(txt))) {
        el.remove()
      }
    })
  }

  function postCleanMarkdown(md) {
    return String(md || '')
      // Remove leaked DeepSeek thinking / web search headers at paragraph starts
      .replace(/^(已深度思考|已思考)（用时[^）]{0,20}）\s*/gm, '')
      .replace(/^(已阅读\s*)?\d+\s*个网页\s*/gm, '')
      // Remove stray inline citation clusters like " -1-3" or "-3-21" glued to punctuation
      .replace(/\s*-\d+(?:-\d+)+\b/g, '')
      .replace(/[ \t]+\n/g, '\n')
      .replace(/\n{3,}/g, '\n\n')
      .trim()
  }

  function tableToMarkdown(tableEl) {
    const rows = Array.from(tableEl.querySelectorAll('tr'))
    if (!rows.length) return ''
    const matrix = rows.map((tr) =>
      Array.from(tr.querySelectorAll('th, td')).map((cell) =>
        (cell.innerText || cell.textContent || '').replace(/\s+/g, ' ').replace(/\|/g, '\\|').trim(),
      ),
    )
    const maxCols = Math.max(...matrix.map((r) => r.length), 1)
    const pad = (r) => Array.from({ length: maxCols }, (_, idx) => r[idx] || '')
    const head = pad(matrix[0])
    const sep = head.map(() => '---')
    const body = matrix.slice(1).map(pad)
    const lines = [
      `| ${head.join(' | ')} |`,
      `| ${sep.join(' | ')} |`,
      ...body.map((r) => `| ${r.join(' | ')} |`),
    ]
    return `\n\n${lines.join('\n')}\n\n`
  }

  function extractCodeBlock(preEl) {
    const code = preEl.querySelector('code')
    let lang = ''
    if (code?.className) {
      const m = code.className.match(/language-([a-z0-9_+#.-]+)/i)
      if (m) lang = m[1]
    }
    if (!lang) {
      const header = preEl.previousElementSibling || preEl.querySelector('[class*="lang"], [class*="header"]')
      const label = (header?.textContent || '').trim().split(/\s+/)[0] || ''
      if (/^[a-zA-Z][a-zA-Z0-9_+#.-]{0,18}$/.test(label) && !/^(copy|edit|run|复制|下载)$/i.test(label)) {
        lang = label.toLowerCase()
      }
    }
    const rawText = (code || preEl).innerText || (code || preEl).textContent || ''
    const cleaned = rawText
      .replace(/^(Copy code|Copy|Edit|Run|复制代码|复制)\s*\n/i, '')
      .replace(/\n+$/, '')
    return `\n\n\`\`\`${lang}\n${cleaned}\n\`\`\`\n\n`
  }

  function nodeToMarkdown(node, depth = 0) {
    if (!node) return ''
    if (node.nodeType === Node.TEXT_NODE) {
      return node.nodeValue || ''
    }
    if (node.nodeType !== Node.ELEMENT_NODE) return ''

    const tag = node.tagName.toLowerCase()
    if (['script', 'style', 'noscript', 'svg', 'button', 'input', 'textarea', 'sup'].includes(tag)) {
      return ''
    }

    // Preserve KaTeX / MathJax LaTeX source
    if (
      node.classList?.contains('katex-display') ||
      node.classList?.contains('katex') ||
      tag === 'mjx-container' ||
      node.hasAttribute?.('data-math')
    ) {
      const texAttr = node.getAttribute?.('data-math')
      const ann = node.querySelector('annotation[encoding="application/x-tex"]')
      const tex = (texAttr || ann?.textContent || '').trim()
      if (tex) {
        const isBlock =
          node.classList?.contains('katex-display') ||
          node.getAttribute?.('display') === 'true' ||
          node.closest?.('.katex-display')
        return isBlock ? `\n\n$$\n${tex}\n$$\n\n` : `$${tex}$`
      }
    }

    if (tag === 'pre') return extractCodeBlock(node)
    if (tag === 'table') return tableToMarkdown(node)
    if (tag === 'br') return '\n'
    if (tag === 'hr') return '\n\n---\n\n'

    if (tag === 'code') {
      const txt = (node.innerText || node.textContent || '').replace(/`/g, '\\`').trim()
      return txt ? `\`${txt}\`` : ''
    }

    if (tag === 'img') {
      const src = node.getAttribute('src') || ''
      const alt = (node.getAttribute('alt') || 'image').trim()
      return src && /^https?:\/\//i.test(src) ? `![${alt}](${src})` : ''
    }

    const inner = () =>
      Array.from(node.childNodes)
        .map((c) => nodeToMarkdown(c, depth + 1))
        .join('')

    if (tag === 'a') {
      const href = node.getAttribute('href') || ''
      const label = inner().replace(/\s+/g, ' ').trim()
      if (!label || CITATION_TEXT_RE.test(label)) return ''
      if (href && /^https?:\/\//i.test(href)) {
        return `[${label}](${href})`
      }
      return label
    }

    if (tag === 'strong' || tag === 'b') {
      const t = inner().trim()
      return t ? `**${t}**` : ''
    }
    if (tag === 'em' || tag === 'i') {
      const t = inner().trim()
      return t ? `*${t}*` : ''
    }
    if (tag === 'del' || tag === 's') {
      const t = inner().trim()
      return t ? `~~${t}~~` : ''
    }

    if (/^h[1-6]$/.test(tag)) {
      const lvl = Number(tag[1])
      const t = inner().replace(/\s+/g, ' ').trim()
      return t ? `\n\n${'#'.repeat(lvl)} ${t}\n\n` : ''
    }

    if (tag === 'blockquote') {
      const t = inner().trim()
      if (!t) return ''
      return `\n\n${t.split('\n').map((l) => `> ${l}`).join('\n')}\n\n`
    }

    if (tag === 'ul' || tag === 'ol') {
      const items = Array.from(node.children).filter((c) => c.tagName?.toLowerCase() === 'li')
      if (!items.length) return inner()
      const lines = items
        .map((li, idx) => {
          const prefix = tag === 'ol' ? `${idx + 1}. ` : '- '
          const content = nodeToMarkdown(li, depth + 1).trim().replace(/\n+/g, '\n  ')
          return `${prefix}${content}`
        })
        .filter((l) => l.trim().length > 2)
      return `\n\n${lines.join('\n')}\n\n`
    }

    if (tag === 'p') {
      const t = inner().trim()
      return t ? `\n\n${t}\n\n` : ''
    }

    if (tag === 'div' || tag === 'section' || tag === 'article') {
      const t = inner()
      if (!t.trim()) return ''
      return t.includes('\n') ? `\n\n${t.trim()}\n\n` : t
    }

    return inner()
  }

  function htmlToRichMarkdown(el) {
    if (!el) return ''
    const clone = el.cloneNode(true)
    cleanNoise(clone)
    return postCleanMarkdown(nodeToMarkdown(clone, 0))
  }

  function extractWithThinking(node, thinkingSelectors) {
    const clone = node.cloneNode(true)
    const thinkingParts = []
    for (const sel of thinkingSelectors) {
      clone.querySelectorAll(sel).forEach((tNode) => {
        const txt = htmlToRichMarkdown(tNode)
        if (txt) thinkingParts.push(txt)
        tNode.remove()
      })
    }
    const content = htmlToRichMarkdown(clone)
    const thinking = thinkingParts.join('\n\n').trim()
    return { content, thinking }
  }

  function dedupeMessages(rawList) {
    const out = []
    for (const item of rawList) {
      const normContent = (item.content || '').replace(/\s+/g, ' ').trim()
      const normThink = (item.thinking || '').replace(/\s+/g, ' ').trim()
      if (!normContent && !normThink) continue

      const prev = out[out.length - 1]
      if (prev) {
        const prevNorm = (prev.content || '').replace(/\s+/g, ' ').trim()
        // Drop exact consecutive duplicate (same or flipped role caused by nested wrapper)
        if (normContent && normContent === prevNorm) continue
        // Drop wrapper duplicate where a User node accidentally wrapped the next/prev Assistant answer
        if (item.role === 'User' && prev.role === 'Assistant' && normContent.includes(prevNorm) && prevNorm.length > 40) {
          continue
        }
        if (prev.role === 'User' && item.role === 'Assistant' && prevNorm.includes(normContent) && normContent.length > 40) {
          out.pop()
        }
      }
      out.push({ id: out.length, role: item.role, content: item.content, thinking: item.thinking || '' })
    }
    return out.map((m, idx) => ({ ...m, id: idx }))
  }

  const platform = detectPlatform(hostname)
  const rawMessages = []

  if (platform === 'ChatGPT') {
    const roleNodes = document.querySelectorAll('[data-message-author-role]')
    if (roleNodes.length > 0) {
      roleNodes.forEach((node) => {
        const rawRole = node.getAttribute('data-message-author-role')
        if (rawRole !== 'user' && rawRole !== 'assistant') return
        const role = rawRole === 'user' ? 'User' : 'Assistant'
        const contentRoot = node.querySelector('.markdown, .whitespace-pre-wrap') || node
        const { content, thinking } = extractWithThinking(contentRoot, [
          '[data-testid*="thought"]',
          '[class*="thought-process"]',
          'details[class*="thought"]',
        ])
        rawMessages.push({ role, content, thinking })
      })
    }
    if (rawMessages.length === 0) {
      document
        .querySelectorAll('article[data-testid^="conversation-turn-"], [data-testid^="conversation-turn-"]')
        .forEach((node, idx) => {
          const attr = node.getAttribute('data-turn') || ''
          const role =
            attr === 'user' ? 'User' : attr === 'assistant' ? 'Assistant' : idx % 2 === 0 ? 'User' : 'Assistant'
          const { content, thinking } = extractWithThinking(node, ['[data-testid*="thought"]'])
          rawMessages.push({ role, content, thinking })
        })
    }
  } else if (platform === 'Claude') {
    const turns = document.querySelectorAll(
      '[data-testid="user-message"], .font-claude-message, .font-claude-response',
    )
    const seen = new Set()
    turns.forEach((node) => {
      if (seen.has(node) || Array.from(seen).some((p) => p.contains(node))) return
      seen.add(node)
      const isUser = node.getAttribute('data-testid') === 'user-message'
      const { content, thinking } = extractWithThinking(node, ['[data-testid*="thinking"]', '[class*="thinking"]'])
      rawMessages.push({ role: isUser ? 'User' : 'Assistant', content, thinking })
    })
  } else if (platform === 'Gemini') {
    const turns = document.querySelectorAll('user-query, model-response')
    if (turns.length > 0) {
      turns.forEach((node) => {
        const isUser = node.tagName.toLowerCase() === 'user-query'
        const { content, thinking } = extractWithThinking(node, [
          'model-thoughts',
          '.thoughts-container',
          '[class*="thought"]',
        ])
        rawMessages.push({ role: isUser ? 'User' : 'Assistant', content, thinking })
      })
    } else {
      document.querySelectorAll('.query-text, .model-response-text').forEach((node) => {
        const isUser = node.classList.contains('query-text')
        rawMessages.push({ role: isUser ? 'User' : 'Assistant', content: htmlToRichMarkdown(node), thinking: '' })
      })
    }
  } else if (platform === 'DeepSeek') {
    // DeepSeek-specific precision strategy:
    // 1. Find every answer `.ds-markdown` outside `.ds-think-content`
    // 2. Pair each answer with sibling thinking block (if any) inside its immediate turn wrapper
    // 3. Find user prompt nodes that do NOT contain `.ds-markdown` and are outside nav/aside
    // 4. Sort strictly by DOM document order
    const mainRoot = document.querySelector('main') || document.body
    const items = []

    const answerNodes = Array.from(mainRoot.querySelectorAll('.ds-markdown')).filter(
      (el) => !el.closest('.ds-think-content, [class*="think-content"], [class*="reasoning"]'),
    )
    const answerSet = new Set(answerNodes)

    // Locate thinking blocks and attach to nearest answer turn
    const claimedThinking = new Set()
    for (const ansEl of answerNodes) {
      let thinking = ''
      let parent = ansEl.parentElement
      for (let hops = 0; hops < 4 && parent && parent !== mainRoot; hops++) {
        // Stop climbing if this ancestor contains multiple answers
        const ansInside = parent.querySelectorAll('.ds-markdown')
        const nonThinkAns = Array.from(ansInside).filter(
          (x) => !x.closest('.ds-think-content, [class*="think-content"]'),
        )
        if (nonThinkAns.length > 1) break
        const thinkEl = parent.querySelector('.ds-think-content, [class*="think-content"]')
        if (thinkEl && !claimedThinking.has(thinkEl)) {
          claimedThinking.add(thinkEl)
          thinking = htmlToRichMarkdown(thinkEl)
          break
        }
        parent = parent.parentElement
      }
      const content = htmlToRichMarkdown(ansEl)
      if (content || thinking) {
        items.push({ el: ansEl, role: 'Assistant', content, thinking })
      }
    }

    // Locate user messages: direct turn siblings or known DeepSeek user-bubble classes that contain NO .ds-markdown
    const userCandidates = Array.from(
      mainRoot.querySelectorAll('.fbb737a4, [class*="fbb737a4"], [data-role="user"], .ds-message'),
    ).filter((el) => {
      if (el.closest('nav, aside, header, footer, form')) return false
      if (el.querySelector('.ds-markdown') || el.closest('.ds-markdown')) return false
      if (el.querySelector('.ds-think-content') || el.closest('.ds-think-content')) return false
      if (answerSet.has(el)) return false
      return true
    })

    // Filter out ancestors that wrap another user candidate
    const leafUsers = userCandidates.filter(
      (el) => !userCandidates.some((other) => other !== el && el.contains(other)),
    )
    for (const uEl of leafUsers) {
      const content = htmlToRichMarkdown(uEl)
      if (content && content.length > 0) {
        items.push({ el: uEl, role: 'User', content, thinking: '' })
      }
    }

    // Sort all extracted items in exact visual DOM order
    items.sort((a, b) => {
      if (a.el === b.el) return 0
      return a.el.compareDocumentPosition(b.el) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1
    })

    for (const it of items) {
      rawMessages.push({ role: it.role, content: it.content, thinking: it.thinking })
    }
  }

  // Resilient universal fallback
  if (rawMessages.length === 0) {
    document.querySelectorAll('main article, main [role="listitem"]').forEach((node, idx) => {
      const content = htmlToRichMarkdown(node)
      if (content && content.length > 1) {
        rawMessages.push({ role: idx % 2 === 0 ? 'User' : 'Assistant', content, thinking: '' })
      }
    })
  }

  const messages = dedupeMessages(rawMessages)
  const rawTitle = (document.title || `${platform} Conversation`)
    .replace(/\s*[-|·]\s*(ChatGPT|Claude|Gemini|DeepSeek|Grok|Perplexity).*$/i, '')
    .trim()

  return {
    platform,
    title: rawTitle || `${platform} Conversation`,
    url: window.location.href,
    exportedAt: new Date().toISOString(),
    hasThinking: messages.some((m) => Boolean(m.thinking)),
    messages,
  }
}
