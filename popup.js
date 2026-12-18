const FREE_VAULT_LIMIT = 5
let currentChat = null
let savedVault = []
let isPro = false

function verifyLicense(raw) {
  const code = String(raw || '').trim().toUpperCase()
  const m = code.match(/^CVLT-PRO-([A-Z0-9]{4})-([A-Z0-9]{4})$/)
  if (!m) return false
  let hash = 2166136261
  const input = `${m[1]}:CV2026VAULT`
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i)
    hash = Math.imul(hash, 16777619)
  }
  const expected = ((hash >>> 0).toString(36).toUpperCase() + '0000').slice(0, 4)
  return expected === m[2]
}

// Executed directly inside the active tab via chrome.scripting.executeScript
// Works immediately even on already-open tabs without requiring a page reload.
function extractChatFromPage() {
  const hostname = window.location.hostname || ''
  function detectPlatform(h) {
    if (h.includes('chatgpt.com') || h.includes('chat.openai.com')) return 'ChatGPT'
    if (h.includes('claude.ai')) return 'Claude'
    if (h.includes('gemini.google.com')) return 'Gemini'
    if (h.includes('deepseek.com')) return 'DeepSeek'
    return 'Web Page'
  }

  function htmlToMarkdown(el) {
    if (!el) return ''
    const clone = el.cloneNode(true)
    clone
      .querySelectorAll('button, svg, style, script, nav, [aria-hidden="true"], .sr-only')
      .forEach((n) => n.remove())

    clone.querySelectorAll('pre').forEach((pre) => {
      const code = pre.querySelector('code')
      const langMatch = (code?.className || '').match(/language-([a-z0-9_+-]+)/i)
      const lang = langMatch ? langMatch[1] : ''
      const text = (code || pre).innerText.replace(/\n+$/, '')
      pre.replaceWith(document.createTextNode(`\n\`\`\`${lang}\n${text}\n\`\`\`\n\n`))
    })

    clone.querySelectorAll('code').forEach((code) => {
      code.replaceWith(document.createTextNode(`\`${code.innerText}\``))
    })

    return (clone.innerText || clone.textContent || '')
      .replace(/\n{3,}/g, '\n\n')
      .trim()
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
        const contentNode = node.querySelector('.markdown, .whitespace-pre-wrap') || node
        const text = htmlToMarkdown(contentNode)
        if (text) messages.push({ role, content: text })
      })
    }
    if (messages.length === 0) {
      const turns = document.querySelectorAll(
        'article[data-testid^="conversation-turn-"], [data-testid^="conversation-turn-"]',
      )
      turns.forEach((node, idx) => {
        const attr = node.getAttribute('data-turn') || ''
        const role =
          attr === 'user'
            ? 'User'
            : attr === 'assistant'
              ? 'Assistant'
              : idx % 2 === 0
                ? 'User'
                : 'Assistant'
        const text = htmlToMarkdown(node)
        if (text) messages.push({ role, content: text })
      })
    }
  } else if (platform === 'Claude') {
    const turns = document.querySelectorAll(
      '[data-testid="user-message"], .font-claude-message, .font-claude-response',
    )
    turns.forEach((node) => {
      const isUser = node.getAttribute('data-testid') === 'user-message'
      const text = htmlToMarkdown(node)
      if (text) messages.push({ role: isUser ? 'User' : 'Assistant', content: text })
    })
  } else if (platform === 'Gemini') {
    const turns = document.querySelectorAll(
      'user-query, model-response, .query-text, .model-response-text',
    )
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

  // Resilient fallback if a platform updates its DOM structure
  if (messages.length === 0) {
    const blocks = document.querySelectorAll('main article, main [role="listitem"], main section')
    blocks.forEach((node, idx) => {
      const text = htmlToMarkdown(node)
      if (text && text.length > 1) {
        messages.push({ role: idx % 2 === 0 ? 'User' : 'Assistant', content: text })
      }
    })
  }

  return {
    platform,
    title: (document.title || `${platform} Conversation`)
      .replace(/\s*[-|]\s*(ChatGPT|Claude|Gemini|DeepSeek).*$/i, '')
      .trim() || `${platform} Conversation`,
    url: window.location.href,
    exportedAt: new Date().toISOString(),
    messages,
  }
}

