export default {
    name: 'defense',
    async run(sock, msg) {
        await sock.sendMessage(msg.key.remoteJid, {
            text:
                'MAKER BOT defensive status: Owner commands enabled | Cooldown enabled | ' +
                'Automatic retry disabled | No restriction bypass enabled. © MAKER'
        });
    }
};
