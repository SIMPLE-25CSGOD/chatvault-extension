// Self-contained DOM extractor injected via chrome.scripting.executeScript({ func: extractRichChatFromPage })
// Must remain self-contained (zero external closure imports) so Chrome can serialize & execute it inside active tabs.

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

  function cleanNoise(root) {
    const junk = root.querySelectorAll(
      'button, svg, style, script, nav, footer, textarea, input, [aria-hidden="true"]:not(.katex):not(.katex-display), .sr-only, [data-testid="copy-turn-action-button"], [data-testid="good-response-turn-action-button"], [data-testid="bad-response-turn-action-button"]',
    )
    junk.forEach((n) => n.remove())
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
      if (/^[a-zA-Z][a-zA-Z0-9_+#.-]{0,18}$/.test(label) && !/^(copy|edit|run)$/i.test(label)) {
        lang = label.toLowerCase()
      }
    }
    const rawText = (code || preEl).innerText || (code || preEl).textContent || ''
    const cleaned = rawText
      .replace(/^(Copy code|Copy|Edit|Run)\s*\n/i, '')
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

    // Skip invisible or purely decorative controls
    if (['script', 'style', 'noscript', 'svg', 'button', 'input', 'textarea'].includes(tag)) {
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
      if (href && /^https?:\/\//i.test(href) && label) {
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
      const indent = '  '.repeat(Math.max(0, depth > 0 ? 0 : 0))
      const lines = items
        .map((li, idx) => {
          const prefix = tag === 'ol' ? `${idx + 1}. ` : '- '
          const content = nodeToMarkdown(li, depth + 1).trim().replace(/\n+/g, '\n  ')
          return `${indent}${prefix}${content}`
        })
        .filter((l) => l.trim().length > 2)
      return `\n\n${lines.join('\n')}\n\n`
    }

    if (tag === 'p' || tag === 'div' || tag === 'section' || tag === 'article') {
      const t = inner()
      return tag === 'p' ? `\n\n${t.trim()}\n\n` : t.includes('\n') ? `\n${t}\n` : t
    }

    return inner()
  }

  function htmlToRichMarkdown(el) {
    if (!el) return ''
    const clone = el.cloneNode(true)
    cleanNoise(clone)
    const raw = nodeToMarkdown(clone, 0)
    return raw
      .replace(/[ \t]+\n/g, '\n')
      .replace(/\n{3,}/g, '\n\n')
      .trim()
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

  const platform = detectPlatform(hostname)
  const messages = []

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
        if (content || thinking) {
          messages.push({ id: messages.length, role, content, thinking })
        }
      })
    }
    if (messages.length === 0) {
      const turns = document.querySelectorAll(
        'article[data-testid^="conversation-turn-"], [data-testid^="conversation-turn-"]',
      )
      turns.forEach((node, idx) => {
        const attr = node.getAttribute('data-turn') || ''
        const role =
          attr === 'user' ? 'User' : attr === 'assistant' ? 'Assistant' : idx % 2 === 0 ? 'User' : 'Assistant'
        const { content, thinking } = extractWithThinking(node, ['[data-testid*="thought"]'])
        if (content || thinking) messages.push({ id: messages.length, role, content, thinking })
      })
    }
  } else if (platform === 'Claude') {
    const turns = document.querySelectorAll(
      '[data-testid="user-message"], .font-claude-message, .font-claude-response, [data-test-render-count] .grid-cols-1',
    )
    const seen = new Set()
    turns.forEach((node) => {
      if (seen.has(node) || Array.from(seen).some((p) => p.contains(node))) return
      seen.add(node)
      const isUser = node.getAttribute('data-testid') === 'user-message'
      const { content, thinking } = extractWithThinking(node, [
        '[data-testid*="thinking"]',
        '[class*="thinking"]',
      ])
      if (content || thinking) {
        messages.push({ id: messages.length, role: isUser ? 'User' : 'Assistant', content, thinking })
      }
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
        if (content || thinking) {
          messages.push({ id: messages.length, role: isUser ? 'User' : 'Assistant', content, thinking })
        }
      })
    } else {
      document.querySelectorAll('.query-text, .model-response-text').forEach((node) => {
        const isUser = node.classList.contains('query-text')
        const content = htmlToRichMarkdown(node)
        if (content) messages.push({ id: messages.length, role: isUser ? 'User' : 'Assistant', content, thinking: '' })
      })
    }
  } else if (platform === 'DeepSeek') {
    // DeepSeek separates thinking block (.ds-think-content) and answer (.ds-markdown)
    const containers = document.querySelectorAll('[class*="message"], .ds-message')
    if (containers.length > 0) {
      const seen = new Set()
      containers.forEach((node) => {
        if (seen.has(node) || Array.from(seen).some((p) => p.contains(node))) return
        const hasMd = Boolean(node.querySelector('.ds-markdown'))
        const isUserBubble = !hasMd && (node.textContent || '').trim().length > 0
        if (!hasMd && !isUserBubble) return
        seen.add(node)
        if (hasMd) {
          const { content, thinking } = extractWithThinking(node, [
            '.ds-think-content',
            '[class*="think"]',
            '[class*="reasoning"]',
          ])
          if (content || thinking) {
            messages.push({ id: messages.length, role: 'Assistant', content, thinking })
          }
        } else {
          const content = htmlToRichMarkdown(node)
          if (content && content.length < 25000) {
            messages.push({ id: messages.length, role: 'User', content, thinking: '' })
          }
        }
      })
    }
    if (messages.length === 0) {
      document.querySelectorAll('.ds-markdown, [class*="fbb737a4"]').forEach((node) => {
        const isAssistant = node.classList.contains('ds-markdown')
        const content = htmlToRichMarkdown(node)
        if (content) messages.push({ id: messages.length, role: isAssistant ? 'Assistant' : 'User', content, thinking: '' })
      })
    }
  }

  // Universal resilient fallback (works on Grok, Perplexity, Poe, or updated DOMs)
  if (messages.length === 0) {
    const blocks = document.querySelectorAll('main article, main [role="listitem"], main [class*="message"]')
    blocks.forEach((node, idx) => {
      const content = htmlToRichMarkdown(node)
      if (content && content.length > 1) {
        messages.push({ id: messages.length, role: idx % 2 === 0 ? 'User' : 'Assistant', content, thinking: '' })
      }
    })
  }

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
