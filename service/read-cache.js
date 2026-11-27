export function createReadCache({ maxEntries = 96 } = {}) {
  const entries = new Map();
  const pending = new Map();
  let generation = 0;

  return {
    clear() {
      ++generation;
      entries.clear();
      pending.clear();
    },
    snapshot(key) {
      const entry = entries.get(key);
      if (entry !== undefined) {
        entries.delete(key);
        entries.set(key, entry);
      }
      return entry ?? null;
    },
    async read(key, fetch) {
      if (pending.has(key)) return pending.get(key);
      const revision = generation;
      const request = Promise.resolve().then(fetch).then((value) => {
        if (revision === generation) {
          entries.delete(key);
          if (Buffer.byteLength(JSON.stringify(value)) <= 256_000) {
            entries.set(key, value);
            if (entries.size > maxEntries) entries.delete(entries.keys().next().value);
          }
        }
        return value;
      }, (error) => {
        if (revision === generation && [401, 403, 404].includes(error.status)) entries.delete(key);
        throw error;
      }).finally(() => {
        if (pending.get(key) === request) pending.delete(key);
      });
      pending.set(key, request);
      return request;
    },
  };
}
