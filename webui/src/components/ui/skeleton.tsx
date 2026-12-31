import * as React from "react";
import { cn } from "@/lib/utils";

function Skeleton({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      className={cn("animate-pulse rounded-md border border-[var(--border)] bg-[var(--bg-chrome)]", className)}
      {...props}
    />
  );
}

export { Skeleton };
