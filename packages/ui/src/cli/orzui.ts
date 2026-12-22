#!/usr/bin/env node
// @orz/ui's command line: one bin, a subcommand per tool, so a new tool needs no bin of its own.
import { SKIN_LINT_USAGE, skinLint } from "./skin-lint.ts";

const USAGE = `Usage: orzui <command> [options]

Commands:
  skin lint [--contract <path>]… <file.css>…
      Check a skin's stylesheets against the contracts of the app's @orz/* packages.

Run orzui <command> --help for a command's own usage.
`;

function main(args: readonly string[]): number {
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

process.exitCode = main(process.argv.slice(2));
