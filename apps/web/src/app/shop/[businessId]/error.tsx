"use client";

// Error boundary for this route segment (Next passes `retry`, which re-fetches
// and re-renders the segment). Shows a friendly, retryable screen instead of a
// crash when a data load fails — usually a dropped connection.
import { useEffect } from "react";
import { RouteError } from "@/components/feedback";

export default function Error({
  error,
  retry,
}: {
  error: Error & { digest?: string };
  retry: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <div className="px-4">
      <RouteError retry={retry} audience="public" />
    </div>
  );
}