function toMarkdown(chat) {
  const lines = [
    `# ${chat.title}`,
    '',
    `> Platform: ${chat.platform} | Exported: ${chat.exportedAt.slice(0, 10)} | Source: ${chat.url}`,
    '',
  ]
  for (const m of chat.messages) {
    lines.push(`## ${m.role}`, '', m.content, '', '---', '')
  }
  return lines.join('\n')
}

function downloadFile(content, filename, mime) {
  const blob = new Blob([content], { type: mime })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.style.display = 'none'
  document.body.appendChild(a)
  a.click()
  setTimeout(() => {
    a.remove()
    URL.revokeObjectURL(url)
  }, 1500)
}

function openPrintablePdf(chat) {
  const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  const bodyHtml = chat.messages
    .map(
      (m) =>
        `<div style="margin:14px 0;padding:12px 14px;border-radius:10px;border:1px solid #e2e8f0;background:${m.role === 'User' ? '#f8fafc' : '#ffffff'}">
        <div style="font-size:11px;font-weight:700;color:#2563eb;margin-bottom:6px">${esc(m.role)}</div>
        <div style="white-space:pre-wrap;line-height:1.6;font-size:13.5px">${esc(m.content)}</div>
      </div>`,
    )
    .join('')
  const html = `<!doctype html><html><head><meta charset="utf-8"><title>${esc(chat.title)}</title></head><body style="max-width:760px;margin:28px auto;font-family:-apple-system,Segoe UI,sans-serif;color:#0f172a">
    <h1 style="margin:0 0 6px">${esc(chat.title)}</h1>
    <div style="color:#64748b;font-size:12px;margin-bottom:18px">${esc(chat.platform)} · ${chat.exportedAt.slice(0, 10)}</div>
    ${bodyHtml}
    <script>window.onload=()=>window.print()</script>
  </body></html>`
  const blob = new Blob([html], { type: 'text/html;charset=utf-8' })
  window.open(URL.createObjectURL(blob), '_blank')
}

function slug(title) {
  return (title || 'chat').toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 42) || 'chat'
}

function renderVault(filter = '') {
  const q = filter.trim().toLowerCase()
  const list = document.getElementById('vaultList')
  document.getElementById('vaultCount').textContent = String(savedVault.length)
  const items = savedVault.filter(
    (c) =>
      !q ||
      c.title.toLowerCase().includes(q) ||
      (c.folder || '').toLowerCase().includes(q) ||
      c.platform.toLowerCase().includes(q),
  )

  if (!items.length) {
    list.innerHTML = '<div class="sub">No saved conversations yet.</div>'
    return
  }

  list.innerHTML = ''
  for (const item of items) {
    const row = document.createElement('div')
    row.className = 'vault-item'
    const left = document.createElement('div')
    left.innerHTML = `<div class="vault-title">${item.title}</div><div class="vault-meta">${item.platform} · ${item.folder || 'General'} · ${item.messages.length} msgs</div>`
    const actions = document.createElement('div')
    actions.style.display = 'flex'
    actions.style.gap = '4px'

    const dl = document.createElement('button')
    dl.className = 'btn'
    dl.textContent = '.md'
    dl.onclick = () => downloadFile(toMarkdown(item), `${slug(item.title)}.md`, 'text/markdown')

    const del = document.createElement('button')
    del.className = 'btn'
    del.textContent = '×'
    del.onclick = async () => {
      savedVault = savedVault.filter((x) => x.id !== item.id)
      await chrome.storage.local.set({ chatvault_items: savedVault })
      renderVault(document.getElementById('searchInput').value)
    }

    actions.append(dl, del)
    row.append(left, actions)
    list.append(row)
  }
}

