"use client";
import { useState } from "react";
import { ChevronsLeftRight } from "lucide-react";
export default function Compare({
  before,
  after,
}: {
  before: string;
  after: string;
}) {
  const [split, setSplit] = useState(50);
  return (
    <div className="room-compare">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={after} alt="Outfit preview after fitting" />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={before}
        alt="Original outfit before fitting"
        style={{ clipPath: "inset(0 " + (100 - split) + "% 0 0)" }}
      />
      <div className="room-divider" style={{ left: split + "%" }}>
        <span>
          <ChevronsLeftRight size={19} />
        </span>
      </div>
      <span className="room-label left">Before</span>
      <span className="room-label right">After</span>
      <input
        aria-label="Compare original and fitted outfit"
        type="range"
        min="0"
        max="100"
        value={split}
        onChange={(e) => setSplit(Number(e.target.value))}
      />
    </div>
  );
}
