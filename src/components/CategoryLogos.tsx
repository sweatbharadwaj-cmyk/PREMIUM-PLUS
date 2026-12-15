/**
 * Bespoke iOS/Android-grade glossy circular multi-color vector emblems for ALL 360° crystal-glass orbs
 * across Home (YouTube), YT Music / OTT Hubs, and Radio FM.
 * Zero generic monochrome line icons on category orbs!
 */

interface LogoProps {
  category: string;
  className?: string;
}

export function CategoryLogo({ category, className = 'w-7 h-7 sm:w-8 sm:h-8 shrink-0' }: LogoProps) {
  switch (category) {
    case 'For You':
      return (
        <svg viewBox="0 0 32 32" className={className} fill="none" aria-hidden="true">
          <defs>
            <linearGradient id="cat-fy-c" x1="2" y1="2" x2="30" y2="30" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#FF2D55" />
              <stop offset="52%" stopColor="#FF9500" />
              <stop offset="100%" stopColor="#00C7BE" />
            </linearGradient>
          </defs>
          <circle cx="16" cy="16" r="14.5" fill="url(#cat-fy-c)" />
          <path d="M16 6.2L18.7 13.3L25.8 16L18.7 18.7L16 25.8L13.3 18.7L6.2 16L13.3 13.3L16 6.2Z" fill="#FFFFFF" />
          <circle cx="23.2" cy="8.8" r="1.8" fill="#FEF08A" />
        </svg>
      );

    case 'Subscriptions':
      return (
        <svg viewBox="0 0 32 32" className={className} fill="none" aria-hidden="true">
          <defs>
            <linearGradient id="cat-subs-c" x1="2" y1="2" x2="30" y2="30" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#EF4444" />
              <stop offset="55%" stopColor="#DC2626" />
              <stop offset="100%" stopColor="#991B1B" />
            </linearGradient>
          </defs>
          <circle cx="16" cy="16" r="14.5" fill="url(#cat-subs-c)" />
          <rect x="10.5" y="7.5" width="11" height="2" rx="1" fill="#FCA5A5" />
          <rect x="8.5" y="11" width="15" height="2" rx="1" fill="#FECACA" />
          <rect x="7" y="14.5" width="18" height="10.5" rx="2.6" fill="#FFFFFF" />
          <path d="M14.2 17.5L19 19.75L14.2 22V17.5Z" fill="#DC2626" />
        </svg>
      );

    case 'Motivation':
      return (
        <svg viewBox="0 0 32 32" className={className} fill="none" aria-hidden="true">
          <defs>
            <linearGradient id="cat-mot-c" x1="2" y1="2" x2="30" y2="30" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#F59E0B" />
              <stop offset="55%" stopColor="#EA580C" />
              <stop offset="100%" stopColor="#B91C1C" />
            </linearGradient>
          </defs>
          <circle cx="16" cy="16" r="14.5" fill="url(#cat-mot-c)" />
          {/* Radiant Spiritual Rising Sun & Lotus Aura (Osho / Premanand Ji / Wisdom) */}
          <circle cx="16" cy="13.2" r="4.6" fill="#FEF08A" />
          <path
            d="M16 5.2V7.2M10.4 7.6L11.8 9M21.6 7.6L20.2 9M7.6 13.2H9.6M22.4 13.2H24.4"
            stroke="#FFFBEB"
            strokeWidth="1.7"
            strokeLinecap="round"
          />
          <path
            d="M7.8 21.8C10.2 19.6 12.8 18.8 16 18.8C19.2 18.8 21.8 19.6 24.2 21.8C22 24.2 19.2 25.2 16 25.2C12.8 25.2 10 24.2 7.8 21.8Z"
            fill="#FFFFFF"
          />
          <path d="M16 15.6C17.8 17.5 18.6 19.8 16 22.8C13.4 19.8 14.2 17.5 16 15.6Z" fill="#FDE047" />
        </svg>
      );

    case 'AI':
      return (
        <svg viewBox="0 0 32 32" className={className} fill="none" aria-hidden="true">
          <defs>
            <linearGradient id="cat-ai-c" x1="2" y1="2" x2="30" y2="30" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#4F46E5" />
              <stop offset="55%" stopColor="#9333EA" />
              <stop offset="100%" stopColor="#06B6D4" />
            </linearGradient>
          </defs>
          <circle cx="16" cy="16" r="14.5" fill="url(#cat-ai-c)" />
          <rect x="9.2" y="9.2" width="13.6" height="13.6" rx="3.4" stroke="#FFFFFF" strokeWidth="1.8" fill="rgba(255,255,255,0.16)" />
          <path d="M12.6 5.6V9.2M19.4 5.6V9.2M12.6 22.8V26.4M19.4 22.8V26.4M5.6 12.6H9.2M5.6 19.4H9.2M22.8 12.6H26.4M22.8 19.4H26.4" stroke="#A5F3FC" strokeWidth="1.6" strokeLinecap="round" />
          <text x="16" y="18.8" textAnchor="middle" fill="#FFFFFF" fontSize="8.4" fontWeight="900" fontFamily="system-ui, sans-serif">
            AI
          </text>
        </svg>
      );

    case 'Tech & Mobile':
      return (
        <svg viewBox="0 0 32 32" className={className} fill="none" aria-hidden="true">
          <defs>
            <linearGradient id="cat-tech-c" x1="2" y1="2" x2="30" y2="30" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#0F172A" />
              <stop offset="55%" stopColor="#0284C7" />
              <stop offset="100%" stopColor="#06B6D4" />
            </linearGradient>
          </defs>
          <circle cx="16" cy="16" r="14.5" fill="url(#cat-tech-c)" />
          <rect x="10" y="6.2" width="12" height="19.6" rx="2.8" fill="#0F172A" stroke="#F8FAFC" strokeWidth="1.5" />
          <rect x="11.6" y="8.4" width="8.8" height="13.8" rx="1.2" fill="#38BDF8" />
          <circle cx="16" cy="23.9" r="1" fill="#F8FAFC" />
        </svg>
      );

    case 'Coding':
      return (
        <svg viewBox="0 0 32 32" className={className} fill="none" aria-hidden="true">
          <circle cx="16" cy="16" r="14.5" fill="#0F172A" />
          <circle cx="10.4" cy="9.4" r="1.4" fill="#FB7185" />
          <circle cx="14.4" cy="9.4" r="1.4" fill="#FBBF24" />
          <circle cx="18.4" cy="9.4" r="1.4" fill="#34D399" />
          <path d="M11.2 14L7.4 17.8L11.2 21.6" stroke="#38BDF8" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M20.8 14L24.6 17.8L20.8 21.6" stroke="#34D399" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M17.5 12.6L14.5 23" stroke="#FBBF24" strokeWidth="2.1" strokeLinecap="round" />
        </svg>
      );

    case 'News & Current Affairs':
      return (
        <svg viewBox="0 0 32 32" className={className} fill="none" aria-hidden="true">
          <defs>
            <linearGradient id="cat-news-c" x1="2" y1="2" x2="30" y2="30" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#EF4444" />
              <stop offset="100%" stopColor="#991B1B" />
            </linearGradient>
          </defs>
          <circle cx="16" cy="16" r="14.5" fill="url(#cat-news-c)" />
          <circle cx="16" cy="12.6" r="5.8" stroke="#FFFFFF" strokeWidth="1.5" />
          <ellipse cx="16" cy="12.6" rx="2.7" ry="5.8" stroke="#FCA5A5" strokeWidth="1.2" />
          <path d="M10.4 12.6H21.6" stroke="#FFFFFF" strokeWidth="1.2" />
          <rect x="6" y="19.8" width="20" height="5.4" rx="2.2" fill="#FFFFFF" />
          <text x="16" y="24" textAnchor="middle" fill="#B91C1C" fontSize="5.2" fontWeight="900" fontFamily="system-ui, sans-serif">
            NEWS
          </text>
        </svg>
      );

    case 'Education':
      return (
        <svg viewBox="0 0 32 32" className={className} fill="none" aria-hidden="true">
          <defs>
            <linearGradient id="cat-edu-c" x1="2" y1="2" x2="30" y2="30" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#10B981" />
              <stop offset="100%" stopColor="#0F766E" />
            </linearGradient>
          </defs>
          <circle cx="16" cy="16" r="14.5" fill="url(#cat-edu-c)" />
          <path d="M16 7.8L6.2 13L16 18.2L25.8 13L16 7.8Z" fill="#FFFFFF" />
          <path d="M10.2 15.6V20.4C10.2 22.1 12.8 23.4 16 23.4C19.2 23.4 21.8 22.1 21.8 20.4V15.6L16 18.6L10.2 15.6Z" fill="#D1FAE5" />
          <path d="M24.2 14V19.6" stroke="#FDE047" strokeWidth="1.7" strokeLinecap="round" />
          <circle cx="24.2" cy="20.8" r="1.5" fill="#FBBF24" />
        </svg>
      );

    case 'Music':
      return (
        <svg viewBox="0 0 32 32" className={className} fill="none" aria-hidden="true">
          <defs>
            <linearGradient id="cat-mus-c" x1="2" y1="2" x2="30" y2="30" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#FF0055" />
              <stop offset="55%" stopColor="#E11D48" />
              <stop offset="100%" stopColor="#7C3AED" />
            </linearGradient>
          </defs>
          <circle cx="16" cy="16" r="14.5" fill="url(#cat-mus-c)" />
          <circle cx="16" cy="16" r="10.4" stroke="rgba(255,255,255,0.42)" strokeWidth="1.4" />
          <path d="M13.8 21.2V11.2L21.8 9.4V19" stroke="#FFFFFF" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round" />
          <circle cx="11.6" cy="21.4" r="2.6" fill="#FFFFFF" />
          <circle cx="19.6" cy="19.4" r="2.6" fill="#FDE047" />
        </svg>
      );

    case '4K Cinema':
      return (
        <svg viewBox="0 0 32 32" className={className} fill="none" aria-hidden="true">
          <defs>
            <linearGradient id="cat-4k-c" x1="2" y1="2" x2="30" y2="30" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#0284C7" />
              <stop offset="52%" stopColor="#1D4ED8" />
              <stop offset="100%" stopColor="#0F172A" />
            </linearGradient>
          </defs>
          <circle cx="16" cy="16" r="14.5" fill="url(#cat-4k-c)" />
          <rect x="5.4" y="8.6" width="21.2" height="14.8" rx="3.4" stroke="#BAE6FD" strokeWidth="1.5" fill="rgba(255,255,255,0.12)" />
          <text x="16" y="19.4" textAnchor="middle" fill="#FFFFFF" fontSize="10.2" fontWeight="900" fontFamily="system-ui, sans-serif">
            4K
          </text>
        </svg>
      );

    case 'Live':
      return (
        <svg viewBox="0 0 32 32" className={className} fill="none" aria-hidden="true">
          <defs>
            <linearGradient id="cat-live-c" x1="2" y1="2" x2="30" y2="30" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#FF1744" />
              <stop offset="100%" stopColor="#B91C1C" />
            </linearGradient>
          </defs>
          <circle cx="16" cy="16" r="14.5" fill="url(#cat-live-c)" />
          <rect x="6" y="9" width="20" height="13" rx="3" fill="#FFFFFF" />
          <path d="M11.6 24.4H20.4" stroke="#FECDD3" strokeWidth="2" strokeLinecap="round" />
          <circle cx="10" cy="15.5" r="1.9" fill="#EF4444" />
          <text x="18.6" y="17.8" textAnchor="middle" fill="#BE123C" fontSize="5.8" fontWeight="900" fontFamily="system-ui, sans-serif">
            LIVE
          </text>
        </svg>
      );

    case 'Movies & Trailers':
      return (
        <svg viewBox="0 0 32 32" className={className} fill="none" aria-hidden="true">
          <defs>
            <linearGradient id="cat-mov-c" x1="2" y1="2" x2="30" y2="30" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#312E81" />
              <stop offset="55%" stopColor="#4F46E5" />
              <stop offset="100%" stopColor="#EC4899" />
            </linearGradient>
          </defs>
          <circle cx="16" cy="16" r="14.5" fill="url(#cat-mov-c)" />
          <rect x="7" y="12.2" width="18" height="11.6" rx="2.2" fill="#FFFFFF" />
          <path d="M7 12.2L8.2 8.2H24.4L25 12.2H7Z" fill="#FDE047" />
          <path d="M11.2 8.2L10 12.2M16.2 8.2L15 12.2M21.2 8.2L20 12.2" stroke="#1E1B4B" strokeWidth="1.7" />
          <path d="M14.2 15L19.2 18L14.2 21V15Z" fill="#4F46E5" />
        </svg>
      );

    case 'Cricket & Sports':
      return (
        <svg viewBox="0 0 32 32" className={className} fill="none" aria-hidden="true">
          <defs>
            <linearGradient id="cat-spo-c" x1="2" y1="2" x2="30" y2="30" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#22C55E" />
              <stop offset="100%" stopColor="#047857" />
            </linearGradient>
          </defs>
          <circle cx="16" cy="16" r="14.5" fill="url(#cat-spo-c)" />
          <path d="M10.4 7.8H21.6V13.8C21.6 16.9 19.1 19.4 16 19.4C12.9 19.4 10.4 16.9 10.4 13.8V7.8Z" fill="#FDE047" />
          <path d="M10.4 9.8H7.4C7.4 13.2 8.7 15 10.6 15.3M21.6 9.8H24.6C24.6 13.2 23.3 15 21.4 15.3" stroke="#FEF08A" strokeWidth="1.7" strokeLinecap="round" />
          <path d="M16 19.4V23.2M12 24.2H20" stroke="#FFFFFF" strokeWidth="2.1" strokeLinecap="round" />
        </svg>
      );

    case 'Podcasts':
      return (
        <svg viewBox="0 0 32 32" className={className} fill="none" aria-hidden="true">
          <defs>
            <linearGradient id="cat-pod-c" x1="2" y1="2" x2="30" y2="30" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#9333EA" />
              <stop offset="100%" stopColor="#F59E0B" />
            </linearGradient>
          </defs>
          <circle cx="16" cy="16" r="14.5" fill="url(#cat-pod-c)" />
          <rect x="12.6" y="6.8" width="6.8" height="11.4" rx="3.4" fill="#FFFFFF" />
          <path d="M9.2 15.2C9.2 19 12.2 22 16 22C19.8 22 22.8 19 22.8 15.2" stroke="#FDE68A" strokeWidth="2" strokeLinecap="round" />
          <path d="M16 22V25.2M12.6 25.2H19.4" stroke="#FFFFFF" strokeWidth="2" strokeLinecap="round" />
        </svg>
      );

    case 'Gaming':
      return (
        <svg viewBox="0 0 32 32" className={className} fill="none" aria-hidden="true">
          <defs>
            <linearGradient id="cat-gam-c" x1="2" y1="2" x2="30" y2="30" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#7C3AED" />
              <stop offset="100%" stopColor="#2563EB" />
            </linearGradient>
          </defs>
          <circle cx="16" cy="16" r="14.5" fill="url(#cat-gam-c)" />
          <path d="M10.2 11.2H21.8C23.8 11.2 25.4 12.8 25.6 14.8L26.1 20C26.3 21.8 24.6 23 23 22.2L20.4 20.4H11.6L9 22.2C7.4 23 5.7 21.8 5.9 20L6.4 14.8C6.6 12.8 8.2 11.2 10.2 11.2Z" fill="#FFFFFF" />
          <path d="M10.4 16H13.6M12 14.4V17.6" stroke="#4F46E5" strokeWidth="1.9" strokeLinecap="round" />
          <circle cx="19.8" cy="15.2" r="1.3" fill="#EC4899" />
          <circle cx="22" cy="17.4" r="1.3" fill="#10B981" />
        </svg>
      );

    case 'Science & Space':
      return (
        <svg viewBox="0 0 32 32" className={className} fill="none" aria-hidden="true">
          <defs>
            <linearGradient id="cat-spc-c" x1="2" y1="2" x2="30" y2="30" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#0F172A" />
              <stop offset="55%" stopColor="#1D4ED8" />
              <stop offset="100%" stopColor="#06B6D4" />
            </linearGradient>
          </defs>
          <circle cx="16" cy="16" r="14.5" fill="url(#cat-spc-c)" />
          <circle cx="16" cy="16" r="6" fill="#38BDF8" />
          <ellipse cx="16" cy="16" rx="11.2" ry="3.5" transform="rotate(-24 16 16)" stroke="#FDE047" strokeWidth="1.9" />
          <circle cx="23.2" cy="8.8" r="1.4" fill="#FFFFFF" />
        </svg>
      );

    case 'Finance & Business':
      return (
        <svg viewBox="0 0 32 32" className={className} fill="none" aria-hidden="true">
          <defs>
            <linearGradient id="cat-fin-c" x1="2" y1="2" x2="30" y2="30" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#14B8A6" />
              <stop offset="100%" stopColor="#065F46" />
            </linearGradient>
          </defs>
          <circle cx="16" cy="16" r="14.5" fill="url(#cat-fin-c)" />
          <rect x="7.4" y="18.8" width="3.6" height="6" rx="1.1" fill="#A7F3D0" />
          <rect x="14.2" y="15.2" width="3.6" height="9.6" rx="1.1" fill="#FFFFFF" />
          <rect x="21" y="11.2" width="3.6" height="13.6" rx="1.1" fill="#FDE047" />
          <path d="M7.8 14.8L14 10.6L17.8 12L24 7.4M24 7.4H19.8M24 7.4V11.4" stroke="#FFFFFF" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );

    case 'Health & Fitness':
      return (
        <svg viewBox="0 0 32 32" className={className} fill="none" aria-hidden="true">
          <defs>
            <linearGradient id="cat-fit-c" x1="2" y1="2" x2="30" y2="30" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#F43F5E" />
              <stop offset="100%" stopColor="#EA580C" />
            </linearGradient>
          </defs>
          <circle cx="16" cy="16" r="14.5" fill="url(#cat-fit-c)" />
          <path d="M16 24.4C16 24.4 7.6 19.2 7.6 13.2C7.6 10.3 9.7 8.1 12.4 8.1C14 8.1 15.4 9 16 10.3C16.6 9 18 8.1 19.6 8.1C22.3 8.1 24.4 10.3 24.4 13.2C24.4 19.2 16 24.4 16 24.4Z" fill="#FFFFFF" />
          <path d="M10 15.2H13.1L14.8 12.4L16.9 18.2L18.5 15.2H22" stroke="#E11D48" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );

    default:
      return (
        <svg viewBox="0 0 32 32" className={className} fill="none" aria-hidden="true">
          <circle cx="16" cy="16" r="14.5" fill="#0284C7" />
          <path d="M12.6 10L22.6 16L12.6 22V10Z" fill="#FFFFFF" />
        </svg>
      );
  }
}

