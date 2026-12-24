/** The columns of an event, so that a call names only the ones it needs. */
export const eventRecord = ({ enquiryId, at, actor, kind, linePosition = null, field = null, from = null, to = null }) => ({
  enquiry_id: enquiryId,
  happened_at: at,
  actor,
  kind,
  line_position: linePosition,
  field,
  old_value: from,
  new_value: to,
});

const eventView = (event) => ({
  at: event.happened_at,
  actor: event.actor,
  kind: event.kind,
  linePosition: event.line_position,
  field: event.field,
  from: event.old_value,
  to: event.new_value,
});

/**
 * Everything that happened to an enquiry and to what grew out of it, oldest first. The first correction
 * of a field replaces what was read from the message, a later one what a person had typed before.
 */
export const historyView = (enquiry, events) => {
  const corrected = new Set();
  const isFirstCorrection = ({ kind, line_position: position, field }) => {
    const place = `${position} ${field}`;
    if (kind !== 'lineCorrected' || corrected.has(place)) return false;
    corrected.add(place);
    return true;
  };
  return [
    { at: enquiry.received_at, actor: 'customer', kind: 'enquiryReceived' },
    ...events
      .toSorted((a, b) => a.id - b.id)
      .map((event) => ({ ...eventView(event), replacesReading: isFirstCorrection(event) })),
  ];
};
