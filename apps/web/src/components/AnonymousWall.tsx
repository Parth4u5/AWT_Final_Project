import * as Dialog from "@radix-ui/react-dialog";
import { Link } from "react-router";

import { Button } from "./ui/button";

interface AnonymousWallProps {
  open: boolean;
  onClose: () => void;
}

export function AnonymousWall({ open, onClose }: AnonymousWallProps) {
  return (
    <Dialog.Root open={open} onOpenChange={(next) => !next && onClose()}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 bg-black/60" />
        <Dialog.Content className="rounded-card fixed top-1/2 left-1/2 w-[min(92vw,32rem)] -translate-x-1/2 -translate-y-1/2 bg-white p-6 dark:bg-slate-900">
          <Dialog.Title className="text-lg font-semibold">
            You&apos;ve used your 5 free runs.
          </Dialog.Title>
          <Dialog.Description className="mt-2 text-sm text-slate-600 dark:text-slate-300">
            Create a free account — no card, and you keep everything you write.
            You can still browse every example, read the docs, and share
            snippets without one.
          </Dialog.Description>
          <p className="rounded-control bg-accent-soft mt-4 p-3 text-xs">
            Accounts also unlock the AI tutor that explains the exact step
            you&apos;re standing on.
          </p>
          <div className="mt-6 flex justify-end gap-2">
            <Button variant="ghost" onClick={onClose}>
              Maybe later
            </Button>
            <Dialog.Close asChild>
              <Button variant="secondary" asChild>
                <Link to="/login">Sign in</Link>
              </Button>
            </Dialog.Close>
            <Dialog.Close asChild>
              <Button asChild>
                <Link to="/register">Create free account</Link>
              </Button>
            </Dialog.Close>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
