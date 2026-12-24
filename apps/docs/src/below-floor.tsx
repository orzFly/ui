import {
  AMOLED_VARIANT,
  builtinThemes,
  DEFAULT_VARIANT,
  resolvePalette,
  schemesOf,
  type Tokens,
  variantsOf,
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
import { type ContrastRow, contrastRows } from "../../../scripts/contrast.ts";

/** What misses WCAG 2's own number in one palette. */
interface Shortfall
  extends Pick<ContrastRow, "drawn" | "on" | "ratio" | "wcag"> {
  palette: string;
}

/**
 * What the default look draws under WCAG 2's numbers in each built-in palette, and in each
 * dark side again in AMOLED: where the library holds itself to a floor of its own. Variants
 * that paint a side alike share a row, named together.
 */
function shortfalls(): Shortfall[] {
  return builtinThemes.flatMap((theme) =>
    schemesOf(theme).flatMap((scheme) => {
      // The palette itself is named by its side; a variant by its label.
      const painted = new Map<string, { tokens: Tokens; names: string[] }>();
      const shown = (amoled: boolean) =>
        variantsOf(theme).flatMap((variant) => {
          if (variant.id === AMOLED_VARIANT) return [];
          const tokens = resolvePalette(theme, scheme, variant.id, {
            amoled,
          })?.tokens;
          const own = variant.id === DEFAULT_VARIANT ? "" : variant.label;
          const name = amoled
            ? [own, "AMOLED"].filter(Boolean).join(" · ")
            : own;
          return tokens ? [{ tokens, name }] : [];
        });
      for (const { tokens, name } of [
        ...shown(false),
        ...(scheme === "dark" ? shown(true) : []),
      ]) {
        const key = JSON.stringify(tokens);
        const same = painted.get(key);
        if (same) same.names.push(name);
        else painted.set(key, { tokens, names: [name] });
      }
      const side = theme[scheme]?.label ?? scheme;
      return [...painted.values()].flatMap(({ tokens, names }) => {
        // A variant the side lacks resolves to its default, so a row holding the
        // default is the palette itself, whatever else falls back to it.
        const variants = names.includes("") ? "" : names.join(", ");
        const palette = `${theme.label} ${side}${variants ? ` · ${variants}` : ""}`;
        return contrastRows(tokens, scheme)
          .filter((row) => row.ratio < row.wcag)
          .map((row) => ({ ...row, palette }));
      });
    }),
  );
}

/** The filled buttons whose words fall under 4.5:1, measured from the palettes. */
export function BelowFloor() {
  const rows = shortfalls();
  return (
    <div className="my-5">
      <Table variant="prose">
        <TableHeader>
          <TableRow>
            <TableHead>Theme</TableHead>
            <TableHead>Words on</TableHead>
            <TableHead>Contrast</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map(({ palette, drawn, on, ratio, wcag }) => (
            <TableRow key={`${palette} ${drawn}`}>
              <TableCell>{palette}</TableCell>
              <TableCell>
                <InlineCode>{on}</InlineCode>
              </TableCell>
              <TableCell className="tabular-nums">
                {ratio.toFixed(2)}:1, under {wcag}:1
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
