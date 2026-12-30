const FACTS = [
    'Honey never spoils. archaeologists have found 3,000-year-old edible honey in Egyptian tombs.',
    'Octopuses have three hearts and blue blood.',
    'A day on Venus is longer than a year on Venus.',
    'Bananas are berries, but strawberries are not.',
    'Sharks existed before trees did.',
    'The human brain uses about 20% of the body\u2019s energy.',
    'A group of flamingos is called a flamboyance.',
    'The Eiffel Tower can grow taller by about 15 cm in summer.',
    'There are more possible chess games than atoms in the observable universe.',
    'Wombat poop is cube-shaped.'
];

export default {
    name: 'fact',
    public: true,
    privateOnly: false,

    async run(sock, msg) {
        const fact = FACTS[Math.floor(Math.random() * FACTS.length)];
        await sock.sendMessage(msg.key.remoteJid, {
            text: `💡 Did you know?\n${fact}`
        });
    }
};
