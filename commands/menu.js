import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { log } from '../tui.js';

const PHOTO_PATH = path.join(
    path.dirname(fileURLToPath(import.meta.url)),
    '..',
    'photo.jpg'
);

const MENU_TEXT =
`╭─「 MAKER BOT — MENU 」
│
├─ ⚙️  GENERAL
│   • .menu
│   • .test
│   • .defense
│
├─ 📋  GROUPS & PROFILE
│   • .list
│   • .group
│   • .profile
│
├─ 🛠️  ADMIN TOOLS
│   • .ban
│   • .ban max
│   • .ban list
│   • .down
│
├─ 🎨  STICKERS
│   • .sticker
│   • .sticker sound
│
├─ 📥  MEDIA
│   • .mp4
│   • .mp3
│   • .music
│
├─ 🎮  FUN
│   • .coin
│   • .fact
│   • .quote
│   • .rps
│
├─ ✨  INFO
│   Menu, sticker, media and fun commands are public.
│   Other commands are owner-only.
│   Bot reacts ⏳ then ✅.
│
╰─ Developer: MAKER ©`;

export default {
    name: 'menu',
    public: true,
    privateOnly: false,

    async run(sock, msg) {
        const jid = msg.key.remoteJid;

        try {
            if (fs.existsSync(PHOTO_PATH)) {
                await sock.sendMessage(jid, {
                    image: fs.readFileSync(PHOTO_PATH),
                    caption: MENU_TEXT
                });
                return;
            }
        } catch (e) {
            log.warn('Menu image send failed: ' + (e?.message || e));
        }

        await sock.sendMessage(jid, { text: MENU_TEXT });
    }
};
