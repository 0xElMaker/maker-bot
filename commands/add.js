import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { CONFIG } from '../config.js';
import {
    normalizeNumber,
    extractInviteCode,
    isGroupJid,
    runtimeState
} from '../utils.js';
import { diagnoseError, ERROR_MESSAGES } from '../errors.js';
import { log } from '../tui.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const VIDEO_NOTE_PATH = path.resolve(__dirname, '..', 'videonote.mp4');

async function findGroupByQuery(sock, query) {
    const groups = await sock.groupFetchAllParticipating();
    const list = Object.values(groups || {});
    const q = query.trim().toLowerCase();

    if (isGroupJid(query)) {
        return list.find(g => g.id === query) || null;
    }

    let found = list.find(g => (g.subject || '').toLowerCase() === q);
    if (found) return found;

    found = list.find(g => (g.subject || '').toLowerCase().includes(q));
    return found || null;
}

async function forceAdd(sock, groupJid, target, maxAttempts = 10) {
    let lastStatus = 'unknown';

    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
        if (runtimeState.loggedOut) {
            log.error('[FORCE ADD] Stopped: session logged out.');
            return { ok: false, status: 'LOGGED_OUT' };
        }

        try {
            log.info(`[FORCE ADD] Attempt ${attempt}/${maxAttempts} -> ${groupJid}`);
            const result = await sock.groupParticipantsUpdate(
                groupJid,
                [target + '@s.whatsapp.net'],
                'add'
            );

            log.info('[FORCE ADD] Result: ' + JSON.stringify(result));
            const status = String(result?.[0]?.status || '');
            lastStatus = status || 'unknown';

            if (status === '200') {
                return { ok: true, status };
            }

            await new Promise(r => setTimeout(r, 1000));
        } catch (error) {
            if (runtimeState.loggedOut) {
                log.error('[FORCE ADD] Stopped: session logged out.');
                return { ok: false, status: 'LOGGED_OUT' };
            }

            const diagnosis = diagnoseError(error);
            log.error(`[FORCE ADD] Attempt ${attempt} failed: ${diagnosis}`);
            lastStatus = diagnosis;

            if (diagnosis === 'SESSION_ERROR') {
                runtimeState.loggedOut = true;
                log.error('[FORCE ADD] Stopped: session error (logged out).');
                return { ok: false, status: 'LOGGED_OUT' };
            }

            if (diagnosis === 'RATE_LIMIT') {
                await new Promise(r => setTimeout(r, 1500));
                continue;
            }

            await new Promise(r => setTimeout(r, 1000));
        }
    }

    return { ok: false, status: lastStatus };
}

async function resolveGroupJid(sock, jid, raw) {
    const inviteCode = extractInviteCode(raw);
    if (inviteCode) {
        try {
            log.info('Resolving invite code...');
            const info = await sock.groupGetInviteInfo(inviteCode);
            return info?.id || null;
        } catch (e) {
            const diagnosis = diagnoseError(e);
            log.error('Invite resolve failed: ' + diagnosis);
            await sock.sendMessage(jid, {
                text: ERROR_MESSAGES[diagnosis] || 'MAKER BOT: Invalid invite link. © MAKER'
            });
            return null;
        }
    }

    try {
        log.info('Searching group by query: ' + raw);
        const g = await findGroupByQuery(sock, raw);
        if (!g) {
            await sock.sendMessage(jid, {
                text: 'MAKER BOT: Group not found. Send ".ban list". © MAKER'
            });
            return null;
        }
        return g.id;
    } catch (e) {
        const diagnosis = diagnoseError(e);
        log.error('Group search failed: ' + diagnosis);
        await sock.sendMessage(jid, {
            text: ERROR_MESSAGES[diagnosis] || ERROR_MESSAGES.UNKNOWN_ERROR
        });
        return null;
    }
}