function updatePlanUi() {
  const badge = document.getElementById('planBadge')
  const proBox = document.getElementById('proBox')
  if (isPro) {
    badge.textContent = 'Pro'
    badge.className = 'badge pro'
    proBox.style.display = 'none'
  } else {
    badge.textContent = `Free (${savedVault.length}/${FREE_VAULT_LIMIT})`
    badge.className = 'badge'
  }
}

async function init() {
  const stored = await chrome.storage.local.get(['chatvault_items', 'chatvault_license'])
  savedVault = Array.isArray(stored.chatvault_items) ? stored.chatvault_items : []
  isPro = Boolean(stored.chatvault_license && verifyLicense(stored.chatvault_license))
  updatePlanUi()
  renderVault()

  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true })
  const meta = document.getElementById('chatMeta')
  if (!tab?.id || !tab.url || !/^https?:\/\//i.test(tab.url)) {
    meta.textContent = 'Open a conversation on ChatGPT, Gemini, Claude, or DeepSeek to export.'
    return
  }

  try {
    const results = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: extractChatFromPage,
    })
    const data = results?.[0]?.result
    if (data?.messages?.length > 0) {
      currentChat = data
      meta.textContent = `${currentChat.platform} · "${currentChat.title}" (${currentChat.messages.length} messages detected)`
      document.getElementById('btnMd').disabled = false
      document.getElementById('btnPdf').disabled = false
      document.getElementById('btnJson').disabled = false
      document.getElementById('btnSave').disabled = false
    } else {
      meta.textContent =
        'No conversation messages detected yet. Start or open a chat on ChatGPT, Gemini, Claude, or DeepSeek.'
    }
  } catch (err) {
    meta.textContent = `Unable to read this page (${err?.message || 'unsupported page'}). Open ChatGPT, Gemini, Claude, or DeepSeek.`
  }

  document.getElementById('btnMd').onclick = () => {
    if (!currentChat) return
    downloadFile(toMarkdown(currentChat), `${slug(currentChat.title)}.md`, 'text/markdown;charset=utf-8')
  }
  document.getElementById('btnPdf').onclick = () => {
    if (!currentChat) return
    openPrintablePdf(currentChat)
  }
  document.getElementById('btnJson').onclick = () => {
    if (!currentChat) return
    if (!isPro) {
      document.getElementById('licenseMsg').textContent =
        'JSON export is a Pro feature. Activate a license key below.'
      return
    }
    downloadFile(
      JSON.stringify(currentChat, null, 2),
      `${slug(currentChat.title)}.json`,
      'application/json;charset=utf-8',
    )
  }
  document.getElementById('btnSave').onclick = async () => {
    if (!currentChat) return
    if (!isPro && savedVault.length >= FREE_VAULT_LIMIT) {
      document.getElementById('licenseMsg').textContent =
        `Free Vault limit (${FREE_VAULT_LIMIT}) reached. Unlock Pro for unlimited saves.`
      return
    }
    const folder = document.getElementById('folderInput').value.trim() || 'General'
    const entry = { ...currentChat, id: `cv-${Date.now()}`, folder }
    savedVault = [entry, ...savedVault]
    await chrome.storage.local.set({ chatvault_items: savedVault })
    document.getElementById('folderInput').value = ''
    updatePlanUi()
    renderVault(document.getElementById('searchInput').value)
  }
  document.getElementById('searchInput').oninput = (e) => renderVault(e.target.value)
  document.getElementById('btnActivate').onclick = async () => {
    const code = document.getElementById('licenseInput').value.trim().toUpperCase()
    const msg = document.getElementById('licenseMsg')
    if (!verifyLicense(code)) {
      msg.textContent = 'Invalid license key. Please check your purchase email.'
      return
    }
    isPro = true
    await chrome.storage.local.set({ chatvault_license: code })
    msg.textContent = 'Pro unlocked!'
    updatePlanUi()
  }
}

init()
