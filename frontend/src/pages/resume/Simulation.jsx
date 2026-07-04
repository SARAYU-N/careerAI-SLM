import { useContext, useEffect, useMemo } from "react";
import { ResultContext } from "../../context/ResultContext";
import { useNavigate } from "react-router-dom";
import { TrendingUp, Zap } from "lucide-react";
import ImpactChart from "../../components/resume/ImpactChart";

const Simulation = () => {
  const { result, loading } = useContext(ResultContext);
  const navigate = useNavigate();

  useEffect(() => {
    if (!result && !loading) navigate("/resume/upload");
  }, [result, loading, navigate]);

  const baseScore = result ? Number(result.final_readiness_score) : 0;

  const sortedSimulations = useMemo(() => {
    if (!result?.score_simulation) return [];
    return [...result.score_simulation]
      .map((item) => {
        const increase = Number(item.score_increase);
        const projected = Math.min(100, Number((baseScore + increase).toFixed(2)));
        return { ...item, score_increase: increase, projected_score: projected };
      })
      .sort((a, b) => b.score_increase - a.score_increase);
  }, [result?.score_simulation, baseScore]);

  if (loading) {
    return (
      <div className="pf-fade-up" style={{ maxWidth: 800, margin: "0 auto" }}>
        <div className="pf-skeleton" style={{ height: 28, width: 240, marginBottom: 8 }} />
        <div className="pf-skeleton" style={{ height: 14, width: 380, marginBottom: 28 }} />
        <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          {[1, 2, 3, 4].map(i => (
            <div key={i} style={{ background: "var(--bg-surface)", border: "1px solid var(--border)", borderRadius: 12, padding: "16px 20px", display: "flex", alignItems: "center", gap: 14 }}>
              <div className="pf-skeleton" style={{ width: 36, height: 36, borderRadius: 8 }} />
              <div style={{ flex: 1 }}><div className="pf-skeleton" style={{ height: 14, width: `${40 + i * 12}%`, marginBottom: 6 }} /><div className="pf-skeleton" style={{ height: 8, width: "100%", borderRadius: 99 }} /></div>
              <div className="pf-skeleton" style={{ width: 48, height: 24, borderRadius: 99 }} />
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (!result) return null;

  const topSkill = sortedSimulations[0];

  return (
    <div style={{ maxWidth: 960, margin: "0 auto" }}>

      {/* Header */}
      <div className="pf-fade-up" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 24 }}>
        <div>
          <h2 style={{ fontFamily: "var(--font-display)", fontSize: 22, fontWeight: 700, color: "var(--text-primary)", letterSpacing: "-0.03em" }}>
            Skill Impact Simulation
          </h2>
          <p style={{ fontSize: 13, color: "var(--text-secondary)", marginTop: 3, letterSpacing: "-0.006em" }}>
            See how learning each skill would improve your readiness score.
          </p>
        </div>
        <div style={{ display: "flex", gap: 8 }}>
          <button className="pf-btn-secondary" onClick={() => navigate("/resume/dashboard")}>Dashboard</button>
          <button className="pf-btn-secondary" onClick={() => navigate("/resume/recommendations")}>Learning Plan</button>
          <button className="pf-btn-primary" onClick={() => navigate("/resume/upload")}>New Analysis</button>
        </div>
      </div>

      {/* Top row: Current Score + Top ROI */}
      <div className="pf-fade-up pf-fade-up-delay-1" style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16, marginBottom: 24 }}>

        <div className="pf-card" style={{ padding: "24px 28px" }}>
          <p style={{ fontSize: 11, fontWeight: 600, color: "var(--text-muted)", textTransform: "uppercase", letterSpacing: "0.04em", marginBottom: 12 }}>
            Current Readiness Score
          </p>
          <p style={{ fontFamily: "var(--font-display)", fontSize: 40, fontWeight: 700, color: "var(--accent)", lineHeight: 1, letterSpacing: "-0.04em", fontVariantNumeric: "tabular-nums" }}>
            {baseScore}%
          </p>
          <p style={{ fontSize: 13, color: "var(--text-muted)", marginTop: 10, lineHeight: 1.5 }}>
            AI-evaluated score based on skill matching, semantic similarity, and category intelligence.
          </p>
        </div>

        {topSkill && (
          <div className="pf-card" style={{ padding: "24px 28px", borderLeft: "3px solid var(--accent)" }}>
            <div style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 12 }}>
              <Zap size={13} style={{ color: "var(--accent)" }} />
              <p style={{ fontSize: 11, fontWeight: 600, color: "var(--accent)", textTransform: "uppercase", letterSpacing: "0.04em" }}>
                Highest ROI Opportunity
              </p>
            </div>
            <h3 style={{ fontFamily: "var(--font-display)", fontSize: 20, fontWeight: 700, color: "var(--text-primary)", marginBottom: 8, letterSpacing: "-0.02em" }}>
              {topSkill.skill_if_learned}
            </h3>
            <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
              <span style={{ fontSize: 13, color: "var(--text-secondary)" }}>
                Projected: <span style={{ fontWeight: 600, color: "var(--accent)" }}>{topSkill.projected_score}%</span>
              </span>
              <span style={{ display: "inline-flex", alignItems: "center", gap: 4, fontSize: 13, fontWeight: 600, color: "var(--green)" }}>
                <TrendingUp size={13} /> +{topSkill.score_increase.toFixed(1)}%
              </span>
            </div>
          </div>
        )}
      </div>

      {/* Forecast chart */}
      <div className="pf-fade-up pf-fade-up-delay-2">
        <div className="pf-card" style={{ padding: "24px 28px" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 20 }}>
            <h3 style={{ fontFamily: "var(--font-display)", fontSize: 16, fontWeight: 600, color: "var(--text-primary)", letterSpacing: "-0.02em" }}>
              Skill Impact Forecast
            </h3>
            <span style={{ fontSize: 12, color: "var(--text-muted)" }}>
              Ranked by improvement potential
            </span>
          </div>
          <ImpactChart data={sortedSimulations} baseScore={baseScore} />
        </div>
      </div>
    </div>
  );
};

export default Simulation;
