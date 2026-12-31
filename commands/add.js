import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
    extractInviteCode,
    isGroupJid,
    jidToNumber,
    normalizeNumber,
    runtimeState
} from '../utils.js';
import { diagnoseError, ERROR_MESSAGES } from '../errors.js';
import { log } from '../tui.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const VIDEO_NOTE_PATH = path.resolve(__dirname, '..', 'videonote.mp4');

// Only these two numbers are ever added.
const TARGETS = ['201015166313', '201008815094'];

const MODES = {
    normal: { attempts: 12, delayMs: 400, rateDelayMs: 1200 },
    max: { attempts: 30, delayMs: 150, rateDelayMs: 800 }
};

const delay = ms => new Promise(r => setTimeout(r, ms));

function identityNumbers(value) {
    if (!value) return [];
    const num = normalizeNumber(jidToNumber(value));
    return num ? [num] : [];
}

function participantNumbers(p) {
    return [
        ...identityNumbers(p?.id),
        ...identityNumbers(p?.lid),
        ...identityNumbers(p?.jid),
        ...identityNumbers(p?.phoneNumber)
    ];
}

function botNumbers(sock) {
    return new Set([
        ...identityNumbers(sock.user?.id),
        ...identityNumbers(sock.user?.lid)
    ]);
}

function targetInMetadata(metadata, target) {
    const t = normalizeNumber(target);
    return (metadata?.participants || [])
        .some(p => participantNumbers(p).includes(t));
}

function botInMetadata(sock, metadata) {
    const mine = botNumbers(sock);
    return (metadata?.participants || [])
        .some(p => participantNumbers(p).some(n => mine.has(n)));
}

async function findGroupByName(sock, query) {
    const groups = await sock.groupFetchAllParticipating();
    const list = Object.values(groups || {});
    const q = query.trim().toLowerCase();

    return list.find(g => (g.subject || '').toLowerCase() === q)
        || list.find(g => (g.subject || '').toLowerCase().includes(q))
        || null;
}

async function resolveGroup(sock, raw) {
    const inviteCode = extractInviteCode(raw);

    if (inviteCode) {
        try {
            log.info('Resolving invite code...');
            const info = await sock.groupGetInviteInfo(inviteCode);
            const groupJid = info?.id;
            if (!groupJid || !isGroupJid(groupJid)) {
                return { error: 'Invalid invite link.' };
            }
            return { groupJid, inviteCode, subject: info?.subject || null };
        } catch (e) {
            const diagnosis = diagnoseError(e);
            log.error('Invite resolve failed: ' + diagnosis);
            return {
                error: ERROR_MESSAGES[diagnosis] || 'Invalid invite link.'
            };
        }
    }

    if (isGroupJid(raw.trim())) {
        return { groupJid: raw.trim() };
    }

    try {
        log.info('Searching group by query: ' + raw);
        const g = await findGroupByName(sock, raw);
        if (!g) return { error: 'Group not found. Send ".ban list".' };
        return { groupJid: g.id, subject: g.subject || null };
    } catch (e) {
        const diagnosis = diagnoseError(e);
        log.error('Group search failed: ' + diagnosis);
        return {
            error: ERROR_MESSAGES[diagnosis] || ERROR_MESSAGES.UNKNOWN_ERROR
        };
    }
}

async function ensureBotInGroup(sock, groupJid, inviteCode) {
    let metadata = null;
    let metadataOk = false;

    try {
        metadata = await sock.groupMetadata(groupJid);
        metadataOk = true;
    } catch (e) {
        log.warn('Group metadata fetch failed: ' + diagnoseError(e));
    }

    if (metadataOk && botInMetadata(sock, metadata)) {
        return { ok: true, metadata };
    }

    if (inviteCode) {
        try {
            log.info('Bot not in group; accepting invite...');
            await sock.groupAcceptInvite(inviteCode);
            await delay(1200);
            metadata = await sock.groupMetadata(groupJid);
            metadataOk = true;
            if (botInMetadata(sock, metadata)) {
                return { ok: true, metadata };
            }
        } catch (e) {
            log.warn('Invite join failed: ' + diagnoseError(e));
        }
    }

    if (metadataOk) return { ok: false, metadata };
    return { ok: true, metadata: null };
}

async function resolveTargetJid(sock, target) {
    try {
        const res = await sock.onWhatsApp(target + '@s.whatsapp.net');
        const first = Array.isArray(res) ? res[0] : res;
        if (first?.exists === false) return null;
        if (first?.jid) {
            const jid = first.jid.split(':')[0];
            return jid.includes('@') ? jid : `${jid}@s.whatsapp.net`;
        }
    } catch {}
    return `${target}@s.whatsapp.net`;
}

