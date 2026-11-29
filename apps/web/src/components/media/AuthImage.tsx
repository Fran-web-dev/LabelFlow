import { useQuery } from '@tanstack/react-query';
import { ImageOff } from 'lucide-react';
import { useEffect, useMemo, type ImgHTMLAttributes } from 'react';
import { api } from '@/lib/api';
import { cn } from '@/lib/cn';
import { useAuth } from '@/stores/auth';

/** Loads an item file through the authenticated API and renders it from an object URL. */
export const useItemBlobUrl = (itemId: string | null | undefined) => {
  const org = useAuth((s) => s.orgId);
  const q = useQuery({
    queryKey: [org, 'item-file', itemId],
    queryFn: () => api.blob(`/items/${itemId}/file`),
    enabled: !!itemId && !!org,
    staleTime: 5 * 60_000,
    gcTime: 10 * 60_000,
  });
  const url = useMemo(() => (q.data ? URL.createObjectURL(q.data) : null), [q.data]);
  useEffect(() => () => {
    if (url) URL.revokeObjectURL(url);
  }, [url]);
  return { url, isLoading: q.isLoading, isError: q.isError };
};

export const AuthImage = ({ itemId, className, alt, ...rest }: { itemId: string } & Omit<ImgHTMLAttributes<HTMLImageElement>, 'src'>) => {
  const { url, isLoading, isError } = useItemBlobUrl(itemId);
  if (isError)
    return (
      <div className={cn('flex items-center justify-center bg-surface text-faint', className)}>
        <ImageOff className="h-5 w-5" />
      </div>
    );
  if (isLoading || !url) return <div className={cn('animate-pulse bg-surface', className)} />;
  return <img src={url} alt={alt ?? ''} className={className} draggable={false} {...rest} />;
};
