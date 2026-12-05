// Tiny pure helper shared by the case store and the Deadline Guardian (kept separate to avoid an import cycle).
// Deck: reminders stop only when a ticket AND any required photo are recorded. A ticket alone is not "complete".
export function isComplete(c: { ticket: string; photoDue: boolean }): boolean {
    return c.ticket.trim() !== '' && !c.photoDue;
}
