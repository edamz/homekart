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
  /** It came after the inbox was last opened. */
  isNew: boolean;
}

export interface InboxData {
  /** When it was read. Opening the inbox marks everything up to then as seen. */
  now: string;
  /** Waiting for this person, until it is done. */
  needs: InboxItem[];
  messages: InboxItem[];
}

/** How long messages are kept. */
export const INBOX_DAYS = 30;
