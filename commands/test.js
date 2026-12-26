export default {
    name: 'test',
    description: 'Test connection',
    async run(sock, msg) {
        await sock.sendMessage(msg.key.remoteJid, {
            text: 'MAKER BOT is connected and working.'
        });
    }
};
