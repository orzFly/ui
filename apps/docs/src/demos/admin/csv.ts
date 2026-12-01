import { type Member, PEOPLE } from "@orz/fixtures/workspace.ts";

/** One cell as RFC 4180 writes it: quoted when it holds a comma, a quote or a line break. */
function cell(value: string): string {
  return /[",\r\n]/.test(value) ? `"${value.replaceAll('"', '""')}"` : value;
}

/** Rows as CSV, each line ended with CRLF. */
export function toCsv(rows: readonly (readonly string[])[]): string {
  return rows.map((row) => `${row.map(cell).join(",")}\r\n`).join("");
}

/** The members as CSV, a header row first; times in ISO 8601. */
export function membersCsv(members: readonly Member[]): string {
  return toCsv([
    ["login", "email", "role", "two_step", "last_active"],
    ...members.map((member) => [
      member.login,
      PEOPLE[member.login]?.email ?? "",
      member.role,
      member.twoStep ? "on" : "off",
      member.lastActive?.toISOString() ?? "",
    ]),
  ]);
}

/** Saves `text` as a file named `name`, through a link the browser downloads. */
export function download(name: string, text: string): void {
  const url = URL.createObjectURL(new Blob([text], { type: "text/csv" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  URL.revokeObjectURL(url);
}
