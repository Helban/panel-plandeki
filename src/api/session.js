const COOKIE_NAME = '__Host-panel';
// Longer than a copy lives, so a returning visitor hears that the copy expired
// instead of silently getting a fresh one.
const COOKIE_MAX_AGE_SECONDS = 30 * 24 * 60 * 60;
const COOKIE_ATTRIBUTES = 'Path=/; HttpOnly; Secure; SameSite=Lax';
const SESSION_PATTERN = /^([0-9a-f]{64})\.([0-9a-f]{64})$/;

export const createSecret = () => {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
};

export const sessionCookie = ({ copyId, secret }) =>
  `${COOKIE_NAME}=${copyId}.${secret}; Max-Age=${COOKIE_MAX_AGE_SECONDS}; ${COOKIE_ATTRIBUTES}`;

export const clearedSessionCookie = () => `${COOKIE_NAME}=; Max-Age=0; ${COOKIE_ATTRIBUTES}`;

/** Returns null when the visitor has no copy yet; a damaged cookie counts as none. */
export const readSession = (cookieHeader) => {
  const pair = (cookieHeader ?? '')
    .split(';')
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${COOKIE_NAME}=`));
  const match = pair?.slice(COOKIE_NAME.length + 1).match(SESSION_PATTERN);
  return match ? { copyId: match[1], secret: match[2] } : null;
};
