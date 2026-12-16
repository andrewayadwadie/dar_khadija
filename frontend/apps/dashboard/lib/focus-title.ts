/**
 * For content that takes the place of what she just used: moves the focus to its title, so that it is
 * read out and in view. Without this the focus is lost with the button she pressed. Give it as the
 * ref of an element around an h1 with tabIndex -1.
 */
export const focusTitle = (around: HTMLElement | null) => around?.querySelector("h1")?.focus();
