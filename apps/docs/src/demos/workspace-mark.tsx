import { Avatar, AvatarFallback } from "@orz/ui/components/avatar";

/** A workspace's mark: its initial in a square avatar, as a mark that is not a person is drawn. */
export function WorkspaceMark({
  name,
  size,
  className,
}: {
  name: string;
  size?: "sm" | "default" | "lg";
  className?: string;
}) {
  return (
    <Avatar shape="square" size={size} aria-hidden className={className}>
      <AvatarFallback>{name.slice(0, 1).toUpperCase()}</AvatarFallback>
    </Avatar>
  );
}
