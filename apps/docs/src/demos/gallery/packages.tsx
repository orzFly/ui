import castText from "@orz/fixtures/asciinema/session.cast?raw";
import clipUrl from "@orz/fixtures/attachment/clip.webm?url&no-inline";
import toneUrl from "@orz/fixtures/attachment/tone.ogg?url&no-inline";
import { CI_RUN } from "@orz/fixtures/ci-run.ts";
import deployText from "@orz/fixtures/config/deploy.json?raw";
import reviewAfter from "@orz/fixtures/diagrams/review-after.mmd?raw";
import reviewBefore from "@orz/fixtures/diagrams/review-before.mmd?raw";
import { file, PLAIN_DIFF, SETTINGS_PAIR } from "@orz/fixtures/files.ts";
import { SAMPLE_PNG } from "@orz/fixtures/hex.ts";
import requestText from "@orz/fixtures/json/agent-request.json?raw";
import { SERIES_EML } from "@orz/fixtures/mail.ts";
import {
  membersByRole,
  NOW,
  signInDays,
  signInYear,
} from "@orz/fixtures/series.ts";
import { TimestampProvider } from "@orz/ui/components/timestamp";
import { AnsiView } from "@orz/ui-ansi";
import { AsciinemaPlayer } from "@orz/ui-asciinema";
import { CalendarHeatmap } from "@orz/ui-chart/calendar-heatmap";
import { CategoryChart } from "@orz/ui-chart/category-chart";
import { Sparkline } from "@orz/ui-chart/sparkline";
import { TimeChart } from "@orz/ui-chart/time-chart";
import {
  CodeBlock,
  CodeDiffBlock,
  FenceFrame,
  LazyMultiFileDiff,
  PatchView,
  PIERRE_HIGHLIGHTER,
  PIERRE_THEME_TYPE,
  useSyntaxTheme,
} from "@orz/ui-code";
import { wordDiff } from "@orz/ui-code/word-diff";
import { CodeEditor } from "@orz/ui-codemirror/components/code-editor";
import { EditorShortcutsHelp } from "@orz/ui-codemirror/components/editor-shortcuts-help";
import { MarkdownEditor } from "@orz/ui-codemirror/components/markdown-editor";
import { jsonSupport } from "@orz/ui-codemirror/extensions/json";
import {
  Content,
  ContentTitleBarControls,
  ContentTitleBarCopy,
  type ContentTitleBarSlot,
  formatSize,
} from "@orz/ui-content";
import {
  AttachmentLink,
  AttachmentList,
  AudioPlayer,
  ContentFrame,
  ContentHeader,
  DocumentCard,
  ImagePlace,
  VideoPlayer,
} from "@orz/ui-content/attachment";
import { MediaCompare } from "@orz/ui-content/compare";
import {
  bytesSource,
  createHexDocument,
  HexEditor,
  HexInspector,
  HexView,
} from "@orz/ui-hex";
import { JsonView } from "@orz/ui-json";
import { MailMessage } from "@orz/ui-mail";
import { Markdown } from "@orz/ui-markdown";
import { MermaidBlock, MermaidCompare } from "@orz/ui-mermaid";
import { FileCode2Icon } from "lucide-react";
import {
  type ReactNode,
  type RefObject,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { toast } from "sonner";
import {
  AnsiContentBody,
  AsciinemaContentBody,
  CodeContentBody,
  ContentTitleBarBody,
  HexContentBody,
  JsonContentBody,
  MailContentBody,
  MarkdownContentBody,
  MermaidContentBody,
} from "./content-tiles.tsx";
import type { Tile } from "./tile.tsx";

type Slotted = { slot: ContentTitleBarSlot };

const FAILED_LOG =
  CI_RUN.jobs.find((job) => job.status === "failed")?.log ??
  CI_RUN.jobs[0]?.log ??
  "";

/** Keeps a log's scroller at its end while its lines lay out, until the reader takes over. */
function useScrolledToEnd(ref: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const scroller = ref.current?.querySelector("section");
    if (!scroller) return;
    const toEnd = () => {
      scroller.scrollTop = scroller.scrollHeight;
    };
    const observer = new ResizeObserver(toEnd);
    observer.observe(scroller);
    for (const child of scroller.children) observer.observe(child);
    const stop = () => observer.disconnect();
    for (const type of ["pointerdown", "wheel", "keydown"]) {
      scroller.addEventListener(type, stop, { once: true, passive: true });
    }
    return stop;
  }, [ref]);
}

