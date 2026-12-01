import site from "virtual:orz-site";
import { TextLink } from "@orz/ui/components/text-link";
import { Command } from "../mdx.tsx";
import { pages } from "../pages.ts";
import { BASE, Link } from "../router.tsx";
import { storybookHref } from "../routes.ts";

const SKILL = "skills/orz-ui/SKILL.md";

/** What an agent reads, in order: the files written for it, then the site's pages. */
type Step =
  | { kind: "page"; route: string }
  | {
      kind: "file";
      title: string;
      description: string;
      href: string;
      command?: string;
    };

const STEPS: Step[] = [
  {
    kind: "file",
    title: "llms.txt",
    description: "Every page as Markdown, indexed: read this before the HTML.",
    href: `${BASE}llms.txt`,
  },
  {
    kind: "file",
    title: "Skill",
    description: "Teaches an agent to build with @orz/ui. Install it:",
    href: `${BASE}${SKILL}`,
    command: `curl -fsSL --create-dirs -o .claude/${SKILL} ${site.url}${SKILL}`,
  },
  { kind: "page", route: "/start/" },
  { kind: "page", route: "/guidelines/principles/" },
  { kind: "page", route: "/guidelines/" },
  {
    kind: "file",
    title: "Storybook",
    description: "Every export, live, with its props: the Storybook reference.",
    href: storybookHref(BASE),
  },
  { kind: "page", route: "/demos/" },
];

function pageAt(route: string) {
  const page = pages.find((entry) => entry.route === route);
  if (!page) throw new Error(`For agents: no page at ${route}`);
  return page.meta;
}

/** The route through the docs for an agent, numbered: each step's link, then what it holds. */
export function ForAgents() {
  return (
    // A search for a step's words belongs on the page or file it names, not here; an agent
    // reading this page as Markdown follows the steps, so its Markdown keeps them.
    <ol
      className="grid gap-3 leading-prose"
      data-pagefind-ignore
      data-markdown-keep
    >
      {STEPS.map((step, index) => {
        const { title, description } =
          step.kind === "page" ? pageAt(step.route) : step;
        return (
          <li key={title} className="grid grid-cols-[1.5rem_minmax(0,1fr)]">
            <span aria-hidden className="text-muted-foreground tabular-nums">
              {index + 1}
            </span>
            <span className="min-w-0">
              {step.kind === "page" ? (
                <TextLink asChild>
                  <Link to={step.route}>{title}</Link>
                </TextLink>
              ) : (
                <TextLink href={step.href}>{title}</TextLink>
              )}{" "}
              <span className="text-muted-foreground">{description}</span>{" "}
              {step.kind === "file" && step.command && (
                <span className="mt-1 block font-mono">
                  <Command command={step.command} wrap />
                </span>
              )}
            </span>
          </li>
        );
      })}
    </ol>
  );
}
