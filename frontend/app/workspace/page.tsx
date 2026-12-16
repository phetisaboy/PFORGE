import { Suspense } from "react";
import AIWorkspace from "../../components/AIWorkspace";

export default function WorkspacePage() {
  return (
    <Suspense fallback={<div className="mx-auto flex min-h-[60vh] max-w-4xl items-center justify-center text-sm text-neutral-500">Loading AI workspace…</div>}>
      <AIWorkspace />
    </Suspense>
  );
}
