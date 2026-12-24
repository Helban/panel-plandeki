import { bindings, defineConfig, exports } from 'cf/config';

const SEVEN_DAYS_IN_SECONDS = '604800';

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
      assets: { runWorkerFirst: ['/', '/oferta'] },
      observability: { enabled: true, logs: { enabled: true } },
      env: {
        ASSETS: bindings.assets(),
        COPIES: bindings.durableObject({ worker: name, exportName: 'VisitorCopy' }),
        NEW_COPIES: bindings.rateLimit({
          namespace: isCheck ? '4102' : '4101',
          simple: { limit: 20, period: 60 },
        }),
        COPY_LIFETIME_SECONDS: bindings.text(isCheck ? '30' : SEVEN_DAYS_IN_SECONDS),
      },
      exports: {
        VisitorCopy: exports.durableObject({ storage: 'sqlite' }),
      },
    },
  };
});
