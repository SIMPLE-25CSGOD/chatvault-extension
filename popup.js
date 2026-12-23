import { CHATVAULT_CONFIG } from './config.js'
import { extractRichChatFromPage } from './extractor.js'
import { buildPublicationHtml, slugify, toCsv, toJson, toMarkdown, toTxt } from './exporters.js'
import { UI_LANGUAGES, detectDefaultLang, fmt, getDict } from './i18n.js'

let currentChat = null
let selectedIds = new Set()
let lastClickedIdx = null
let savedVault = []
let isPro = false
let activeLicense = ''
let currentLang = 'en'
let toastTimer = null

function verifyOfflineLicense(raw) {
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

async function verifyLicenseOnlineOrOffline(rawKey) {
  const key = String(rawKey || '').trim()
  if (!key) return { ok: false }
  if (verifyOfflineLicense(key)) {
    return { ok: true, mode: 'offline' }
  }
  try {
    const stored = await chrome.storage.local.get(['chatvault_device_id'])
    let deviceId = stored.chatvault_device_id
    if (!deviceId) {
      deviceId = `cv-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`
      await chrome.storage.local.set({ chatvault_device_id: deviceId })
    }
    const res = await fetch(CHATVAULT_CONFIG.creemActivateUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        key,
        instance_name: `ChatVault-Chrome-${deviceId}`,
      }),
    })
    const data = await res.json().catch(() => ({}))
    const returnedProduct = data?.product_id || data?.product?.id || ''
    if (returnedProduct && CHATVAULT_CONFIG.creemProductId && returnedProduct !== CHATVAULT_CONFIG.creemProductId) {
      return { ok: false, reason: 'This license key belongs to a different product.' }
    }
    const statusOk =
      data?.status === 'active' ||
      data?.instance?.status === 'active' ||
      Boolean(data?.instance?.id)
    if (res.ok && statusOk) {
      await chrome.storage.local.set({ chatvault_instance_id: data?.instance?.id || '' })
      return { ok: true, mode: 'creem' }
    }
    const errMsg = Array.isArray(data?.message) ? data.message[0] : data?.message || data?.error
    return { ok: false, reason: errMsg || 'Invalid or maxed license key.' }
  } catch {
    return { ok: false, reason: 'Network error while verifying key. Please retry.' }
  }
}

function showToast(msg) {
  const el = document.getElementById('toast')
  if (!el) return
  el.textContent = msg
  el.classList.add('show')
  clearTimeout(toastTimer)
  toastTimer = setTimeout(() => el.classList.remove('show'), 3200)
}

function switchTab(tabName) {
  document.querySelectorAll('.tab').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.tab === tabName)
  })
  document.getElementById('panelExport').classList.toggle('active', tabName === 'export')
  document.getElementById('panelVault').classList.toggle('active', tabName === 'vault')
  document.getElementById('panelPro').classList.toggle('active', tabName === 'pro')
}

function requirePro(featureLabel) {
  if (isPro) return true
  const d = getDict(currentLang)
  showToast(fmt(d.proFeatureMsg, { feat: featureLabel }))
  switchTab('pro')
  return false
}

