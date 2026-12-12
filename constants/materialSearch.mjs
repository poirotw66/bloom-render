/** Same normalization for the browser, search worker and MCP. @param {string} value */
export function normalizeMaterialText(value) {
  return value.normalize('NFKC').toLocaleLowerCase('en');
}

/** @param {string} query */
export function materialTerms(query) {
  return normalizeMaterialText(query).split(/\s+/).filter(Boolean);
}

/** @param {string} query @param {string[]} values */
export function matchesMaterialSearch(query, values) {
  const searchable = normalizeMaterialText(values.join(' '));
  return materialTerms(query).every((term) => searchable.includes(term));
}
