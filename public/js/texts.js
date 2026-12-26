import { language } from './language.js';
import en from './texts/en.js';
import pl from './texts/pl.js';

/** Every word the page says, in the language of the page. */
export default { pl, en }[language];