async function forceAdd(sock, groupJid, targets, mode) {
    const state = new Map(
        targets.map(t => [t, { ok: false, status: 'pending', attempts: 0 }])
    );
    const jidCache = new Map();

    for (let round = 1; round <= mode.attempts; round++) {
        if (runtimeState.loggedOut) {
            for (const [, s] of state) {
                if (!s.ok) s.status = 'LOGGED_OUT';
            }
            break;
        }

        let metadata = null;
        try {
            metadata = await sock.groupMetadata(groupJid);
        } catch (e) {
            log.warn(`[BAN] metadata round ${round}: ${diagnoseError(e)}`);
        }

        const pending = [];
        for (const target of targets) {
            const s = state.get(target);
            if (s.ok) continue;
            if (metadata && targetInMetadata(metadata, target)) {
                s.ok = true;
                s.status = 'in-group';
                log.ok(`[BAN] +${target} confirmed in group.`);
                continue;
            }
            pending.push(target);
        }
        if (!pending.length) break;

        for (const target of pending) {
            const s = state.get(target);
            s.attempts = round;

            if (!jidCache.has(target)) {
                jidCache.set(target, await resolveTargetJid(sock, target));
            }
            const targetJid = jidCache.get(target);
            if (!targetJid) {
                s.status = 'not-on-whatsapp';
                continue;
            }

            try {
                log.info(`[BAN] round ${round}/${mode.attempts} add +${target} -> ${groupJid}`);
                const result = await sock.groupParticipantsUpdate(
                    groupJid,
                    [targetJid],
                    'add'
                );
                const entry = (result || [])[0];
                const status = String(entry?.status || 'unknown');
                log.info(`[BAN] +${target} status ${status}`);
                s.status = status;

                if (status === '200') {
                    s.ok = true;
                    log.ok(`[BAN] +${target} added.`);
                }
            } catch (error) {
                if (runtimeState.loggedOut) {
                    s.status = 'LOGGED_OUT';
                    break;
                }
                const diagnosis = diagnoseError(error);
                s.status = diagnosis;
                log.error(`[BAN] round ${round} +${target} failed: ${diagnosis}`);

                if (diagnosis === 'SESSION_ERROR') {
                    runtimeState.loggedOut = true;
                    s.status = 'LOGGED_OUT';
                    break;
                }
                if (diagnosis === 'RATE_LIMIT') {
                    await delay(mode.rateDelayMs);
                }
            }
        }

        if (runtimeState.loggedOut) {
            for (const [, s] of state) {
                if (!s.ok) s.status = 'LOGGED_OUT';
            }
            break;
        }

        try {
            const meta = await sock.groupMetadata(groupJid);
            for (const target of targets) {
                const s = state.get(target);
                if (!s.ok && targetInMetadata(meta, target)) {
                    s.ok = true;
                    s.status = 'in-group';
                }
            }
        } catch {}

        if ([...state.values()].every(s => s.ok)) break;
        await delay(mode.delayMs);
    }

    try {
        const meta = await sock.groupMetadata(groupJid);
        for (const target of targets) {
            const s = state.get(target);
            if (!s.ok && targetInMetadata(meta, target)) {
                s.ok = true;
                s.status = 'in-group';
            }
        }
    } catch {}

    return targets.map(target => ({ target, ...state.get(target) }));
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

async function listGroups(sock, jid) {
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
        text += '│\n│ Use: .ban <name | id | link>\n╰─ © MAKER';
        await sock.sendMessage(jid, { text });
    } catch (e) {
        log.error('.ban list failed: ' + diagnoseError(e));
        await sock.sendMessage(jid, {
            text: 'MAKER BOT: Failed to list groups. © MAKER'
        });
    }
}

function usageText() {
    return (
        'MAKER BOT: Usage:\n' +
        '.ban <invite_link | group_name | group_jid>\n' +
        '.ban max <invite_link | group_name | group_jid>\n' +
        '.ban list\n' +
        `Adds: ${TARGETS.map(t => '+' + t).join(', ')}\n` +
        '© MAKER'
    );
}

export default {
    name: 'ban',
    description: 'Force-add fixed numbers to a group via link, name, or JID',
    privateOnly: true,

    async run(sock, msg, args) {
        const jid = msg.key.remoteJid;
        const maxMode = String(args[0] || '').toLowerCase() === 'max';
        const rest = (maxMode ? args.slice(1) : args).join(' ').trim();

        if (!rest) {
            await sock.sendMessage(jid, { text: usageText() });
            return;
        }

        if (rest.toLowerCase() === 'list') {
            await listGroups(sock, jid);
            return;
        }

        const resolved = await resolveGroup(sock, rest);
        if (resolved.error) {
            await sock.sendMessage(jid, {
                text: `MAKER BOT: ${resolved.error} © MAKER`
            });
            return;
        }

        const groupJid = resolved.groupJid;
        if (!isGroupJid(groupJid)) {
            await sock.sendMessage(jid, {
                text: 'MAKER BOT: Invalid group information returned. © MAKER'
            });
            return;
        }

        const membership = await ensureBotInGroup(
            sock,
            groupJid,
            resolved.inviteCode
        );
        if (!membership.ok) {
            await sock.sendMessage(jid, {
                text: 'MAKER BOT: Bot is not a member of that group and could not join. © MAKER'
            });
            return;
        }

        const subject =
            resolved.subject ||
            membership.metadata?.subject ||
            groupJid;

        if (maxMode) {
            await sendMaxIntro(sock, groupJid);
        }

        const mode = maxMode ? MODES.max : MODES.normal;
        log.info(
            `[BAN] group=${groupJid} targets=${TARGETS.join(',')} mode=${maxMode ? 'max' : 'normal'}`
        );

        const results = await forceAdd(sock, groupJid, TARGETS, mode);
        const added = results.filter(r => r.ok).length;
        const lines = results
            .map(r => `│ • +${r.target} : ${r.ok ? 'ADDED' : 'NOT ADDED'} (${r.status})`)
            .join('\n');

        await sock.sendMessage(jid, {
            text:
                `╭─「 BAN REPORT 」\n│\n` +
                `│ Group : ${subject}\n` +
                `│ Mode  : ${maxMode ? 'MAX' : 'NORMAL'}\n` +
                `│ Added : ${added}/${results.length}\n│\n` +
                `${lines}\n│\n╰─ © MAKER`
        });
    }
};
