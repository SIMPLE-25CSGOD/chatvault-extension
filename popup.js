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
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

function openPrintablePdf(chat) {
  const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  const bodyHtml = chat.messages
    .map(
      (m) => `<div style="margin:14px 0;padding:12px 14px;border-radius:10px;border:1px solid #e2e8f0;background:${m.role === 'User' ? '#f8fafc' : '#ffffff'}">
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
  if (!tab?.id) {
    meta.textContent = 'Open ChatGPT, Gemini, Claude, or DeepSeek to export.'
    return
  }

  try {
    const res = await chrome.tabs.sendMessage(tab.id, { type: 'CHATVAULT_EXTRACT' })
    if (res?.ok && res.data?.messages?.length > 0) {
      currentChat = res.data
      meta.textContent = `${currentChat.platform} · "${currentChat.title}" (${currentChat.messages.length} messages detected)`
      document.getElementById('btnMd').disabled = false
      document.getElementById('btnPdf').disabled = false
      document.getElementById('btnJson').disabled = false
      document.getElementById('btnSave').disabled = false
    } else {
      meta.textContent = 'No messages detected on this page. Open a conversation on ChatGPT, Gemini, Claude, or DeepSeek.'
    }
  } catch {
    meta.textContent = 'Open a supported AI chat page (ChatGPT / Gemini / Claude / DeepSeek) and refresh once.'
  }

  document.getElementById('btnMd').onclick = () => {
    if (!currentChat) return
    downloadFile(toMarkdown(currentChat), `${slug(currentChat.title)}.md`, 'text/markdown')
  }
  document.getElementById('btnPdf').onclick = () => {
    if (!currentChat) return
    openPrintablePdf(currentChat)
  }
  document.getElementById('btnJson').onclick = () => {
    if (!currentChat) return
    if (!isPro) {
      document.getElementById('licenseMsg').textContent = 'JSON export is a Pro feature. Activate a license key below.'
      return
    }
    downloadFile(JSON.stringify(currentChat, null, 2), `${slug(currentChat.title)}.json`, 'application/json')
  }
  document.getElementById('btnSave').onclick = async () => {
    if (!currentChat) return
    if (!isPro && savedVault.length >= FREE_VAULT_LIMIT) {
      document.getElementById('licenseMsg').textContent = `Free Vault limit (${FREE_VAULT_LIMIT}) reached. Unlock Pro for unlimited saves.`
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
