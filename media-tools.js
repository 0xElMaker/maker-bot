import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { downloadMediaMessage } from '@whiskeysockets/baileys';

export const execFileAsync = promisify(execFile);

export const silentLogger = {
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

export function extractMedia(message) {
    const content = unwrapMessage(message);
    if (!content) return null;

    if (content.imageMessage) {
        return { kind: 'image', media: content.imageMessage };
    }
    if (content.videoMessage) {
        return { kind: 'video', media: content.videoMessage };
    }
    if (content.audioMessage) {
        return { kind: 'audio', media: content.audioMessage };
    }
    if (content.documentMessage) {
        return { kind: 'document', media: content.documentMessage };
    }
    return null;
}

export function getMediaSource(msg) {
    const direct = extractMedia(msg.message);
    if (direct) {
        return { ...direct, message: msg };
    }

    const content = msg.message || {};
    const contextInfo =
        content.extendedTextMessage?.contextInfo ||
        content.imageMessage?.contextInfo ||
        content.videoMessage?.contextInfo ||
        content.documentMessage?.contextInfo ||
        content.audioMessage?.contextInfo;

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

export async function downloadSource(sock, source) {
    return downloadMediaMessage(
        source.message,
        'buffer',
        {},
        {
            logger: silentLogger,
            reuploadRequest: sock.updateMediaMessage
        }
    );
}

export async function withTempDir(fn) {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'maker-media-'));
    try {
        return await fn(dir);
    } finally {
        await fs.rm(dir, { recursive: true, force: true }).catch(() => {});
    }
}

export async function runFfmpeg(args, timeout = 120000) {
    try {
        await execFileAsync('ffmpeg', ['-y', '-loglevel', 'error', ...args], {
            timeout,
            maxBuffer: 10 * 1024 * 1024
        });
    } catch (error) {
        const stderr = error?.stderr ? String(error.stderr).trim() : '';
        throw new Error(stderr || error?.message || 'ffmpeg failed');
    }
}

export async function runYtDlp(args, timeout = 180000) {
    try {
        await execFileAsync('yt-dlp', args, {
            timeout,
            maxBuffer: 10 * 1024 * 1024
        });
    } catch (error) {
        const stderr = error?.stderr ? String(error.stderr).trim() : '';
        const lines = stderr.split('\n').filter(Boolean);
        throw new Error(lines.slice(-3).join(' ') || error?.message || 'yt-dlp failed');
    }
}

export async function findOutput(dir, ext) {
    const entries = await fs.readdir(dir);
    const file = entries.find(e => e.toLowerCase().endsWith('.' + ext));
    if (!file) throw new Error(`No .${ext} file produced`);
    return path.join(dir, file);
}

export function getUrl(raw) {
    try {
        const url = new URL(raw);
        if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
        return url.href;
    } catch {
        return null;
    }
}