function AnsiViewBody({ slot }: Slotted) {
  const ref = useRef<HTMLDivElement>(null);
  useScrolledToEnd(ref);
  return (
    <div ref={ref} className="h-full">
      <AnsiView
        text={FAILED_LOG}
        chrome="pane"
        frame={false}
        maxHeight="100%"
        className="h-full"
        toolbar={(parts, lent) => (
          <>
            <ContentTitleBarControls slot={slot}>
              {parts}
            </ContentTitleBarControls>
            <ContentTitleBarCopy slot={slot} text={lent.copy} />
          </>
        )}
      />
    </div>
  );
}

function AsciinemaPlayerBody() {
  const [autoPlay, setAutoPlay] = useState<boolean>();
  useEffect(() => {
    setAutoPlay(!matchMedia("(prefers-reduced-motion: reduce)").matches);
  }, []);
  if (autoPlay === undefined) return null;
  return (
    <AsciinemaPlayer
      cast={castText}
      autoPlay={autoPlay}
      loop
      fit="both"
      className="h-full rounded-none shadow-none ring-0"
    />
  );
}

const SNIPPET = `export async function retryOnce<T>(attempt: () => Promise<T>) {
  try {
    return await attempt();
  } catch {
    return attempt();
  }
}`;

const RETRY_AFTER = SNIPPET.replace(
  "    return attempt();",
  "    await delay(250);\n    return attempt();",
);

function CodeBlockBody() {
  return (
    <div className="p-2">
      <CodeBlock filename="retry.ts" contents={SNIPPET} lineNumbers />
    </div>
  );
}

function CodeDiffBlockBody() {
  return (
    <div className="p-2">
      <CodeDiffBlock filename="retry.ts" before={SNIPPET} after={RETRY_AFTER} />
    </div>
  );
}

const COMPOSE = `services:
  api:
    image: app.example/api:3.2
    ports: ["8080:8080"]
    environment:
      RETRIES: "1"`;

function FenceFrameBody() {
  return (
    <div className="p-2">
      <FenceFrame text={COMPOSE} lang="yaml" title="compose.yaml">
        <CodeBlock filename="compose.yaml" contents={COMPOSE} copy={false} />
      </FenceFrame>
    </div>
  );
}

function LazyMultiFileDiffBody() {
  const theme = useSyntaxTheme();
  const options = useMemo(
    () => ({
      theme,
      themeType: PIERRE_THEME_TYPE,
      preferredHighlighter: PIERRE_HIGHLIGHTER,
    }),
    [theme],
  );
  return (
    <LazyMultiFileDiff
      oldFile={{ name: "retry.ts", contents: SNIPPET }}
      newFile={{ name: "retry.ts", contents: RETRY_AFTER }}
      options={options}
    />
  );
}

function PatchViewBody({ slot }: Slotted) {
  return <PatchView filename="pause.diff" text={PLAIN_DIFF} titleBar={slot} />;
}

const BEFORE_TEXT = "The quick brown fox jumps over the lazy dog.";
const AFTER_TEXT = "The quick red fox leaps over the lazy dog.";

function wordMarks(before: string, after: string): ReactNode[] {
  const result = wordDiff(before, after);
  const parts: ReactNode[] = [];
  const dels = [...result.del];
  const inss = [...result.ins];
  let pos = 0;
  while (dels.length > 0 || inss.length > 0) {
    const at = Math.min(
      dels[0]?.at ?? Number.POSITIVE_INFINITY,
      inss[0]?.start ?? Number.POSITIVE_INFINITY,
    );
    if (at > pos) {
      parts.push(after.slice(pos, at));
      pos = at;
    }
    const gone = dels[0]?.at === at ? dels.shift() : undefined;
    if (gone !== undefined) {
      parts.push(
        <del key={`del-${gone.from}`} className="bg-(--orz-diff-deletion)/20">
          {before.slice(gone.from, gone.to)}
        </del>,
      );
    }
    const born = inss[0]?.start === at ? inss.shift() : undefined;
    if (born !== undefined) {
      parts.push(
        <ins
          key={`ins-${born.start}`}
          className="bg-(--orz-diff-addition)/20 no-underline"
        >
          {after.slice(born.start, born.end)}
        </ins>,
      );
      pos = born.end;
    }
  }
  parts.push(after.slice(pos));
  return parts;
}

