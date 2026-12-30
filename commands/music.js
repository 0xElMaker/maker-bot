import fs from 'node:fs/promises';
import path from 'node:path';
import { log } from '../tui.js';
import {
    execFileAsync,
    findOutput,
    runYtDlp,
    withTempDir
} from '../media-tools.js';

const lastResults = new Map();

const MUSIC_MENU =
`╭─「 🎵 MUSIC MENU 」
│
│  🔎 SEARCH & DOWNLOAD
│   • .music <song name>
│   • .music 1 - 5
│
│  ⚡ HOW IT WORKS
│   1. Search any song or artist
│   2. Pick a result from the menu
│   3. Get the full MP3 file
│
│  💡 EXAMPLES
│   • .music faded alan walker
│   • .music shape of you
│   • .music 2
│
╰─ MAKER BOT ©`;

function formatDuration(seconds) {
    const total = Number(seconds);
    if (!Number.isFinite(total) || total <= 0) return '0:00';
    const mins = Math.floor(total / 60);
    const secs = Math.floor(total % 60).toString().padStart(2, '0');
    return `${mins}:${secs}`;
}

function safeFileName(title) {
    const name = String(title || 'music')
        .replace(/[\\/:*?"<>|]/g, '')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, 80);
    return (name || 'music') + '.mp3';
}

function renderResults(query, results) {
    let text =
        `╭─「 🎧 MUSIC FINDER 」\n` +
        `│\n` +
        `│  🔍 Query: ${query}\n` +
        `│\n`;

    results.forEach((item, i) => {
        text += `│  ${i + 1}. 🎵 ${item.title}\n`;
        text += `│     👤 ${item.channel || 'Unknown'}\n`;
        text += `│     ⏱ ${formatDuration(item.duration)}\n`;
        if (i < results.length - 1) text += `│\n`;
    });

    text +=
        `│\n` +
        `├─ Reply .music 1 - ${results.length} to download another.\n` +
        `│  Downloading #1 automatically...\n` +
        `╰─ © MAKER`;

    return text;
}

async function searchMusic(query) {
    const { stdout } = await execFileAsync(
        'yt-dlp',
        [
            '--no-warnings',
            '--flat-playlist',
            '--dump-single-json',
            `ytsearch5:${query}`
        ],
        {
            timeout: 60000,
            maxBuffer: 20 * 1024 * 1024
        }
    );

    const data = JSON.parse(stdout);
    const entries = Array.isArray(data.entries) ? data.entries : [];

    return entries.filter(e => e && e.id).slice(0, 5).map(e => ({
        id: e.id,
        title: e.title || 'Unknown title',
        channel: e.channel || e.uploader || 'Unknown',
        duration: e.duration,
        url: e.url || `https://www.youtube.com/watch?v=${e.id}`
    }));
}

async function downloadAndSend(sock, jid, item) {
    await withTempDir(async (dir) => {
        await runYtDlp(
            [
                '--no-playlist',
                '--no-warnings',
                '-x',
                '--audio-format', 'mp3',
                '--audio-quality', '0',
                '--max-filesize', '120M',
                '-o', path.join(dir, 'audio.%(ext)s'),
                item.url
            ],
            240000
        );

        const mp3Path = await findOutput(dir, 'mp3');
        const mp3 = await fs.readFile(mp3Path);

        await sock.sendMessage(jid, {
            document: mp3,
            mimetype: 'audio/mpeg',
            fileName: safeFileName(item.title),
            caption:
                `╭─「 🎵 DOWNLOAD COMPLETE 」\n` +
                `│\n` +
                `│  🎵 ${item.title}\n` +
                `│  👤 ${item.channel || 'Unknown'}\n` +
                `│  ⏱ ${formatDuration(item.duration)}\n` +
                `│  📁 MP3 • Full Audio\n` +
                `│\n` +
                `╰─ MAKER BOT ©`
        });
    });
}

export default {
    name: 'music',
    public: true,
    privateOnly: false,

    async run(sock, msg, args) {
        const jid = msg.key.remoteJid;
        const query = args.join(' ').trim();

        if (!query) {
            await sock.sendMessage(jid, { text: MUSIC_MENU });
            return;
        }

        const cached = lastResults.get(jid);
        if (/^[1-5]$/.test(query) && cached?.length) {
            const index = Number.parseInt(query, 10) - 1;
            const pick = cached[index];

            if (!pick) {
                await sock.sendMessage(jid, {
                    text: `MAKER BOT: Choose a number between 1 and ${cached.length}.`
                });
                return;
            }

            try {
                await sock.sendMessage(jid, {
                    text: `MAKER BOT: Downloading "${pick.title}" in full MP3...`
                });
                await downloadAndSend(sock, jid, pick);
            } catch (error) {
                log.error('.music download failed: ' + (error?.message || error));
                await sock.sendMessage(jid, {
                    text: 'MAKER BOT: Failed to download that song. Try another result.'
                });
            }
            return;
        }

        try {
            const results = await searchMusic(query);

            if (!results.length) {
                await sock.sendMessage(jid, {
                    text: `MAKER BOT: No music found for "${query}".`
                });
                return;
            }

            lastResults.set(jid, results);
            await sock.sendMessage(jid, { text: renderResults(query, results) });

            try {
                await downloadAndSend(sock, jid, results[0]);
            } catch (error) {
                log.error('.music auto-download failed: ' + (error?.message || error));
                await sock.sendMessage(jid, {
                    text: 'MAKER BOT: Search worked, but the MP3 download failed. Pick another result with .music 2'
                });
            }
        } catch (error) {
            log.error('.music failed: ' + (error?.message || error));
            await sock.sendMessage(jid, {
                text: 'MAKER BOT: Music search failed. Try again with a different song name.'
            });
        }
    }
};
