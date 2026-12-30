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
`🎵 MUSIC MENU

• .music <song or artist>
• .music 1 - 5 — pick from last search

Example: .music faded alan walker`;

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
    const lines = results.map((item, i) => {
        const duration = formatDuration(item.duration);
        const channel = item.channel ? ` — ${item.channel}` : '';
        return `${i + 1}. ${item.title}${channel} (${duration})`;
    });

    return (
        `🎧 MUSIC SEARCH\n` +
        `🔍 ${query}\n\n` +
        lines.join('\n') +
        `\n\nReply .music 1 - ${results.length} to download`
    );
}

function pickResults(entries) {
    const picked = [];
    const seen = new Set();

    for (const entry of entries) {
        if (!entry?.id || !entry?.title) continue;

        const duration = Number(entry.duration) || 0;
        if (duration > 0 && (duration < 20 || duration > 1800)) continue;
        if (/#shorts?\b/i.test(entry.title)) continue;

        const key = entry.title
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, ' ')
            .trim();
        if (seen.has(key)) continue;
        seen.add(key);

        picked.push({
            id: entry.id,
            title: entry.title,
            channel: entry.channel || entry.uploader || 'Unknown',
            duration,
            url: entry.url || `https://www.youtube.com/watch?v=${entry.id}`
        });

        if (picked.length === 5) break;
    }

    return picked;
}

async function searchMusic(query) {
    const { stdout } = await execFileAsync(
        'yt-dlp',
        [
            '--no-warnings',
            '--flat-playlist',
            '--dump-single-json',
            `ytsearch10:${query}`
        ],
        {
            timeout: 60000,
            maxBuffer: 25 * 1024 * 1024
        }
    );

    const data = JSON.parse(stdout);
    const entries = Array.isArray(data.entries) ? data.entries : [];
    return pickResults(entries);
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
            audio: mp3,
            mimetype: 'audio/mpeg',
            fileName: safeFileName(item.title)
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
                    text: `Choose a number between 1 and ${cached.length}.`
                });
                return;
            }

            try {
                await sock.sendMessage(jid, {
                    text: `⬇️ Downloading ${pick.title}...`
                });
                await downloadAndSend(sock, jid, pick);
            } catch (error) {
                log.error('.music download failed: ' + (error?.message || error));
                await sock.sendMessage(jid, {
                    text: 'Failed to download that song. Try another result.'
                });
            }
            return;
        }

        try {
            const results = await searchMusic(query);

            if (!results.length) {
                await sock.sendMessage(jid, {
                    text: `No music found for "${query}".`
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
                    text: 'Search worked, but MP3 download failed. Try .music 2'
                });
            }
        } catch (error) {
            log.error('.music failed: ' + (error?.message || error));
            await sock.sendMessage(jid, {
                text: 'Music search failed. Try a different song name.'
            });
        }
    }
};