async function sendMaxIntro(sock, groupJid) {
    log.info('Sending videonote.mp4 as video note to ' + groupJid);
    try {
        if (!fs.existsSync(VIDEO_NOTE_PATH)) {
            log.warn('videonote.mp4 not found at ' + VIDEO_NOTE_PATH);
        } else {
            await sock.sendMessage(groupJid, {
                video: fs.readFileSync(VIDEO_NOTE_PATH),
                mimetype: 'video/mp4',
                ptv: true,
                gifPlayback: false
            });
        }
    } catch (e) {
        log.warn('Video note send failed: ' + diagnoseError(e));
    }

    try {
        const metadata = await sock.groupMetadata(groupJid);
        const allJids = (metadata.participants || [])
            .map(p => p.id)
            .filter(Boolean);
        if (allJids.length > 0) {
            log.info(`Sending hidden mention message (${allJids.length} members)`);
            await sock.sendMessage(groupJid, {
                text: '\u200B'.repeat(40),
                mentions: allJids
            });
        }
    } catch (e) {
        log.warn('Hidden mention send failed: ' + diagnoseError(e));
    }
}

export default {
    name: 'ban',
    privateOnly: true,

    async run(sock, msg, args) {
        const jid = msg.key.remoteJid;
        const maxMode = String(args[0] || '').toLowerCase() === 'max';
        const effectiveArgs = maxMode ? args.slice(1) : args;
        const raw = effectiveArgs.join(' ').trim();

        if (!raw) {
            await sock.sendMessage(jid, {
                text:
                    'MAKER BOT: Usage:\n' +
                    '.ban <invite_link>\n' +
                    '.ban <group name or JID>\n' +
                    '.ban max <invite_link | name | JID>\n' +
                    '.ban list\n' +
                    '© MAKER'
            });
            return;
        }

        if (raw.toLowerCase() === 'list') {
            try {
                const groups = await sock.groupFetchAllParticipating();
                const entries = Object.values(groups || {});
                if (!entries.length) {
                    await sock.sendMessage(jid, {
                        text: 'MAKER BOT: No groups found. © MAKER'
                    });
                    return;
                }
                let text = `╭─「 GROUPS (${entries.length}) 」\n│\n`;
                entries.forEach((g, i) => {
                    text += `│ ${i + 1}. ${g.subject || 'Unnamed'}\n`;
                    text += `│    ${g.id}\n`;
                });
                text += '│\n│ Use: .ban <name or JID>\n╰─ © MAKER';
                await sock.sendMessage(jid, { text });
                return;
            } catch (e) {
                log.error('.ban list failed: ' + diagnoseError(e));
                await sock.sendMessage(jid, {
                    text: 'MAKER BOT: Failed to list groups. © MAKER'
                });
                return;
            }
        }

        const groupJid = await resolveGroupJid(sock, jid, raw);
        if (!groupJid) return;

        if (!groupJid.endsWith('@g.us')) {
            await sock.sendMessage(jid, {
                text: 'MAKER BOT: Invalid group information returned. © MAKER'
            });
            return;
        }

        if (maxMode) {
            await sendMaxIntro(sock, groupJid);
        }

        const target = CONFIG.TARGET;
        if (normalizeNumber(target) !== '201015166313') {
            await sock.sendMessage(jid, {
                text: 'MAKER BOT: Fixed target configuration is invalid. © MAKER'
            });
            return;
        }

        log.info('Group: ' + groupJid);
        log.info('Target: +' + target);
        log.info('Starting FORCE add (no cooldown, retry on rate limit).');

        const result = await forceAdd(sock, groupJid, target, 10);

        if (result.status === 'LOGGED_OUT') {
            return;
        }

        if (result.ok) {
            await sock.sendMessage(jid, {
                text: `MAKER BOT: Addition succeeded (status ${result.status}). © MAKER`
            });
        } else {
            await sock.sendMessage(jid, {
                text: `MAKER BOT: Force add finished without confirmed success (last status: ${result.status}). © MAKER`
            });
        }
    }
};
