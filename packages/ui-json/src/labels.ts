/** Every string a `JsonView` shows or announces. A function takes what it names. */
export interface JsonViewLabels {
  /** The tree's name. Default "Document". */
  toolbar: string;
  collapseAll: string;
  expandAll: string;
  /** The header's Copy, of the whole document. Default "Copy". */
  copyDocument: string;
  wrap: string;
  inspectDocument: string;
  /** The search field's name. */
  search: string;
  /** What the empty search field shows. Default "Search". */
  searchPlaceholder: string;
  /** The match count while searching: "3 matches". */
  matches: (n: number) => string;
  /** A collapsed array's placeholder: "[3 items]". */
  items: (n: number) => string;
  /** A cut string's badge, given `formatChars`' text: "12.4k chars". */
  chars: (n: string) => string;
  /** A row's ⋯ button: "Actions for $.tools". */
  rowActions: (path: string) => string;
  /** A bucket row's accessible name in an array: "Items 1000 to 1999". */
  itemRange: (from: number, to: number) => string;
  /** A bucket row's accessible name in an object: "Keys u000001 to u001000". */
  keyRange: (first: string, last: string) => string;
  /** Described on a row whose key alone is selected. Default "Key selected". */
  keySelected: string;
  /** Described on a row whose value alone is selected. Default "Value selected". */
  valueSelected: string;
  copy: string;
  copyAsJson: string;
  copyCompact: string;
  copySource: string;
  copyPath: string;
  copyKey: string;
  /** An alias row's menu item. Default "Go to anchor". */
  goToAnchor: string;
  inspect: string;
  expandSubtree: string;
  collapseSubtree: string;
  selectMembers: string;
  /** Copy, for a range: "Copy 2 members". */
  copyMembers: (n: number) => string;
  /** What a Copy button that answers in place says to a screen reader. */
  copied: string;
  copiedValue: string;
  copiedJson: string;
  copiedSource: string;
  copiedPath: string;
  copiedKey: string;
  copiedMembers: (n: number) => string;
  /** A copy of a value that cannot be written as JSON (a cycle, a BigInt). */
  cannotSerialise: string;
  /** The row budget's warning, given the limit as text. */
  rowBudget: (limit: string) => string;
  expandBudget: string;
  searchBudget: string;
  dismiss: string;
  inspectTitle: string;
  close: string;
  download: string;
  parseAsJson: string;
  showText: string;
  notJson: string;
}

export const DEFAULT_LABELS: JsonViewLabels = {
  toolbar: "Document",
  collapseAll: "Collapse all",
  expandAll: "Expand all",
  copyDocument: "Copy",
  wrap: "Wrap lines",
  inspectDocument: "Inspect document",
  search: "Search keys and values",
  searchPlaceholder: "Search",
  matches: (n) => (n === 1 ? "1 match" : `${n} matches`),
  items: (n) => (n === 1 ? "[1 item]" : `[${n} items]`),
  chars: (n) => `${n} chars`,
  rowActions: (path) => `Actions for ${path}`,
  itemRange: (from, to) => `Items ${from} to ${to}`,
  keyRange: (first, last) => `Keys ${first} to ${last}`,
  keySelected: "Key selected",
  valueSelected: "Value selected",
  copy: "Copy",
  copyAsJson: "Copy as JSON",
  copyCompact: "Copy compact JSON",
  copySource: "Copy source",
  copyPath: "Copy path",
  copyKey: "Copy key",
  goToAnchor: "Go to anchor",
  inspect: "Inspect",
  expandSubtree: "Expand subtree",
  collapseSubtree: "Collapse subtree",
  selectMembers: "Select members…",
  copyMembers: (n) => `Copy ${n} members`,
  copied: "Copied",
  copiedValue: "Copied the value",
  copiedJson: "Copied as JSON",
  copiedSource: "Copied the source",
  copiedPath: "Copied the path",
  copiedKey: "Copied the key",
  copiedMembers: (n) => `Copied ${n} members`,
  cannotSerialise: "This value cannot be written as JSON",
  rowBudget: (limit) =>
    `Showing the first ${limit} rows. Collapse some nodes to see the rest.`,
  expandBudget:
    "Some subtrees were left closed, to keep from drawing too many rows at once.",
  searchBudget:
    "The search stopped before the end of the document; some matches may be missing.",
  dismiss: "Dismiss",
  inspectTitle: "Inspect",
  close: "Close",
  download: "Download",
  parseAsJson: "Parse as JSON",
  showText: "Show text",
  notJson: "Not valid JSON",
};
