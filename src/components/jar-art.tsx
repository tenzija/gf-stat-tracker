import type { CSSProperties } from "react";
import { Heart } from "lucide-react";
export function JarArt({ count = 5, celebrate = 0 }: { count?: number; celebrate?: number }) {
  return (
    <div className="wish-jar-art" aria-hidden="true">
      <span className="jar-twinkle jar-twinkle-one">✧</span>
      <span className="jar-twinkle jar-twinkle-two">✧</span>
      <div className="jar-lid">
        <span>♡</span>
      </div>
      <div className="jar-glass">
        <div className="jar-papers">
          {Array.from({ length: Math.min(Math.max(count, 0), 18) }, (_, i) => (
            <span
              className="jar-paper"
              key={`${celebrate}-${i}`}
              style={
                {
                  "--paper-x": `${12 + ((i * 31) % 61)}%`,
                  "--paper-y": `${8 + ((i * 19) % 52)}%`,
                  "--paper-turn": `${-32 + ((i * 17) % 66)}deg`,
                  "--paper-color": ["#f8abc9", "#c5b1ec", "#f2d79e", "#a9d8d7"][i % 4],
                  "--paper-delay": `${i * 18}ms`,
                } as CSSProperties
              }
            >
              ♡
            </span>
          ))}
        </div>
        <div className="jar-label">
          <span>little wishes</span>
          <Heart size={22} fill="currentColor" />
          <small>& big possibilities</small>
        </div>
      </div>
      <div className="jar-shadow" />
      {celebrate > 0 && (
        <div key={celebrate} className="jar-burst">
          {Array.from({ length: 9 }, (_, i) => (
            <span
              key={i}
              style={
                {
                  "--burst-x": `${(i - 4) * 24}px`,
                  "--burst-y": `${-95 - (i % 3) * 24}px`,
                  "--burst-delay": `${(i % 3) * 60}ms`,
                } as CSSProperties
              }
            >
              {i % 2 ? "✧" : "♡"}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
