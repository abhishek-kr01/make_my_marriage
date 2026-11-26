"use client";

import { useState, type ComponentProps } from "react";

export const accountInputClass =
  "mt-1 block min-h-12 w-full rounded-md border bg-card px-3.5 py-2 text-base placeholder:text-muted-foreground aria-invalid:border-destructive disabled:bg-background disabled:text-muted-foreground lg:min-h-11";

export function PasswordInput(
  props: Omit<ComponentProps<"input">, "type" | "className">,
) {
  const [passwordVisible, setPasswordVisible] = useState(false);
  return (
    <div className="relative">
      <input
        {...props}
        type={passwordVisible ? "text" : "password"}
        className={accountInputClass + " pr-12"}
      />
      <button
        type="button"
        aria-label={passwordVisible ? "Hide password" : "Show password"}
        onClick={() => setPasswordVisible((visible) => !visible)}
        className="absolute inset-y-0 right-0 grid w-12 cursor-pointer place-items-center rounded-r-md text-muted-foreground hover:text-foreground"
      >
        <svg
          aria-hidden="true"
          className="size-4"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.75"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          {passwordVisible ? (
            <path d="M9.88 9.88a3 3 0 1 0 4.24 4.24m-3.39-9.04A10.43 10.43 0 0 1 12 5c7 0 10 7 10 7a13.16 13.16 0 0 1-1.67 2.68M6.61 6.61A13.526 13.526 0 0 0 2 12s3 7 10 7a9.74 9.74 0 0 0 5.39-1.61M2 2l20 20" />
          ) : (
            <>
              <path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z" />
              <circle cx="12" cy="12" r="3" />
            </>
          )}
        </svg>
      </button>
    </div>
  );
}
