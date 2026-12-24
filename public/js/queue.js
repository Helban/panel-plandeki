/** Runs requests one at a time, so that the reply drawn last is also the one the Worker gave last. */
export const createQueue = () => {
  let last = Promise.resolve();
  return (send) => {
    const reply = last.then(send);
    // The next request waits for this one to end, however it ends; its caller handles the failure.
    last = reply.catch(() => {});
    return reply;
  };
};
