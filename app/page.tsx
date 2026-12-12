import Header from "@/components/Header";

export default function Home() {
  return (
    <>
      <Header />
      <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-12 md:py-20">
        <h1 className="font-display text-5xl font-extrabold tracking-tight md:text-7xl">
          Find help for your family,{" "}
          <span className="bg-gradient-to-r from-purple-500 via-pink-500 to-orange-500 bg-clip-text text-transparent">
            today
          </span>
        </h1>
        <p className="mt-5 text-lg text-ink-soft">
          Tell us about your family in your own words. We search local sources
          and show you real programs, with links you can check.
        </p>
        <div className="mt-10 rounded-2xl bg-surface-card p-6 shadow-card ring-1 ring-line">
          <p className="text-ink-muted">The search form goes here.</p>
        </div>
      </main>
    </>
  );
}
