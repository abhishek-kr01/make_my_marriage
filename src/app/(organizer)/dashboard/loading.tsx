export default function DashboardLoading() {
  return (
    <main className="mx-auto max-w-6xl space-y-5 px-4 py-9" aria-busy="true">
      <p role="status" className="sr-only">
        Loading your wedding overview…
      </p>
      <div aria-hidden="true" className="space-y-5 motion-safe:animate-pulse">
        <div className="h-9 w-48 rounded-md bg-secondary" />
        <div className="h-40 rounded-xl border bg-card" />
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {[0, 1, 2, 3].map((index) => (
            <div key={index} className="h-24 rounded-xl border bg-card" />
          ))}
        </div>
      </div>
    </main>
  );
}
