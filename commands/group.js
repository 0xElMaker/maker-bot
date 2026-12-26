import { isGroupJid } from '../utils.js';
import { diagnoseError, ERROR_MESSAGES } from '../errors.js';
import { log } from '../tui.js';
import { GROUP_NAME, GROUP_BIO } from './down.js';

export default {
    name: 'group',
    description: 'Rename group to "#By the leader Maker" and set bio to "leader"',
    groupOnly: true,

    async run(sock, msg, args) {
        const jid = msg.key.remoteJid;

        if (!isGroupJid(jid)) {
            await sock.sendMessage(jid, {
                text: 'MAKER BOT: .group works only inside a group. © MAKER'
            });
            return;
        }

        // الاسم الافتراضي موحّد مع .down
        const newName = args.join(' ').trim() || GROUP_NAME;

        try {
            log.info('Updating group subject -> ' + newName);
            await sock.groupUpdateSubject(jid, newName);

            log.info('Updating group description -> ' + GROUP_BIO);
            await sock.groupUpdateDescription(jid, GROUP_BIO);

            await sock.sendMessage(jid, {
                text: `MAKER BOT: Group name set to "${newName}" and bio set to "${GROUP_BIO}". © MAKER`
            });
        } catch (error) {
            const diagnosis = diagnoseError(error);
            log.error('.group failed: ' + diagnosis);
            await sock.sendMessage(jid, {
                text: ERROR_MESSAGES[diagnosis] || ERROR_MESSAGES.UNKNOWN_ERROR
            });
        }
    }
};
