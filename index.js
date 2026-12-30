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
import fs from 'node:fs/promises';

import { CONFIG } from './config.js';
import { banner, pairingScreen, connectedScreen, log } from './tui.js';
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

async function react(sock, msg, emoji) {
    try {
        await sock.sendMessage(msg.key.remoteJid, {
            react: {
                text: emoji,
                key: msg.key
            }
        });
    } catch {}
}

async function handleMessage(sock, msg) {
    if (!msg.message) return;

    const jid = msg.key.remoteJid;
    if (!jid) return;

    const owner = isOwner(msg, CONFIG.OWNER);

    const text = getMessageText(msg.message);
    if (!text) return;

    const parsed = parseCommand(text);
    if (!parsed) return;

    const cmd = commands[parsed.name];
    if (!cmd) {
        if (owner && isPrivateJid(jid)) {
            await sock.sendMessage(jid, {
                text: 'MAKER BOT: Unknown command. Send .menu to see available commands.'
            });
        }
        return;
    }

    if (!owner && cmd.public !== true) {
        if (isPrivateJid(jid)) {
            log.warn('Unauthorized private command ignored.');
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

    await react(sock, msg, '⏳');

    try {
        await cmd.run(sock, msg, parsed.args);
        await react(sock, msg, '✅');
    } catch (error) {
        log.error(`Command .${cmd.name} failed: ` + error?.message);
        await react(sock, msg, '❌');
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
        let { state, saveCreds } = await useMultiFileAuthState(CONFIG.SESSION);

        if (!state.creds.registered && state.creds.me) {
            try {
                await fs.rm(CONFIG.SESSION, { recursive: true, force: true });
                ({ state, saveCreds } = await useMultiFileAuthState(CONFIG.SESSION));
                log.sys('Cleared unfinished pairing session.');
            } catch (e) {
                log.warn('Failed to clear partial session: ' + (e?.message || e));
            }
        }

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

        const usePairingCode = !state.creds.registered && CONFIG.PAIRING_CODE;
        let pairingRequested = false;
        let pairingCooldownUntil = 0;

        const requestPairing = async () => {
            if (pairingRequested || Date.now() < pairingCooldownUntil) return;
            pairingRequested = true;

            try {
                const phone = normalizeNumber(CONFIG.OWNER);
                if (!phone) {
                    throw new Error('CONFIG.OWNER is empty or invalid');
                }

                const code = await sock.requestPairingCode(phone);
                pairingScreen(phone, code);
                log.sys('Enter the pairing code on your phone.');
            } catch (error) {
                pairingRequested = false;
                const message = error?.message || String(error);

                if (message.includes('rate-overlimit')) {
                    pairingCooldownUntil = Date.now() + 3 * 60 * 1000;
                    log.warn('WhatsApp rate-limited pairing requests.');
                    log.warn('Wait 3 minutes before requesting another code.');
                } else if (message.includes('bad-request')) {
                    log.error('Pairing request refused (bad-request).');
                } else {
                    log.error('Pairing code request failed: ' + message);
                }
            }
        };

        sock.ev.on('connection.update', update => {
            const { connection, lastDisconnect, qr } = update;

            if (qr) {
                if (usePairingCode) {
                    requestPairing();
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
                connectedScreen({
                    name: CONFIG.NAME,
                    target: CONFIG.TARGET
                });

                (async () => {
                    try {
                        const groups = await sock.groupFetchAllParticipating();
                        for (const jid of Object.keys(groups)) {
                            try {
                                await sock.resetGroupSenderKeyMemory(jid);
                            } catch {}
                        }
                    } catch (e) {
                        log.warn('Sender key reset sweep failed: ' + e?.message);
                    }
                })();
            }

            if (connection === 'close') {
                starting = false;
                const status = lastDisconnect?.error?.output?.statusCode;
                currentSocket = null;

                if (status === DisconnectReason.loggedOut) {
                    runtimeState.loggedOut = true;
                    log.error('Session logged out. Clearing stale session...');
                    (async () => {
                        try {
                            await fs.rm(CONFIG.SESSION, { recursive: true, force: true });
                            log.sys('Session cleared. Starting fresh pairing...');
                        } catch (e) {
                            log.warn('Session clear failed: ' + (e?.message || e));
                        }
                        scheduleReconnect();
                    })();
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

        if (usePairingCode) {
            log.sys('Waiting for WhatsApp connection to request pairing code...');
        }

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