export function RadioCategoryLogo({ category, className = 'w-7 h-7 sm:w-8 sm:h-8 shrink-0' }: LogoProps) {
  switch (category) {
    case 'Hindi Music':
      return (
        <svg viewBox="0 0 32 32" className={className} fill="none" aria-hidden="true">
          <defs>
            <linearGradient id="rad-hi" x1="2" y1="2" x2="30" y2="30" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#FF3B30" />
              <stop offset="55%" stopColor="#F59E0B" />
              <stop offset="100%" stopColor="#EC4899" />
            </linearGradient>
          </defs>
          <circle cx="16" cy="16" r="14.5" fill="url(#rad-hi)" />
          <circle cx="16" cy="16" r="9.6" stroke="rgba(255,255,255,0.45)" strokeWidth="1.5" />
          <path d="M13.8 21V11.2L21.6 9.5V19" stroke="#FFFFFF" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round" />
          <circle cx="11.7" cy="21.2" r="2.5" fill="#FFFFFF" />
          <circle cx="19.5" cy="19.3" r="2.5" fill="#FEF08A" />
        </svg>
      );

    case 'All India Radio':
      return (
        <svg viewBox="0 0 32 32" className={className} fill="none" aria-hidden="true">
          <defs>
            <linearGradient id="rad-air" x1="2" y1="2" x2="30" y2="30" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#FF9933" />
              <stop offset="52%" stopColor="#1D4ED8" />
              <stop offset="100%" stopColor="#138808" />
            </linearGradient>
          </defs>
          <circle cx="16" cy="16" r="14.5" fill="url(#rad-air)" />
          {/* Akashvani Broadcast Tower + Waves */}
          <circle cx="16" cy="12" r="2.2" fill="#FEF08A" />
          <path d="M12.4 24.4L16 14.2L19.6 24.4M13.5 21H18.5" stroke="#FFFFFF" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M11 8.8C9.2 10.6 9.2 13.4 11 15.2M21 8.8C22.8 10.6 22.8 13.4 21 15.2" stroke="#FEF08A" strokeWidth="1.7" strokeLinecap="round" />
          <path d="M8.4 6.8C5.8 9.6 5.8 14.4 8.4 17.2M23.6 6.8C26.2 9.6 26.2 14.4 23.6 17.2" stroke="rgba(255,255,255,0.75)" strokeWidth="1.4" strokeLinecap="round" />
        </svg>
      );

    case 'Music TV':
      return (
        <svg viewBox="0 0 32 32" className={className} fill="none" aria-hidden="true">
          <defs>
            <linearGradient id="rad-mtv" x1="2" y1="2" x2="30" y2="30" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#6366F1" />
              <stop offset="55%" stopColor="#EC4899" />
              <stop offset="100%" stopColor="#F59E0B" />
            </linearGradient>
          </defs>
          <circle cx="16" cy="16" r="14.5" fill="url(#rad-mtv)" />
          <rect x="6.8" y="9.2" width="18.4" height="12.6" rx="2.8" fill="#FFFFFF" />
          <path d="M12 24.2H20M12.2 6.8L16 9.2L19.8 6.8" stroke="#FDE68A" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M14.6 18.4V12.6L19.6 11.6V17.2" stroke="#DB2777" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" />
          <circle cx="13.2" cy="18.6" r="1.6" fill="#4F46E5" />
          <circle cx="18.2" cy="17.5" r="1.6" fill="#DB2777" />
        </svg>
      );

    case 'YouTube Live':
      return (
        <svg viewBox="0 0 32 32" className={className} fill="none" aria-hidden="true">
          <defs>
            <linearGradient id="rad-ytl" x1="2" y1="2" x2="30" y2="30" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#FF0033" />
              <stop offset="100%" stopColor="#B91C1C" />
            </linearGradient>
          </defs>
          <circle cx="16" cy="16" r="14.5" fill="url(#rad-ytl)" />
          <rect x="6.5" y="10" width="19" height="12" rx="3.4" fill="#FFFFFF" />
          <path d="M14 13.2L19.6 16L14 18.8V13.2Z" fill="#DC2626" />
          <circle cx="23.4" cy="8.4" r="2.2" fill="#FEF08A" />
        </svg>
      );

    case 'Music FM':
      return (
        <svg viewBox="0 0 32 32" className={className} fill="none" aria-hidden="true">
          <defs>
            <linearGradient id="rad-fm" x1="2" y1="2" x2="30" y2="30" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#0284C7" />
              <stop offset="55%" stopColor="#06B6D4" />
              <stop offset="100%" stopColor="#10B981" />
            </linearGradient>
          </defs>
          <circle cx="16" cy="16" r="14.5" fill="url(#rad-fm)" />
          <rect x="6.4" y="11" width="19.2" height="12.2" rx="3" fill="#FFFFFF" />
          <path d="M9.6 11L19.6 6.8" stroke="#FEF08A" strokeWidth="1.9" strokeLinecap="round" />
          <circle cx="11.6" cy="17.2" r="2.8" fill="#0284C7" />
          <rect x="16.2" y="14.4" width="6.8" height="2" rx="1" fill="#0EA5E9" />
          <rect x="16.2" y="18" width="6.8" height="2" rx="1" fill="#10B981" />
        </svg>
      );

    case 'Remix':
      return (
        <svg viewBox="0 0 32 32" className={className} fill="none" aria-hidden="true">
          <defs>
            <linearGradient id="rad-rmx" x1="2" y1="2" x2="30" y2="30" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#9333EA" />
              <stop offset="55%" stopColor="#EC4899" />
              <stop offset="100%" stopColor="#06B6D4" />
            </linearGradient>
          </defs>
          <circle cx="16" cy="16" r="14.5" fill="url(#rad-rmx)" />
          <circle cx="16" cy="16" r="8.6" fill="#0F172A" stroke="#FFFFFF" strokeWidth="1.6" />
          <circle cx="16" cy="16" r="3.4" fill="#FDE047" />
          <circle cx="16" cy="16" r="1.2" fill="#0F172A" />
          <path d="M23.5 9.5L19.6 15.2" stroke="#38BDF8" strokeWidth="2.1" strokeLinecap="round" />
        </svg>
      );

    case 'Bhakti':
      return (
        <svg viewBox="0 0 32 32" className={className} fill="none" aria-hidden="true">
          <defs>
            <linearGradient id="rad-bhk" x1="2" y1="2" x2="30" y2="30" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#F59E0B" />
              <stop offset="55%" stopColor="#EA580C" />
              <stop offset="100%" stopColor="#DC2626" />
            </linearGradient>
          </defs>
          <circle cx="16" cy="16" r="14.5" fill="url(#rad-bhk)" />
          {/* Glowing Golden Temple Diya & Flame */}
          <path d="M16 6.6C18.4 10 19.6 12.2 19.6 14.2C19.6 16.2 18 17.6 16 17.6C14 17.6 12.4 16.2 12.4 14.2C12.4 12.2 13.6 10 16 6.6Z" fill="#FEF08A" />
          <path d="M16 10.6C17.1 12.2 17.6 13.2 17.6 14.3C17.6 15.2 16.9 16 16 16C15.1 16 14.4 15.2 14.4 14.3C14.4 13.2 14.9 12.2 16 10.6Z" fill="#FFFFFF" />
          <path d="M7.6 18.6H24.4C23.5 22.4 20.1 24.8 16 24.8C11.9 24.8 8.5 22.4 7.6 18.6Z" fill="#FFFFFF" />
        </svg>
      );

    case 'Ghazal':
      return (
        <svg viewBox="0 0 32 32" className={className} fill="none" aria-hidden="true">
          <defs>
            <linearGradient id="rad-ghz" x1="2" y1="2" x2="30" y2="30" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#5B21B6" />
              <stop offset="55%" stopColor="#9333EA" />
              <stop offset="100%" stopColor="#DB2777" />
            </linearGradient>
          </defs>
          <circle cx="16" cy="16" r="14.5" fill="url(#rad-ghz)" />
          {/* Velvet Moon & Acoustic Mehfil Strings */}
          <path d="M19.8 21.8C16.1 23 12.1 21 10.9 17.3C9.7 13.6 11.7 9.6 15.4 8.4C16.2 8.1 17 8 17.8 8.1C15.4 9.5 14.3 12.4 15.2 15.2C16.1 18 18.7 19.7 21.4 19.5C20.9 20.5 20.5 21.4 19.8 21.8Z" fill="#FEF08A" />
          <circle cx="21.2" cy="11.4" r="1.5" fill="#FFFFFF" />
          <circle cx="23.4" cy="15.2" r="1.1" fill="#FDE68A" />
        </svg>
      );

    case 'Pakistani Music':
      return (
        <svg viewBox="0 0 32 32" className={className} fill="none" aria-hidden="true">
          <defs>
            <linearGradient id="rad-pk" x1="2" y1="2" x2="30" y2="30" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#059669" />
              <stop offset="55%" stopColor="#047857" />
              <stop offset="100%" stopColor="#0F766E" />
            </linearGradient>
          </defs>
          <circle cx="16" cy="16" r="14.5" fill="url(#rad-pk)" />
          <path d="M18.4 22.4C14.6 23.2 10.8 20.8 10 17C9.2 13.2 11.6 9.4 15.4 8.6C16.2 8.4 17 8.4 17.8 8.6C15.2 9.8 13.9 12.7 14.6 15.6C15.3 18.5 17.9 20.4 20.8 20.4C20.1 21.4 19.3 22.1 18.4 22.4Z" fill="#FFFFFF" />
          <path d="M21 10.6L21.8 12.6L24 12.8L22.3 14.2L22.8 16.3L21 15.1L19.2 16.3L19.7 14.2L18 12.8L20.2 12.6L21 10.6Z" fill="#FEF08A" />
        </svg>
      );

    case 'News & Sports':
      return <CategoryLogo category="News & Current Affairs" className={className} />;

    case 'Bhojpuri':
      return (
        <svg viewBox="0 0 32 32" className={className} fill="none" aria-hidden="true">
          <defs>
            <linearGradient id="rad-bhoj" x1="2" y1="2" x2="30" y2="30" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#F59E0B" />
              <stop offset="55%" stopColor="#EA580C" />
              <stop offset="100%" stopColor="#E11D48" />
            </linearGradient>
          </defs>
          <circle cx="16" cy="16" r="14.5" fill="url(#rad-bhoj)" />
          {/* Festive Indian Folk Dholak & Golden Rhythm */}
          <ellipse cx="16" cy="16" rx="9" ry="5.6" fill="#FFFFFF" />
          <ellipse cx="8.6" cy="16" rx="2.6" ry="5.2" fill="#FEF08A" stroke="#B45309" strokeWidth="1.2" />
          <ellipse cx="23.4" cy="16" rx="2.6" ry="5.2" fill="#FEF08A" stroke="#B45309" strokeWidth="1.2" />
          <path d="M11.6 11.4L14.4 20.6M14.4 10.8L17.6 21.2M17.6 11.2L20.4 20.6" stroke="#EA580C" strokeWidth="1.5" strokeLinecap="round" />
        </svg>
      );

    case 'Haryanvi':
      return (
        <svg viewBox="0 0 32 32" className={className} fill="none" aria-hidden="true">
          <defs>
            <linearGradient id="rad-har" x1="2" y1="2" x2="30" y2="30" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#16A34A" />
              <stop offset="55%" stopColor="#0EA5E9" />
              <stop offset="100%" stopColor="#2563EB" />
            </linearGradient>
          </defs>
          <circle cx="16" cy="16" r="14.5" fill="url(#rad-har)" />
          {/* Energetic Desi Bass Soundwave + Crown */}
          <path d="M8.5 18.5V13.5M12.2 21.5V10.5M16 23.5V8.5M19.8 21.5V10.5M23.5 18.5V13.5" stroke="#FFFFFF" strokeWidth="2.4" strokeLinecap="round" />
          <circle cx="16" cy="8.2" r="1.8" fill="#FDE047" />
        </svg>
      );

    case 'Regional':
      return (
        <svg viewBox="0 0 32 32" className={className} fill="none" aria-hidden="true">
          <defs>
            <linearGradient id="rad-reg" x1="2" y1="2" x2="30" y2="30" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#F97316" />
              <stop offset="50%" stopColor="#0EA5E9" />
              <stop offset="100%" stopColor="#10B981" />
            </linearGradient>
          </defs>
          <circle cx="16" cy="16" r="14.5" fill="url(#rad-reg)" />
          <circle cx="16" cy="16" r="7.2" stroke="#FFFFFF" strokeWidth="1.8" />
          <ellipse cx="16" cy="16" rx="3.4" ry="7.2" stroke="#FEF08A" strokeWidth="1.5" />
          <path d="M8.8 16H23.2" stroke="#FFFFFF" strokeWidth="1.5" />
        </svg>
      );

    case 'English':
      return (
        <svg viewBox="0 0 32 32" className={className} fill="none" aria-hidden="true">
          <defs>
            <linearGradient id="rad-en" x1="2" y1="2" x2="30" y2="30" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#2563EB" />
              <stop offset="55%" stopColor="#6366F1" />
              <stop offset="100%" stopColor="#06B6D4" />
            </linearGradient>
          </defs>
          <circle cx="16" cy="16" r="14.5" fill="url(#rad-en)" />
          {/* Studio Global Pop Headphones */}
          <path d="M8.8 17.5V15.8C8.8 11.8 12 8.6 16 8.6C20 8.6 23.2 11.8 23.2 15.8V17.5" stroke="#FFFFFF" strokeWidth="2.2" strokeLinecap="round" />
          <rect x="7.4" y="16.4" width="3.8" height="6.6" rx="1.8" fill="#FEF08A" />
          <rect x="20.8" y="16.4" width="3.8" height="6.6" rx="1.8" fill="#FEF08A" />
        </svg>
      );

    default:
      return (
        <svg viewBox="0 0 32 32" className={className} fill="none" aria-hidden="true">
          <defs>
            <linearGradient id="rad-all" x1="2" y1="2" x2="30" y2="30" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#0EA5E9" />
              <stop offset="55%" stopColor="#6366F1" />
              <stop offset="100%" stopColor="#EC4899" />
            </linearGradient>
          </defs>
          <circle cx="16" cy="16" r="14.5" fill="url(#rad-all)" />
          <circle cx="16" cy="16" r="2.6" fill="#FFFFFF" />
          <path d="M11.6 11.6C9.2 14 9.2 18 11.6 20.4M20.4 11.6C22.8 14 22.8 18 20.4 20.4" stroke="#FEF08A" strokeWidth="1.9" strokeLinecap="round" />
          <path d="M8.6 8.6C4.8 12.6 4.8 19.4 8.6 23.4M23.4 8.6C27.2 12.6 27.2 19.4 23.4 23.4" stroke="#FFFFFF" strokeWidth="1.6" strokeLinecap="round" />
        </svg>
      );
  }
}

