import { List, ListItem } from "@orz/ui/components/list";
import { Timestamp } from "@orz/ui/components/timestamp";
import { Content } from "@orz/ui-content";
import { commitHref, inPlace, Pane, UserAvatar } from "./parts.tsx";
import { COMMITS, runFiles } from "./run.ts";

/** The pull request's commits, and the one picked drawn alone below them. */
export function Commits({
  picked,
  onPick,
}: {
  picked: string;
  onPick(hash: string): void;
}) {
  return (
    <div className="grid min-w-0 gap-4">
      <List purpose="listbox" framed asChild>
        <ol aria-label="Commits">
          {COMMITS.map((commit) => (
            <ListItem
              key={commit.hash}
              current={commit.hash === picked}
              asChild
            >
              <li>
                <a
                  href={commitHref(commit.hash)}
                  aria-current={commit.hash === picked ? "true" : undefined}
                  onClick={inPlace(() => onPick(commit.hash))}
                  className="grid w-full grid-cols-[auto_1fr_auto] items-center gap-x-3 gap-y-0.5 px-3 py-2 text-left"
                >
                  <span className="row-span-2">
                    <UserAvatar login={commit.author} />
                  </span>
                  <span className="min-w-0 truncate font-medium text-ui">
                    {commit.subject}
                  </span>
                  <code className="row-span-2 font-mono text-muted-foreground text-ui-sm">
                    {commit.hash}
                  </code>
                  <span className="text-muted-foreground text-ui-sm">
                    {commit.author} committed <Timestamp value={commit.at} />
                  </span>
                </a>
              </li>
            </ListItem>
          ))}
        </ol>
      </List>
      <Pane>
        {() => {
          const source = runFiles().commits[picked];
          return source ? <Content source={source} placement="viewer" /> : null;
        }}
      </Pane>
    </div>
  );
}

/** Every file the pull request changes, as one diff. */
export function FilesChanged() {
  return (
    <Pane>{() => <Content source={runFiles().diff} placement="viewer" />}</Pane>
  );
}
