import { log } from '../tui.js';

export default {
    name: 'music',
    public: true,
    privateOnly: false,

    async run(sock, msg, args) {
        const jid = msg.key.remoteJid;
        const query = args.join(' ').trim();

        if (!query) {
            await sock.sendMessage(jid, {
                text: 'MAKER BOT: Usage: .music <song or artist>'
            });
            return;
        }

        try {
            const response = await fetch(
                `https://itunes.apple.com/search?term=${encodeURIComponent(query)}&media=music&limit=5`,
                { signal: AbortSignal.timeout(15000) }
            );

            if (!response.ok) {
                throw new Error('Music API HTTP ' + response.status);
            }

            const data = await response.json();
            const results = Array.isArray(data.results) ? data.results : [];

            if (!results.length) {
                await sock.sendMessage(jid, {
                    text: `MAKER BOT: No music found for "${query}".`
                });
                return;
            }

            let text = `╭─「 MUSIC FINDER 」\n│\n│ Query: ${query}\n│\n`;

            results.forEach((track, i) => {
                text += `│ ${i + 1}. ${track.trackName || 'Unknown'}\n`;
                text += `│    Artist: ${track.artistName || 'Unknown'}\n`;
                if (track.collectionName) {
                    text += `│    Album: ${track.collectionName}\n`;
                }
                if (track.trackViewUrl) {
                    text += `│    Link: ${track.trackViewUrl}\n`;
                }
                text += '│\n';
            });

            text += '╰─ © MAKER';
            await sock.sendMessage(jid, { text });

            const previewUrl = results.find(t => t.previewUrl)?.previewUrl;
            if (previewUrl) {
                try {
                    const previewRes = await fetch(previewUrl, {
                        signal: AbortSignal.timeout(15000)
                    });
                    if (previewRes.ok) {
                        const audio = Buffer.from(await previewRes.arrayBuffer());
                        await sock.sendMessage(jid, {
                            audio,
                            mimetype: 'audio/mp4',
                            fileName: 'preview.m4a'
                        });
                    }
                } catch (e) {
                    log.warn('Music preview send failed: ' + (e?.message || e));
                }
            }
        } catch (error) {
            log.error('.music failed: ' + (error?.message || error));
            await sock.sendMessage(jid, {
                text: 'MAKER BOT: Music search failed. Try again later.'
            });
        }
    }
};
