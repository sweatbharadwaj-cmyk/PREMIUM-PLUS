/**
 * Signature 360° Round 3D Crystal-Jewel "P" Orb + "remium+" Wordmark.
 * The round 3D sphere IS the letter "P", reading seamlessly as (P)remium+.
 */
export function BrandLogo() {
  return (
    <div className="inline-flex items-center gap-0.5 select-none group" aria-label="Premium Plus">
      {/* 360° Fully Round 3D Sculpted Crystal Sphere with "P" */}
      <span
        className="relative w-9 h-9 sm:w-10 sm:h-10 rounded-full flex items-center justify-center shrink-0 overflow-hidden transition-transform duration-200 group-hover:scale-105"
        style={{
          background:
            'radial-gradient(circle at 30% 22%, #FF8A65 0%, #EF4444 42%, #B91C1C 78%, #7F1D1D 100%)',
          border: '1.75px solid rgba(255, 255, 255, 0.92)',
          boxShadow:
            '0 9px 20px -5px rgba(220, 38, 38, 0.52), 0 0 0 2px rgba(251, 191, 36, 0.28), inset 0 2.5px 4px rgba(255, 255, 255, 0.88), inset 0 -4px 7px rgba(127, 29, 29, 0.55)',
        }}
      >
        {/* Top 3D Specular Glass Dome */}
        <span
          className="pointer-events-none absolute top-[2px] left-[16%] right-[16%] h-[40%] rounded-full"
          style={{
            background:
              'linear-gradient(180deg, rgba(255,255,255,0.92) 0%, rgba(255,255,255,0.14) 76%, rgba(255,255,255,0) 100%)',
          }}
          aria-hidden="true"
        />
        {/* Bottom Golden Rim Caustic */}
        <span
          className="pointer-events-none absolute bottom-[2px] left-[22%] right-[22%] h-[20%] rounded-full"
          style={{
            background:
              'linear-gradient(0deg, rgba(254, 240, 138, 0.72) 0%, rgba(254, 240, 138, 0) 100%)',
          }}
          aria-hidden="true"
        />

        {/* Sculpted Bold "P" Letterform Emblem */}
        <svg viewBox="0 0 36 36" className="w-6 h-6 sm:w-[26px] sm:h-[26px] relative z-10" fill="none" aria-hidden="true">
          <defs>
            <linearGradient id="p-orb-letter" x1="10" y1="7" x2="26" y2="29" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#FFFFFF" />
              <stop offset="68%" stopColor="#FEF3C7" />
              <stop offset="100%" stopColor="#FDE047" />
            </linearGradient>
          </defs>
          <path
            d="M11.8 28.5V7.8H19.4C24.2 7.8 27.2 10.5 27.2 14.8C27.2 19.1 24.2 21.8 19.4 21.8H16.2V28.5H11.8ZM16.2 18.1H19.1C21.4 18.1 22.8 16.9 22.8 14.8C22.8 12.7 21.4 11.5 19.1 11.5H16.2V18.1Z"
            fill="url(#p-orb-letter)"
            style={{ filter: 'drop-shadow(0 2px 3px rgba(127, 29, 29, 0.65))' }}
          />
        </svg>
      </span>

      {/* Immediately continues with "remium+" (NO double P!) */}
      <span className="inline-flex items-baseline leading-none ml-0.5">
        <span
          className="font-display font-extrabold text-[19px] sm:text-[22px] tracking-[-0.04em] text-[#0F172A] dark:text-white"
          style={{
            textShadow: '0 1px 0 rgba(255,255,255,0.45)',
          }}
        >
          remium
        </span>
        <span
          className="font-display font-black text-[15px] sm:text-[17px] -translate-y-2 ml-[1px] bg-gradient-to-br from-rose-500 via-amber-500 to-orange-500 bg-clip-text text-transparent"
          style={{
            filter: 'drop-shadow(0 1px 4px rgba(244, 63, 94, 0.40))',
          }}
        >
          +
        </span>
      </span>
    </div>
  );
}
