import Wordmark from "./Wordmark";

export default function Header() {
  return (
    <header className="sticky top-0 z-40 border-b border-line-soft bg-surface-warm/80 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-5xl items-center px-4 md:h-[72px]">
        <Wordmark />
      </div>
    </header>
  );
}
