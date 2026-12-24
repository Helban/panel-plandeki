/**
 * What the crew gets of an order. Named field by field, so that nothing added to an order later, a price
 * above all, can reach them by itself.
 */
const crewLine = (line) => ({
  position: line.position,
  quantity: line.quantity,
  widthMm: line.widthMm,
  heightMm: line.heightMm,
  color: line.color,
  eyeletSpacingMm: line.eyeletSpacingMm,
  item: { name: line.item.name, unit: line.item.unit },
  isInstalled: line.price.installationNet > 0,
});

export const crewOrder = (order) => ({
  number: order.number,
  stage: order.stage,
  day: order.day,
  isLate: order.isLate,
  deadline: order.deadline,
  address: order.address,
  hasInstallation: order.hasInstallation,
  enquiry: { subject: order.enquiry.subject },
  customer: { name: order.customer.name, person: order.customer.person, phone: order.customer.phone },
  lines: order.lines.map(crewLine),
});
