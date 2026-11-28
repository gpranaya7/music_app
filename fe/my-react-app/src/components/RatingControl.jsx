import { useState } from "react";

export default function RatingControl({ songId, value, onChange }) {
  const [pending, setPending] = useState(false);

  const handleChange = async (e) => {
    const score = Number(e.target.value);
    if (!score) return;

    setPending(true);
    await onChange(songId, score);
    setPending(false);
  };

  return (
    <label className="rating-control">
      <span>Your rating</span>
      <select value={value ?? ""} onChange={handleChange} disabled={pending}>
        <option value="">Rate</option>
        {Array.from({ length: 10 }, (_, index) => index + 1).map((score) => (
          <option key={score} value={score}>{score}/10</option>
        ))}
      </select>
    </label>
  );
}
