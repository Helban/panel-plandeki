/** Returns null for an id that no copy could have. */
export const copyStub = (env, copyId) => {
  try {
    return env.COPIES.get(env.COPIES.idFromString(copyId));
  } catch (error) {
    // idFromString rejects an id that was not issued by this namespace.
    if (error instanceof TypeError) return null;
    throw error;
  }
};
