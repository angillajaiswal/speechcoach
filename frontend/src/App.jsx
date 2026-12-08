import { useState } from "react";

const API = import.meta.env.VITE_API_URL || "http://localhost:3000";

const OCCASIONS = [
  { id: "mun", label: "MUN / GSL 🌍" },
  { id: "assembly", label: "School assembly 🏫" },
  { id: "independence", label: "Independence Day 🪁" },
  { id: "debate", label: "Debate ⚔️" },
  { id: "other", label: "Other ✨" },
];

const CRITERIA = [
  { key: "Research", emoji: "🔎", color: "var(--pink)" },
  { key: "Analysis", emoji: "🧠", color: "var(--yellow)" },
  { key: "Articulation", emoji: "🎤", color: "var(--mint)" },
];

function parseFeedback(text) {
  const scores = CRITERIA.map((c) => {
    const m = text.match(
      new RegExp(c.key + ":\\s*([\\d.]+)\\s*/\\s*(\\d+)\\s*-?\\s*(.*)")
    );
    return m
      ? { ...c, got: parseFloat(m[1]), max: parseInt(m[2], 10), note: m[3].trim() }
      : { ...c, got: 0, max: 0, note: "" };
  });
  const total = text.match(/Total:\s*([\d.]+)/);
  const fix = text.match(/Top fix:\s*(.*)/);
  return {
    scores,
    total: total ? parseFloat(total[1]) : null,
    fix: fix ? fix[1].trim() : "",
    raw: text,
  };
}

function parseImproved(text) {
  const [speechPart, changesPart = ""] = text.split(/WHAT CHANGED:/i);
  const speech = speechPart.replace(/^\s*IMPROVED SPEECH:\s*/i, "").trim();
  const changes = changesPart
    .split("\n")
    .map((l) => l.replace(/^\s*[-*•]\s*/, "").trim())
    .filter(Boolean);
  return { speech, changes };
}

function levelFor(total) {
  if (total < 5) return "Keep going! 🌱";
  if (total < 8) return "Getting there! 🚀";
  if (total < 11) return "Strong speech! 💪";
  return "Chair-worthy! 🏆";
}

