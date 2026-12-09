import { ConciergeAvatar } from './ConciergeAvatar';
import type { ChatItem } from '../../hooks/useConcierge';
import { describeField, FIELD_LABEL } from '../../lib/brief';
import type { FormValues } from '../../lib/example';

const TONE_CLASS = {
  error: 'border-rose-400/40 bg-rose-400/10 text-rose-100',
  note: 'border-stone-700 bg-stone-900/60 text-stone-300',
  default: 'border-stone-800 bg-stone-900/80 text-stone-200',
};

const timeOf = (at: number) =>
  new Date(at).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });

function UserBubble({ item }: { item: ChatItem }) {
  return (
    <li className="motion-msg-in flex justify-end">
      <div className="max-w-[85%]">
        <p className="text-right text-xs text-stone-400">
          You · <time>{timeOf(item.at)}</time>
        </p>
        <p className="mt-1 rounded-2xl rounded-tr-md border border-amber-400/30 bg-amber-400/15 px-3.5 py-2 text-sm whitespace-pre-wrap text-stone-50">
          {item.content}
        </p>
      </div>
    </li>
  );
}

interface ReplanCardProps {
  fields: NonNullable<ChatItem['replan']>;
  form: FormValues;
  active: boolean;
  disabled: boolean;
  onReplan: () => void;
}

/** "The brief changed" card with a one-click re-plan. */
function ReplanCard({ fields, form, active, disabled, onReplan }: ReplanCardProps) {
  return (
    <div className="mt-2 rounded-xl border border-amber-400/30 bg-amber-400/5 p-2.5">
      <ul className="flex flex-wrap gap-1.5" aria-label="Changed in the brief">
        {fields.map((field) => (
          <li
            key={field}
            className="rounded-full border border-amber-400/40 px-2 py-0.5 text-xs text-amber-100"
          >
            {FIELD_LABEL[field]}: {describeField(field, form)}
          </li>
        ))}
      </ul>
      {active ? (
        <button
          type="button"
          className="btn-primary mt-2 min-h-10 w-full sm:w-auto"
          onClick={onReplan}
          disabled={disabled}
        >
          Re-plan with changes <span aria-hidden="true">↻</span>
        </button>
      ) : null}
    </div>
  );
}

function Suggestions({
  items,
  disabled,
  onPick,
}: {
  items: string[];
  disabled: boolean;
  onPick: (text: string) => void;
}) {
  return (
    <div className="mt-2 flex flex-wrap gap-2">
      {items.map((s) => (
        <button
          key={s}
          type="button"
          className="chip"
          onClick={() => onPick(s)}
          disabled={disabled}
        >
          {s}
        </button>
      ))}
    </div>
  );
}

interface ChatBubbleProps {
  item: ChatItem;
  form: FormValues;
  disabled: boolean;
  replanActive: boolean;
  onSuggestion: (text: string) => void;
  onReplan: () => void;
}

/** One chat message: the user's (right) or the concierge's (left, with extras). */
export function ChatBubble({
  item,
  form,
  disabled,
  replanActive,
  onSuggestion,
  onReplan,
}: ChatBubbleProps) {
  if (item.role === 'user') return <UserBubble item={item} />;
  const tone = item.tone === 'error' ? 'error' : item.tone === 'note' ? 'note' : 'default';
  return (
    <li className="motion-msg-in flex gap-2.5">
      <ConciergeAvatar />
      <div className="min-w-0 flex-1">
        <p className="text-xs">
          <span className="font-semibold text-amber-300">Concierge</span>{' '}
          <time className="text-stone-400">{timeOf(item.at)}</time>
        </p>
        <p
          className={`mt-1 rounded-2xl rounded-tl-md border px-3.5 py-2 text-sm leading-relaxed whitespace-pre-wrap ${TONE_CLASS[tone]}`}
        >
          {item.content}
        </p>
        {item.replan ? (
          <ReplanCard
            fields={item.replan}
            form={form}
            active={replanActive}
            disabled={disabled}
            onReplan={onReplan}
          />
        ) : null}
        {item.suggestions?.length ? (
          <Suggestions items={item.suggestions} disabled={disabled} onPick={onSuggestion} />
        ) : null}
      </div>
    </li>
  );
}