function WordDiffBody() {
  return (
    <p className="text-ui leading-relaxed">
      {wordMarks(BEFORE_TEXT, AFTER_TEXT)}
    </p>
  );
}

function CodeEditorBody() {
  return (
    <CodeEditor
      variant="document"
      ariaLabel="deploy.json"
      language={jsonSupport}
      initialValue={deployText}
      className="h-full"
    />
  );
}

function MarkdownEditorBody() {
  return (
    <div className="p-2">
      <MarkdownEditor
        ariaLabel="Comment"
        initialValue={
          "Looks good. One **nit**: `retryOnce` should wait\n\n> before the second try\n"
        }
        placeholder="Write a comment…"
        className="max-h-40 min-h-24"
        onSubmit={() => toast("Comment sent")}
      />
    </div>
  );
}

function EditorShortcutsHelpBody() {
  return <EditorShortcutsHelp submit="Send" cancel="Discard the draft" />;
}

function AttachmentLinkBody() {
  return (
    <p className="text-ui">
      Follow <AttachmentLink file={file("guide.md")} />, then{" "}
      <AttachmentLink file={file("paper.pdf")} boxed />
    </p>
  );
}

const LISTED = [
  "gradient.png",
  "paper.pdf",
  "clip.webm",
  "tone.ogg",
  "guide.md",
  "fetch-task.ts",
  "bundle.zip",
].map((name, i) => ({
  ...file(name),
  key: name,
  createdAt: `2026-11-0${i + 1}T09:15:00Z`,
}));

function AttachmentListBody() {
  return (
    <div className="p-2">
      <AttachmentList items={LISTED} />
    </div>
  );
}

function AttachmentViewerProviderBody() {
  return (
    <div className="flex flex-wrap justify-center gap-1.5">
      {["gradient.png", "logo.svg", "clip.webm", "guide.md"].map((name) => (
        <AttachmentLink key={name} file={file(name)} boxed />
      ))}
    </div>
  );
}

function AudioPlayerBody() {
  return <AudioPlayer src={toneUrl} title="tone.ogg" className="w-full" />;
}

function ContentBody() {
  return (
    <div className="p-2">
      <Content source={file("fetch-task.ts")} placement="document" />
    </div>
  );
}

function ContentFrameBody() {
  return (
    <div className="p-2">
      <ContentFrame>
        <ContentHeader
          icon={<FileCode2Icon />}
          name="retry.ts"
          meta={formatSize(SNIPPET.length)}
        />
        <CodeBlock filename="retry.ts" contents={SNIPPET} copy={false} />
      </ContentFrame>
    </div>
  );
}

const NOTES = `## v2.48.1

A fetch that fails is tried once more after a 250 ms pause, so one dropped
connection no longer fails a whole task.

- \`retryOnce\` wraps every task fetch
- A second failure is still the caller's to report
- The pause is the same for every task
`;

function DocumentCardBody() {
  return (
    <div className="p-2">
      <DocumentCard
        name="release-notes.md"
        meta={formatSize(NOTES.length)}
        href="#release-notes.md"
        downloadUrl="#release-notes.md"
      >
        <Markdown>{NOTES}</Markdown>
      </DocumentCard>
    </div>
  );
}

const LOGO = file("logo.svg");

/** The place as it is held, and the picture in it. */
function ImagePlaceBody() {
  return (
    <div className="grid grid-cols-2 gap-3">
      <ImagePlace src={undefined} dimensions={LOGO.dimensions} alt="Logo">
        {() => null}
      </ImagePlace>
      <ImagePlace src={LOGO.url} dimensions={LOGO.dimensions}>
        {(image) => <img {...image} src={LOGO.url} alt="Logo" />}
      </ImagePlace>
    </div>
  );
}

