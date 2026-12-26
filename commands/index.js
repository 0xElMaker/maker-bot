import help from './help.js';
import test from './test.js';
import defense from './defense.js';
import add from './add.js';
import down from './down.js';
import group from './group.js';
import profile from './profile.js';
import list from './list.js';

export const commands = {
    help,
    test,
    defense,
    ban: add,
    down,
    group,
    profile,
    list
};

export function parseCommand(text) {
    if (!text || !text.startsWith('.')) return null;
    const trimmed = text.trim();
    const firstSpace = trimmed.indexOf(' ');
    const name = (firstSpace === -1
        ? trimmed.slice(1)
        : trimmed.slice(1, firstSpace)).toLowerCase();
    const args = firstSpace === -1
        ? []
        : trimmed.slice(firstSpace + 1).trim().split(/\s+/);
    return { name, args };
}
