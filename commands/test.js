export default {
    name: 'test',
    async run(sock, msg) {
        await sock.sendMessage(msg.key.remoteJid, {
            text: 'MAKER BOT is connected and working.'
        });
    }
};
