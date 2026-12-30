const QUOTES = [
    'The secret of getting ahead is getting started. — Mark Twain',
    'It always seems impossible until it\u2019s done. — Nelson Mandela',
    'Don\u2019t watch the clock; do what it does. Keep going. — Sam Levenson',
    'The best way to predict the future is to create it. — Peter Drucker',
    'Success is not final, failure is not fatal: it is the courage to continue that counts. — Winston Churchill',
    'Believe you can and you\u2019re halfway there. — Theodore Roosevelt',
    'Your time is limited, so don\u2019t waste it living someone else\u2019s life. — Steve Jobs',
    'Action is the foundational key to all success. — Pablo Picasso',
    'Dream big and dare to fail. — Norman Vaughan',
    'Stay hungry, stay foolish. — Steve Jobs'
];

export default {
    name: 'quote',
    public: true,
    privateOnly: false,

    async run(sock, msg) {
        const quote = QUOTES[Math.floor(Math.random() * QUOTES.length)];
        await sock.sendMessage(msg.key.remoteJid, {
            text: `✨ ${quote}`
        });
    }
};
