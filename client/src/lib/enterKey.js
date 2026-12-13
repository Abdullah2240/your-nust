// A long "post something" form must only be sent by its button. Browsers also send a form when
// Enter is pressed in any single-line field (including the date picker), which posts a half-checked
// listing. Put `onKeyDown={blockEnterSubmit}` on the <form> to stop that.
//
// Enter keeps working where it is not a submit: a new line in a textarea, and activating a button,
// a link or a file picker.
const ENTER_OK_TYPES = new Set(['submit', 'button', 'reset', 'image', 'file']);

export function shouldBlockEnter(e) {
  if (e.key !== 'Enter' || e.isComposing) return false;
  const { tagName, type } = e.target;
  if (tagName !== 'INPUT') return false;
  return !ENTER_OK_TYPES.has(type);
}

export function blockEnterSubmit(e) {
  if (shouldBlockEnter(e)) e.preventDefault();
}
