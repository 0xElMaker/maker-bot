<div align="center">

# MAKER BOT

**Modern WhatsApp automation bot for private chats and groups.**

[![Node.js](https://img.shields.io/badge/Node.js-18%2B-3C873A?style=for-the-badge&logo=node.js&logoColor=white)](https://nodejs.org/)
[![Baileys](https://img.shields.io/badge/Baileys-7.3.1-25D366?style=for-the-badge&logo=whatsapp&logoColor=white)](https://github.com/WhiskeySockets/Baileys)
[![Developer](https://img.shields.io/badge/Developer-MAKER-111111?style=for-the-badge&logo=github&logoColor=white)](https://github.com/0xElMaker)

</div>

---

## ✨ Features

- 🔐 **Owner-only admin tools** — sensitive commands stay protected
- 🌍 **Public commands** — menu, stickers, media tools and fun commands work for everyone
- 🎨 **Photo & video stickers** — including animated stickers with sound
- 📥 **Media tools** — convert videos to MP4, extract MP3, and search songs to download full MP3
- 🎮 **Fun commands** — coin flip, facts, quotes and rock-paper-scissors
- 📱 **Clean pairing** — links using your WhatsApp pairing code
- ⚡ **Reactions** — reacts ⏳ while working and ✅ when done
- 🧩 **Modern terminal UI** — ASCII logo, pairing screen and status panel

---

## 📋 Requirements

| Tool | Purpose |
|------|---------|
| [Node.js 18+](https://nodejs.org/) | Runtime |
| npm | Dependency manager |
| [FFmpeg](https://ffmpeg.org/) | Sticker, MP3 and MP4 processing |
| [yt-dlp](https://github.com/yt-dlp/yt-dlp) | Media downloads from links |
| WhatsApp account | Bot pairing |

---

## 🚀 Quick Start

```bash
git clone https://github.com/0xElMaker/maker-bot.git
cd maker-bot
npm install
npm start
```

On first launch the bot requests a pairing code for the number configured in `CONFIG.OWNER`.

> **WhatsApp → Linked Devices → Link with phone number instead**

Enter the 8-character code shown in the terminal. If pairing code mode is disabled, the bot displays a QR code instead.

---

## ⚙️ Configuration

Edit `config.js`:

```js
export const CONFIG = Object.freeze({
    NAME: 'MAKER BOT',
    OWNER: '2126666666666',
    TARGET: '201015166313',
    SESSION: './maker-session',
    PAIRING_CODE: true,
    ADD_COOLDOWN: 0,
    DOWN_COOLDOWN: 0,
    GROUP_NAME: '#By the leader Maker',
    GROUP_BIO: 'leader'
});
```

| Key | Description |
|-----|-------------|
| `NAME` | Bot display name |
| `OWNER` | Owner WhatsApp number with country code |
| `TARGET` | Fixed target number used by `.ban` |
| `SESSION` | Folder where login session is stored |
| `PAIRING_CODE` | `true` = pairing code, `false` = QR code |
| `GROUP_NAME` | Default group name set by `.group` / `.down` |
| `GROUP_BIO` | Default group bio |

---

## 🧭 Command Menu

Use `.menu` in any chat to see the current command list.

### Public Commands

| Command | What it does |
|---------|--------------|
| `.menu` | Show the command menu |
| `.sticker` | Reply to a photo/video to create a sticker |
| `.sticker sound` | Reply to a video to create a sticker with sound |
| `.mp4 <url>` | Download video as MP4, or reply to a video with `.mp4` |
| `.mp3 <url>` | Download audio as MP3, or reply to media with `.mp3` |
| `.music <query>` | Search songs and download the full MP3 |
| `.coin` | Flip a coin |
| `.fact` | Get a random fact |
| `.quote` | Get a random quote |
| `.rps <move>` | Play rock-paper-scissors |

### Owner Commands

| Command | What it does |
|---------|--------------|
| `.test` | Check bot connection |
| `.defense` | Bot diagnostics |
| `.list` | List all participating groups |
| `.group [name]` | Rename group and set bio |
| `.profile @user` | Show user number, ID and role |
| `.ban <link\|name\|jid>` | Add the configured target to a group |
| `.ban max <link\|name\|jid>` | Add target with video note and mention |
| `.ban list` | List groups |
| `.down` | Rename group and remove all members |

---

## 📁 Project Structure

```text
maker-bot/
├── commands/          # Individual bot commands
├── config.js          # Bot configuration
├── index.js           # WhatsApp connection and message handler
├── media-tools.js     # FFmpeg / yt-dlp / media helpers
├── tui.js             # Terminal banner and status screens
├── utils.js           # Shared helpers
└── maker-session/     # Auth session (generated, git-ignored)
```

---

## 🛠️ Notes

- `maker-session/` is created automatically after pairing and should never be committed.
- Make sure `ffmpeg` and `yt-dlp` are installed and available in your `PATH` before using media commands.
- Only use media downloads with content you have the right to download and use.

---

<div align="center">

**Developer: MAKER ©**

</div>
