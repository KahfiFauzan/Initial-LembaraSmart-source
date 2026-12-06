import * as React from "react"
import * as DialogPrimitive from "@radix-ui/react-dialog"
import { X } from "lucide-react"
import { cn } from "../../lib/utils"
export const Dialog = DialogPrimitive.Root
export const DialogTrigger = DialogPrimitive.Trigger
export const DialogClose = DialogPrimitive.Close
export const DialogTitle = DialogPrimitive.Title
export const DialogDescription = DialogPrimitive.Description
export function DialogContent({ className, children, ...props }: React.ComponentProps<typeof DialogPrimitive.Content>) {
  return <DialogPrimitive.Portal>
    <DialogPrimitive.Overlay className="fixed inset-0 z-[90] bg-slate-950/55" />
    <DialogPrimitive.Content data-slot="dialog-content" className={cn("fixed z-[91] top-1/2 left-1/2 w-[calc(100%-2rem)] max-w-lg max-h-[calc(100dvh-2rem)] overflow-y-auto -translate-x-1/2 -translate-y-1/2 rounded-lg border border-solid border-border bg-card p-6 text-foreground shadow-xl", className)} {...props}>
      {children}
      <DialogPrimitive.Close className="absolute top-3 right-3 grid size-9 cursor-pointer place-items-center rounded-md border-0 bg-transparent text-muted-foreground hover:bg-accent focus-visible:outline-2 focus-visible:outline-ring" aria-label="Tutup"><X size={18}/></DialogPrimitive.Close>
    </DialogPrimitive.Content>
  </DialogPrimitive.Portal>
}
