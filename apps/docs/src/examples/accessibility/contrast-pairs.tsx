import {
  type InkName,
  inksOf,
  resolvePalette,
  type TokenName,
} from "@orz/themes";
import { InlineCode } from "@orz/ui/components/inline-code";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@orz/ui/components/table";
import { contrastRatio, parseColor } from "@orz/ui/lib/color";
import { useTheme } from "@orz/ui/theme";
import { useEffect, useState } from "react";

// Text needs 4.5:1 (WCAG 2.2 SC 1.4.3); a control's state 3:1 (SC 1.4.11).
const PAIRS: {
  fg: TokenName | InkName;
  bg: TokenName;
  min: number;
  use: string;
}[] = [
  { fg: "foreground", bg: "background", min: 4.5, use: "Body text" },
  { fg: "muted-foreground", bg: "background", min: 4.5, use: "Secondary text" },
  { fg: "muted-foreground", bg: "muted", min: 4.5, use: "Inactive tab" },
  { fg: "primary-foreground", bg: "primary", min: 4.5, use: "Primary button" },
  {
    fg: "muted-foreground-raised",
    bg: "popover",
    min: 4.5,
    use: "Secondary text in a menu",
  },
  { fg: "destructive-ink", bg: "background", min: 4.5, use: "Error message" },
  { fg: "ring", bg: "background", min: 3, use: "Focus ring" },
  { fg: "control-edge", bg: "card", min: 3, use: "Unticked box" },
];

export function ContrastPairs() {
  const { theme, colorScheme, variant, amoled } = useTheme();
  const tokens = resolvePalette(theme, colorScheme, variant, {
    amoled,
  })?.tokens;
  const colors = tokens && { ...tokens, ...inksOf(tokens, colorScheme) };
  // The pick lives in the browser, so the server-rendered page cannot show it.
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Use</TableHead>
          <TableHead>Tokens</TableHead>
          <TableHead className="text-right">Ratio</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {PAIRS.map(({ fg, bg, min, use }) => {
          const f = colors && parseColor(colors[fg]);
          const b = colors && parseColor(colors[bg]);
          const ratio =
            mounted && f && b ? contrastRatio(f.color, b.color) : null;
          return (
            <TableRow key={`${fg} ${bg}`}>
              <TableCell>{use}</TableCell>
              <TableCell>
                <InlineCode>{fg}</InlineCode> on <InlineCode>{bg}</InlineCode>
              </TableCell>
              <TableCell className="text-right tabular-nums">
                {ratio === null
                  ? "–"
                  : // Rounded down, so 4.497 never reads as a passing 4.50.
                    `${(Math.floor(ratio * 100) / 100).toFixed(2)}:1 ${ratio >= min ? "passes" : `fails ${min}:1`}`}
              </TableCell>
            </TableRow>
          );
        })}
      </TableBody>
    </Table>
  );
}
