import { useQuery } from '@tanstack/react-query';
import { ImageOff } from 'lucide-react';
import { useEffect, useState, type ImgHTMLAttributes } from 'react';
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
  const [urlState, setUrlState] = useState<{ blob: Blob; url: string } | null>(null);
  useEffect(() => {
    if (!q.data) {
      setUrlState(null);
      return;
    }
    const objectUrl = URL.createObjectURL(q.data);
    setUrlState({ blob: q.data, url: objectUrl });
    return () => URL.revokeObjectURL(objectUrl);
  }, [q.data]);
  const url = urlState && q.data && urlState.blob === q.data ? urlState.url : null;
  return { url, isLoading: q.isLoading, isError: q.isError, retry: q.refetch };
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
