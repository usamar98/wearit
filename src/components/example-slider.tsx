"use client";
import Image from "next/image";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useState } from "react";

export function ExampleSlider() {
  const [value, setValue] = useState(46);
  return (
    <div className="sample-frame">
      <Image
        fill
        sizes="(max-width:760px) 100vw, 45vw"
        src="/editorial/fitting-after.webp"
        alt="Illustrative outfit with a burgundy cardigan"
      />
      <div
        className="sample-before"
        style={{ clipPath: "inset(0 " + (100 - value) + "% 0 0)" }}
      >
        <Image
          fill
          sizes="(max-width:760px) 100vw, 45vw"
          src="/editorial/fitting-before.webp"
          alt="Original styling with a white tee"
        />
      </div>
      <div className="sample-line" style={{ left: value + "%" }}>
        <span>
          <ChevronLeft size={12} />
          <ChevronRight size={12} />
        </span>
      </div>
      <span className="sample-label sample-left">Before</span>
      <span className="sample-label sample-right">Styled</span>
      <input
        type="range"
        min="0"
        max="100"
        value={value}
        onChange={(e) => setValue(Number(e.target.value))}
        aria-label="Compare the two illustrative looks"
      />
    </div>
  );
}
