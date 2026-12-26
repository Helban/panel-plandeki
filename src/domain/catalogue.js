/** What a line can be matched to: installation is a property of a line, not a thing to order on its own. */
export const soldBySize = ({ catalogue }) => catalogue.filter(({ covers }) => covers);

/** Returns null for anything a line cannot be matched to. */
export const parseCatalogueCode = (code, edition) => (soldBySize(edition).some((item) => item.code === code) ? code : null);
