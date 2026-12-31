
export const runtimeState = {
    loggedOut: false
};

export function normalizeNumber(number) {
    return String(number || '').replace(/\D/g, '');
}

export function getMessageText(message) {
    return (
        message?.conversation ||
        message?.extendedTextMessage?.text ||
        message?.imageMessage?.caption ||
        message?.videoMessage?.caption ||
        message?.documentMessage?.caption ||
        ''
    ).trim();
}

export function isPrivateJid(jid) {
    return (
        typeof jid === 'string' &&
        (jid.endsWith('@s.whatsapp.net') || jid.endsWith('@lid'))
    );
}

export function isGroupJid(jid) {
    return typeof jid === 'string' && jid.endsWith('@g.us');
}

export function isOwner(msg, ownerNumber) {
    if (msg?.key?.fromMe === true) return true;

    const owner = String(ownerNumber || '').replace(/\D/g, '');
    const candidates = [
        msg?.key?.participant,
        msg?.key?.participantAlt,
        msg?.key?.participantLid
    ].filter(Boolean);

    for (const c of candidates) {
        const num = String(c).split('@')[0].split(':')[0];
        if (num === owner) return true;
    }
    return false;
}

export function extractInviteCode(input) {
    const raw = String(input || '').trim();
    if (!raw) return null;

    try {
        const url = new URL(raw.includes('://') ? raw : `https://${raw}`);
        if (url.hostname.toLowerCase().endsWith('chat.whatsapp.com')) {
            const code = url.pathname.split('/').filter(Boolean)[0];
            if (code) return code;
        }
    } catch {}

    if (/^[A-Za-z0-9]{16,25}$/.test(raw)) return raw;
    return null;
}

export function getMentions(message) {
    return (
        message?.extendedTextMessage?.contextInfo?.mentionedJid ||
        message?.imageMessage?.contextInfo?.mentionedJid ||
        message?.videoMessage?.contextInfo?.mentionedJid ||
        []
    );
}

export function jidToNumber(jid) {
    return String(jid || '').split('@')[0].split(':')[0];
}

export function isLidJid(jid) {
    return typeof jid === 'string' && jid.endsWith('@lid');
}

export function phoneFromJid(jid) {
    if (typeof jid !== 'string') return null;
    if (jid.endsWith('@s.whatsapp.net')) return jidToNumber(jid);
    return null;
}
