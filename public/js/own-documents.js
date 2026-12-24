/**
 * Files the visitor has read here. They stay in the memory of this tab only: the Worker keeps what was read from a file, never
 * the file. The number of an enquiry comes back in the next copy, so the copy belongs to the name.
 */
const files = new Map();

const nameOf = ({ copy, enquiryId }) => `${copy} ${enquiryId}`;

export const keepDocument = (place, file) => {
  // Always opened as a PDF, whatever type the file claims to have: a page of HTML would run with the rights of the panel.
  files.set(nameOf(place), URL.createObjectURL(new Blob([file], { type: 'application/pdf' })));
};

/** The address that opens the file in this tab's browser, or null after a refresh. */
export const documentAddress = (place) => files.get(nameOf(place)) ?? null;
