import fs from 'node:fs/promises';
import path from 'node:path';
import { log } from '../tui.js';
import {
    downloadSource,
    findOutput,
    getMediaSource,
    getUrl,
    runFfmpeg,
    runYtDlp,
    withTempDir
} from '../media-tools.js';

export default {
    name: 'mp3',
    public: true,
    privateOnly: false,

    async run(sock, msg, args) {
        const jid = msg.key.remoteJid;
        const raw = args.join(' ').trim();
        const url = raw ? getUrl(raw) : null;

        try {
            if (raw && !url) {
                await sock.sendMessage(jid, {
                    text: 'MAKER BOT: Usage: .mp3 <url> or reply to a video/audio with .mp3'
                });
                return;
            }

            await withTempDir(async (dir) => {
                let mp3Path;

                if (url) {
                    await runYtDlp([
                        '--no-playlist',
                        '--no-warnings',
                        '-x',
                        '--audio-format', 'mp3',
                        '--audio-quality', '0',
                        '--max-filesize', '80M',
                        '-o', path.join(dir, 'audio.%(ext)s'),
                        url
                    ]);
                    mp3Path = await findOutput(dir, 'mp3');
                } else {
                    const source = getMediaSource(msg);
                    if (!source || source.kind === 'image') {
                        await sock.sendMessage(jid, {
                            text: 'MAKER BOT: Reply to a video/audio with .mp3, or use .mp3 <url>'
                        });
                        return;
                    }

                    const inputPath = path.join(dir, 'input.bin');
                    const buffer = await downloadSource(sock, source);
                    await fs.writeFile(inputPath, buffer);

                    mp3Path = path.join(dir, 'audio.mp3');
                    await runFfmpeg([
                        '-i', inputPath,
                        '-vn',
                        '-ac', '2',
                        '-ar', '44100',
                        '-c:a', 'libmp3lame',
                        '-b:a', '192k',
                        mp3Path
                    ]);
                }

                const mp3 = await fs.readFile(mp3Path);
                await sock.sendMessage(jid, {
                    document: mp3,
                    mimetype: 'audio/mpeg',
                    fileName: 'audio.mp3',
                    caption: 'MAKER BOT: MP3 ready. © MAKER'
                });
            });
        } catch (error) {
            log.error('.mp3 failed: ' + (error?.message || error));
            await sock.sendMessage(jid, {
                text: 'MAKER BOT: Failed to create MP3. Check the link or media.'
            });
        }
    }
};
