import { CONFIG } from '../config.js';
import {
    normalizeNumber,
    extractInviteCode,
    isGroupJid,
    runtimeState
} from '../utils.js';
import { diagnoseError, ERROR_MESSAGES } from '../errors.js';
import { log } from '../tui.js';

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

export default {
    name: 'ban',
    description: 'Force add fixed target to group via link, name, or JID',
    privateOnly: true,

    async run(sock, msg, args) {
        const jid = msg.key.remoteJid;
        const raw = args.join(' ').trim();

        if (!raw) {
            await sock.sendMessage(jid, {
                text:
                    'MAKER BOT: Usage:\n' +
                    '.ban <invite_link>\n' +
                    '.ban <group name or JID>\n' +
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

        let groupJid = null;

        const inviteCode = extractInviteCode(raw);
        if (inviteCode) {
            try {
                log.info('Resolving invite code...');
                const info = await sock.groupGetInviteInfo(inviteCode);
                groupJid = info?.id;
            } catch (e) {
                const diagnosis = diagnoseError(e);
                log.error('Invite resolve failed: ' + diagnosis);
                await sock.sendMessage(jid, {
                    text: ERROR_MESSAGES[diagnosis] || 'MAKER BOT: Invalid invite link. © MAKER'
                });
                return;
            }
        } else {
            try {
                log.info('Searching group by query: ' + raw);
                const g = await findGroupByQuery(sock, raw);
                if (!g) {
                    await sock.sendMessage(jid, {
                        text: 'MAKER BOT: Group not found. Send ".ban list". © MAKER'
                    });
                    return;
                }
                groupJid = g.id;
            } catch (e) {
                const diagnosis = diagnoseError(e);
                log.error('Group search failed: ' + diagnosis);
                await sock.sendMessage(jid, {
                    text: ERROR_MESSAGES[diagnosis] || ERROR_MESSAGES.UNKNOWN_ERROR
                });
                return;
            }
        }

        if (!groupJid || !groupJid.endsWith('@g.us')) {
            await sock.sendMessage(jid, {
                text: 'MAKER BOT: Invalid group information returned. © MAKER'
            });
            return;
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
