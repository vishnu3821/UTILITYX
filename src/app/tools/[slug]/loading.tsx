export default function ToolLoading() {
  return (
    <div className="mx-auto max-w-7xl animate-pulse px-4 py-8 sm:px-6 lg:px-8">
      <div className="h-4 w-56 rounded-full bg-slate-200/80" />
      <div className="mt-5 flex items-start gap-4">
        <div className="h-14 w-14 shrink-0 rounded-2xl bg-slate-200/80" />
        <div className="flex-1 space-y-2.5">
          <div className="h-7 w-64 rounded-xl bg-slate-200/80" />
          <div className="h-4 w-full max-w-xl rounded-lg bg-slate-200/60" />
          <div className="flex gap-2 pt-1">
            <div className="h-6 w-24 rounded-full bg-slate-200/70" />
            <div className="h-6 w-32 rounded-full bg-slate-200/70" />
          </div>
        </div>
      </div>
      <div className="mt-6 h-64 rounded-3xl border border-blue-100 bg-white/80 p-6" />
    </div>
  );
}
