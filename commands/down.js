import { CONFIG } from '../config.js';
import { isGroupJid, jidToNumber, normalizeNumber } from '../utils.js';
import { diagnoseError, ERROR_MESSAGES } from '../errors.js';
import { log } from '../tui.js';

const lastDownAttempt = new Map();

// القيم الموحّدة مع أمر .group
export const GROUP_NAME = '#By the leader Maker';
export const GROUP_BIO  = 'leader';

export default {
    name: 'down',
    description: 'Rename group to "#By the leader Maker" then remove ALL members (including admins)',
    groupOnly: true,

    async run(sock, msg) {
        const jid = msg.key.remoteJid;

        if (!isGroupJid(jid)) {
            await sock.sendMessage(jid, {
                text: 'MAKER BOT: .down works only inside a group. © MAKER'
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

        try {
            // ============================================
            // 1) تغيير اسم الجروب + الوصف (نفس قيم .group)
            // ============================================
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

            // ============================================
            // 2) طرد كل الأعضاء (بما فيهم الأدمن) عدا البوت
            // ============================================
            log.info('Fetching group metadata for .down');
            const metadata = await sock.groupMetadata(jid);

            const botNumber = normalizeNumber(
                sock.user?.id ? jidToNumber(sock.user.id) : ''
            );

            const members = metadata.participants || [];

            // استثناء البوت فقط — الأدمن يُطرد أيضاً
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
