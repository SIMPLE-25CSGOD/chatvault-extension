import fs from 'node:fs'
import path from 'node:path'

// 10 Chrome Web Store locales — clean, natural wording strictly compliant with
// Chrome Web Store "Yellow Argon" anti-keyword-spam policy (no long comma lists).
const LOCALES = {
  en: {
    extName: 'ChatVault — AI Chat Exporter & Vault',
    extDesc: 'Export AI conversations to clean PDF, Markdown, and more with selective message picking and a private local vault.',
    extTitle: 'ChatVault — Export & Save AI Chats',
  },
  zh_CN: {
    extName: 'ChatVault — AI 对话导出器与本地知识库',
    extDesc: '一键将 AI 对话导出为精美 PDF、Markdown 等格式，支持局部勾选消息与本地隐私知识库。',
    extTitle: 'ChatVault — AI 对话导出与存档',
  },
  zh_TW: {
    extName: 'ChatVault — AI 對話匯出器與本地知識庫',
    extDesc: '一鍵將 AI 對話匯出為精美 PDF、Markdown 等格式，支援局部勾選訊息與本地隱私知識庫。',
    extTitle: 'ChatVault — AI 對話匯出與存檔',
  },
  ja: {
    extName: 'ChatVault — AIチャット出力＆ローカル保管庫',
    extDesc: 'AIとの会話を美しいPDFやMarkdownなどに出力。メッセージの選択保存と安全なローカル検索に対応。',
    extTitle: 'ChatVault — AIチャット出力＆保存',
  },
  ko: {
    extName: 'ChatVault — AI 대화 내보내기 및 로컬 보관함',
    extDesc: 'AI 대화를 깔끔한 PDF와 Markdown 등으로 내보내고 필요한 메시지만 선택해 로컬에 안전하게 보관하세요.',
    extTitle: 'ChatVault — AI 대화 내보내기',
  },
  es: {
    extName: 'ChatVault — Exportador de chats IA y archivo local',
    extDesc: 'Exporta tus chats de IA a PDF, Markdown y más formatos con selección de mensajes y archivo local privado.',
    extTitle: 'ChatVault — Exportar chats de IA',
  },
  fr: {
    extName: 'ChatVault — Exportateur de chats IA et coffre local',
    extDesc: 'Exportez vos conversations IA en PDF, Markdown et plus encore avec sélection des messages et archivage local.',
    extTitle: 'ChatVault — Exporter vos chats IA',
  },
  de: {
    extName: 'ChatVault — KI-Chat-Exporter & lokaler Tresor',
    extDesc: 'Exportiere KI-Gespräche als sauberes PDF, Markdown und mehr mit gezielter Nachrichtenauswahl und lokalem Archiv.',
    extTitle: 'ChatVault — KI-Chats exportieren',
  },
  pt_BR: {
    extName: 'ChatVault — Exportador de Chats IA e Cofre Local',
    extDesc: 'Exporte conversas de IA para PDF, Markdown e outros formatos com seleção de mensagens e arquivo local privado.',
    extTitle: 'ChatVault — Exportar Chats de IA',
  },
  ru: {
    extName: 'ChatVault — Экспорт ИИ-чатов и локальный архив',
    extDesc: 'Экспортируйте ИИ-чаты в аккуратный PDF, Markdown и другие форматы с выборочным сохранением в локальный архив.',
    extTitle: 'ChatVault — Экспорт ИИ-чатов',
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
