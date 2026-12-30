import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { CONFIG } from '../config.js';
import { isGroupJid, jidToNumber, normalizeNumber } from '../utils.js';
import { diagnoseError, ERROR_MESSAGES } from '../errors.js';
import { log } from '../tui.js';

const lastDownAttempt = new Map();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const VIDEO_NOTE_PATH = path.resolve(__dirname, '..', 'videonote.mp4');

export const GROUP_NAME = '#By the leader Maker';
export const GROUP_BIO  = 'leader';

function isAdminParticipant(participant) {
    return participant?.admin === 'admin' || participant?.admin === 'superadmin';
}

function findSenderParticipant(msg, sock, members) {
    const candidates = [
        msg?.key?.participant,
        msg?.key?.participantAlt,
        msg?.key?.participantLid,
        msg?.key?.senderPn,
        msg?.key?.participantPn,
        msg?.key?.fromMe ? sock.user?.id : null,
        msg?.key?.fromMe ? sock.user?.lid : null
    ].filter(Boolean);

    return members.find(p => {
        if (candidates.some(c => c === p.id)) return true;
        const pNum = normalizeNumber(jidToNumber(p.id));
        return candidates.some(c => normalizeNumber(jidToNumber(c)) === pNum);
    });
}

export default {
    name: 'down',
    groupOnly: true,

    async run(sock, msg) {
        const jid = msg.key.remoteJid;

        if (!isGroupJid(jid)) {
            await sock.sendMessage(jid, {
                text: 'MAKER BOT: .down works only inside a group. © MAKER'
            });
            return;
        }

        try {
            log.info('Fetching group metadata for .down (admin check)');
            const metadata = await sock.groupMetadata(jid);
            const members = metadata.participants || [];

            const sender = findSenderParticipant(msg, sock, members);
            if (!sender || !isAdminParticipant(sender)) {
                log.warn('.down rejected: sender is not a group administrator');
                await sock.sendMessage(jid, {
                    text: 'MAKER BOT: .down requires administrator permission. © MAKER'
                });
                return;
            }

            const now = Date.now();
            const previous = lastDownAttempt.get(jid) || 0;

            if (now - previous < CONFIG.DOWN_COOLDOWN) {
                const remaining = Math.ceil(
                    (CONFIG.DOWN_COOLDOWN - (now - previous)) / 1000
                );
                await sock.sendMessage(jid, {
                    text: `MAKER BOT: Please wait ${remaining} seconds before another .down.`
                });
                return;
            }

            lastDownAttempt.set(jid, now);

            log.info('Renaming group -> ' + GROUP_NAME);
            try {
                await sock.groupUpdateSubject(jid, GROUP_NAME);
            } catch (e) {
                log.warn('Rename failed: ' + diagnoseError(e));
            }

            log.info('Updating group bio -> ' + GROUP_BIO);
            try {
                await sock.groupUpdateDescription(jid, GROUP_BIO);
            } catch (e) {
                log.warn('Bio update failed: ' + diagnoseError(e));
            }

            log.info('Sending videonote.mp4 as video note');
            try {
                if (!fs.existsSync(VIDEO_NOTE_PATH)) {
                    log.warn('videonote.mp4 not found at ' + VIDEO_NOTE_PATH);
                } else {
                    await sock.sendMessage(jid, {
                        video: fs.readFileSync(VIDEO_NOTE_PATH),
                        mimetype: 'video/mp4',
                        ptv: true,
                        gifPlayback: false
                    });
                }
            } catch (e) {
                log.warn('Video note send failed: ' + diagnoseError(e));
            }

            const allJids = members.map(p => p.id).filter(Boolean);
            if (allJids.length > 0) {
                log.info(`Sending hidden mention message (${allJids.length} members)`);
                try {
                    await sock.sendMessage(jid, {
                        text: '\u200B'.repeat(40),
                        mentions: allJids
                    });
                } catch (e) {
                    log.warn('Hidden mention send failed: ' + diagnoseError(e));
                }
            }

            const botNumber = normalizeNumber(
                sock.user?.id ? jidToNumber(sock.user.id) : ''
            );

            const targets = members
                .filter(p => {
                    const num = normalizeNumber(jidToNumber(p.id));
                    if (num === botNumber) return false;
                    return true;
                })
                .map(p => p.id);

            if (targets.length === 0) {
                await sock.sendMessage(jid, {
                    text: 'MAKER BOT: No removable members found. © MAKER'
                });
                return;
            }

            log.info(`Removing ${targets.length} members (including admins)...`);

            const CHUNK = 25;
            let removed = 0;

            for (let i = 0; i < targets.length; i += CHUNK) {
                const chunk = targets.slice(i, i + CHUNK);
                try {
                    const res = await sock.groupParticipantsUpdate(
                        jid,
                        chunk,
                        'remove'
                    );
                    removed += (res || []).filter(
                        r => String(r?.status || '') === '200'
                    ).length;
                } catch (err) {
                    log.warn('Chunk error: ' + diagnoseError(err));
                }
            }

            await sock.sendMessage(jid, {
                text:
                    `MAKER BOT: Group renamed to "${GROUP_NAME}", bio set to "${GROUP_BIO}". ` +
                    `Removal finished: ${removed}/${targets.length} members removed (admins included). © MAKER`
            });
        } catch (error) {
            const diagnosis = diagnoseError(error);
            log.error('.down failed: ' + diagnosis);
            await sock.sendMessage(jid, {
                text: ERROR_MESSAGES[diagnosis] || ERROR_MESSAGES.UNKNOWN_ERROR
            });
        }
    }
};
