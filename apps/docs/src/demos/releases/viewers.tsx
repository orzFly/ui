import { Prec } from "@codemirror/state";
import { EditorView } from "@codemirror/view";
import { CI_RUN } from "@orz/fixtures/ci-run.ts";
import { SAMPLE_PNG, syntheticBytes } from "@orz/fixtures/hex.ts";
import { EmptyState } from "@orz/ui/components/empty-state";
import { FileDrop, FileDropTrigger } from "@orz/ui/components/file-drop";
import { FileTree, FileTreeItem } from "@orz/ui/components/file-tree";
import { Frame, FrameBar } from "@orz/ui/components/frame";
import {
  SegmentedControl,
  SegmentedControlItem,
} from "@orz/ui/components/segmented-control";
import {
  ToolbarButton,
  ToolbarItem,
  ToolbarLabel,
  ToolbarSpacer,
} from "@orz/ui/components/toolbar";
import { isPlainClick } from "@orz/ui/lib/link";
import { AnsiView } from "@orz/ui-ansi";
import { AsciinemaPlayer } from "@orz/ui-asciinema";
import { CodeDiffBlock, PatchView } from "@orz/ui-code";
import { CodeEditor } from "@orz/ui-codemirror/components/code-editor";
import { jsonSupport } from "@orz/ui-codemirror/extensions/json";
import { formatSize } from "@orz/ui-content";
import { bytesSource, HexView } from "@orz/ui-hex";
import { JsonView } from "@orz/ui-json";
import { Markdown } from "@orz/ui-markdown";
import {
  CircleCheckIcon,
  CircleXIcon,
  ClockIcon,
  PackageIcon,
  UploadIcon,
} from "lucide-react";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import {
  ARTIFACTS,
  configOf,
  logOf,
  notesOf,
  patchOf,
  type Release,
} from "./data.ts";
import { useHeadingLevel } from "./headings.tsx";

export function LogTab({ release }: { release: Release }) {
  const jobs = logOf(release);
  const [job, setJob] = useState(jobs.at(-1)?.id ?? "");
  const run = jobs.find((each) => each.id === job) ?? jobs[0];
  if (release.status === "queued") {
    return (
      <EmptyState
        icon={ClockIcon}
        title="Waiting for a runner"
        className="p-8"
      />
    );
  }
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-2 p-2">
      <SegmentedControl
        aria-label="Job"
        size="sm"
        value={job}
        onValueChange={setJob}
        className="w-fit"
      >
        {jobs.map((each) => (
          <SegmentedControlItem key={each.id} value={each.id}>
            {each.status === "passed" ? (
              <CircleCheckIcon className="text-success" />
            ) : (
              <CircleXIcon className="text-destructive" />
            )}
            {each.name}
          </SegmentedControlItem>
        ))}
      </SegmentedControl>
      {run && (
        <AnsiView
          key={run.id}
          chrome="file"
          filename={`${run.id}.log`}
          text={run.log}
          levels
          maxHeight="26rem"
        />
      )}
    </div>
  );
}

export function DiffTab({ release }: { release: Release }) {
  const text = useMemo(() => patchOf(release), [release]);
  return (
    <div className="p-2">
      <PatchView filename={`${release.commit}.patch`} text={text} />
    </div>
  );
}

export function RecordingTab() {
  return (
    <div className="p-2">
      <AsciinemaPlayer cast={CI_RUN.cast} fit="width" />
    </div>
  );
}

/** A config file reads by line, in code's own type. */
const MONO = Prec.highest(
  EditorView.theme({
    ".cm-scroller": { fontFamily: "var(--font-mono)", fontSize: "12px" },
  }),
);

type ConfigMode = "tree" | "source" | "changes";

export function ConfigTab({
  release,
  releases,
}: {
  release: Release;
  releases: readonly Release[];
}) {
  const config = useMemo(
    () => configOf(release, releases),
    [release, releases],
  );
  const [mode, setMode] = useState<ConfigMode>("tree");
  const [text, setText] = useState(config.text);
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-2 p-2">
      <SegmentedControl
        aria-label="Show the config as"
        size="sm"
        value={mode}
        onValueChange={(next) => setMode(next as ConfigMode)}
        className="w-fit"
      >
        <SegmentedControlItem value="tree">Tree</SegmentedControlItem>
        <SegmentedControlItem value="source">Source</SegmentedControlItem>
        {config.previous && (
          <SegmentedControlItem value="changes">
            Since {config.previous.version}
          </SegmentedControlItem>
        )}
      </SegmentedControl>
      {mode === "tree" && (
        <JsonView
          value={config.value}
          name="deploy.json"
          defaultExpandDepth={2}
          maxHeight="28rem"
        />
      )}
      {mode === "source" && (
        <Frame className="max-h-[28rem] overflow-y-auto">
          <CodeEditor
            initialValue={text}
            onChange={setText}
            ariaLabel="deploy.json"
            language={jsonSupport}
            extensions={MONO}
            purpose="document"
            className="min-h-48 py-1"
          />
        </Frame>
      )}
      {mode === "changes" && config.before && (
        <CodeDiffBlock
          filename="deploy.json"
          before={config.before}
          after={text}
        />
      )}
    </div>
  );
}

const PNG = bytesSource(SAMPLE_PNG);
const BLOB = bytesSource(syntheticBytes(4096));

export function ArtifactsTab() {
  const [artifacts, setArtifacts] = useState(ARTIFACTS);
  const [current, setCurrent] = useState("dist/assets/icon.png");
  const total = artifacts.reduce((sum, each) => sum + each.size, 0);
  return (
    <FileDrop
      asChild
      purpose="pane"
      aria-label="Artifacts"
      onFile={(file) => {
        const path = `uploads/${file.name}`;
        setArtifacts((all) => [...all, { path, size: file.size }]);
        setCurrent(path);
        toast(`Attached ${file.name}`);
      }}
    >
      <div className="grid grid-cols-[minmax(0,1fr)] gap-2 p-2">
        <Frame>
          <FrameBar aria-label="Artifacts">
            <ToolbarItem className="gap-1.5">
              <PackageIcon className="size-3.5" aria-hidden />
              <span className="font-mono font-semibold text-foreground">
                artifacts
              </span>
              <span className="tabular-nums">
                {artifacts.length} files · {formatSize(total)}
              </span>
            </ToolbarItem>
            <ToolbarSpacer />
            <FileDropTrigger asChild>
              <ToolbarButton>
                <UploadIcon />
                <ToolbarLabel>Attach…</ToolbarLabel>
              </ToolbarButton>
            </FileDropTrigger>
          </FrameBar>
          <div className="max-h-44 overflow-y-auto py-1">
            <FileTree
              aria-label="Artifacts"
              paths={artifacts.map((each) => each.path)}
              current={current}
            >
              {(file) => (
                <FileTreeItem
                  href={`#artifacts/${file.path}`}
                  onClick={(event) => {
                    if (file.directory || !isPlainClick(event)) return;
                    event.preventDefault();
                    setCurrent(file.path);
                  }}
                />
              )}
            </FileTree>
          </div>
        </Frame>
        <HexView
          key={current}
          source={current.endsWith(".png") ? PNG : BLOB}
          rows={12}
          columns="auto"
          aria-label={`Bytes of ${current}`}
        />
      </div>
    </FileDrop>
  );
}

/** The mermaid fence draws as a diagram through the console's renderers. */
export function NotesTab({ release }: { release: Release }) {
  const level = useHeadingLevel();
  return (
    <div className="p-3">
      <Markdown headingLevel={level}>{notesOf(release)}</Markdown>
    </div>
  );
}
