import { ansiContent, logContent } from "@orz/ui-ansi";
import { asciinemaContent } from "@orz/ui-asciinema";
import { codeContent, patchContent } from "@orz/ui-code";
import {
  attachmentCard,
  audioContent,
  htmlContent,
  imageContent,
  pdfContent,
  videoContent,
} from "@orz/ui-content/attachment";
import { hexContent } from "@orz/ui-hex/content";
import { jsonContent } from "@orz/ui-json/content";
import { tomlContent } from "@orz/ui-json/toml/content";
import { yamlContent } from "@orz/ui-json/yaml/content";
import { emlContent } from "@orz/ui-mail";
import { markdownContent } from "@orz/ui-markdown";
import { mermaidContent } from "@orz/ui-mermaid";

/**
 * Every package's renderers, so each package's file is drawn by its own: in the order each
 * package's README registers them, the ones that claim a text file before `codeContent`, which
 * takes any text, and `hexContent` last, for the binary files nothing before it took.
 */
export const RENDERERS = [
  attachmentCard(),
  imageContent(),
  htmlContent(),
  pdfContent(),
  videoContent(),
  audioContent(),
  mermaidContent,
  asciinemaContent,
  markdownContent(),
  patchContent,
  jsonContent,
  yamlContent,
  tomlContent,
  emlContent(),
  ansiContent,
  logContent,
  codeContent,
  hexContent,
];
