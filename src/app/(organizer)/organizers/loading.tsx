export default function OrganizersLoading() {
  return (
    <main className="mx-auto max-w-6xl space-y-5 px-4 py-9" aria-busy="true">
      <p role="status" className="sr-only">
        Loading organizers…
      </p>
      <div aria-hidden="true" className="space-y-5 motion-safe:animate-pulse">
        <div className="h-9 w-48 rounded-md bg-secondary" />
        <div className="h-44 rounded-xl border bg-card" />
        <div className="h-24 rounded-xl border bg-card" />
      </div>
    </main>
  );
}