function MediaCompareBody() {
  return (
    <MediaCompare
      title="settings.svg"
      before={{
        label: "v1",
        content: <img src={SETTINGS_PAIR.before.file.url} alt="Settings, v1" />,
        size: SETTINGS_PAIR.before.size,
      }}
      after={{
        label: "v2",
        content: <img src={SETTINGS_PAIR.after.file.url} alt="Settings, v2" />,
        size: SETTINGS_PAIR.after.size,
      }}
      backdrop="checker"
    />
  );
}

function VideoPlayerBody() {
  return <VideoPlayer src={clipUrl} title="clip.webm" />;
}

const PNG = bytesSource(SAMPLE_PNG);

function HexViewBody() {
  return (
    <HexView
      source={PNG}
      rows={3}
      columns={16}
      groupSize={8}
      frame={false}
      uppercase
      fadeZeroBytes
      showText
      showAddresses
      showColumnLabels
      showStatusBar
    />
  );
}

function HexInspectorBody() {
  return (
    <div className="p-2">
      <HexInspector
        source={PNG}
        selection={{ anchor: 0x10, focus: 0x17, pane: "hex" }}
      />
    </div>
  );
}

function HexEditorBody() {
  const doc = useMemo(() => createHexDocument(bytesSource(SAMPLE_PNG)), []);
  return (
    <HexEditor
      document={doc}
      rows={10}
      columns={16}
      frame={false}
      uppercase
      showText
      showAddresses
    />
  );
}

const REQUEST = JSON.parse(requestText) as unknown;

function JsonViewBody({ slot }: Slotted) {
  return (
    <div className="h-full">
      <ContentTitleBarCopy slot={slot} text={requestText} />
      <JsonView
        value={REQUEST}
        defaultExpandDepth={2}
        fill
        frame={false}
        toolbar={(parts) => (
          <ContentTitleBarControls slot={slot}>{parts}</ContentTitleBarControls>
        )}
      />
    </div>
  );
}

function MailMessageBody() {
  return (
    <div className="p-2">
      <MailMessage raw={SERIES_EML} />
    </div>
  );
}

const README = `## Retry once

A fetch that fails **once** is tried again after 250 ms; a second failure is the caller's.

- [x] \`retryOnce\` in the client
- [ ] Back off on 429

| Status | Retried |
| --- | --- |
| 503 | yes |
| 404 | no |
`;

function MarkdownBody() {
  return (
    <div className="p-3">
      <Markdown>{README}</Markdown>
    </div>
  );
}

const FLOWCHART = `flowchart LR
  request[Request] --> auth{Signed in?}
  auth -- yes --> load[Load the board]
  auth -- no --> login[Sign-in page]
  login --> auth`;

function MermaidBlockBody() {
  return (
    <div className="p-2">
      <MermaidBlock source={FLOWCHART} title="request-flow.mmd" />
    </div>
  );
}

function MermaidCompareBody() {
  return (
    <div className="p-2">
      <MermaidCompare
        before={reviewBefore}
        after={reviewAfter}
        title="review.mmd"
      />
    </div>
  );
}

/** The fixtures count their days at midnight UTC, and from their own now. */
function FixtureTime({ children }: { children: ReactNode }) {
  return (
    <TimestampProvider timeZone="UTC" now={NOW}>
      {children}
    </TimestampProvider>
  );
}

function TimeChartBody() {
  return (
    <FixtureTime>
      <TimeChart
        aria-label="Sign-ins a day, last 14 days"
        className="w-full"
        data={signInDays}
        series={[{ key: "signIns", label: "Sign-ins" }]}
      />
    </FixtureTime>
  );
}

function CategoryChartBody() {
  return (
    <CategoryChart
      aria-label="Members by role"
      className="w-full"
      data={membersByRole}
      category="role"
      value="members"
      label="Members"
    />
  );
}

function CalendarHeatmapBody() {
  return (
    <FixtureTime>
      <CalendarHeatmap
        aria-label="Sign-ins a day, last year"
        className="w-full"
        data={signInYear}
        label="Sign-ins"
      />
    </FixtureTime>
  );
}

function SparklineBody() {
  return (
    <span className="inline-flex items-center gap-2 text-heading-3 font-bold tabular-nums">
      120
      <Sparkline
        aria-label="Sign-ins a day, last 14 days"
        data={signInDays}
        value="signIns"
      />
    </span>
  );
}

