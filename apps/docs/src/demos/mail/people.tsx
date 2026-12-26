import { isAgent } from "@orz/fixtures/agents.ts";
import { Avatar, AvatarFallback } from "@orz/ui/components/avatar";
import { INBOX_PEOPLE } from "./mailbox.ts";

export const nameOf = (login: string) => INBOX_PEOPLE[login] ?? login;

/** Who wrote, as a shape and a letter: a person is round and an agent a hexagon. */
export function Face({
  login,
  className,
}: {
  login: string;
  className?: string;
}) {
  return (
    <Avatar
      size="sm"
      shape={isAgent(login) ? "hexagon" : "circle"}
      aria-hidden
      className={className}
    >
      <AvatarFallback>{nameOf(login).slice(0, 1).toUpperCase()}</AvatarFallback>
    </Avatar>
  );
}
