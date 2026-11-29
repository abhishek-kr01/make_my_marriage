"use client";

import { useRef, useState } from "react";
import { Upload } from "lucide-react";
import { primary } from "@/features/organizers/organizer-client";
import { imageTypes } from "@/shared/contracts/media";
import {
  uploadImages,
  type FileProgress,
  type MediaTarget,
  type MediaUploadFile,
} from "./media-client";

export function MediaUpload({
  target,
  onUploaded,
}: {
  target: MediaTarget;
  onUploaded: () => void;
}) {
  const [files, setFiles] = useState<MediaUploadFile[]>([]);
  const input = useRef<HTMLInputElement>(null);
  const [retrying, setRetrying] = useState(false);
  const [progress, setProgress] = useState<FileProgress[]>([]);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  async function upload() {
    if (pending || !files.length) return;
    if (files.length > 20) {
      setError("Choose up to 20 photos at a time.");
      return;
    }
    setError("");
    setPending(true);
    setProgress(
      files.map(({ file }) => ({
        name: file.name,
        percent: 0,
        status: "Waiting",
      })),
    );
    try {
      const outcomes = await uploadImages(files, target, (index, update) => {
        setProgress((old) =>
          old.map((row, i) => (i === index ? { ...row, ...update } : row)),
        );
      });
      const remaining = outcomes.flatMap((outcome) =>
        "retry" in outcome ? [outcome.retry] : [],
      );
      setFiles(remaining);
      setRetrying(remaining.length > 0);
      if (input.current) input.current.value = "";
      if (remaining.length < files.length) onUploaded();
    } catch (failure) {
      setError(
        failure instanceof Error ? failure.message : "Unable to upload photos.",
      );
    } finally {
      setPending(false);
    }
  }
  return (
    <section className="workspace-card space-y-3">
      <h2 className="card-title">Upload photos</h2>
      <p className="text-sm text-muted-foreground">
        Choose up to 20 JPEG, PNG or WebP images, up to 15 MB each.
      </p>
      <label className="block text-sm font-medium">
        Select photos
        <input
          ref={input}
          className="field-control mt-1 block w-full rounded-md border bg-card p-2"
          type="file"
          multiple
          accept={imageTypes.join(",")}
          disabled={pending}
          onChange={(event) => {
            setFiles(
              Array.from(event.target.files ?? [], (file) => ({ file })),
            );
            setRetrying(false);
            setProgress([]);
            setError("");
          }}
        />
      </label>
      <button
        type="button"
        className={primary}
        disabled={pending || !files.length}
        onClick={() => void upload()}
      >
        <Upload size={18} aria-hidden="true" />{" "}
        {pending
          ? "Uploading photos…"
          : retrying
            ? "Retry incomplete photos"
            : "Upload selected photos"}
      </button>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      {progress.length > 0 && (
        <ul className="divide-y" aria-label="Upload status">
          {progress.map((row, index) => (
            <li key={index} className="space-y-1 py-2 text-sm wrap-anywhere">
              <p className="font-medium">{row.name}</p>
              <p
                role="status"
                className={
                  row.error ? "text-destructive" : "text-muted-foreground"
                }
              >
                {row.error ?? row.status}
              </p>
              {row.status === "Uploading" && (
                <progress
                  value={row.percent}
                  max={100}
                  aria-label={`Uploading ${row.name}`}
                  className="w-full accent-primary"
                />
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
