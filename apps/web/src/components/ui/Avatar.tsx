import { cn } from '@/lib/cn';
import { initials } from '@/lib/format';

const palette = ['from-sky-500 to-cyan-400', 'from-violet-500 to-fuchsia-400', 'from-emerald-500 to-teal-400', 'from-amber-500 to-orange-400', 'from-rose-500 to-pink-400', 'from-indigo-500 to-blue-400'];
const hash = (s: string) => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);

export const Avatar = ({ name, size = 'md', className }: { name: string; size?: 'sm' | 'md' | 'lg'; className?: string }) => (
  <span
    title={name}
    className={cn(
      'inline-flex shrink-0 select-none items-center justify-center rounded-full bg-gradient-to-br font-semibold text-white ring-2 ring-base',
      palette[hash(name) % palette.length],
      size === 'sm' && 'h-7 w-7 text-[10px]',
      size === 'md' && 'h-9 w-9 text-xs',
      size === 'lg' && 'h-12 w-12 text-sm',
      className,
    )}
  >
    {initials(name)}
  </span>
);

export const AvatarStack = ({ names, max = 4 }: { names: string[]; max?: number }) => (
  <div className="flex -space-x-2">
    {names.slice(0, max).map((n) => (
      <Avatar key={n} name={n} />
    ))}
    {names.length > max && (
      <span className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-surface text-xs text-muted ring-2 ring-base">+{names.length - max}</span>
    )}
  </div>
);
