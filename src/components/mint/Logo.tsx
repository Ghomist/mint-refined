/** mint-refined mark: a pickaxe striking a rock. Uses currentColor; facet lines are cut out with the background color. */
export default function Logo({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <path d="M1.8 21.8 3 16.4l4.2-3 4.5 1.9 1.8 6.5Z" fill="currentColor" />
      <path
        d="M7.2 13.4 6.5 17.6l5.2-2.3M6.5 17.6 3 16.4"
        stroke="var(--background)"
        strokeWidth="0.8"
        strokeLinejoin="round"
        opacity="0.5"
      />
      <path d="M12 6.4 21 15.4" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
      <path d="M7.1 12.7Q7.3 1.6 18.6 1.5Q11.8 5.2 7.1 12.7Z" fill="currentColor" />
      <path
        d="M4.1 11.1 2.7 9.7M3.1 13.9l-1.8-.2M9.9 12.6l1.5-.6"
        stroke="currentColor"
        strokeWidth="1.2"
        strokeLinecap="round"
      />
    </svg>
  );
}
