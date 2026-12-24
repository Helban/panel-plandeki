import { actionButton } from './action.js';
import { element } from './dom.js';
import texts from './texts/pl.js';

export const ROLES = ['office', 'owner', 'crew'];

const roleButton = (role, openRole, onSwitchRole) => {
  const properties = { id: `role-${role}`, label: texts.actors[role] };
  const button = role === openRole
    ? element('button', { type: 'button', id: properties.id }, properties.label)
    : actionButton(properties, () => onSwitchRole(role));
  button.setAttribute('aria-pressed', String(role === openRole));
  return button;
};

/** Stands in for signing in, and says so. What a role may see and do is decided by the Worker. */
export const roleSwitch = (openRole, onSwitchRole) => ROLES.map((role) => roleButton(role, openRole, onSwitchRole));
