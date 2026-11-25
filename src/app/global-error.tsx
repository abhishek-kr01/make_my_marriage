"use client";

import "./globals.css";

export default function GlobalError() {
  return (
    <html lang="en">
      <body>
        <main className="grid min-h-dvh place-items-center px-6 py-16">
          <div className="max-w-md text-center">
            <h1 className="text-3xl font-semibold text-primary">
              Something went wrong
            </h1>
            <p className="mt-3 text-muted-foreground">
              Try loading the page again.
            </p>
            <button
              type="button"
              className="mt-6 cursor-pointer rounded-lg bg-primary px-4 py-2 text-primary-foreground hover:bg-primary-hover"
              onClick={() => window.location.reload()}
            >
              Try again
            </button>
          </div>
        </main>
      </body>
    </html>
  );
}
