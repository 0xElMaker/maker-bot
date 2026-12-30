import chalk from 'chalk';

const WIDTH = 56;

const LOGO = [
    '                    __                   __          __',
    '   ____ ___  ____ _/ /_____  _____      / /_  ____  / /_',
    '  / __ `__ \\/ __ `/ //_/ _ \\/ ___/_____/ __ \\/ __ \\/ __/',
    ' / / / / / / /_/ / ,< /  __/ /  /_____/ /_/ / /_/ / /_',
    '/_/ /_/ /_/\\__,_/_/|_|\\___/_/        /_.___/\\____/\\__/'
];

const LOGO_COLORS = [
    chalk.cyanBright,
    chalk.cyan,
    chalk.blue,
    chalk.magenta,
    chalk.magentaBright
];

const stripAnsi = (text) => String(text).replace(/\x1b\[[0-9;]*m/g, '');

const padEnd = (text, width = WIDTH) =>
    text + ' '.repeat(Math.max(0, width - stripAnsi(text).length));

const center = (text, width = WIDTH) => {
    const total = Math.max(0, width - text.length);
    const left = Math.floor(total / 2);
    return ' '.repeat(left) + text + ' '.repeat(total - left);
};

const topBorder = (width = WIDTH) =>
    chalk.gray('╭' + '─'.repeat(width + 2) + '╮');

const midBorder = (width = WIDTH) =>
    chalk.gray('├' + '─'.repeat(width + 2) + '┤');

const bottomBorder = (width = WIDTH) =>
    chalk.gray('╰' + '─'.repeat(width + 2) + '╯');

const row = (content, style = chalk.white, width = WIDTH) =>
    chalk.gray('│ ') + style(padEnd(content, width)) + chalk.gray(' │');

const blankRow = (width = WIDTH) =>
    chalk.gray('│ ') + ' '.repeat(width) + chalk.gray(' │');

export function banner() {
    console.clear();

    console.log('');
    console.log(topBorder());
    console.log(blankRow());
    LOGO.forEach((line, i) => {
        console.log(row(line, LOGO_COLORS[i]));
    });
    console.log(blankRow());
    console.log(row(center('WHATSAPP AUTOMATION'), chalk.whiteBright.bold));
    console.log(blankRow());
    console.log(midBorder());
    console.log(row(`${'Developer'.padEnd(10)}  MAKER`));
    console.log(row(`${'Mode'.padEnd(10)}  PRIVATE + GROUP`));
    console.log(row(`${'Access'.padEnd(10)}  Owner commands + public sticker`));
    console.log(row(`${'Version'.padEnd(10)}  2.0.0`));
    console.log(bottomBorder());
    console.log('');
}

export function pairingScreen(phone, code) {
    const spaced = String(code || '').split('').join(' ');
    const highlight = ' ' + spaced + ' ';
    const left = Math.floor(Math.max(0, WIDTH - highlight.length) / 2);
    const right = Math.max(0, WIDTH - highlight.length - left);

    console.log('');
    console.log(topBorder());
    console.log(row(center('PAIRING CODE'), chalk.yellowBright.bold));
    console.log(blankRow());
    console.log(row(center('+' + phone), chalk.cyan));
    console.log(
        chalk.gray('│ ') +
        ' '.repeat(left) +
        chalk.bgYellow.black.bold(highlight) +
        ' '.repeat(right) +
        chalk.gray(' │')
    );
    console.log(blankRow());
    console.log(row(center('WhatsApp > Linked Devices'), chalk.white));
    console.log(row(center('Link with phone number instead'), chalk.white));
    console.log(bottomBorder());
    console.log('');
}

export function connectedScreen({ name, target }) {
    console.log('');
    console.log(topBorder());
    console.log(row(center('CONNECTED'), chalk.greenBright.bold));
    console.log(blankRow());
    console.log(row(`${'Status'.padEnd(10)}  ${chalk.green('ONLINE')}`));
    console.log(row(`${'Bot'.padEnd(10)}  ${name}`));
    console.log(row(`${'Target'.padEnd(10)}  +${target}`));
    console.log(row(`${'Access'.padEnd(10)}  Owner commands + public sticker`));
    console.log(blankRow());
    console.log(midBorder());
    console.log(row(center('Send .menu to begin'), chalk.cyan));
    console.log(bottomBorder());
    console.log('');
}

export const log = {
    info: (m) => console.log(chalk.cyan.bold('[MAKER]'), m),
    ok: (m) => console.log(chalk.green.bold('[ OK  ]'), m),
    warn: (m) => console.log(chalk.yellow.bold('[WARN ]'), m),
    error: (m) => console.log(chalk.red.bold('[ERROR]'), m),
    sys: (m) => console.log(chalk.gray('[SYS  ]'), m),
    cmd: (m) => console.log(chalk.magenta.bold('[ CMD ]'), m)
};
