export default function OrganizersLoading() {
  return (
    <main className="workspace-loading space-y-5 py-8" aria-busy="true">
      <p role="status" className="sr-only">
        Loading organizers…
      </p>
      <div
        aria-hidden="true"
        className="workspace-gutter workspace-page motion-safe:animate-pulse"
      >
        <div className="h-9 w-48 max-w-full rounded-md bg-secondary" />
        <div className="h-44 rounded-xl border bg-card" />
        <div className="h-24 rounded-xl border bg-card" />
      </div>
    </main>
  );
}
