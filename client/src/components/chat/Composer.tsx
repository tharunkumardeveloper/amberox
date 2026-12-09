import type { KeyboardEvent } from 'react';
import { MESSAGE_MAX } from '../../hooks/useConcierge';

interface ComposerProps {
  value: string;
  onChange: (value: string) => void;
  onSend: (text: string) => void;
  onCancel: () => void;
  placeholder: string;
  disabled: boolean;
  busy: boolean;
  running: boolean;
}

function SendButton({ disabled }: { disabled: boolean }) {
  return (
    <button
      type="submit"
      className="btn-primary h-11 w-11 shrink-0 p-0"
      disabled={disabled}
      aria-label="Send message"
    >
      <svg viewBox="0 0 20 20" className="h-5 w-5" aria-hidden="true">
        <path
          d="M10 16V4M4.5 9.5 10 4l5.5 5.5"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </button>
  );
}

/** Message box: Enter sends, Shift+Enter adds a line; Cancel while the trio runs. */
export function Composer({
  value,
  onChange,
  onSend,
  onCancel,
  placeholder,
  disabled,
  busy,
  running,
}: ComposerProps) {
  const canSend = !disabled && !busy && value.trim().length > 0;
  const submit = () => {
    if (canSend) onSend(value);
  };
  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      submit();
    }
  };
  return (
    <form
      className="flex items-end gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
    >
      <div className="relative min-w-0 flex-1">
        <label htmlFor="composer" className="sr-only">
          Message the concierge
        </label>
        <textarea
          id="composer"
          rows={1}
          maxLength={MESSAGE_MAX}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={onKeyDown}
          placeholder={placeholder}
          disabled={disabled}
          aria-describedby="composer-count"
          className="field block max-h-32 min-h-11 resize-none py-2.5 pr-14 [field-sizing:content]"
        />
        <span
          id="composer-count"
          className={`pointer-events-none absolute right-3 bottom-2.5 text-[11px] tabular-nums ${value.length > MESSAGE_MAX - 50 ? 'text-amber-300' : 'text-stone-400'}`}
        >
          {value.length}/{MESSAGE_MAX}
          <span className="sr-only"> characters</span>
        </span>
      </div>
      {running ? (
        <button type="button" className="btn-ghost min-h-11" onClick={onCancel}>
          Cancel
        </button>
      ) : (
        <SendButton disabled={!canSend} />
      )}
    </form>
  );
}
