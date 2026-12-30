// Types text into a field on the Admin's behalf, over any selection, and returns the new value.
// The field is changed directly, so React finds it already up to date and leaves the cursor alone.
export function insertAtCursor(field: HTMLTextAreaElement, text: string): string {
  const { value, selectionStart, selectionEnd } = field;
  field.value = value.slice(0, selectionStart) + text + value.slice(selectionEnd);
  const cursor = selectionStart + text.length;
  field.focus();
  field.setSelectionRange(cursor, cursor);
  return field.value;
}
