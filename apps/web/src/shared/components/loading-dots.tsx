import "./loading-dots.css";
export function LoadingDots({ label }: { label: string }) {
  return (
    <span role="status" className="ac-dots" aria-label={label} aria-live="polite">
      <span className="sr-only">{label}</span>
      <i />
      <i />
      <i />
    </span>
  );
}

export function SessionLoader() {
  return (
    <main className="grid min-h-dvh place-items-center">
      <LoadingDots label="Memeriksa sesi" />
    </main>
  );
}
