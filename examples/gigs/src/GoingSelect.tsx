import { GOING, type GoingId, isGoingId } from './lib/going';

/** The choice of answers: going, maybe, or both */
export function GoingSelect({
  value,
  onChange,
}: {
  value: GoingId;
  onChange: (id: GoingId) => void;
}) {
  return (
    <select
      className="str-input"
      aria-label="Answers"
      value={value}
      onChange={(e) => isGoingId(e.target.value) && onChange(e.target.value)}
    >
      {Object.entries(GOING).map(([id, { label }]) => (
        <option key={id} value={id}>
          {label}
        </option>
      ))}
    </select>
  );
}
