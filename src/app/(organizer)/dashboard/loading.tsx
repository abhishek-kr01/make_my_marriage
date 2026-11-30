export default function DashboardLoading() {
  return (
    <main className="workspace-loading space-y-5 py-8" aria-busy="true">
      <p role="status" className="sr-only">
        Loading your wedding overview…
      </p>
      <div
        aria-hidden="true"
        className="workspace-gutter workspace-page motion-safe:animate-pulse"
      >
        <div className="h-9 w-48 max-w-full rounded-md bg-secondary" />
        <div className="h-32 rounded-xl border bg-card" />
        <div className="@container">
          <div className="grid grid-cols-2 gap-3 @lg:grid-cols-3 @min-[56rem]:grid-cols-5">
            {[0, 1, 2, 3, 4].map((index) => (
              <div key={index} className="h-24 rounded-xl border bg-card" />
            ))}
          </div>
        </div>
      </div>
    </main>
  );
}
