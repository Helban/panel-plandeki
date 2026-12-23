import { changeEnquiryStatus, fetchPanel, PanelError, startOver } from './api.js';
import { element } from './dom.js';
import { enquiryList } from './enquiry-list.js';
import texts from './texts/pl.js';

const noticeArea = document.getElementById('notice');
const enquiriesArea = document.getElementById('enquiries');

let shownPanel = null;

const showPanel = (panel) => {
  shownPanel = panel;
  noticeArea.replaceChildren();
  enquiriesArea.replaceChildren(enquiryList(panel.enquiries, saveStatus));
};

const showError = (code) => {
  noticeArea.replaceChildren(element('p', {}, texts.errors[code] ?? texts.errors.unavailable));
  if (code !== 'copyExpired') return;

  const button = element('button', { type: 'button' }, texts.startOver);
  button.addEventListener('click', () => update(startOver()));
  noticeArea.append(button);
};

const update = async (pendingPanel) => {
  try {
    showPanel(await pendingPanel);
  } catch (error) {
    if (!(error instanceof PanelError)) throw error;
    // Redraw first, so a refused change does not stay on the screen as if it were saved.
    if (shownPanel) showPanel(shownPanel);
    else enquiriesArea.replaceChildren();
    showError(error.code);
  }
};

const saveStatus = (enquiryId, status) => update(changeEnquiryStatus(enquiryId, status));

enquiriesArea.append(element('p', {}, texts.loading));
update(fetchPanel());
