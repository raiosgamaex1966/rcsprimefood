import React from 'react';
import { BRAND_SHORT } from '../config/niches';

interface BrandLogoProps {
  size?: 'sm' | 'md' | 'lg';
  collapsed?: boolean;
  subtitle?: string;
  tone?: 'auto' | 'light' | 'dark';
  className?: string;
}

export function BrandLogo({
  size = 'md',
  collapsed = false,
  subtitle,
  tone = 'auto',
  className = '',
}: BrandLogoProps) {
  const boxSize =
    size === 'sm' ? 'w-8 h-8 rounded-xl' : size === 'lg' ? 'w-11 h-11 rounded-2xl' : 'w-8 h-8 rounded-xl';
  const iconSize = size === 'sm' ? 'w-4 h-4' : size === 'lg' ? 'w-6 h-6' : 'w-4 h-4';
  const titleSize = size === 'sm' ? 'text-sm' : size === 'lg' ? 'text-xl' : 'text-[14px]';

  const titleColor =
    tone === 'light'
      ? 'text-[#FAF6F0]'
      : tone === 'dark'
        ? 'text-[#161513]'
        : 'text-[var(--ink)]';
  const subColor =
    tone === 'light'
      ? 'text-[#B8B0A6]'
      : tone === 'dark'
        ? 'text-[#706B63]'
        : 'text-[var(--ink-3)]';

  return (
    <div className={`inline-flex items-center gap-2.5 min-w-0 ${className}`}>
      <span
        className={`${boxSize} bg-[var(--accent)] text-white flex items-center justify-center shrink-0 shadow-sm relative overflow-hidden`}
      >
        <svg
          viewBox="0 0 24 24"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          className={iconSize}
          aria-hidden="true"
        >
          {/* Geometric Prime Crown + Culinary Cloche/Flame Emblem */}
          <path
            d="M4.5 16.5H19.5M6 13.5C6 9.91015 8.68629 7 12 7C15.3137 7 18 9.91015 18 13.5H6Z"
            stroke="currentColor"
            strokeWidth="1.9"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M12 4V6.8M9 4.8L10.2 6.9M15 4.8L13.8 6.9"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
          />
          <circle cx="12" cy="19.2" r="1.1" fill="currentColor" />
        </svg>
      </span>

      {!collapsed && (
        <div className="min-w-0 leading-tight">
          <div className="flex items-center gap-1.5 whitespace-nowrap">
            <span className={`${titleSize} font-bold tracking-tight ${titleColor}`}>
              {BRAND_SHORT}
            </span>
            <span className="px-1.5 py-0.5 rounded-md text-[9px] font-bold uppercase tracking-wider bg-[var(--accent-soft)] text-[var(--accent-text)] border border-[var(--accent)]/20 shrink-0">
              Food
            </span>
          </div>
          {subtitle && (
            <p className={`text-[11px] font-medium truncate ${subColor}`}>{subtitle}</p>
          )}
        </div>
      )}
    </div>
  );
}