function downloadBlob(content, filename, mime) {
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

async function openPdfStudio(chat, opts) {
  const serializableOpts = {
    ...opts,
    selectedIds: opts.selectedIds instanceof Set ? Array.from(opts.selectedIds) : null,
  }
  await chrome.storage.local.set({ chatvault_pending_pdf: { chat, options: serializableOpts } })
  chrome.tabs.create({ url: chrome.runtime.getURL('export.html?auto=1') })
}

function getExportOptions() {
  const customTitle = document.getElementById('customTitleInput').value.trim()
  const theme = document.getElementById('optTheme').value
  const pageSize = document.getElementById('optPageSize').value
  const fontScale = document.getElementById('optFontScale').value
  const includeThinking = document.getElementById('optThinking').checked
  const includeMeta = document.getElementById('optMeta').checked
  const includeToc = document.getElementById('optToc').checked
  const pageBreakPerTurn = document.getElementById('optPageBreak').checked

  return {
    customTitle,
    selectedIds,
    theme,
    pageSize,
    fontScale,
    includeThinking,
    includeMeta,
    includeToc,
    pageBreakPerTurn,
  }
}

function applyTranslations() {
  const d = getDict(currentLang)
  document.getElementById('txtSubtitle').textContent = d.subtitle
  document.getElementById('tabBtnExport').textContent = d.tabExport
  document.getElementById('txtTabVault').textContent = d.tabVault
  document.getElementById('tabBtnPro').textContent = isPro ? 'Pro ✓' : d.tabPro
  document.getElementById('customTitleInput').placeholder = d.customTitlePh
  document.getElementById('txtSelectMsgs').textContent = d.selectMessages
  document.getElementById('btnSelAll').textContent = d.selectAll
  document.getElementById('btnSelAi').textContent = d.selectAiOnly
  document.getElementById('btnSelNone').textContent = d.selectNone
  document.getElementById('txtShiftHint').textContent = d.shiftHint
  document.getElementById('txtPdfStudio').textContent = d.pdfStudio
  document.getElementById('txtTheme').textContent = d.theme
  document.getElementById('txtPageSize').textContent = d.pageSize
  document.getElementById('txtFontScale').textContent = d.fontScale
  document.getElementById('txtIncludeThinking').textContent = d.includeThinking
  document.getElementById('txtIncludeMeta').textContent = d.includeMeta
  document.getElementById('txtIncludeToc').textContent = d.includeToc
  document.getElementById('txtPageBreak').textContent = d.pageBreak
  document.getElementById('btnPdf').textContent = d.exportPdf
  document.getElementById('btnMd').textContent = d.exportMd
  document.getElementById('btnCopy').textContent = d.copyMd
  document.getElementById('btnTxt').textContent = d.exportTxt
  document.getElementById('btnHtml').textContent = isPro ? 'HTML' : d.exportHtml
  document.getElementById('btnCsv').textContent = isPro ? 'CSV' : d.exportCsv
  document.getElementById('btnJson').textContent = isPro ? 'JSON' : d.exportJson
  document.getElementById('folderInput').placeholder = d.folderPh
  document.getElementById('btnSave').textContent = d.saveVault
  document.getElementById('searchInput').placeholder = d.searchVaultPh
  document.getElementById('btnExportAll').textContent = isPro ? 'Backup All' : d.exportAllVault
  document.getElementById('txtProHeadline').textContent = d.proHeadline
  document.getElementById('txtProSub').textContent = d.proSub
  document.getElementById('btnBuyPro').textContent = d.buyProBtn
  document.getElementById('licenseInput').placeholder = d.licensePh
  document.getElementById('btnActivate').textContent = d.activateBtn
  document.getElementById('txtProActiveTitle').textContent = d.proActiveTitle
  document.getElementById('txtProActiveDesc').textContent = d.proActiveDesc

  const perksEl = document.getElementById('proPerksList')
  perksEl.innerHTML = d.proPerks.map((p) => `<li>${p}</li>`).join('')

  if (currentChat) {
    document.getElementById('chatMeta').textContent = fmt(d.msgsDetected, {
      platform: currentChat.platform,
      count: currentChat.messages.length,
    })
  }
}

function updatePlanUi() {
  const badge = document.getElementById('planBadge')
  const upgradeCard = document.getElementById('proUpgradeCard')
  const activeCard = document.getElementById('proActiveCard')
  if (isPro) {
    badge.textContent = 'Pro'
    badge.className = 'badge pro'
    upgradeCard.style.display = 'none'
    activeCard.style.display = 'block'
    const mask = activeLicense ? `Key: ${activeLicense.slice(0, 12)}••••` : 'Lifetime Pro'
    document.getElementById('activeKeyPreview').textContent = mask
  } else {
    badge.textContent = `Free (${savedVault.length}/${CHATVAULT_CONFIG.freeVaultLimit})`
    badge.className = 'badge'
    upgradeCard.style.display = 'block'
    activeCard.style.display = 'none'
  }
  applyTranslations()
}

function renderMessagePicker() {
  const listEl = document.getElementById('msgList')
  const countEl = document.getElementById('selectedCount')
  if (!currentChat?.messages?.length) {
    listEl.innerHTML = ''
    countEl.textContent = '0'
    return
  }

  countEl.textContent = `${selectedIds.size}/${currentChat.messages.length}`
  listEl.innerHTML = ''

  currentChat.messages.forEach((m, idx) => {
    const id = m.id ?? idx
    const row = document.createElement('label')
    row.className = 'msg-row'

    const cb = document.createElement('input')
    cb.type = 'checkbox'
    cb.checked = selectedIds.has(id)
    cb.addEventListener('click', (e) => {
      if (e.shiftKey && lastClickedIdx !== null) {
        const start = Math.min(lastClickedIdx, idx)
        const end = Math.max(lastClickedIdx, idx)
        for (let k = start; k <= end; k++) {
          const kid = currentChat.messages[k].id ?? k
          if (cb.checked) selectedIds.add(kid)
          else selectedIds.delete(kid)
        }
        renderMessagePicker()
      } else {
        if (cb.checked) selectedIds.add(id)
        else selectedIds.delete(id)
        countEl.textContent = `${selectedIds.size}/${currentChat.messages.length}`
      }
      lastClickedIdx = idx
    })

    const roleTag = document.createElement('span')
    roleTag.className = `role-tag ${m.role === 'User' ? 'role-user' : 'role-ai'}`
    roleTag.textContent = m.role === 'User' ? 'You' : 'AI'

    const preview = document.createElement('span')
    preview.className = 'msg-preview'
    preview.textContent = (m.content || m.thinking || '').replace(/\s+/g, ' ').slice(0, 70)

    row.append(cb, roleTag, preview)
    if (m.thinking) {
      const tp = document.createElement('span')
      tp.className = 'think-pill'
      tp.title = 'Contains Thinking / Reasoning block'
      tp.textContent = '🧠'
      row.append(tp)
    }
    listEl.append(row)
  })
}

function renderVault(filter = '') {
  const d = getDict(currentLang)
  const q = filter.trim().toLowerCase()
  const list = document.getElementById('vaultList')
  document.getElementById('vaultCount').textContent = String(savedVault.length)

  const items = savedVault.filter((c) => {
    if (!q) return true
    if ((c.title || '').toLowerCase().includes(q)) return true
    if ((c.folder || '').toLowerCase().includes(q)) return true
    if ((c.platform || '').toLowerCase().includes(q)) return true
    return (c.messages || []).some((m) => (m.content || '').toLowerCase().includes(q))
  })

  if (!items.length) {
    list.innerHTML = `<div class="hint" style="padding:12px;text-align:center">${d.vaultEmpty}</div>`
    return
  }

  list.innerHTML = ''
  for (const item of items) {
    const row = document.createElement('div')
    row.className = 'vault-item'

    const info = document.createElement('div')
    info.className = 'vault-info'
    const titleEl = document.createElement('div')
    titleEl.className = 'vault-title'
    titleEl.textContent = item.title || 'Untitled Chat'
    const metaEl = document.createElement('div')
    metaEl.className = 'vault-meta'
    metaEl.textContent = `${item.platform} · ${item.folder || 'General'} · ${(item.messages || []).length} msgs`
    info.append(titleEl, metaEl)

    const btns = document.createElement('div')
    btns.className = 'vault-btns'

    const mdBtn = document.createElement('button')
    mdBtn.className = 'btn btn-sm'
    mdBtn.textContent = 'MD'
    mdBtn.onclick = () => downloadBlob(toMarkdown(item, { includeThinking: true }), `${slugify(item.title)}.md`, 'text/markdown;charset=utf-8')

    const pdfBtn = document.createElement('button')
    pdfBtn.className = 'btn btn-sm'
    pdfBtn.textContent = 'PDF'
    pdfBtn.onclick = () => openPdfStudio(item, { includeThinking: false, includeMeta: true, theme: 'light' })

    const delBtn = document.createElement('button')
    delBtn.className = 'btn btn-sm'
    delBtn.textContent = '×'
    delBtn.onclick = async () => {
      savedVault = savedVault.filter((x) => x.id !== item.id)
      await chrome.storage.local.set({ chatvault_items: savedVault })
      updatePlanUi()
      renderVault(document.getElementById('searchInput').value)
    }

    btns.append(mdBtn, pdfBtn, delBtn)
    row.append(info, btns)
    list.append(row)
  }
}

function setExportEnabled(enabled) {
  ;['btnPdf', 'btnMd', 'btnCopy', 'btnTxt', 'btnHtml', 'btnCsv', 'btnJson', 'btnSave', 'customTitleInput'].forEach(
    (id) => {
      document.getElementById(id).disabled = !enabled
    },
  )
}

async function init() {
  const stored = await chrome.storage.local.get([
    'chatvault_items',
    'chatvault_license',
    'chatvault_pro_verified',
    'chatvault_lang',
  ])
  savedVault = Array.isArray(stored.chatvault_items) ? stored.chatvault_items : []
  activeLicense = stored.chatvault_license || ''
  isPro = Boolean(stored.chatvault_pro_verified || (activeLicense && verifyOfflineLicense(activeLicense)))
  currentLang = stored.chatvault_lang || detectDefaultLang()

  // Populate language selector
  const langSelect = document.getElementById('langSelect')
  langSelect.innerHTML = UI_LANGUAGES.map((l) => `<option value="${l.code}">${l.label}</option>`).join('')
  langSelect.value = currentLang
  langSelect.onchange = async () => {
    currentLang = langSelect.value
    await chrome.storage.local.set({ chatvault_lang: currentLang })
    applyTranslations()
    renderVault(document.getElementById('searchInput').value)
  }

  // Tab switching
  document.querySelectorAll('.tab').forEach((btn) => {
    btn.onclick = () => switchTab(btn.dataset.tab)
  })

  updatePlanUi()
  renderVault()

  // Extract active tab chat
  const d = getDict(currentLang)
  const meta = document.getElementById('chatMeta')
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true })
  if (!tab?.id || !tab.url || !/^https?:\/\//i.test(tab.url)) {
    meta.textContent = d.openSupported
    document.getElementById('pickerCard').style.display = 'none'
  } else {
    try {
      const results = await chrome.scripting.executeScript({
        target: { tabId: tab.id },
        func: extractRichChatFromPage,
      })
      const data = results?.[0]?.result
      if (data?.messages?.length > 0) {
        currentChat = data
        selectedIds = new Set(data.messages.map((m, i) => m.id ?? i))
        document.getElementById('customTitleInput').value = data.title
        meta.textContent = fmt(getDict(currentLang).msgsDetected, {
          platform: data.platform,
          count: data.messages.length,
        })
        setExportEnabled(true)
        renderMessagePicker()
      } else {
        meta.textContent = getDict(currentLang).noMessages
        document.getElementById('pickerCard').style.display = 'none'
      }
    } catch {
      meta.textContent = getDict(currentLang).openSupported
      document.getElementById('pickerCard').style.display = 'none'
    }
  }

  // Selection shortcuts
  document.getElementById('btnSelAll').onclick = () => {
    if (!currentChat) return
    selectedIds = new Set(currentChat.messages.map((m, i) => m.id ?? i))
    renderMessagePicker()
  }
  document.getElementById('btnSelAi').onclick = () => {
    if (!currentChat) return
    selectedIds = new Set(currentChat.messages.filter((m) => m.role === 'Assistant').map((m, i) => m.id ?? i))
    renderMessagePicker()
  }
  document.getElementById('btnSelNone').onclick = () => {
    selectedIds = new Set()
    renderMessagePicker()
  }

  // Export handlers
  document.getElementById('btnMd').onclick = () => {
    if (!currentChat || selectedIds.size === 0) return
    const opts = getExportOptions()
    downloadBlob(toMarkdown(currentChat, opts), `${slugify(opts.customTitle || currentChat.title)}.md`, 'text/markdown;charset=utf-8')
  }

  document.getElementById('btnCopy').onclick = async () => {
    if (!currentChat || selectedIds.size === 0) return
    const md = toMarkdown(currentChat, getExportOptions())
    await navigator.clipboard.writeText(md)
    showToast(getDict(currentLang).copied)
  }

  document.getElementById('btnTxt').onclick = () => {
    if (!currentChat || selectedIds.size === 0) return
    const opts = getExportOptions()
    downloadBlob(toTxt(currentChat, opts), `${slugify(opts.customTitle || currentChat.title)}.txt`, 'text/plain;charset=utf-8')
  }

  document.getElementById('btnPdf').onclick = () => {
    if (!currentChat || selectedIds.size === 0) return
    const opts = getExportOptions()
    if (!isPro && (opts.theme !== 'light' || opts.includeToc || opts.pageBreakPerTurn)) {
      requirePro('PDF Studio Pro Themes / TOC / Page Breaks')
      return
    }
    openPdfStudio(currentChat, opts)
  }

  document.getElementById('btnHtml').onclick = () => {
    if (!currentChat || selectedIds.size === 0) return
    if (!requirePro('Styled HTML Export')) return
    const opts = getExportOptions()
    downloadBlob(
      buildPublicationHtml(currentChat, { ...opts, autoPrint: false }),
      `${slugify(opts.customTitle || currentChat.title)}.html`,
      'text/html;charset=utf-8',
    )
  }

  document.getElementById('btnCsv').onclick = () => {
    if (!currentChat || selectedIds.size === 0) return
    if (!requirePro('CSV Export')) return
    const opts = getExportOptions()
    downloadBlob(toCsv(currentChat, opts), `${slugify(opts.customTitle || currentChat.title)}.csv`, 'text/csv;charset=utf-8')
  }

  document.getElementById('btnJson').onclick = () => {
    if (!currentChat || selectedIds.size === 0) return
    if (!requirePro('Structured JSON Export')) return
    const opts = getExportOptions()
    downloadBlob(toJson(currentChat, opts), `${slugify(opts.customTitle || currentChat.title)}.json`, 'application/json;charset=utf-8')
  }

  document.getElementById('btnSave').onclick = async () => {
    if (!currentChat || selectedIds.size === 0) return
    if (!isPro && savedVault.length >= CHATVAULT_CONFIG.freeVaultLimit) {
      showToast(fmt(getDict(currentLang).freeLimitMsg, { limit: CHATVAULT_CONFIG.freeVaultLimit }))
      switchTab('pro')
      return
    }
    const opts = getExportOptions()
    const folder = document.getElementById('folderInput').value.trim() || 'General'
    const filteredMsgs = currentChat.messages.filter((m, idx) => selectedIds.has(m.id ?? idx))
    const entry = {
      ...currentChat,
      title: opts.customTitle || currentChat.title,
      messages: filteredMsgs,
      id: `cv-${Date.now()}`,
      folder,
    }
    savedVault = [entry, ...savedVault]
    await chrome.storage.local.set({ chatvault_items: savedVault })
    document.getElementById('folderInput').value = ''
    updatePlanUi()
    renderVault(document.getElementById('searchInput').value)
    showToast(getDict(currentLang).savedOk)
  }

  // Vault search & backup
  document.getElementById('searchInput').oninput = (e) => renderVault(e.target.value)
  document.getElementById('btnExportAll').onclick = () => {
    if (!requirePro('Full Vault Backup')) return
    if (!savedVault.length) return
    const payload = JSON.stringify({ exportedAt: new Date().toISOString(), count: savedVault.length, vault: savedVault }, null, 2)
    downloadBlob(payload, `chatvault-full-backup-${new Date().toISOString().slice(0, 10)}.json`, 'application/json;charset=utf-8')
  }

  // Pro checkout & activation
  document.getElementById('btnBuyPro').onclick = () => {
    chrome.tabs.create({ url: CHATVAULT_CONFIG.checkoutUrl })
  }

  document.getElementById('btnActivate').onclick = async () => {
    const rawKey = document.getElementById('licenseInput').value.trim()
    const msgEl = document.getElementById('licenseMsg')
    const btn = document.getElementById('btnActivate')
    btn.disabled = true
    const result = await verifyLicenseOnlineOrOffline(rawKey)
    btn.disabled = false
    if (!result.ok) {
      msgEl.textContent = result.reason || getDict(currentLang).invalidKeyMsg
      return
    }
    isPro = true
    activeLicense = rawKey
    await chrome.storage.local.set({ chatvault_license: rawKey, chatvault_pro_verified: true })
    msgEl.textContent = getDict(currentLang).activatedMsg
    showToast(getDict(currentLang).activatedMsg)
    updatePlanUi()
  }
}

init()