/** A tile drawn in the browser alone, edge to edge in its cell. */
const viewer = (
  title: string,
  span: Tile["span"],
  Body: Tile["Body"],
  more: Partial<Tile> = {},
): Tile => ({ title, span, fit: "flush", client: true, Body, ...more });

/**
 * Every other package's pages, a package's tiles together. Within a package the tiles go biggest
 * first, so the dense grid packs each package into whole lines.
 */
export const PACKAGE_TILES: Tile[] = [
  viewer("ui-ansi/AnsiView", "big", AnsiViewBody, { lends: true }),
  viewer("ui-ansi/Content", "tall", AnsiContentBody),
  viewer("ui-asciinema/AsciinemaPlayer", "big", AsciinemaPlayerBody),
  viewer("ui-asciinema/Content", "tall", AsciinemaContentBody),
  {
    title: "ui-chart/CalendarHeatmap",
    span: "wide",
    fit: "fill",
    Body: CalendarHeatmapBody,
  },
  { title: "ui-chart/CategoryChart", fit: "fill", Body: CategoryChartBody },
  { title: "ui-chart/Sparkline", fit: "center", Body: SparklineBody },
  {
    title: "ui-chart/TimeChart",
    span: "wide",
    fit: "fill",
    Body: TimeChartBody,
  },
  viewer("ui-code/PatchView", "big", PatchViewBody, { lends: true }),
  viewer("ui-code/CodeDiffBlock", "big", CodeDiffBlockBody),
  viewer("ui-code/Content", "tall", CodeContentBody),
  viewer("ui-code/FenceFrame", "tall", FenceFrameBody),
  viewer("ui-code/CodeBlock", "wide", CodeBlockBody),
  viewer("ui-code/LazyMultiFileDiff", "big", LazyMultiFileDiffBody),
  viewer("ui-code/wordDiff", "wide", WordDiffBody, { fit: "center" }),
  viewer("ui-codemirror/CodeEditor", "wide", CodeEditorBody),
  viewer("ui-codemirror/MarkdownEditor", "wide", MarkdownEditorBody),
  viewer(
    "ui-codemirror/EditorShortcutsHelp",
    undefined,
    EditorShortcutsHelpBody,
    {
      fit: "center",
    },
  ),
  viewer("ui-content/MediaCompare", "big", MediaCompareBody),
  viewer("ui-content/AttachmentList", "tall", AttachmentListBody),
  viewer("ui-content/Content", "tall", ContentBody),
  viewer("ui-content/DocumentCard", "tall", DocumentCardBody),
  viewer("ui-content/ContentTitleBar", "wide", ContentTitleBarBody, {
    lends: true,
  }),
  viewer("ui-content/AudioPlayer", "wide", AudioPlayerBody, { fit: "center" }),
  viewer("ui-content/ContentFrame", "wide", ContentFrameBody),
  viewer("ui-content/AttachmentLink", "wide", AttachmentLinkBody, {
    fit: "center",
  }),
  viewer("ui-content/ImagePlace", "wide", ImagePlaceBody, { fit: "center" }),
  viewer("ui-content/VideoPlayer", undefined, VideoPlayerBody, { fit: "flow" }),
  viewer(
    "ui-content/AttachmentViewerProvider",
    undefined,
    AttachmentViewerProviderBody,
    { fit: "center" },
  ),
  viewer("ui-hex/HexEditor", "big", HexEditorBody),
  viewer("ui-hex/HexView", "wide", HexViewBody),
  viewer("ui-hex/Content", "tall", HexContentBody),
  viewer("ui-hex/HexInspector", "wide", HexInspectorBody),
  viewer("ui-json/JsonView", "big", JsonViewBody, { lends: true }),
  viewer("ui-json/Content", "tall", JsonContentBody),
  viewer("ui-mail/MailMessage", "big", MailMessageBody),
  viewer("ui-mail/Content", "tall", MailContentBody),
  viewer("ui-markdown/Markdown", "tall", MarkdownBody),
  viewer("ui-markdown/Content", "tall", MarkdownContentBody),
  viewer("ui-mermaid/MermaidBlock", "big", MermaidBlockBody),
  viewer("ui-mermaid/MermaidCompare", "big", MermaidCompareBody),
  viewer("ui-mermaid/Content", "tall", MermaidContentBody),
];
