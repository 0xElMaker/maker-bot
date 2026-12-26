import {
    isGroupJid,
    getMentions,
    jidToNumber,
    isLidJid,
    phoneFromJid
} from '../utils.js';
import { diagnoseError } from '../errors.js';
import { log } from '../tui.js';

async function resolvePhone(sock, targetJid, participant, msg) {
    const direct = phoneFromJid(targetJid);
    if (direct) return direct;

    if (participant?.phoneNumber) {
        const p = phoneFromJid(participant.phoneNumber);
        if (p) return p;
    }

    const pnFromKey = msg?.key?.senderPn || msg?.key?.participantPn;
    if (pnFromKey) {
        const p = phoneFromJid(pnFromKey);
        if (p) return p;
    }

    const alt = msg?.key?.participantAlt;
    if (alt) {
        const p = phoneFromJid(alt);
        if (p) return p;
    }

    try {
        const pnJid = await sock.signalRepository?.lidMapping?.getPNForLID?.(targetJid);
        if (pnJid) {
            const p = phoneFromJid(pnJid);
            if (p) return p;
        }
    } catch {}

    try {
        const res = await sock.onWhatsApp(targetJid);
        const first = Array.isArray(res) ? res[0] : res;
        if (first?.jid) {
            const p = phoneFromJid(first.jid);
            if (p) return p;
        }
    } catch {}

    return null;
}

export default {
    name: 'profile',
    description: 'Show mentioned user profile & number',
    privateOnly: false,
    groupOnly: false,

    async run(sock, msg) {
        const jid = msg.key.remoteJid;
        const mentions = getMentions(msg.message);

        if (!mentions.length) {
            await sock.sendMessage(jid, {
                text: 'MAKER BOT: Usage: .profile @mention someone © MAKER'
            });
            return;
        }

        const target = mentions[0];

        let participant = null;
        let groupSubject = null;

        if (isGroupJid(jid)) {
            try {
                const metadata = await sock.groupMetadata(jid);
                groupSubject = metadata.subject || 'Unknown';
                participant = (metadata.participants || [])
                    .find(p => p.id === target || p.lid === target);
            } catch (e) {
                log.warn('Group metadata fetch failed: ' + diagnoseError(e));
            }
        }

        const phone = await resolvePhone(sock, target, participant, msg);

        const numberLine = phone
            ? `+${phone}`
            : 'Hidden (WhatsApp @lid)';

        let profileText =
            `╭─「 PROFILE INFO 」\n│\n` +
            `│ Number : ${numberLine}\n`;

        if (!phone) {
            profileText += `│ JID    : ${target}\n`;
        }

        let ppUrl = null;
        try {
            ppUrl = await sock.profilePictureUrl(target, 'image');
        } catch {
            ppUrl = null;
        }

        if (participant) {
            profileText += `│ Role   : ${participant.admin || 'member'}\n`;
        }
        if (groupSubject) {
            profileText += `│ Group  : ${groupSubject}\n`;
        }

        profileText += '│\n╰─ © MAKER';

        if (ppUrl) {
            try {
                await sock.sendMessage(jid, {
                    image: { url: ppUrl },
                    caption: profileText,
                    mentions: [target]
                });
                return;
            } catch (e) {
                log.warn('PP send failed: ' + diagnoseError(e));
            }
        }

        await sock.sendMessage(jid, {
            text: profileText,
            mentions: [target]
        });
    }
};
