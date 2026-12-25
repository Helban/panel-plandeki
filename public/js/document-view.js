import { documentField } from './document-field.js';
import { element } from './dom.js';
import { documentAddress } from './own-documents.js';
import texts from './texts/pl.js';

const PAGE = { width: 1191, height: 1683 };

const openLink = (href) =>
  element('a', { id: 'open-document', className: 'button', href, target: '_blank', rel: 'noopener' }, texts.documents.open);

const pagePicture = (src, index, { file, pages }) =>
  element(
    'div',
    { className: 'document-page' },
    element(
      'a',
      { href: file, target: '_blank', rel: 'noopener' },
      element('img', { src, ...PAGE, alt: texts.documents.page(index + 1, pages.length) }),
    ),
  );

const samplePages = (sample) => [
  openLink(sample.file),
  ...sample.pages.map((src, index) => pagePicture(src, index, sample)),
];

/** After a refresh the file is gone. The person can show it to this tab again: it is not sent anywhere for that. */
const lostFile = (onAttach) => [
  element('p', {}, texts.documents.notKept),
  documentField({ id: 'attach-document', label: texts.documents.attachAgain }, onAttach).area,
  element('p', { className: 'soft' }, texts.documents.notCompared),
];

const ownFile = (address, onAttach) =>
  (address ? [openLink(address), element('p', { className: 'soft' }, texts.documents.onlyHere)] : lostFile(onAttach));

const contentOf = ({ document: shown }, address, onAttach) => (shown.isOwn ? ownFile(address, onAttach) : samplePages(shown));

let last = { key: null };

/**
 * What came attached to the message. The same nodes come back at every redraw, or the pictures of the pages would blink
 * with every number typed beside them.
 */
export const documentView = (enquiry, copy, { onAttachDocument }) => {
  const place = { copy, enquiryId: enquiry.id };
  const address = enquiry.document.isOwn ? documentAddress(place) : enquiry.document.file;
  const key = `${copy} ${enquiry.id} ${address}`;
  if (last.key !== key) {
    last = {
      key,
      view: element(
        'section',
        { className: 'document-view' },
        element('h2', { id: 'document', tabIndex: -1 }, texts.documents.title),
        ...contentOf(enquiry, address, (file) => onAttachDocument(place, file)),
      ),
    };
  }
  return last.view;
};
