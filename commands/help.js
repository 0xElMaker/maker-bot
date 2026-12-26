export default {
    name: 'help',
    description: 'Show available commands',
    privateOnly: false,

    async run(sock, msg) {
        const jid = msg.key.remoteJid;
        const text =
`╭─「 MAKER BOT COMMANDS 」
│
│ .help
│ .test
│ .defense
│ .list
│ .ban <invite_link | group_name | group_jid>
│ .ban list
│ .down
│ .group [name]
│ .profile @user
│
╰─ Developer: MAKER ©`;
        await sock.sendMessage(jid, { text });
    }
};
