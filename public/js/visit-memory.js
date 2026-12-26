import { language } from './language.js';

/** What this browser remembers between visits. Where a browser keeps nothing, it lasts as long as the page. */
const onThisPage = new Map();

const recall = (name) => {
  try {
    return localStorage.getItem(name) ?? onThisPage.get(name) ?? null;
  } catch (error) {
    if (!(error instanceof DOMException)) throw error;
    return onThisPage.get(name) ?? null;
  }
};

const remember = (name, text) => {
  onThisPage.set(name, text);
  try {
    localStorage.setItem(name, text);
  } catch (error) {
    // Storage switched off or full: the page itself still remembers.
    if (!(error instanceof DOMException)) throw error;
  }
};

export const isGuideClosed = () => recall('guide') === 'closed';
export const closeGuide = () => remember('guide', 'closed');
export const openGuide = () => remember('guide', 'open');

/** Once somebody has seen the switch of the roles, it does not hide from them again. */
export const haveRolesAppeared = () => recall('roles') === 'shown';
export const rememberRoles = () => remember('roles', 'shown');

/** Looking at a screen changes nothing in the copy, so the last step is remembered here, for one copy of each language. */
const OWNER_LOOKED = `owner-looked-${language}`;
export const hasOwnerLooked = (copyId) => copyId !== null && recall(OWNER_LOOKED) === copyId;
export const rememberOwnerLooked = (copyId) => remember(OWNER_LOOKED, copyId);
