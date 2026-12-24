#!/usr/bin/env node
// @orz/ui's command line: one bin, a subcommand per tool, so a new tool needs no bin of its own.
import { SKIN_LINT_USAGE, skinLint } from "./skin-lint.ts";

const USAGE = `Usage: orzui <command> [options]

Commands:
  skin lint [--config <path> | --unstyled <looks>] [--contract <path>]… [<file.css>…]
      Check a skin's stylesheets, or each skin a Vite config names, against the contracts of
      the app's @orz/* packages, and name the parts it leaves out of the looks that are off,
      and those it fills without handing the colour down.

Run orzui <command> --help for a command's own usage.
`;

async function main(args: readonly string[]): Promise<number> {
  const [command, sub] = args;
  if (command === "--help" || command === "-h" || command === "help") {
    process.stdout.write(USAGE);
    return 0;
  }
  if (command === "skin") {
    if (sub === "lint") return skinLint(args.slice(2));
    if (sub === "--help" || sub === "-h") {
      process.stdout.write(SKIN_LINT_USAGE);
      return 0;
    }
  }
  process.stderr.write(
    command === undefined
      ? USAGE
      : `orzui: unknown command ${args.slice(0, 2).join(" ")}\n\n${USAGE}`,
  );
  return 2;
}

process.exitCode = await main(process.argv.slice(2));
