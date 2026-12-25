import { copyStub } from './copy-stub.js';
import { ApiError } from './responses.js';
import { readLink, readSession } from './session.js';

/**
 * The demo bar over the quote is for the owner of the copy only. A customer with nothing but the link
 * hears nothing about the panel.
 */
const isOwner = async (request, link, stub) => {
  const session = readSession(request.headers.get('Cookie'));
  return session?.copyId === link.copyId && stub.isOwner(session.secret);
};

const throughLink = async (request, env, visit) => {
  const link = readLink(request.headers.get('Authorization'));
  const stub = link && copyStub(env, link.copyId);
  if (!stub) throw new ApiError(410, 'deadLink');

  const outcome = await visit(stub, link.secret);
  if (outcome.ok) return { quote: outcome.quote, link, stub };
  throw new ApiError(outcome.reason === 'deadLink' ? 410 : 422, outcome.reason);
};

const forCustomerPage = async (request, { quote, link, stub }) => ({ quote, isOwner: await isOwner(request, link, stub) });

const readQuote = (copy, linkSecret) => copy.readQuoteByLink(linkSecret);

/** The one quote behind the link of a request, and the copy it comes from. */
export const openLink = async (request, env) => {
  const { quote, link } = await throughLink(request, env, readQuote);
  return { quote, copyId: link.copyId };
};

export const readCustomerQuote = async (request, env) => forCustomerPage(request, await throughLink(request, env, readQuote));

export const answerCustomerQuote = async (request, env, answer) =>
  forCustomerPage(request, await throughLink(request, env, (copy, linkSecret) => copy.answerQuoteByLink(linkSecret, answer)));
