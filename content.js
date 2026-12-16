(() => {
  function detectPlatform(hostname) {
    if (hostname.includes('chatgpt.com') || hostname.includes('chat.openai.com')) return 'ChatGPT'
    if (hostname.includes('claude.ai')) return 'Claude'
    if (hostname.includes('gemini.google.com')) return 'Gemini'
    if (hostname.includes('deepseek.com')) return 'DeepSeek'
    return 'AI Chat'
  }

  function htmlToMarkdown(el) {
    if (!el) return ''
    const clone = el.cloneNode(true)
    clone.querySelectorAll('button, svg, style, script, [aria-hidden="true"]').forEach((n) => n.remove())

    // Convert fenced code blocks
    clone.querySelectorAll('pre').forEach((pre) => {
      const code = pre.querySelector('code')
      const langMatch = (code?.className || '').match(/language-([a-z0-9_+-]+)/i)
      const lang = langMatch ? langMatch[1] : ''
      const text = (code || pre).innerText.replace(/\n+$/, '')
      pre.replaceWith(document.createTextNode(`\n\`\`\`${lang}\n${text}\n\`\`\`\n\n`))
    })

    // Convert inline code
    clone.querySelectorAll('code').forEach((code) => {
      code.replaceWith(document.createTextNode(`\`${code.innerText}\``))
    })

    return (clone.innerText || clone.textContent || '')
      .replace(/\n{3,}/g, '\n\n')
      .trim()
  }

  function extractMessages() {
    const platform = detectPlatform(window.location.hostname)
    const messages = []

    if (platform === 'ChatGPT') {
      const nodes = document.querySelectorAll('[data-message-author-role]')
      nodes.forEach((node) => {
        const role = node.getAttribute('data-message-author-role') === 'user' ? 'User' : 'Assistant'
        const text = htmlToMarkdown(node)
        if (text) messages.push({ role, content: text })
      })
    } else if (platform === 'Claude') {
      const turns = document.querySelectorAll('[data-testid="user-message"], .font-claude-message, .font-claude-response')
      turns.forEach((node) => {
        const isUser = node.getAttribute('data-testid') === 'user-message'
        const text = htmlToMarkdown(node)
        if (text) messages.push({ role: isUser ? 'User' : 'Assistant', content: text })
      })
    } else if (platform === 'Gemini') {
      const turns = document.querySelectorAll('user-query, model-response, .query-text, .model-response-text')
      turns.forEach((node) => {
        const tag = node.tagName.toLowerCase()
        const isUser = tag === 'user-query' || node.classList.contains('query-text')
        const text = htmlToMarkdown(node)
        if (text) messages.push({ role: isUser ? 'User' : 'Assistant', content: text })
      })
    } else if (platform === 'DeepSeek') {
      const turns = document.querySelectorAll('.ds-markdown, [class*="fbb737a4"], [class*="message"]')
      turns.forEach((node) => {
        const isAssistant = node.classList.contains('ds-markdown')
        const text = htmlToMarkdown(node)
        if (text) messages.push({ role: isAssistant ? 'Assistant' : 'User', content: text })
      })
    }

    // Universal fallback: grab main article/turn blocks if platform DOM changed
    if (messages.length === 0) {
      const articles = document.querySelectorAll('main article, main [role="listitem"]')
      articles.forEach((node, idx) => {
        const text = htmlToMarkdown(node)
        if (text) messages.push({ role: idx % 2 === 0 ? 'User' : 'Assistant', content: text })
      })
    }

    return {
      platform,
      title: (document.title || `${platform} Conversation`).replace(/\s*[-|]\s*(ChatGPT|Claude|Gemini|DeepSeek).*$/i, '').trim(),
      url: window.location.href,
      exportedAt: new Date().toISOString(),
      messages,
    }
  }

  chrome.runtime.onMessage.addListener((req, _sender, sendResponse) => {
    if (req?.type === 'CHATVAULT_EXTRACT') {
      try {
        sendResponse({ ok: true, data: extractMessages() })
      } catch (err) {
        sendResponse({ ok: false, error: String(err) })
      }
      return true
    }
  })
})()
