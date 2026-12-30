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
    name: 'mp4',
    public: true,
    privateOnly: false,

    async run(sock, msg, args) {
        const jid = msg.key.remoteJid;
        const raw = args.join(' ').trim();
        const url = raw ? getUrl(raw) : null;

        try {
            if (raw && !url) {
                await sock.sendMessage(jid, {
                    text: 'MAKER BOT: Usage: .mp4 <url> or reply to a video with .mp4'
                });
                return;
            }

            await withTempDir(async (dir) => {
                let mp4Path;

                if (url) {
                    await runYtDlp([
                        '--no-playlist',
                        '--no-warnings',
                        '-f', 'bestvideo[height<=720][ext=mp4]+bestaudio[ext=m4a]/best[height<=720][ext=mp4]/best[height<=720]/best',
                        '--merge-output-format', 'mp4',
                        '--max-filesize', '80M',
                        '-o', path.join(dir, 'video.%(ext)s'),
                        url
                    ]);
                    mp4Path = await findOutput(dir, 'mp4');
                } else {
                    const source = getMediaSource(msg);
                    if (!source || source.kind === 'image' || source.kind === 'audio') {
                        await sock.sendMessage(jid, {
                            text: 'MAKER BOT: Reply to a video with .mp4, or use .mp4 <url>'
                        });
                        return;
                    }

                    const inputPath = path.join(dir, 'input.bin');
                    const buffer = await downloadSource(sock, source);
                    await fs.writeFile(inputPath, buffer);

                    mp4Path = path.join(dir, 'video.mp4');
                    await runFfmpeg([
                        '-i', inputPath,
                        '-c:v', 'libx264',
                        '-preset', 'veryfast',
                        '-crf', '28',
                        '-pix_fmt', 'yuv420p',
                        '-c:a', 'aac',
                        '-b:a', '128k',
                        '-movflags', '+faststart',
                        mp4Path
                    ]);
                }

                const mp4 = await fs.readFile(mp4Path);
                await sock.sendMessage(jid, {
                    video: mp4,
                    mimetype: 'video/mp4',
                    fileName: 'video.mp4',
                    caption: 'MAKER BOT: MP4 ready. © MAKER'
                });
            });
        } catch (error) {
            log.error('.mp4 failed: ' + (error?.message || error));
            await sock.sendMessage(jid, {
                text: 'MAKER BOT: Failed to create MP4. Check the link or media.'
            });
        }
    }
};
