/** Three bouncing dots (static under reduced motion). Decorative: pair with a text label. */
export function TypingDots({ className = '' }: { className?: string }) {
  return (
    <span className={`typing-dots ${className}`} aria-hidden="true">
      <span />
      <span />
      <span />
    </span>
  );
}
