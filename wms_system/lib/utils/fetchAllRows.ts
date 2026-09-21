/**
 * Supabase returns at most 1000 rows per request. This loads every row by
 * requesting consecutive ranges until a batch comes back shorter than the
 * batch size (same pattern the items page uses).
 *
 * `buildQuery` MUST create a fresh query on every call (Supabase query
 * builders are mutable, so reusing one would stack up duplicate .range()
 * calls) and MUST order by a unique column, or rows can repeat/skip
 * between batches.
 */
export async function fetchAllRows<T>(
  buildQuery: (
    from: number,
    to: number
  ) => PromiseLike<{ data: T[] | null; error: unknown }>,
  isCancelled: () => boolean = () => false,
  batchSize = 1000
): Promise<T[]> {
  const all: T[] = [];
  let from = 0;

  while (true) {
    const { data, error } = await buildQuery(from, from + batchSize - 1);
    if (error) throw error;
    if (isCancelled()) return all;

    const batch = data ?? [];
    all.push(...batch);

    // Compare the raw batch length, before any mapping/filtering
    if (batch.length < batchSize) break;
    from += batchSize;
  }

  return all;
}
