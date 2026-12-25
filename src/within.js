/** The outcome of `promise`, or `whenLate` when it takes too long. An abort signal would not end a silence. */
export const within = (timeoutMs, promise, whenLate) => {
  const { promise: late, resolve } = Promise.withResolvers();
  const timer = setTimeout(resolve, timeoutMs, whenLate);
  return Promise.race([promise, late]).finally(() => clearTimeout(timer));
};
