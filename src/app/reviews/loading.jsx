export default function ReviewsLoading() {
  return (
    <main className="mx-auto w-full max-w-5xl px-4 py-8 sm:px-6 sm:py-12">
      <div className="animate-pulse space-y-6">
        <div className="space-y-3">
          <div className="h-3 w-32 rounded-full bg-slate-200" />
          <div className="h-9 w-52 rounded-lg bg-slate-200" />
          <div className="h-4 w-full max-w-xl rounded-full bg-slate-100" />
        </div>
        <div className="h-11 w-full max-w-md rounded-xl bg-slate-100" />
        <div className="space-y-3">
          {[0, 1, 2].map((item) => (
            <div
              key={item}
              className="h-32 rounded-2xl border border-slate-200 bg-white"
            />
          ))}
        </div>
      </div>
    </main>
  );
}
