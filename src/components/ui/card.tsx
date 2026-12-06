import type { ComponentProps } from "react"
import { cn } from "../../lib/utils"
export function Card({ className, ...props }: ComponentProps<"div">) { return <div data-slot="card" className={cn("rounded-lg border border-solid border-border bg-card text-card-foreground", className)} {...props} /> }
export function CardHeader({ className, ...props }: ComponentProps<"div">) { return <div data-slot="card-header" className={cn("grid gap-1.5 px-5 pt-5", className)} {...props} /> }
export function CardTitle({ className, ...props }: ComponentProps<"h2">) { return <h2 data-slot="card-title" className={cn("m-0 text-base font-semibold leading-tight", className)} {...props} /> }
export function CardDescription({ className, ...props }: ComponentProps<"p">) { return <p data-slot="card-description" className={cn("m-0 text-sm text-muted-foreground", className)} {...props} /> }
export function CardContent({ className, ...props }: ComponentProps<"div">) { return <div data-slot="card-content" className={cn("p-5", className)} {...props} /> }
