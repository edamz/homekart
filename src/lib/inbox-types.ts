export type InboxKind = 'part' | 'bill' | 'bought' | 'added' | 'budget' | 'month' | 'shared';

/** One line in the inbox. */
export interface InboxItem {
  id: string;
  kind: InboxKind;
  title: string;
  body: string;
  /** Where in the app a tap leads. */
  url: string;
  at: string;
  /** Not read yet. */
  isNew: boolean;
  /** What to send to mark it as read. Several added in a row are one line. */
  marks: string[];
}

export interface InboxData {
  /** When this was loaded. Mark All Read covers everything up to then. */
  now: string;
  /** Waiting for this person, until it is done. */
  needs: InboxItem[];
  messages: InboxItem[];
}

/** How long messages are kept. */
export const INBOX_DAYS = 30;
