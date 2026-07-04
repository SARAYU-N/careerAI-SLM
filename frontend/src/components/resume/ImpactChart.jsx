import { useEffect, useState } from "react";

const ImpactChart = ({ data }) => {
  const [animate, setAnimate] = useState(false);

  useEffect(() => {
    setTimeout(() => setAnimate(true), 200);
  }, []);

  const maxProjected = Math.max(...data.map(d => d.projected_score));

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      {data.map((item, index) => {
        const projectedWidth = (item.projected_score / maxProjected) * 100;
        const currentWidth = ((item.projected_score - item.score_increase) / maxProjected) * 100;

        return (
          <div key={index} style={{
            padding: "16px 20px",
            borderRadius: "var(--radius-lg)",
            border: index === 0 ? "1px solid var(--accent)" : "1px solid var(--border)",
            background: index === 0 ? "var(--accent-light)" : "var(--bg-surface)",
            transition: "border-color 0.15s",
          }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                {index < 3 && (
                  <span style={{
                    width: 24, height: 24, borderRadius: "var(--radius-sm)",
                    background: index === 0 ? "var(--accent)" : "var(--bg-surface-2)",
                    color: index === 0 ? "#fff" : "var(--text-muted)",
                    display: "flex", alignItems: "center", justifyContent: "center",
                    fontSize: 11, fontWeight: 700, flexShrink: 0,
                  }}>{index + 1}</span>
                )}
                <div>
                  <p style={{ fontSize: 14, fontWeight: 600, color: "var(--text-primary)", letterSpacing: "-0.01em" }}>
                    {item.skill_if_learned}
                  </p>
                  <p style={{ fontSize: 12, color: "var(--green)", fontWeight: 600, marginTop: 1 }}>
                    +{item.score_increase.toFixed(1)}% improvement
                  </p>
                </div>
              </div>
              <div style={{ textAlign: "right" }}>
                <p style={{ fontSize: 11, color: "var(--text-muted)" }}>Current → Projected</p>
                <p style={{ fontSize: 14, fontWeight: 600, color: "var(--text-primary)", fontVariantNumeric: "tabular-nums" }}>
                  {(item.projected_score - item.score_increase).toFixed(0)}% → <span style={{ color: "var(--accent)" }}>{item.projected_score}%</span>
                </p>
              </div>
            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
              <div>
                <p style={{ fontSize: 10, color: "var(--text-muted)", marginBottom: 3, fontWeight: 500 }}>Current</p>
                <div style={{ height: 4, background: "var(--bg-surface-3)", borderRadius: 99, overflow: "hidden" }}>
                  <div style={{
                    height: "100%", borderRadius: 99,
                    background: "var(--text-muted)",
                    width: animate ? `${currentWidth}%` : "0%",
                    transition: "width 1s ease",
                  }} />
                </div>
              </div>
              <div>
                <p style={{ fontSize: 10, color: "var(--text-muted)", marginBottom: 3, fontWeight: 500 }}>Projected</p>
                <div style={{ height: 5, background: "var(--bg-surface-3)", borderRadius: 99, overflow: "hidden" }}>
                  <div style={{
                    height: "100%", borderRadius: 99,
                    background: "var(--accent)",
                    width: animate ? `${projectedWidth}%` : "0%",
                    transition: "width 1s ease",
                  }} />
                </div>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
};

export default ImpactChart;
