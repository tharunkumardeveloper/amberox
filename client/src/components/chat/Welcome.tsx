import { ConciergeAvatar } from './ConciergeAvatar';

const QUICK_STARTS = [
  { emoji: '🎓', text: 'Tech fest · 200 guests · ₹50k' },
  { emoji: '🎂', text: 'Birthday for 30 · ₹15k' },
  { emoji: '🛠', text: 'Workshop next Friday · 60 people' },
];

/** The concierge's greeting with one-tap example briefs and the free recorded run. */
export function Welcome({
  onChip,
  onRecorded,
  disabled,
  chatEnabled,
  model,
}: {
  onChip: (text: string) => void;
  onRecorded: () => void;
  disabled: boolean;
  chatEnabled: boolean;
  model?: string;
}) {
  return (
    <li className="flex gap-2.5">
      <ConciergeAvatar />
      <div className="min-w-0 flex-1">
        <p className="text-xs font-semibold text-amber-300">Amberox concierge</p>
        <div className="mt-1 rounded-2xl rounded-tl-md border border-amber-400/20 bg-stone-900/80 px-3.5 py-2.5 text-sm leading-relaxed text-stone-200">
          Tell me about your event in your own words — I’ll fill the brief, then three agents will
          plan, build and argue until it’s safe to run.
        </div>
        <div className="mt-2 flex flex-wrap gap-2">
          {QUICK_STARTS.map((chip) => (
            <button
              key={chip.text}
              type="button"
              className="chip"
              onClick={() => onChip(`${chip.emoji} ${chip.text}`)}
              disabled={disabled || !chatEnabled}
            >
              <span aria-hidden="true">{chip.emoji}</span> {chip.text}
            </button>
          ))}
          <button
            type="button"
            className="chip border-sky-400/40 text-sky-200"
            onClick={onRecorded}
            disabled={disabled}
          >
            <span aria-hidden="true">▶</span> Watch a recorded run
          </button>
        </div>
        <p className="mt-2 text-[11px] text-stone-400">
          Concierge on Groq · planning on Google Gemini{model ? ` (${model})` : ''}. Your inputs are
          only used to make your plan.
        </p>
      </div>
    </li>
  );
}
