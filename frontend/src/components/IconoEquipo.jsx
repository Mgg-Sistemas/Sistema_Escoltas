export const ICONO_DRON = ':dron:';

export default function IconoEquipo({ emoji }) {
  if (emoji !== ICONO_DRON) return emoji;
  return (
    <svg aria-hidden="true" className="inline-block size-[1em] align-middle text-sky-300" viewBox="0 0 24 24"
      fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
      <path d="m9 9-4-4m10 4 4-4m-4 10 4 4M9 15l-4 4" />
      <circle cx="5" cy="5" r="3" /><circle cx="19" cy="5" r="3" />
      <circle cx="5" cy="19" r="3" /><circle cx="19" cy="19" r="3" />
      <rect x="8.5" y="8.5" width="7" height="7" rx="2" />
    </svg>
  );
}
