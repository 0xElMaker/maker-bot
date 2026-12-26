import { diagnoseError } from '../errors.js';
import { log } from '../tui.js';

export default {
    name: 'list',
    description: 'List all participating groups',
    privateOnly: true,

    async run(sock, msg) {
        const jid = msg.key.remoteJid;

        try {
            log.info('Fetching participating groups...');
            const groups = await sock.groupFetchAllParticipating();
            const entries = Object.values(groups || {});

            if (!entries.length) {
                await sock.sendMessage(jid, {
                    text: 'MAKER BOT: No groups found. © MAKER'
                });
                return;
            }

            let text = `╭─「 MY GROUPS (${entries.length}) 」\n│\n`;

            entries.forEach((g, i) => {
                const name = g.subject || 'Unnamed';
                const id = g.id;
                const size = g.participants?.length || 0;
                text += `│ ${i + 1}. ${name}\n`;
                text += `│    ID: ${id}\n`;
                text += `│    Members: ${size}\n`;
                text += `│\n`;
            });

            text += '╰─ © MAKER';

            await sock.sendMessage(jid, { text });
        } catch (error) {
            log.error('.list failed: ' + diagnoseError(error));
            await sock.sendMessage(jid, {
                text: 'MAKER BOT: Failed to fetch groups. © MAKER'
            });
        }
    }
};
