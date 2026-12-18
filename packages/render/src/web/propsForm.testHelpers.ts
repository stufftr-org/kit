/** Test helper: types into a prop's native input in `<str-spec-editor>`'s props form (#697) */

type Updating = HTMLElement & { updateComplete: Promise<unknown> };

export async function typeProp(editor: Updating, label: string, text: string): Promise<void> {
  const form = editor.shadowRoot?.querySelector('str-render.props-form') as Updating | null;
  if (!form) throw new Error('No props form');
  await form.updateComplete;
  const frames = [...(form.shadowRoot?.querySelectorAll('str-field-frame') ?? [])] as Updating[];
  const frame = frames.find(
    (f) =>
      (f as unknown as { field?: { metadata?: { label?: string } } }).field?.metadata?.label ===
      label
  );
  if (!frame) throw new Error(`No ${label} field`);
  await frame.updateComplete;
  const input = frame.shadowRoot?.querySelector<HTMLInputElement>('input');
  if (!input) throw new Error(`No input for ${label}`);
  input.value = text;
  input.dispatchEvent(new Event('change'));
  await editor.updateComplete;
}
