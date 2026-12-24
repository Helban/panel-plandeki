const typeOf = (value) => {
  if (value === null) return 'null';
  return Array.isArray(value) ? 'array' : typeof value;
};

/** Checks a value against the few keywords reading-schema.js uses. The case of a listed value may differ. */
export const matchesSchema = (value, schema) => {
  if (![schema.type].flat().includes(typeOf(value))) return false;
  if (schema.enum) return schema.enum.some((listed) => listed.toLowerCase() === value.toLowerCase());
  if (schema.items) return value.every((entry) => matchesSchema(entry, schema.items));
  if (schema.properties) return schema.required.every((name) => matchesSchema(value[name], schema.properties[name]));
  return true;
};
