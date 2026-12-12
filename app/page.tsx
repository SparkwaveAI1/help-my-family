import Header from "@/components/Header";
import HomeClient from "@/components/HomeClient";

export default function Home() {
  return (
    <>
      <Header />
      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-12 md:py-20">
        <div className="mx-auto max-w-3xl">
          <h1 className="font-display text-5xl font-extrabold tracking-tight md:text-7xl">
            Find help for your family,{" "}
            <span className="bg-gradient-to-r from-purple-500 via-pink-500 to-orange-500 bg-clip-text text-transparent">
              today
            </span>
          </h1>
          <p className="mt-5 text-lg text-ink-soft">
            Free and low-cost programs, childcare, activities and help for families in the Triangle. Tell us what
            you need and we&apos;ll find real local options, with costs, dates and who to call.
          </p>
        </div>
        <HomeClient />
      </main>
    </>
  );
}
