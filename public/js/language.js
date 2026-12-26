const PAGES = {
  pl: { panel: '/', quote: '/oferta' },
  en: { panel: '/en/', quote: '/en/quote' },
};

/** The language of the page that is open. Outside a browser, in the tests of single modules, it is the first one. */
export const language = globalThis.document?.documentElement.lang === 'en' ? 'en' : 'pl';

/** The addresses of the panel and of a customer's quote. A quote keeps the language it was made in, whatever page asks. */
export const pagesIn = (chosen) => PAGES[chosen];
