/** Small line icons for the plan actions (decorative; every button has a text label). */
const PATHS = {
  copy: 'M9 9h10v12H9zM5 15V3h10',
  print: 'M7 9V3h10v6M7 17H4v-7h16v7h-3M7 14h10v7H7z',
  calendar: 'M4 6h16v15H4zM4 10h16M8 3v5M16 3v5',
  whatsapp:
    'M4 20l1.3-4A8 8 0 1 1 8.5 19.2zM9 9c0 3 3 6 6 6l1.2-1.4-2.2-1-1 .9c-1-.5-2-1.5-2.5-2.5l.9-1-1-2.2z',
  save: 'M6 3h12v18l-6-4-6 4z',
  mail: 'M3 6h18v12H3zM3 6l9 7 9-7',
  plus: 'M12 5v14M5 12h14',
} as const;

export type ActionIconName = keyof typeof PATHS;

export function ActionIcon({
  name,
  className = 'h-4 w-4',
}: {
  name: ActionIconName;
  className?: string;
}) {
  return (
    <svg
      viewBox="0 0 24 24"
      className={className}
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={PATHS[name]} />
    </svg>
  );
}
