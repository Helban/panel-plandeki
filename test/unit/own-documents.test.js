import assert from 'node:assert/strict';
import { test } from 'node:test';
import { documentAddress, keepDocument } from '../../public/js/own-documents.js';

test('a file belongs to one enquiry of one copy: the numbers of enquiries start again in the next copy', () => {
  keepDocument({ copy: 'first', enquiryId: 'nowe-1' }, new Blob(['%PDF-']));
  assert.match(documentAddress({ copy: 'first', enquiryId: 'nowe-1' }), /^blob:/);
  assert.equal(documentAddress({ copy: 'second', enquiryId: 'nowe-1' }), null);
  assert.equal(documentAddress({ copy: 'first', enquiryId: 'nowe-2' }), null);
});

test('a file always opens as a PDF, whatever it says it is', async () => {
  keepDocument({ copy: 'c', enquiryId: 'e' }, new Blob(['<script>alert(1)</script>'], { type: 'text/html' }));
  const opened = await fetch(documentAddress({ copy: 'c', enquiryId: 'e' }));
  assert.equal(opened.headers.get('Content-Type'), 'application/pdf');
});
