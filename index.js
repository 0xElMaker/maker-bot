import makeWASocket, {
    useMultiFileAuthState,
    DisconnectReason,
    fetchLatestBaileysVersion,
    fetchLatestWaWebVersion,
    Browsers,
    makeCacheableSignalKeyStore
} from '@whiskeysockets/baileys';

import P from 'pino';
import qrcode from 'qrcode-terminal';
import readline from 'node:readline';

import { CONFIG } from './config.js';
import { banner, log } from './tui.js';
import {
    normalizeNumber,
    getMessageText,
    isOwner,
    isGroupJid,
    isPrivateJid,
    runtimeState
} from './utils.js';
import { commands, parseCommand } from './commands/index.js';

process.on('unhandledRejection', (reason) => {
    log.error('Unhandled rejection (ignored): ' + (reason?.message || reason));
});

process.on('uncaughtException', (err) => {
    log.error('Uncaught exception (ignored): ' + (err?.message || err));
});

const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout
});

const ask = text => new Promise(resolve => rl.question(text, resolve));

let starting = false;
let reconnectTimer = null;
let currentSocket = null;

const msgRetryCounterCache = new Map();
const messageCache = new Map();

function cacheMessage(msg) {
    try {
        const key = `${msg.key.remoteJid}:${msg.key.id}`;
        messageCache.set(key, msg);
        if (messageCache.size > 2000) {
            const firstKey = messageCache.keys().next().value;
            messageCache.delete(firstKey);
        }
    } catch {}
}

function getCachedMessage(key) {
    try {
        const k = `${key.remoteJid}:${key.id}`;
        return messageCache.get(k);
    } catch {
        return undefined;
    }
}

async function handleMessage(sock, msg) {
    if (!msg.message) return;

    const jid = msg.key.remoteJid;
    if (!jid) return;

    if (!isOwner(msg, CONFIG.OWNER)) {
        if (isPrivateJid(jid)) {
            log.warn('Unauthorized private command ignored.');
        }
        return;
    }

    const text = getMessageText(msg.message);
    if (!text) return;

    const parsed = parseCommand(text);
    if (!parsed) return;

    const cmd = commands[parsed.name];
    if (!cmd) {
        if (isPrivateJid(jid)) {
            await sock.sendMessage(jid, {
                text: 'MAKER BOT: Unknown command. Send .help to see available commands.'
            });
        }
        return;
    }

    if (cmd.groupOnly && !isGroupJid(jid)) {
        await sock.sendMessage(jid, {
            text: `MAKER BOT: .${cmd.name} works only inside a group. © MAKER`
        });
        return;
    }

    if (cmd.privateOnly && !isPrivateJid(jid)) {
        await sock.sendMessage(jid, {
            text: `MAKER BOT: .${cmd.name} works only in private chat. © MAKER`
        });
        return;
    }

    log.cmd(`.${cmd.name} ${parsed.args.join(' ')}`.trim());

    try {
        await cmd.run(sock, msg, parsed.args);
    } catch (error) {
        log.error(`Command .${cmd.name} failed: ` + error?.message);
        try {
            await sock.sendMessage(jid, {
                text: 'MAKER BOT: Command failed. Check terminal logs. © MAKER'
            });
        } catch {}
    }
}

function scheduleReconnect() {
    if (reconnectTimer) return;
    reconnectTimer = setTimeout(() => {
        reconnectTimer = null;
        startBot().catch(error => {
            log.error('Reconnect error: ' + error?.message);
        });
    }, 5000);
}

