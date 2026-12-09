import type { AgentName } from '../types';

/** Simple inline SVG icon per agent (decorative; callers provide text labels). */
export function AgentIcon({
  agent,
  className = 'h-5 w-5',
}: {
  agent: AgentName;
  className?: string;
}) {
  const common = {
    className,
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 1.8,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
    'aria-hidden': true,
  };
  switch (agent) {
    case 'mastermind':
      // A node graph: breaking work into connected steps.
      return (
        <svg {...common}>
          <circle cx="12" cy="5" r="2.5" />
          <circle cx="5" cy="18" r="2.5" />
          <circle cx="19" cy="18" r="2.5" />
          <path d="M11 7.3 6.2 15.8M13 7.3l4.8 8.5M7.5 18h9" />
        </svg>
      );
    case 'workhorse':
      // A wrench: doing the work.
      return (
        <svg {...common}>
          <path d="M14.7 6.3a4 4 0 0 0-5.4 5.4L3.6 17.4a1.9 1.9 0 0 0 2.7 2.7l5.7-5.7a4 4 0 0 0 5.4-5.4l-2.5 2.5-2.4-.6-.6-2.4z" />
        </svg>
      );
    case 'devils_advocate':
      // A shield with an exclamation: checking for risks.
      return (
        <svg {...common}>
          <path d="M12 3 5 6v5c0 4.4 3 8.3 7 9.5 4-1.2 7-5.1 7-9.5V6z" />
          <path d="M12 8v4.5M12 15.8v.2" />
        </svg>
      );
    default:
      return (
        <svg {...common}>
          <circle cx="12" cy="12" r="8" />
          <path d="M12 8v4l2.5 2" />
        </svg>
      );
  }
}
