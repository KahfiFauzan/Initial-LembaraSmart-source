import type { ComponentProps } from "react"
import { cn } from "../../lib/utils"
export function Input({ className, type, ...props }: ComponentProps<"input">) { return <input data-slot="input" type={type} className={cn("h-10 w-full min-w-0 rounded-md border border-solid border-input bg-card px-3 py-2 text-sm text-foreground outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/25 disabled:opacity-50", className)} {...props} /> }