export function MusicMoodLogo({ category, className = 'w-7 h-7 sm:w-8 sm:h-8 shrink-0' }: LogoProps) {
  switch (category) {
    case 'Motivation':
      return <CategoryLogo category="Motivation" className={className} />;
    case 'All':
      return <CategoryLogo category="For You" className={className} />;
    case 'Trending':
      return (
        <svg viewBox="0 0 32 32" className={className} fill="none" aria-hidden="true">
          <defs>
            <linearGradient id="mm-trd" x1="2" y1="2" x2="30" y2="30" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#FF3B30" />
              <stop offset="55%" stopColor="#F97316" />
              <stop offset="100%" stopColor="#FACC15" />
            </linearGradient>
          </defs>
          <circle cx="16" cy="16" r="14.5" fill="url(#mm-trd)" />
          <path d="M8 21L13.5 15.2L17.2 18.6L23.8 11.2M23.8 11.2H18.8M23.8 11.2V16" stroke="#FFFFFF" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case 'Podcasts':
      return <CategoryLogo category="Podcasts" className={className} />;
    case 'Bollywood':
      return <RadioCategoryLogo category="Hindi Music" className={className} />;
    case 'Romance':
      return (
        <svg viewBox="0 0 32 32" className={className} fill="none" aria-hidden="true">
          <defs>
            <linearGradient id="mm-rom" x1="2" y1="2" x2="30" y2="30" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#FF2D55" />
              <stop offset="100%" stopColor="#EC4899" />
            </linearGradient>
          </defs>
          <circle cx="16" cy="16" r="14.5" fill="url(#mm-rom)" />
          <path d="M16 23.8C16 23.8 8 18.8 8 13.2C8 10.4 10.1 8.4 12.6 8.4C14.2 8.4 15.4 9.2 16 10.5C16.6 9.2 17.8 8.4 19.4 8.4C21.9 8.4 24 10.4 24 13.2C24 18.8 16 23.8 16 23.8Z" fill="#FFFFFF" />
        </svg>
      );
    case 'Party':
      return (
        <svg viewBox="0 0 32 32" className={className} fill="none" aria-hidden="true">
          <defs>
            <linearGradient id="mm-pty" x1="2" y1="2" x2="30" y2="30" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#F59E0B" />
              <stop offset="55%" stopColor="#EC4899" />
              <stop offset="100%" stopColor="#7C3AED" />
            </linearGradient>
          </defs>
          <circle cx="16" cy="16" r="14.5" fill="url(#mm-pty)" />
          <path d="M16 7C18.8 11.2 21.8 13.8 21.8 17.6C21.8 20.9 19.2 23.6 16 23.6C12.8 23.6 10.2 20.9 10.2 17.6C10.2 14.4 12.4 12.2 13.6 10.6C14 12.4 15 13 15.6 12.2C16.4 11.2 16.4 9 16 7Z" fill="#FEF08A" />
        </svg>
      );
    case 'Lo-Fi':
      return (
        <svg viewBox="0 0 32 32" className={className} fill="none" aria-hidden="true">
          <defs>
            <linearGradient id="mm-lofi" x1="2" y1="2" x2="30" y2="30" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#4F46E5" />
              <stop offset="55%" stopColor="#7C3AED" />
              <stop offset="100%" stopColor="#0EA5E9" />
            </linearGradient>
          </defs>
          <circle cx="16" cy="16" r="14.5" fill="url(#mm-lofi)" />
          <path d="M9.5 14.4H20.2V19.6C20.2 21.8 18.4 23.6 16.2 23.6H13.5C11.3 23.6 9.5 21.8 9.5 19.6V14.4Z" fill="#FFFFFF" />
          <path d="M20.2 15.4H21.8C23 15.4 23.8 16.2 23.8 17.4C23.8 18.6 23 19.4 21.8 19.4H20.2" stroke="#FEF08A" strokeWidth="1.9" />
          <path d="M12.4 11.4V9.2M15.4 11.4V8.6M18.4 11.4V9.4" stroke="#BAE6FD" strokeWidth="1.7" strokeLinecap="round" />
        </svg>
      );
    case 'Workout':
      return (
        <svg viewBox="0 0 32 32" className={className} fill="none" aria-hidden="true">
          <defs>
            <linearGradient id="mm-wrk" x1="2" y1="2" x2="30" y2="30" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#16A34A" />
              <stop offset="100%" stopColor="#0284C7" />
            </linearGradient>
          </defs>
          <circle cx="16" cy="16" r="14.5" fill="url(#mm-wrk)" />
          <path d="M11 16H21" stroke="#FFFFFF" strokeWidth="2.8" strokeLinecap="round" />
          <rect x="7.4" y="11.2" width="3.4" height="9.6" rx="1.4" fill="#FEF08A" />
          <rect x="21.2" y="11.2" width="3.4" height="9.6" rx="1.4" fill="#FEF08A" />
        </svg>
      );
    case 'Remix':
      return <RadioCategoryLogo category="Remix" className={className} />;
    case 'Bhojpuri':
      return <RadioCategoryLogo category="Bhojpuri" className={className} />;
    case 'Haryanvi':
      return <RadioCategoryLogo category="Haryanvi" className={className} />;
    case 'Bhakti':
    case 'Spirituality':
      return <RadioCategoryLogo category="Bhakti" className={className} />;
    case 'Ghazal':
    case 'Sufi':
      return <RadioCategoryLogo category="Ghazal" className={className} />;
    case 'English':
      return <RadioCategoryLogo category="English" className={className} />;
    case 'Punjabi':
      return (
        <svg viewBox="0 0 32 32" className={className} fill="none" aria-hidden="true">
          <defs>
            <linearGradient id="mm-punj" x1="2" y1="2" x2="30" y2="30" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#F59E0B" />
              <stop offset="55%" stopColor="#10B981" />
              <stop offset="100%" stopColor="#0284C7" />
            </linearGradient>
          </defs>
          <circle cx="16" cy="16" r="14.5" fill="url(#mm-punj)" />
          <path d="M9.5 19.5V12.5M13.8 22.5V9.5M18.2 22.5V9.5M22.5 19.5V12.5" stroke="#FFFFFF" strokeWidth="2.5" strokeLinecap="round" />
        </svg>
      );
    case 'Stories':
    case 'Self-Help':
    case 'Biography':
      return <CategoryLogo category="Education" className={className} />;
    case 'Horror':
      return (
        <svg viewBox="0 0 32 32" className={className} fill="none" aria-hidden="true">
          <circle cx="16" cy="16" r="14.5" fill="#1E1B4B" />
          <path d="M16 7.8C11.6 7.8 9 11 9 15.4V23.4L11.8 21.4L14.6 23.4L16 21.8L17.4 23.4L20.2 21.4L23 23.4V15.4C23 11 20.4 7.8 16 7.8Z" fill="#E2E8F0" />
          <circle cx="13.4" cy="14.8" r="1.6" fill="#0F172A" />
          <circle cx="18.6" cy="14.8" r="1.6" fill="#0F172A" />
        </svg>
      );
    case 'Indie':
    case 'Viral 50':
    case '90s Gold':
    case 'Spatial 3D':
    default:
      return <CategoryLogo category="Music" className={className} />;
  }
}
