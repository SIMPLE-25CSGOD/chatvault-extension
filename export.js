import { buildPublicationFragment } from './exporters.js'

let currentFrag = null

async function runDirectPdfDownload() {
  const btn = document.getElementById('btnDownloadPdf')
  const status = document.getElementById('studioStatus')
  const sheet = document.getElementById('cvPdfSheet')
  if (!sheet || !currentFrag) return

  if (typeof window.html2pdf !== 'function') {
    status.textContent = 'Direct PDF engine unavailable — use "Print / Vector PDF" to save.'
    return
  }

  btn.disabled = true
  status.textContent = `Generating ${currentFrag.filename}...`
  try {
    const format = currentFrag.pageSize === 'Letter' ? 'letter' : 'a4'
    await window
      .html2pdf()
      .set({
        margin: [10, 10, 10, 10],
        filename: currentFrag.filename,
        image: { type: 'jpeg', quality: 0.96 },
        html2canvas: { scale: 2, useCORS: true, logging: false },
        jsPDF: { unit: 'mm', format, orientation: 'portrait' },
        pagebreak: { mode: ['css', 'legacy'] },
      })
      .from(sheet)
      .save()
    status.textContent = `Downloaded ${currentFrag.filename}! (Tip: use "Print / Vector PDF" for selectable text)`
  } catch (err) {
    status.textContent = `Direct PDF failed (${err?.message || 'error'}). Click "Print / Vector PDF" to save cleanly.`
  } finally {
    btn.disabled = false
  }
}

async function boot() {
  const status = document.getElementById('studioStatus')
  const stored = await chrome.storage.local.get(['chatvault_pending_pdf'])
  const payload = stored?.chatvault_pending_pdf
  if (!payload?.chat) {
    status.textContent = 'No pending conversation found. Open ChatVault on an AI chat page and click Export PDF.'
    return
  }

  const opts = { ...(payload.options || {}) }
  if (Array.isArray(opts.selectedIds)) {
    opts.selectedIds = new Set(opts.selectedIds)
  }

  currentFrag = buildPublicationFragment(payload.chat, opts)
  document.title = `${currentFrag.title} — ChatVault PDF`
  document.body.style.background = currentFrag.outerBg
  document.getElementById('dynamicDocStyle').textContent = currentFrag.css
  document.getElementById('docMount').innerHTML = currentFrag.sheetHtml

  document.getElementById('btnDownloadPdf').onclick = () => runDirectPdfDownload()
  document.getElementById('btnPrintPdf').onclick = () => window.print()

  const params = new URLSearchParams(window.location.search)
  if (params.get('auto') === '1') {
    setTimeout(() => runDirectPdfDownload(), 220)
  } else {
    status.textContent = `Ready · ${currentFrag.filename}`
  }
}

boot()
