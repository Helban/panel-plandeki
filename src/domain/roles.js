export const ROLES = ['office', 'owner', 'crew'];

const AT_THE_DESK = ['office', 'owner'];

/** Who may do what. Whatever is not on this list, nobody may. */
const ALLOWED = {
  look: ROLES,
  switchRole: ROLES,
  workOnEnquiries: AT_THE_DESK,
  workOnQuotes: AT_THE_DESK,
  approveQuotes: ['owner'],
  seeToday: ['owner'],
  planOrders: AT_THE_DESK,
  moveOrders: ROLES,
};

export const may = (role, action) => ALLOWED[action]?.includes(role) === true;

/** Returns null for anything that is not one of our roles. */
export const parseRole = (role) => (ROLES.includes(role) ? role : null);
