export default {
    name: 'coin',
    public: true,

    async run(sock, msg) {
        const result = Math.random() < 0.5 ? 'Heads' : 'Tails';
        await sock.sendMessage(msg.key.remoteJid, {
            text: `🪙 ${result}`
        });
    }
};
