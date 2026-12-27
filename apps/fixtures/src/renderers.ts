import { codeContent, patchContent } from "@orz/ui-code";
import {
  attachmentCard,
  audioContent,
  htmlContent,
  imageContent,
  pdfContent,
  videoContent,
} from "@orz/ui-content/attachment";
import { jsonContent } from "@orz/ui-json/content";
import { tomlContent } from "@orz/ui-json/toml/content";
import { yamlContent } from "@orz/ui-json/yaml/content";
import { emlContent } from "@orz/ui-mail";
import { markdownContent } from "@orz/ui-markdown";

/**
 * Every renderer an attachment surface needs, in the order the registry tries them. A module
 * constant, so `withRenderers(...ATTACHMENT_RENDERERS)` hands ContentRenderers one stable list.
 */
export const ATTACHMENT_RENDERERS = [
  attachmentCard(),
  imageContent(),
  htmlContent(),
  pdfContent(),
  videoContent(),
  audioContent(),
  markdownContent(),
  patchContent,
  jsonContent,
  yamlContent,
  tomlContent,
  emlContent(),
  codeContent,
];
