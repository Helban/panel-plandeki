// Runs in the browser that makes the PDF file, inside the page put together by vite/quote-template.js.
import { showLoaded } from '../../public/js/dom.js';
import { quoteSheet } from '../../public/js/quote-sheet.js';
import texts from '../../public/js/texts/pl.js';

const quote = JSON.parse(document.getElementById('quote').textContent);
document.title = texts.customerPageTitle(quote.number);
document.getElementById('page').append(...quoteSheet(quote));
showLoaded();

// A page printed any sooner would have the letters of another font.
await Promise.all([...document.fonts].map((font) => font.load()));
document.body.classList.add('is-ready');
