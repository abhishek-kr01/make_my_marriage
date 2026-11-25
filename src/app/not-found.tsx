import Link from "next/link";

export default function NotFound() {
  return (
    <main className="grid min-h-dvh place-items-center px-6 py-16">
      <div className="max-w-md text-center">
        <h1 className="font-editorial text-4xl font-semibold text-primary">
          Page not found
        </h1>
        <p className="mt-3 text-muted-foreground">
          The page may have moved or the address may be incorrect.
        </p>
        <Link
          href="/"
          className="mt-6 inline-flex rounded-lg bg-primary px-4 py-2 text-primary-foreground hover:bg-primary-hover"
        >
          Back to home
        </Link>
      </div>
    </main>
  );
}
