import { useDatasets, useItems } from '@/lib/queries';

/** Shows the newest image dataset, including real samples that are still awaiting labels. */
export const useImageShowcase = (count = 10) => {
  const datasets = useDatasets({ dataType: 'IMAGE', pageSize: 50 });
  const best = (datasets.data?.data ?? []).find((d) => d.itemCount > 0);
  const items = useItems(best?.id ?? '', { pageSize: count, order: 'desc' });
  return { dataset: best, items: (items.data?.data ?? []).slice(0, count), isLoading: datasets.isLoading || (!!best && items.isLoading), error: datasets.error ?? items.error };
};
