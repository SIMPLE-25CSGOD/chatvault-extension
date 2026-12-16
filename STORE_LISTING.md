# Chrome Web Store Submission Copy — ChatVault

Copy and paste the fields below directly into the Chrome Web Store Developer Dashboard.

---

## 1. Store Listing
- **Name**: `ChatVault — AI Chat Exporter & Knowledge Vault`
- **Short Description (<=132 chars)**:
  `One-click export ChatGPT, Gemini, Claude & DeepSeek chats to Markdown, PDF or JSON, plus a local searchable folder vault.`
- **Category**: `Productivity`
- **Language**: `English`
- **Homepage URL**: `https://simple-25csgod.github.io/chatvault-extension/`
- **Privacy Policy URL**: `https://simple-25csgod.github.io/chatvault-extension/privacy.html`

## 2. Detailed Description
```text
ChatVault lets you export and archive your AI conversations from ChatGPT, Gemini, Claude, and DeepSeek in one click — 100% locally in your browser.

KEY FEATURES
• Clean Markdown (.md) Export — Preserves fenced code blocks, inline code, and clear User / Assistant structure ready for Notion, Obsidian, or GitHub.
• Print-Ready PDF Export — Opens a clean, clutter-free formatted document ready to save as PDF.
• Structured JSON Export (Pro) — Archive full conversation metadata and turns for research or backups.
• Local Searchable Knowledge Vault — Save important chats with custom folder tags (e.g., Research, Study, Coding) and search them instantly from the popup.
• 100% Local & Privacy-First — No external servers, no telemetry, no account required. Your conversations never leave your device.

SUPPORTED PLATFORMS
• ChatGPT (chatgpt.com & chat.openai.com)
• Google Gemini (gemini.google.com)
• Anthropic Claude (claude.ai)
• DeepSeek Chat (chat.deepseek.com)

FREE VS PRO
• Free: Unlimited Markdown & PDF exports + up to 5 saved chats in your local Vault.
• Pro ($9.9 lifetime): Unlimited local Vault saves + structured JSON export.
```

## 3. Privacy Practices Tab (Reviewer Form)
- **Single Purpose Statement**:
  `Export and locally archive AI chat conversations from supported web interfaces (ChatGPT, Gemini, Claude, DeepSeek) into Markdown, PDF, or JSON formats.`
- **Permission Justifications**:
  - `activeTab`: Needed to inspect the currently open AI chat tab only when the user clicks the ChatVault extension popup.
  - `storage`: Needed to store the user's saved conversations, folder tags, and optional Pro license key locally in `chrome.storage.local`.
  - `scripting`: Required to communicate cleanly with the active supported AI chat tab when extracting conversation content on user request.
  - `Host permissions (chatgpt.com, chat.openai.com, claude.ai, gemini.google.com, chat.deepseek.com)`: Required so the content script can extract structured conversation turns from those supported AI web apps when requested by the user.
- **Data Usage Certification**:
  - Check: **"I do not collect or transmit any user data."** (All processing happens locally in the browser.)
