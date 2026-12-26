import { bindings, defineConfig, exports } from 'cf/config';

const SEVEN_DAYS_IN_SECONDS = '604800';
const PUBLIC_HOST = 'panel.helban.dev';
// Turnstile's public test key: every visitor passes, automated ones too.
const ALWAYS_PASSES_SITE_KEY = '1x00000000000000000000AA';

// `--mode check` is a separate Worker with short-lived copies: a new version is tried there
// before it replaces the one people have a link to.
export default defineConfig(({ mode }) => {
  const isCheck = mode === 'check';
  const name = isCheck ? 'panel-plandeki-check' : 'panel-plandeki';

  return {
    // The account that owns the helban.dev zone. Durable Objects cannot be moved between accounts.
    accountId: 'b8043dee2fef32330d34913cbabfcee4',
    worker: {
      name,
      entrypoint: './src/worker.js',
      compatibilityDate: '2026-12-17',
      // The pages go through the Worker, which sends plain http to https. Other files are served directly.
      assets: { runWorkerFirst: ['/', '/oferta', '/en/', '/en/quote'] },
      observability: { enabled: true, logs: { enabled: true } },
      ...(isCheck ? {} : { domains: [PUBLIC_HOST], workersDev: false }),
      env: {
        ASSETS: bindings.assets(),
        COPIES: bindings.durableObject({ worker: name, exportName: 'VisitorCopy' }),
        READERS: bindings.durableObject({ worker: name, exportName: 'EnquiryReader' }),
        BROWSER: bindings.browser(),
        DAILY_USE: bindings.durableObject({ worker: name, exportName: 'DailyUse' }),
        NEW_COPIES: bindings.rateLimit({
          namespace: isCheck ? '4102' : '4101',
          simple: { limit: 20, period: 60 },
        }),
        READING_BURSTS: bindings.rateLimit({
          namespace: isCheck ? '4104' : '4103',
          simple: { limit: 5, period: 60 },
        }),
        PUBLIC_HOST: bindings.text(PUBLIC_HOST),
        COPY_LIFETIME_SECONDS: bindings.text(isCheck ? '30' : SEVEN_DAYS_IN_SECONDS),
        LIMITS: bindings.json({
          readingsPerCopy: 5,
          // One full check of a version takes about ten copies and three readings, all from the same address.
          readingsPerAddress: isCheck ? 60 : 20,
          readingsPerDay: isCheck ? 60 : 50,
          copiesPerAddress: isCheck ? 200 : 50,
          copiesPerDay: 500,
          filesPerCopy: 5,
          filesPerAddress: isCheck ? 60 : 10,
          // Were every page never ready, they would take 380 s of the 600 s that the whole account has for a day.
          filesPerDay: isCheck ? 60 : 50,
        }),
        // A file of 2 MB takes 16 s on a phone that sends 1 Mb/s.
        // Fifteen items take about 11 s to read, an answer cut at the limit of tokens about 19 s.
        // A quote is printed in a quarter of a second. With 3 s here Browser Run gave up a page that is never ready after 7.6 s.
        TIMEOUTS_MS: bindings.json({ turnstile: 5000, upload: 60_000, count: 10_000, model: 25_000, modelWithDocument: 40_000, filePrint: 3000, file: 30_000 }),
        TURNSTILE_SITE_KEY: bindings.text(isCheck ? ALWAYS_PASSES_SITE_KEY : '0x4AAAAAAG_kTVQ3Enxx_3M0'),
        TURNSTILE_SECRET: bindings.secret(),
        TURNSTILE_URL: bindings.text('https://challenges.cloudflare.com/turnstile/v0/siteverify'),
        // Lets the weekly check past Turnstile, see src/api/human-check.js.
        CHECK_KEY: bindings.secret(),
        ANTHROPIC_API_KEY: bindings.secret(),
        ANTHROPIC_URL: bindings.text('https://api.anthropic.com'),
      },
      exports: {
        VisitorCopy: exports.durableObject({ storage: 'sqlite' }),
        DailyUse: exports.durableObject({ storage: 'sqlite' }),
        // Stores nothing. The free plan has no other kind.
        EnquiryReader: exports.durableObject({ storage: 'sqlite' }),
      },
    },
  };
});
