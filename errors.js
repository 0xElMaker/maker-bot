export function diagnoseError(error) {
    const message = String(
        error?.message ||
        error?.output?.payload?.message ||
        error ||
        ''
    ).toLowerCase();

    if (message.includes('account_reachout_restricted') ||
        message.includes('reachout_restricted')) return 'ACCOUNT_RESTRICTED';

    if (message.includes('rate-overlimit') ||
        message.includes('rate limit') ||
        message.includes('too many')) return 'RATE_LIMIT';

    if (message.includes('403') ||
        message.includes('forbidden') ||
        message.includes('not-authorized')) return 'PERMISSION_OR_PRIVACY';

    if (message.includes('401') ||
        message.includes('logged out')) return 'SESSION_ERROR';

    if (message.includes('timeout') ||
        message.includes('timed out')) return 'TIMEOUT';

    return 'UNKNOWN_ERROR';
}

export const ERROR_MESSAGES = {
    ACCOUNT_RESTRICTED:
        'MAKER BOT: WhatsApp restricted this account from reaching out. No retry performed. © MAKER',
    RATE_LIMIT:
        'MAKER BOT: WhatsApp rate limit detected. No retry performed. © MAKER',
    PERMISSION_OR_PRIVACY:
        'MAKER BOT: Group permissions or privacy settings prevented the operation. © MAKER',
    SESSION_ERROR:
        'MAKER BOT: Session authentication error. © MAKER',
    TIMEOUT:
        'MAKER BOT: Request timed out. The result is unknown. © MAKER',
    UNKNOWN_ERROR:
        'MAKER BOT: Operation failed. Check terminal logs. © MAKER'
};
