import "#base/mail-message.css";
import "#look/mail-message.css";
import { Avatar, AvatarFallback } from "@orz/ui/components/avatar";
import { Button } from "@orz/ui/components/button";
import { isolates } from "@orz/ui/lib/bidi";
import { slotOf } from "@orz/ui/names";
import { ChevronDownIcon, ChevronUpIcon } from "lucide-react";
import { Fragment, type ReactNode, useId, useState } from "react";
import { cls, partClass } from "./names.ts";
import type { MailAddress, MailData } from "./parse.ts";

/** Recipients the summary line names before it counts the rest. */
const SUMMARY_NAMES = 3;

const DATE_FORMAT = new Intl.DateTimeFormat(undefined, {
  dateStyle: "medium",
  timeStyle: "short",
});

function shortName({ name, address }: MailAddress): string {
  return name || address;
}

function fullName({ name, address }: MailAddress): string {
  return name ? `${name} <${address}>` : address;
}

function initial(address: MailAddress): string {
  return (shortName(address).trim()[0] ?? "?").toUpperCase();
}

/** A name or an address among other words, apart from them in a script read from the right. */
const apart = (text: string): ReactNode =>
  isolates(text) ? <bdi>{text}</bdi> : text;

const listed = (list: MailAddress[], say: (address: MailAddress) => string) =>
  list.map((address, i) => (
    // biome-ignore lint/suspicious/noArrayIndexKey: one address may be listed twice
    <Fragment key={i}>
      {i > 0 && ", "}
      {apart(say(address))}
    </Fragment>
  ));

/** "to a, b, cc c and 2 more": the first few names across To and Cc. */
function recipientSummary(mail: MailData): ReactNode {
  const total = mail.to.length + mail.cc.length;
  if (total === 0) return null;
  const to = mail.to.slice(0, SUMMARY_NAMES);
  const cc = mail.cc.slice(0, SUMMARY_NAMES - to.length);
  const more = total - to.length - cc.length;
  if (![...to, ...cc].some((address) => isolates(shortName(address)))) {
    // One text, as its letters are spaced across the names in it.
    const parts: string[] = [];
    if (to.length > 0) parts.push(`to ${to.map(shortName).join(", ")}`);
    if (cc.length > 0) parts.push(`cc ${cc.map(shortName).join(", ")}`);
    return `${parts.join(", ")}${more > 0 ? ` and ${more} more` : ""}`;
  }
  return (
    <>
      {to.length > 0 && <>to {listed(to, shortName)}</>}
      {to.length > 0 && cc.length > 0 && ", "}
      {cc.length > 0 && <>cc {listed(cc, shortName)}</>}
      {more > 0 && ` and ${more} more`}
    </>
  );
}

function Field({
  label,
  mono = false,
  children,
}: {
  label: string;
  mono?: boolean;
  children: ReactNode;
}) {
  return (
    <>
      <dt
        data-slot={slotOf("mail-message-details-term")}
        className={partClass("mail-message-details-term")}
      >
        {label}
      </dt>
      <dd
        dir="auto"
        data-mono={mono || undefined}
        data-slot={slotOf("mail-message-details-value")}
        className={partClass("mail-message-details-value")}
      >
        {children}
      </dd>
    </>
  );
}

function Addresses({ list }: { list: MailAddress[] }) {
  return listed(list, fullName);
}

/** Subject, sender, date and a summary of the recipients; Details lists every header as written. */
export function MailHeader({ mail }: { mail: MailData }) {
  const [open, setOpen] = useState(false);
  const detailsId = useId();
  const summary = recipientSummary(mail);
  return (
    <header
      data-slot={slotOf("mail-message-header")}
      className={partClass("mail-message-header")}
    >
      <h2
        dir="auto"
        data-slot={slotOf("mail-message-subject")}
        className={partClass("mail-message-subject")}
      >
        {mail.subject || (
          <span
            data-slot={slotOf("mail-message-no-subject")}
            className={partClass("mail-message-no-subject")}
          >
            (no subject)
          </span>
        )}
      </h2>
      <div
        data-slot={slotOf("mail-message-byline")}
        className={partClass("mail-message-byline")}
      >
        {mail.from !== undefined && (
          <Avatar aria-hidden>
            <AvatarFallback>{initial(mail.from)}</AvatarFallback>
          </Avatar>
        )}
        <div
          data-slot={slotOf("mail-message-byline-text")}
          className={partClass("mail-message-byline-text")}
        >
          <div
            data-slot={slotOf("mail-message-sender-line")}
            className={partClass("mail-message-sender-line")}
          >
            {mail.from !== undefined && (
              <span
                dir="auto"
                data-slot={slotOf("mail-message-sender")}
                className={partClass("mail-message-sender")}
              >
                <span
                  data-slot={slotOf("mail-message-sender-name")}
                  className={partClass("mail-message-sender-name")}
                >
                  {mail.from.name || mail.from.address}
                </span>
                {mail.from.name && (
                  <span
                    data-slot={slotOf("mail-message-sender-address")}
                    className={partClass("mail-message-sender-address")}
                  >
                    {" "}
                    &lt;{mail.from.address}&gt;
                  </span>
                )}
              </span>
            )}
            {/* Under the name on a narrow screen, where both on one line
                would cut the address. */}
            {(mail.date ?? mail.dateHeader) !== undefined && (
              <span
                data-slot={slotOf("mail-message-date")}
                className={partClass("mail-message-date")}
              >
                {mail.date !== undefined ? (
                  <time dateTime={mail.date} title={mail.dateHeader}>
                    {DATE_FORMAT.format(new Date(mail.date))}
                  </time>
                ) : (
                  mail.dateHeader
                )}
              </span>
            )}
          </div>
          <div
            data-slot={slotOf("mail-message-recipients-line")}
            className={partClass("mail-message-recipients-line")}
          >
            {summary !== null && (
              <span
                dir="auto"
                data-slot={slotOf("mail-message-recipients")}
                className={partClass("mail-message-recipients")}
              >
                {summary}
              </span>
            )}
            <Button
              variant="ghost"
              size="xs"
              className={cls("orz-mail-message-details-toggle")}
              aria-expanded={open}
              aria-controls={detailsId}
              onClick={() => setOpen((v) => !v)}
            >
              Details
              {open ? <ChevronUpIcon /> : <ChevronDownIcon />}
            </Button>
          </div>
        </div>
      </div>
      {open && (
        <dl
          id={detailsId}
          data-slot={slotOf("mail-message-details")}
          className={partClass("mail-message-details")}
        >
          {mail.from !== undefined && (
            <Field label="From">{fullName(mail.from)}</Field>
          )}
          {mail.to.length > 0 && (
            <Field label="To">
              <Addresses list={mail.to} />
            </Field>
          )}
          {mail.cc.length > 0 && (
            <Field label="Cc">
              <Addresses list={mail.cc} />
            </Field>
          )}
          {mail.replyTo.length > 0 && (
            <Field label="Reply-To">
              <Addresses list={mail.replyTo} />
            </Field>
          )}
          {mail.dateHeader !== undefined && (
            <Field label="Date">{mail.dateHeader}</Field>
          )}
          {mail.messageId !== undefined && (
            <Field label="Message-ID" mono>
              {mail.messageId}
            </Field>
          )}
          {mail.inReplyTo !== undefined && (
            <Field label="In-Reply-To" mono>
              {mail.inReplyTo}
            </Field>
          )}
          {mail.references !== undefined && (
            <Field label="References" mono>
              {mail.references}
            </Field>
          )}
        </dl>
      )}
    </header>
  );
}