async function startBot() {
    if (starting) return;
    starting = true;
    runtimeState.loggedOut = false;
    banner();

    try {
        const { state, saveCreds } = await useMultiFileAuthState(CONFIG.SESSION);

        let version;
        try {
            const wa = await fetchLatestWaWebVersion();
            version = wa.version;
        } catch {
            const b = await fetchLatestBaileysVersion();
            version = b.version;
        }

        const keyStore = makeCacheableSignalKeyStore(
            state.keys,
            P({ level: 'silent' })
        );

        const sock = makeWASocket({
            version,
            auth: {
                creds: state.creds,
                keys: keyStore
            },
            logger: P({ level: 'silent' }),
            browser: Browsers.ubuntu('Chrome'),
            printQRInTerminal: false,
            connectTimeoutMs: 60000,
            defaultQueryTimeoutMs: 60000,
            syncFullHistory: false,
            shouldSyncHistoryMessage: ({ syncType }) => syncType !== 2,
            getMessage: async (key) => getCachedMessage(key),
            msgRetryCounterCache
        });

        currentSocket = sock;
        sock.ev.on('creds.update', saveCreds);

        let pairingRequested = false;

        async function requestPairingIfNeeded() {
            if (pairingRequested) return;
            if (state.creds.registered) return;
            if (!CONFIG.PAIRING_CODE) return;

            pairingRequested = true;

            const phone = normalizeNumber(
                await ask('Enter WhatsApp number with country code: ')
            );

            if (!phone || phone !== CONFIG.OWNER) {
                log.error('The pairing number does not match CONFIG.OWNER');
                try { sock.end(undefined); } catch {}
                return;
            }

            try {
                await new Promise(r => setTimeout(r, 1500));
                const code = await sock.requestPairingCode(phone);
                log.info('MAKER PAIRING CODE: ' + code);
                log.sys('WhatsApp > Linked Devices > Link with phone number instead.');
            } catch (e) {
                log.error('Pairing request failed: ' + e?.message);
            }
        }

        sock.ev.on('connection.update', update => {
            const { connection, lastDisconnect, qr } = update;

            if (qr) {
                if (CONFIG.PAIRING_CODE && !state.creds.registered) {
                    requestPairingIfNeeded();
                } else {
                    log.info('SCAN QR CODE:');
                    qrcode.generate(qr, { small: true });
                }
            }

            if (connection === 'connecting') {
                log.sys('Connecting to WhatsApp...');
            }

            if (connection === 'open') {
                starting = false;
                log.ok('CONNECTION SUCCESS');
                log.ok('Status: ONLINE');
                log.info('Name: ' + CONFIG.NAME);
                log.info('Security: OWNER COMMANDS ONLY');
                log.info('Target: +' + CONFIG.TARGET);
                log.info('Send .help to begin.');

                (async () => {
                    try {
                        const groups = await sock.groupFetchAllParticipating();
                        for (const jid of Object.keys(groups)) {
                            try {
                                const reset = await sock.resetGroupSenderKey(jid);
                                if (reset?.cleared > 0) {
                                    log.warn(`Sender key reset for ${jid} (cleared ${reset.cleared})`);
                                }
                            } catch {}
                        }
                    } catch (e) {
                        log.warn('resetGroupSenderKey sweep failed: ' + e?.message);
                    }
                })();
            }

            if (connection === 'close') {
                starting = false;
                const status = lastDisconnect?.error?.output?.statusCode;
                currentSocket = null;

                if (status === DisconnectReason.loggedOut) {
                    runtimeState.loggedOut = true;
                    log.error('Session logged out. Pair again.');
                    return;
                }
                log.warn('Connection lost. Reconnecting...');
                scheduleReconnect();
            }
        });

        sock.ev.on('messages.upsert', async ({ messages, type }) => {
            if (type !== 'notify') return;

            for (const msg of messages) {
                cacheMessage(msg);

                try {
                    const lid = msg.key?.participant || msg.key?.remoteJid;
                    const pn = msg.key?.senderPn || msg.key?.participantPn;
                    if (lid?.endsWith('@lid') && pn) {
                        await sock.signalRepository?.lidMapping?.storeLIDPNMappings?.([
                            { lid, pn }
                        ]);
                    }
                } catch {}

                try {
                    await handleMessage(sock, msg);
                } catch (error) {
                    log.error('Message handler error: ' + error?.message);
                }
            }
        });

        starting = false;
    } catch (error) {
        starting = false;
        log.error('Start error: ' + error?.message);
        if (currentSocket) {
            try { currentSocket.end(undefined); } catch {}
            currentSocket = null;
        }
    }
}

startBot().catch(error => {
    starting = false;
    log.error('FATAL: ' + error?.message);
});
