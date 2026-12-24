/** Whom the visitor is playing right now. In a real system it would come from the account they signed in to. */
export const currentRole = (sql) => sql.exec('SELECT role FROM meta').one().role;

export const switchRole = (sql, role) => {
  if (currentRole(sql) === role) return false;
  sql.exec('UPDATE meta SET role = ?, role_switches = role_switches + 1', role);
  return true;
};
