# Design system

Provisional: built from the lecture excerpt (session 6, slide 16). Replace with the shared course
version when the frontend group publishes it. Values live in `tokens.css`; use only those.

## Layout

- One column, content width at most 960px, page padding `--space-4`.
- Page heading at the top, then the message box, then the content.

## Components

- **Button**: primary (filled `--color-primary`) for the main action, secondary (outline) for the rest.
  At most one primary button per screen or dialog. Disabled while a request runs, with a text such as "Creating …".
- **Input**: label above, hint below the label, error text below the input in `--color-error`,
  starting with "Error:". The input border turns `--color-error` as well.
- **Select / choice**: same rules as input.
- **Table**: column headers, rows separated by `--color-border`, actions in the last column.
- **Status badge**: short word in a rounded box. `Active` uses `--color-success`, `Inactive` uses `--color-muted`.
  The word is always shown; colour alone never carries the meaning.
- **Message box**: one box above the content. Success uses `--color-success`, error uses `--color-error`,
  info uses `--color-primary`. Always text, never only an icon.
- **Dialog**: centred, title, text, buttons right-aligned (secondary left of primary). Escape closes it.

## Wording

- Errors say what happened and what to do next.
- Short sentences, sentence case, no exclamation marks.
- Buttons name the action: "Create code", not "OK".

## Accessibility

- Visible focus outline on every control (`--focus-ring`).
- Text contrast at least 4.5:1.
