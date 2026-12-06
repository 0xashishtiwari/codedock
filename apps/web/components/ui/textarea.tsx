import * as React from "react";

import { cn } from "@/lib/utils";

/**
 * Matches the auth text field: a grey hairline, near-black glass on dark, and
 * the same focus ring, so dialogs feel like the rest of the app.
 */
const textareaClass =
  "min-h-24 w-full resize-y rounded-md border border-gray-200 bg-white px-3 py-2 text-sm text-foreground transition-colors duration-150 outline-none placeholder:text-muted-foreground focus-visible:border-gray-300 focus-visible:ring-[3px] focus-visible:ring-ring/30 disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-red-500/60 dark:border-gray-800 dark:bg-black/50 dark:focus-visible:border-gray-700";

function Textarea({ className, ...props }: React.ComponentProps<"textarea">) {
  return (
    <textarea
      data-slot="textarea"
      className={cn(textareaClass, className)}
      {...props}
    />
  );
}

export { Textarea, textareaClass };
