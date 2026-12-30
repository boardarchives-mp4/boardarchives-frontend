import { PencilIcon, Trash2Icon } from "lucide-react"

import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { postMeta, type Post } from "@/lib/posts"

export function VideoDialog({
  post,
  onOpenChange,
  onEdit,
  onDelete,
}: {
  post: Post | null
  onOpenChange: (open: boolean) => void
  onEdit: () => void
  onDelete: () => void
}) {
  return (
    <Dialog open={post !== null} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        {post && <Player post={post} onEdit={onEdit} onDelete={onDelete} />}
      </DialogContent>
    </Dialog>
  )
}

function Player({
  post,
  onEdit,
  onDelete,
}: {
  post: Post
  onEdit: () => void
  onDelete: () => void
}) {
  return (
    <>
      <DialogHeader className="pr-8">
        <DialogTitle>{post.name}</DialogTitle>
        <DialogDescription>{postMeta(post)}</DialogDescription>
      </DialogHeader>
      {post.videoUrl && (
        <video
          src={post.videoUrl}
          controls
          autoPlay
          playsInline
          className="max-h-[70svh] w-full rounded-lg bg-black"
        />
      )}
      <div className="flex justify-end gap-2">
        <Button variant="destructive" onClick={onDelete}>
          <Trash2Icon data-icon="inline-start" />
          Supprimer
        </Button>
        <Button variant="outline" onClick={onEdit}>
          <PencilIcon data-icon="inline-start" />
          Modifier
        </Button>
      </div>
    </>
  )
}
