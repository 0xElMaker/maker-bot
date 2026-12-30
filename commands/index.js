import menu from './menu.js';
import test from './test.js';
import defense from './defense.js';
import add from './add.js';
import down from './down.js';
import group from './group.js';
import profile from './profile.js';
import list from './list.js';
import coin from './coin.js';
import sticker from './sticker.js';
import mp3 from './mp3.js';
import mp4 from './mp4.js';
import music from './music.js';
import fact from './fact.js';
import quote from './quote.js';
import rps from './rps.js';

export const commands = {
    menu,
    test,
    defense,
    ban: add,
    down,
    group,
    profile,
    list,
    coin,
    sticker,
    mp3,
    mp4,
    music,
    fact,
    quote,
    rps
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
