import Wordmark from "./Wordmark";

export default function Header() {
  return (
    <header className="sticky top-0 z-40 border-b border-line-soft bg-surface-warm/80 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-5xl items-center justify-between px-4 md:h-[72px]">
        <Wordmark />
        <a
          href="https://dogoodnow.info"
          target="_blank"
          rel="noopener noreferrer"
          className="text-[13px] font-semibold text-ink-soft hover:text-ink"
        >
          DoGoodNow
        </a>
      </div>
    </header>
  );
}
