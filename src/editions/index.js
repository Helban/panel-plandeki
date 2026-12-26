import en from './en/index.js';
import pl from './pl/index.js';

const EDITIONS = new Map([pl, en].map((edition) => [edition.language, edition]));

/**
 * What the panel is in one language: whose it is, what it sells, for how much and under which law, the messages in it,
 * and how a message is read. Anything but a language we have gives the first one.
 */
export const editionIn = (language) => EDITIONS.get(language) ?? pl;

export const LANGUAGES = [...EDITIONS.keys()];
