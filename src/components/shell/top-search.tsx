import { Search } from "lucide-react";

/** Search box in the top bar. A plain GET form, so it works before JavaScript loads. */
export function TopSearch() {
  return (
    <form action="/search" method="get" role="search" className="hidden max-w-md flex-1 md:block lg:ml-0">
      <label htmlFor="top-search" className="sr-only">
        Search subjects and lessons
      </label>
      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" aria-hidden />
        <input
          id="top-search"
          name="q"
          type="search"
          minLength={2}
          maxLength={100}
          required
          placeholder="Search subjects and lessons"
          className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 pl-9 pr-3 text-sm text-navy-900 placeholder:text-slate-400 focus:border-teal-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-teal-500/30"
        />
      </div>
    </form>
  );
}
