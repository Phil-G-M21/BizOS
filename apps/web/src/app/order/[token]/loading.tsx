import { LoadingState } from "@/components/feedback";

// Shown instantly while this route's server data streams in, so slow
// connections see progress instead of a frozen or blank page.
export default function Loading() {
  return (
    <div className="px-4">
      <LoadingState />
    </div>
  );
}