async function post(path, body) {
  const res = await fetch(`${API}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || "Something went wrong.");
  return data;
}

function friendly(e) {
  return e.message === "Failed to fetch"
    ? "Can't reach the coach server. Is it running?"
    : e.message;
}

export default function App() {
  const [speech, setSpeech] = useState("");
  const [occasion, setOccasion] = useState("mun");
  const [topic, setTopic] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState(null);

  const [improving, setImproving] = useState(false);
  const [improved, setImproved] = useState(null);
  const [scoringImproved, setScoringImproved] = useState(false);
  const [improvedResult, setImprovedResult] = useState(null);

  const words = speech.trim() ? speech.trim().split(/\s+/).length : 0;

  async function handleScore() {
    setLoading(true);
    setError("");
    setResult(null);
    setImproved(null);
    setImprovedResult(null);
    try {
      const data = await post("/score", { speech, occasion, topic });
      setResult(parseFeedback(data.feedback));
    } catch (e) {
      setError(friendly(e));
    } finally {
      setLoading(false);
    }
  }

  async function handleImprove() {
    setImproving(true);
    setError("");
    setImprovedResult(null);
    try {
      const data = await post("/improve", {
        speech,
        feedback: result.raw,
        occasion,
        topic,
      });
      setImproved(parseImproved(data.improved));
    } catch (e) {
      setError(friendly(e));
    } finally {
      setImproving(false);
    }
  }

  async function handleScoreImproved() {
    setScoringImproved(true);
    setError("");
    try {
      const data = await post("/score", {
        speech: improved.speech,
        occasion,
        topic,
      });
      setImprovedResult(parseFeedback(data.feedback));
    } catch (e) {
      setError(friendly(e));
    } finally {
      setScoringImproved(false);
    }
  }

  function useImproved() {
    setSpeech(improved.speech);
    setResult(null);
    setImproved(null);
    setImprovedResult(null);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  return (
    <div className="app">
      <header className="hero">
        <div className="logo">🎙️</div>
        <h1>
          Speech<span>Coach</span>
        </h1>
        <p>Paste your speech. Get scored like a chair. Level up.</p>
      </header>

      <main className="grid">
        <section className="card editor">
          <h2>Your speech</h2>

          <div className="occasion-row">
            {OCCASIONS.map((o) => (
              <button
                key={o.id}
                type="button"
                className={"chip" + (occasion === o.id ? " active" : "")}
                onClick={() => setOccasion(o.id)}
              >
                {o.label}
              </button>
            ))}
          </div>

          <input
            className="topic"
            value={topic}
            maxLength={200}
            onChange={(e) => setTopic(e.target.value)}
            placeholder="Topic or audience (optional), e.g. Class 10 students"
          />

          {occasion !== "mun" && (
            <p className="beta">
              Beta: MUN scoring is based on a real chair's marksheet. Scoring
              for other occasions is our best approximation.
            </p>
          )}

          <textarea
            value={speech}
            onChange={(e) => setSpeech(e.target.value)}
            placeholder="Honourable chair, distinguished delegates..."
          />
          <div className="editor-foot">
            <span className="words">{words} words</span>
            <button
              className="btn"
              onClick={handleScore}
              disabled={loading || !speech.trim()}
            >
              {loading ? "Judging... ⏳" : "Score my speech 🎯"}
            </button>
          </div>
          {error && <div className="error">{error}</div>}
        </section>

        <section className="card results">
          <h2>Your score</h2>

          {!result && !loading && (
            <div className="empty">
              <div className="empty-emoji">📝</div>
              <p>Your marks and feedback will show up here.</p>
            </div>
          )}

          {loading && (
            <div className="empty">
              <div className="empty-emoji bounce">🧑‍⚖️</div>
              <p>The chair is reading your speech...</p>
            </div>
          )}

          {result && result.total !== null && (
            <>
              <div className="total">
                <div className="total-num">
                  {result.total}
                  <small>/14</small>
                </div>
                <div className="total-label">{levelFor(result.total)}</div>
              </div>

              {result.scores.map((s) => (
                <div className="score" key={s.key}>
                  <div className="score-head">
                    <strong>
                      {s.emoji} {s.key}
                    </strong>
                    <span>
                      {s.got}/{s.max}
                    </span>
                  </div>
                  <div className="bar">
                    <div
                      className="bar-fill"
                      style={{
                        width: `${s.max ? (s.got / s.max) * 100 : 0}%`,
                        background: s.color,
                      }}
                    />
                  </div>
                  <p>{s.note}</p>
                </div>
              ))}

              {result.fix && (
                <div className="fix">
                  <strong>⭐ Top fix</strong>
                  <p>{result.fix}</p>
                </div>
              )}

              {!improved && (
                <button
                  className="btn btn-improve"
                  onClick={handleImprove}
                  disabled={improving}
                >
                  {improving ? "Rewriting... ✍️" : "Improve my speech ✨"}
                </button>
              )}
            </>
          )}

          {result && result.total === null && <pre>{result.raw}</pre>}
        </section>
      </main>

      {improved && (
        <section className="card compare">
          <h2>Your speech, levelled up ✨</h2>

          <div className="compare-grid">
            <div>
              <h3>Your version</h3>
              <div className="speech-box">{speech}</div>
            </div>
            <div>
              <h3>Improved version</h3>
              <div className="speech-box improved">{improved.speech}</div>
            </div>
          </div>

          {improved.changes.length > 0 && (
            <div className="changes">
              <strong>🛠️ What changed</strong>
              <ul>
                {improved.changes.map((c, i) => (
                  <li key={i}>{c}</li>
                ))}
              </ul>
            </div>
          )}

          <p className="note">
            Anything in [brackets] needs a real, verified fact. Research it and
            fill it in. Never say an unchecked statistic in committee.
          </p>

          <div className="compare-actions">
            <button
              className="btn"
              onClick={handleScoreImproved}
              disabled={scoringImproved}
            >
              {scoringImproved ? "Judging... ⏳" : "Score the improved version 🎯"}
            </button>
            <button className="btn btn-alt" onClick={useImproved}>
              Edit this version ✏️
            </button>
          </div>

          {improvedResult && improvedResult.total !== null && (
            <div className="delta">
              <span>{result.total}</span>
              <b>→</b>
              <span className="delta-new">{improvedResult.total}</span>
              <small>/14</small>
            </div>
          )}
        </section>
      )}
    </div>
  );
}