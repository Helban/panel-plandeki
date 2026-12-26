import { fetchSiteKey } from './api.js';
import { language } from './language.js';
import { PanelError } from './request.js';

const SCRIPT = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
// Long enough to click a box, short enough not to leave a person with a dead button.
const TIMEOUT_MS = 60_000;

let loading = null;

const loadTurnstile = () => {
  loading ??= new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = SCRIPT;
    script.onload = () => resolve(window.turnstile);
    script.onerror = () => {
      // The next attempt starts from the beginning.
      loading = null;
      script.remove();
      reject(new PanelError('notVerified'));
    };
    document.head.append(script);
  });
  return loading;
};

/** Runs the check in `area` and returns its token, good for one reading. It shows itself only to the visitors it doubts. */
export const passHumanCheck = async (area) => {
  const [turnstile, { siteKey }] = await Promise.all([loadTurnstile(), fetchSiteKey()]);
  let widget;
  let timer;
  try {
    return await new Promise((resolve, reject) => {
      const fail = () => reject(new PanelError('notVerified'));
      timer = setTimeout(fail, TIMEOUT_MS);
      widget = turnstile.render(area, {
        sitekey: siteKey,
        appearance: 'interaction-only',
        language,
        retry: 'never',
        callback: resolve,
        'error-callback': () => {
          fail();
          // Tells Turnstile that the page has dealt with it.
          return true;
        },
        'timeout-callback': fail,
        'unsupported-callback': fail,
      });
    });
  } finally {
    clearTimeout(timer);
    if (widget) turnstile.remove(widget);
  }
};
