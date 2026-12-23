import fs from 'node:fs'
import path from 'node:path'

// 10 major Chrome Web Store locales — SEO-optimized titles (<=75 chars) and descriptions (<=132 chars)
const LOCALES = {
  en: {
    extName: 'ChatVault — ChatGPT, Claude, Gemini & DeepSeek to PDF, MD',
    extDesc: 'Export ChatGPT, Claude, Gemini & DeepSeek chats to PDF, Markdown, HTML, TXT, CSV or JSON. Selective export & local vault.',
    extTitle: 'ChatVault — Export & Vault AI Chats',
  },
  zh_CN: {
    extName: 'ChatVault — ChatGPT/DeepSeek/Claude/Gemini 导出 PDF 和 Markdown',
    extDesc: '一键导出 ChatGPT、DeepSeek、Claude、Gemini 对话为精美 PDF、Markdown、HTML、TXT、CSV、JSON，支持局部勾选、公式与本地知识库。',
    extTitle: 'ChatVault — AI 对话导出器与本地知识库',
  },
  zh_TW: {
    extName: 'ChatVault — ChatGPT/DeepSeek/Claude/Gemini 匯出 PDF 與 Markdown',
    extDesc: '一鍵匯出 ChatGPT、DeepSeek、Claude、Gemini 對話為精美 PDF、Markdown、HTML、TXT、CSV、JSON，支援局部勾選與本地知識庫。',
    extTitle: 'ChatVault — AI 對話匯出器與知識庫',
  },
  ja: {
    extName: 'ChatVault — ChatGPT/Claude/Gemini/DeepSeek を PDF・MD に出力',
    extDesc: 'ChatGPT・Claude・Gemini・DeepSeek の会話を PDF、Markdown、HTML、TXT、CSV、JSON に一括・選択エクスポート。数式・思考過程対応。',
    extTitle: 'ChatVault — AIチャットエクスポート＆保存',
  },
  ko: {
    extName: 'ChatVault — ChatGPT·Claude·Gemini·DeepSeek PDF 및 MD 내보내기',
    extDesc: 'ChatGPT, Claude, Gemini, DeepSeek 대화를 PDF, Markdown, HTML, TXT, CSV, JSON으로 내보내고 로컬에 안전하게 보관하세요.',
    extTitle: 'ChatVault — AI 대화 내보내기 및 보관함',
  },
  es: {
    extName: 'ChatVault — Exportar ChatGPT, Claude, Gemini y DeepSeek a PDF y MD',
    extDesc: 'Exporta chats de ChatGPT, Claude, Gemini y DeepSeek a PDF, Markdown, HTML, TXT, CSV o JSON con selección y archivo local.',
    extTitle: 'ChatVault — Exportador de chats IA',
  },
  fr: {
    extName: 'ChatVault — Exporter ChatGPT, Claude, Gemini et DeepSeek en PDF/MD',
    extDesc: 'Exportez vos chats ChatGPT, Claude, Gemini et DeepSeek en PDF, Markdown, HTML, TXT, CSV ou JSON. Export sélectif local.',
    extTitle: 'ChatVault — Exportateur de chats IA',
  },
  de: {
    extName: 'ChatVault — ChatGPT, Claude, Gemini & DeepSeek als PDF & MD',
    extDesc: 'Exportiere Chats aus ChatGPT, Claude, Gemini & DeepSeek als PDF, Markdown, HTML, TXT, CSV oder JSON. Lokal & selektiv.',
    extTitle: 'ChatVault — KI-Chat-Exporter & Tresor',
  },
  pt_BR: {
    extName: 'ChatVault — Exportar ChatGPT, Claude, Gemini e DeepSeek em PDF/MD',
    extDesc: 'Exporte conversas do ChatGPT, Claude, Gemini e DeepSeek para PDF, Markdown, HTML, TXT, CSV ou JSON com cofre local.',
    extTitle: 'ChatVault — Exportador de Chats de IA',
  },
  ru: {
    extName: 'ChatVault — Экспорт ChatGPT, Claude, Gemini и DeepSeek в PDF и MD',
    extDesc: 'Экспорт чатов ChatGPT, Claude, Gemini и DeepSeek в PDF, Markdown, HTML, TXT, CSV и JSON. Выборочный экспорт и архив.',
    extTitle: 'ChatVault — Экспорт и архив ИИ-чатов',
  },
}

const root = path.resolve(import.meta.dirname, '..')
for (const [lang, entries] of Object.entries(LOCALES)) {
  if (entries.extName.length > 75) {
    throw new Error(`${lang}.extName too long (${entries.extName.length} > 75)`)
  }
  if (entries.extDesc.length > 132) {
    throw new Error(`${lang}.extDesc too long (${entries.extDesc.length} > 132)`)
  }
  const dir = path.join(root, '_locales', lang)
  fs.mkdirSync(dir, { recursive: true })
  const out = {}
  for (const [k, v] of Object.entries(entries)) {
    out[k] = { message: v }
  }
  fs.writeFileSync(path.join(dir, 'messages.json'), JSON.stringify(out, null, 2) + '\n', 'utf8')
  console.log(`OK ${lang}: name=${entries.extName.length}/75, desc=${entries.extDesc.length}/132`)
}
