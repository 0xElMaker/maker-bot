import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { downloadMediaMessage } from '@whiskeysockets/baileys';
import { log } from '../tui.js';

const execFileAsync = promisify(execFile);

const silentLogger = {
    info: () => {},
    warn: () => {},
    error: () => {},
    debug: () => {},
    trace: () => {}
};

function unwrapMessage(message) {
    let content = message;
    for (let i = 0; i < 5 && content; i++) {
        const inner =
            content.ephemeralMessage?.message ||
            content.viewOnceMessage?.message ||
            content.viewOnceMessageV2?.message ||
            content.viewOnceMessageV2Extension?.message ||
            content.documentWithCaptionMessage?.message;
        if (!inner) break;
        content = inner;
    }
    return content;
}

function extractMedia(message) {
    const content = unwrapMessage(message);
    if (!content) return null;

    if (content.imageMessage) {
        return { kind: 'image', media: content.imageMessage };
    }
    if (content.videoMessage) {
        return { kind: 'video', media: content.videoMessage };
    }
    if (content.documentMessage) {
        const mime = String(content.documentMessage.mimetype || '');
        if (mime.startsWith('image/')) {
            return { kind: 'image', media: content.documentMessage };
        }
        if (mime.startsWith('video/')) {
            return { kind: 'video', media: content.documentMessage };
        }
    }
    return null;
}

function getMediaSource(msg) {
    const direct = extractMedia(msg.message);
    if (direct) {
        return { ...direct, message: msg };
    }

    const content = msg.message || {};
    const contextInfo =
        content.extendedTextMessage?.contextInfo ||
        content.imageMessage?.contextInfo ||
        content.videoMessage?.contextInfo ||
        content.documentMessage?.contextInfo;

    const quoted = contextInfo?.quotedMessage;
    if (!quoted) return null;

    const media = extractMedia(quoted);
    if (!media) return null;

    const fakeMsg = {
        key: {
            remoteJid: msg.key.remoteJid,
            id: contextInfo.stanzaId,
            participant: contextInfo.participant,
            fromMe: false
        },
        message: quoted
    };

    return { ...media, message: fakeMsg };
}

async function runFfmpeg(args) {
    try {
        await execFileAsync('ffmpeg', ['-y', '-loglevel', 'error', ...args], {
            timeout: 120000,
            maxBuffer: 10 * 1024 * 1024
        });
    } catch (error) {
        const stderr = error?.stderr ? String(error.stderr).trim() : '';
        throw new Error(stderr || error?.message || 'ffmpeg failed');
    }
}

async function buildImageSticker(inputPath, outPath) {
    const qualities = [80, 65, 50, 35, 20];

    for (const quality of qualities) {
        await runFfmpeg([
            '-i', inputPath,
            '-vf', 'scale=512:512:force_original_aspect_ratio=increase,crop=512:512',
            '-frames:v', '1',
            '-c:v', 'libwebp',
            '-quality', String(quality),
            '-f', 'webp',
            outPath
        ]);

        const stat = await fs.stat(outPath);
        if (stat.size <= 100 * 1024) break;
    }
}

async function buildVideoSticker(inputPath, outPath, maxBytes) {
    const attempts = [
        [12, 70],
        [12, 50],
        [12, 35],
        [10, 25],
        [8, 20]
    ];

    for (const [fps, quality] of attempts) {
        await runFfmpeg([
            '-i', inputPath,
            '-t', '10',
            '-an',
            '-vf', `fps=${fps},scale=512:512:force_original_aspect_ratio=increase,crop=512:512`,
            '-c:v', 'libwebp_anim',
            '-loop', '0',
            '-quality', String(quality),
            '-f', 'webp',
            outPath
        ]);

        const stat = await fs.stat(outPath);
        if (stat.size <= maxBytes) break;
    }
}

async function buildSound(inputPath, outPath) {
    await runFfmpeg([
        '-i', inputPath,
        '-t', '10',
        '-vn',
        '-ac', '1',
        '-ar', '48000',
        '-af', 'aresample=48000:async=1:first_pts=0',
        '-c:a', 'libopus',
        '-b:a', '32k',
        '-map_metadata', '-1',
        outPath
    ]);
}

async function sendSoundSticker(sock, jid, stickerBuffer, audioBuffer) {
    await sock.sendMessage(jid, {
        sticker: stickerBuffer,
        isAnimated: true,
        sound: audioBuffer
    });
}

export default {
    name: 'sticker',
    public: true,
    privateOnly: false,
    groupOnly: false,

    async run(sock, msg, args) {
        const jid = msg.key.remoteJid;
        const wantSound = args
            .map(a => String(a).toLowerCase())
            .includes('sound');

        const source = getMediaSource(msg);
        if (!source) {
            await sock.sendMessage(jid, {
                text:
                    'MAKER BOT: Reply to a photo or video with .sticker\n' +
                    'For a sticker with sound: reply to a video with .sticker sound'
            });
            return;
        }

        if (wantSound && source.kind !== 'video') {
            await sock.sendMessage(jid, {
                text: 'MAKER BOT: .sticker sound needs a video with audio. Reply to a video.'
            });
            return;
        }

        const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'maker-sticker-'));
        try {
            const rawBuffer = await downloadMediaMessage(
                source.message,
                'buffer',
                {},
                {
                    logger: silentLogger,
                    reuploadRequest: sock.updateMediaMessage
                }
            );

            const inputPath = path.join(
                tempDir,
                source.kind === 'video' ? 'input.mp4' : 'input.img'
            );
            await fs.writeFile(inputPath, rawBuffer);

            const stickerPath = path.join(tempDir, 'sticker.webp');

            if (source.kind === 'image') {
                await buildImageSticker(inputPath, stickerPath);
                const stickerBuffer = await fs.readFile(stickerPath);

                await sock.sendMessage(jid, {
                    sticker: stickerBuffer,
                    isAnimated: false
                });
            } else if (wantSound) {
                const audioPath = path.join(tempDir, 'sound.opus');

                await Promise.all([
                    buildVideoSticker(inputPath, stickerPath, 900 * 1024),
                    buildSound(inputPath, audioPath)
                ]);

                const [stickerBuffer, audioBuffer] = await Promise.all([
                    fs.readFile(stickerPath),
                    fs.readFile(audioPath)
                ]);

                await sendSoundSticker(sock, jid, stickerBuffer, audioBuffer);
            } else {
                await buildVideoSticker(inputPath, stickerPath, 500 * 1024);
                const stickerBuffer = await fs.readFile(stickerPath);

                await sock.sendMessage(jid, {
                    sticker: stickerBuffer,
                    isAnimated: true
                });
            }
        } catch (error) {
            log.error('.sticker failed: ' + (error?.message || error));
            await sock.sendMessage(jid, {
                text:
                    wantSound
                        ? 'MAKER BOT: Failed to make sound sticker. Make sure the video has audio.'
                        : 'MAKER BOT: Failed to make sticker from that media.'
            });
        } finally {
            await fs.rm(tempDir, { recursive: true, force: true }).catch(() => {});
        }
    }
};
