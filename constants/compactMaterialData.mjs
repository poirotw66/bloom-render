/** Lossless static-data encoding; the canonical catalog remains the source of truth. */
export function encodeMaterialData(records) {
  if (!records.length) return { columns: [], dictionary: [], rows: [] };
  const flatten = (record, prefix = []) =>
    Object.entries(record).flatMap(([key, value]) =>
      value && typeof value === 'object' && !Array.isArray(value)
        ? flatten(value, [...prefix, key])
        : [[[...prefix, key], value]],
    );
  const flat = records.map((record) => flatten(record));
  const paths = flat[0].map(([path]) => path);
  if (flat.some((record) => JSON.stringify(record.map(([path]) => path)) !== JSON.stringify(paths)))
    throw new Error('Material data shape changed.');
  const dictionary = [],
    byValue = new Map(),
    rows = records.map(() => []);
  const columns = paths.map((path, column) => {
    const values = flat.map((record) => record[column][1]);
    if (values.every((value) => value === values[0])) return { path, value: values[0] };
    if (!values.every((value) => typeof value === 'string'))
      throw new Error('Non-string variable material field.');
    let prefix = values[0],
      suffix = values[0];
    for (const value of values) {
      while (!value.startsWith(prefix)) prefix = prefix.slice(0, -1);
      while (!value.endsWith(suffix)) suffix = suffix.slice(1);
    }
    const maxSuffix = Math.min(...values.map((value) => value.length - prefix.length));
    suffix = maxSuffix ? suffix.slice(-maxSuffix) : '';
    const slot = rows[0].length;
    values.forEach((value, i) => {
      const middle = value.slice(prefix.length, value.length - suffix.length);
      if (!byValue.has(middle)) {
        byValue.set(middle, dictionary.length);
        dictionary.push(middle);
      }
      rows[i].push(byValue.get(middle));
    });
    return { path, prefix, suffix, slot };
  });
  return { columns, dictionary, rows };
}

export function decodeMaterialData(data) {
  return data.rows.map((row) => {
    const record = {};
    for (const column of data.columns) {
      let target = record;
      for (const key of column.path.slice(0, -1)) target = target[key] ??= {};
      target[column.path.at(-1)] = Object.hasOwn(column, 'value')
        ? column.value
        : column.prefix + data.dictionary[row[column.slot]] + column.suffix;
    }
    return record;
  });
}
