import { cn } from '@/lib/utils';
import Image from 'next/image';

interface LogoProps {
  className?: string;
  size?: 'sm' | 'md' | 'lg';
}

const HEIGHTS = { sm: 'h-10', md: 'h-14', lg: 'h-20' };

/** The box sets the height (override with a className like h-16); the image always fits inside it. */
export const Logo = ({ className, size = 'md' }: LogoProps) => (
  <div className={cn('flex shrink-0 items-center', HEIGHTS[size], className)}>
    {/* Both are rendered and CSS picks one, so nothing jumps while the theme loads. */}
    <Image src="/assets/washlab-logo-light.png" alt="WashLab - Life made simple" width={185} height={80} className="h-full w-auto dark:hidden" priority />
    <Image src="/assets/washlab-logo-dark.png" alt="WashLab - Life made simple" width={195} height={80} className="hidden h-full w-auto dark:block" priority />
  </div>
);
