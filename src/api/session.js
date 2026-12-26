import { editionIn } from '../editions/index.js';

// One for every language: whoever looks at the other one gets a copy of its own, and the first one stays.
const COOKIE_NAMES = new Map([['pl', '__Host-panel'], ['en', '__Host-panel-en']]);
// Longer than a copy lives, so a returning visitor hears that the copy expired
// instead of silently getting a fresh one.
const COOKIE_MAX_AGE_SECONDS = 30 * 24 * 60 * 60;
const COOKIE_ATTRIBUTES = 'Path=/; HttpOnly; Secure; SameSite=Lax';
const CREDENTIALS_PATTERN = /^([0-9a-f]{64})\.([0-9a-f]{64})$/;
const BEARER = 'Bearer ';

const LANGUAGE_HEADER = 'X-Panel-Language';

/** The language of the page that asks. Without the header it is the first one the panel had. */
export const languageOf = (request) => editionIn(request.headers.get(LANGUAGE_HEADER)).language;

/** The session of the page that asks, or null when the visitor has no copy in that language yet. */
export const sessionOf = (request) => readSession(request.headers.get('Cookie'), languageOf(request));

export const createSecret = () => {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
};

const parseCredentials = (text) => {
  const match = text?.match(CREDENTIALS_PATTERN);
  return match ? { copyId: match[1], secret: match[2] } : null;
};

export const sessionCookie = ({ copyId, secret }, language) =>
  `${COOKIE_NAMES.get(language)}=${copyId}.${secret}; Max-Age=${COOKIE_MAX_AGE_SECONDS}; ${COOKIE_ATTRIBUTES}`;

export const clearedSessionCookie = (language) => `${COOKIE_NAMES.get(language)}=; Max-Age=0; ${COOKIE_ATTRIBUTES}`;

/** Returns null when the visitor has no copy yet; a damaged cookie counts as none. */
export const readSession = (cookieHeader, language) => {
  const name = COOKIE_NAMES.get(language);
  const pair = (cookieHeader ?? '')
    .split(';')
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${name}=`));
  return parseCredentials(pair?.slice(name.length + 1));
};

/** The customer's link opens a copy too, but with the secret of one quote. */
export const readLink = (authorizationHeader) =>
  (authorizationHeader?.startsWith(BEARER) ? parseCredentials(authorizationHeader.slice(BEARER.length)) : null);
