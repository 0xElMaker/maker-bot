const CHOICES = ['rock', 'paper', 'scissors'];
const EMOJI = {
    rock: '🪨',
    paper: '📄',
    scissors: '✂️'
};

function result(player, bot) {
    if (player === bot) return 'draw';
    if (
        (player === 'rock' && bot === 'scissors') ||
        (player === 'paper' && bot === 'rock') ||
        (player === 'scissors' && bot === 'paper')
    ) {
        return 'win';
    }
    return 'lose';
}

export default {
    name: 'rps',
    public: true,
    privateOnly: false,

    async run(sock, msg, args) {
        const jid = msg.key.remoteJid;
        const player = String(args[0] || '').toLowerCase();

        if (!CHOICES.includes(player)) {
            await sock.sendMessage(jid, {
                text: 'MAKER BOT: Usage: .rps rock | paper | scissors'
            });
            return;
        }

        const bot = CHOICES[Math.floor(Math.random() * CHOICES.length)];
        const outcome = result(player, bot);
        const line =
            outcome === 'win'
                ? 'You win! 🎉'
                : outcome === 'lose'
                    ? 'Bot wins! 🤖'
                    : 'It\u2019s a draw! 🤝';

        await sock.sendMessage(jid, {
            text:
                `🕹️ Rock Paper Scissors\n\n` +
                `You: ${EMOJI[player]} ${player}\n` +
                `Bot: ${EMOJI[bot]} ${bot}\n\n` +
                line
        });
    }
};
