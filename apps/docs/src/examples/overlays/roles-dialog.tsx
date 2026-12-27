import { Button } from "@orz/ui/components/button";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@orz/ui/components/dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@orz/ui/components/table";

const ROLES = ["Viewer", "Member", "Admin"] as const;

/** Each permission, and the first of the roles that has it. */
const PERMISSIONS: readonly [string, (typeof ROLES)[number]][] = [
  ["Read tasks", "Viewer"],
  ["Read comments", "Viewer"],
  ["Download files", "Viewer"],
  ["Follow a task", "Viewer"],
  ["Comment", "Member"],
  ["Open a task", "Member"],
  ["Edit a task", "Member"],
  ["Close a task", "Member"],
  ["Move a task", "Member"],
  ["Attach files", "Member"],
  ["Add a label", "Member"],
  ["Rename a label", "Admin"],
  ["Delete a label", "Admin"],
  ["Delete a task", "Admin"],
  ["Delete a comment", "Admin"],
  ["Invite people", "Admin"],
  ["Remove people", "Admin"],
  ["Change a role", "Admin"],
  ["Revoke a token", "Admin"],
  ["Rename the project", "Admin"],
  ["Archive the project", "Admin"],
  ["Delete the project", "Admin"],
];

export function RolesDialog() {
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button variant="outline" className="justify-self-start">
          Compare roles
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>What each role can do</DialogTitle>
        </DialogHeader>
        <DialogBody className="flex flex-col">
          <Table fill="inset">
            <TableHeader>
              <TableRow>
                <TableHead className="w-full">Permission</TableHead>
                {ROLES.map((role) => (
                  <TableHead key={role}>{role}</TableHead>
                ))}
              </TableRow>
            </TableHeader>
            <TableBody>
              {PERMISSIONS.map(([permission, from]) => (
                <TableRow key={permission}>
                  <TableCell>{permission}</TableCell>
                  {ROLES.map((role, i) => (
                    <TableCell key={role} className="text-muted-foreground">
                      {i >= ROLES.indexOf(from) ? "Yes" : "No"}
                    </TableCell>
                  ))}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </DialogBody>
      </DialogContent>
    </Dialog>
  );
}
