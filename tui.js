import chalk from 'chalk';

export function banner() {
    console.clear();
    console.log(chalk.cyan(`
╔══════════════════════════════════════════════╗
║                                              ║
║        ███╗   ███╗ █████╗ ██╗  ██╗           ║
║        ████╗ ████║██╔══██╗██║ ██╔╝           ║
║        ██╔████╔██║███████║█████╔╝            ║
║        ██║╚██╔╝██║██╔══██║██╔═██╗            ║
║        ██║ ╚═╝ ██║██║  ██║██║  ██╗           ║
║        ╚═╝     ╚═╝╚═╝  ╚═╝╚═╝  ╚═╝           ║
║                                              ║
║              ██████╗  ██████╗ ████████╗      ║
║              ██╔══██╗██╔═══██╗╚══██╔══╝      ║
║              ██████╔╝██║   ██║   ██║         ║
║              ██╔══██╗██║   ██║   ██║         ║
║              ██████╔╝╚██████╔╝   ██║         ║
║              ╚═════╝  ╚═════╝    ╚═╝         ║
║                                              ║
╠══════════════════════════════════════════════╣
║  Developer : MAKER                           ║
║  Mode      : PRIVATE + GROUP                 ║
║  Security  : OWNER COMMANDS ONLY             ║
╚══════════════════════════════════════════════╝
`));
}

export const log = {
    info: (m) => console.log(chalk.cyan('[MAKER]'), m),
    ok: (m) => console.log(chalk.green('[ OK  ]'), m),
    warn: (m) => console.log(chalk.yellow('[WARN ]'), m),
    error: (m) => console.log(chalk.red('[ERROR]'), m),
    sys: (m) => console.log(chalk.gray('[SYS  ]'), m),
    cmd: (m) => console.log(chalk.magenta('[ CMD ]'), m)
};
