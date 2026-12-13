/**
 * Custom domain-specific crisp icons for FM Radio Receiver and Offline Media Player
 * (replaces generic hotspot/hard-drive icons with instantly recognizable symbols).
 */

export function FmRadioReceiverIcon({ className = 'w-5 h-5' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      {/* Classic extendable FM telescopic antenna */}
      <path d="M6.5 8.5L16.8 3.2" />
      <circle cx="17.5" cy="2.9" r="0.9" fill="currentColor" stroke="none" />
      {/* Radio body */}
      <rect x="2.75" y="8.5" width="18.5" height="12" rx="2.6" />
      {/* Speaker grille (left side) */}
      <circle cx="8.2" cy="14.5" r="3" />
      <circle cx="8.2" cy="14.5" r="0.9" fill="currentColor" stroke="none" />
      {/* Frequency dial window + tuning knob (right side) */}
      <path d="M13.7 11.8h4.8" />
      <path d="M13.7 14.5h2.2" />
      <circle cx="17.2" cy="16.8" r="1.4" />
    </svg>
  );
}

export function OfflinePlayerIcon({ className = 'w-5 h-5' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      {/* Portable media player frame */}
      <rect x="3.25" y="3.75" width="17.5" height="16.5" rx="4" />
      {/* Crisp play triangle inside */}
      <path
        d="M10 8.9l5.2 3.1-5.2 3.1V8.9z"
        fill="currentColor"
        strokeLinejoin="round"
      />
      {/* Subtle bottom audio progress track */}
      <path d="M7.2 17.3h9.6" strokeWidth="1.6" />
    </svg>
  );
}
