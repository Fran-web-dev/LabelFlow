import { useDatasets, useItems } from '@/lib/queries';

/** Picks the image dataset with the most annotated items and returns its latest annotated items. */
export const useImageShowcase = (count = 10) => {
  const datasets = useDatasets({ dataType: 'IMAGE', pageSize: 50 });
  const best = [...(datasets.data?.data ?? [])].sort((a, b) => b.annotatedCount - a.annotatedCount)[0];
  const items = useItems(best?.id ?? '', { pageSize: 40, order: 'asc' });
  const annotated = (items.data?.data ?? []).filter((i) => (i.annotations?.length ?? 0) > 0).slice(0, count);
  return { dataset: best, items: annotated, isLoading: datasets.isLoading || (!!best && items.isLoading), error: datasets.error ?? items.error };
};
