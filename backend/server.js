require("dotenv").config();
const express = require("express");
const cors = require("cors");
const crypto = require("crypto");
const rateLimit = require("express-rate-limit");
const { GoogleGenAI } = require("@google/genai");

const app = express();
app.set("trust proxy", 1);
app.use(
  cors({
    origin: ["https://speechcoach-khaki.vercel.app", "http://localhost:5173"],
  })
);
app.use(express.json({ limit: "50kb" }));

const limiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "Too many requests. Please try again in a few minutes." },
});
app.use(["/score", "/improve"], limiter);

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
const MODEL = process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";
const cache = new Map();

const OCCASIONS = {
  mun: "Model UN General Speakers' List speech. Judge like a MUN chair: country policy, facts, treaties and resolutions, clear solutions and a formal diplomatic tone. Research means specific, verifiable evidence.",
  assembly:
    "School assembly speech to students and teachers. Judge on a clear message, relatable examples and stories, simple language and audience connection. Research means the strength of supporting examples, facts or anecdotes; personal stories and real examples earn high marks, and heavy statistics are not required. Analysis means the clarity and insight of the main message.",
  independence:
    "Independence Day speech for a general audience. Judge on emotional impact, historical accuracy, a unifying message and a call to action. Research means accurate, specific references (events, leaders, dates) and real examples. Analysis means the depth of the message about freedom, responsibility or the nation's future.",
  debate:
    "Competitive debate speech. Judge on a clear stance, evidence, logical reasoning, awareness of rebuttals and persuasive structure.",
  other:
    "General speech. Judge on how well the speech achieves its purpose for its audience: supporting material, insight and clear delivery.",
};

function contextBlock(occasion, topic) {
  const key = Object.hasOwn(OCCASIONS, occasion) ? occasion : "mun";
  const t = (topic || "").toString().slice(0, 200).trim();
  return (
    `OCCASION: ${key}\n` +
    `OCCASION GUIDE: ${OCCASIONS[key]}\n` +
    (t ? `TOPIC / AUDIENCE: ${t}\n` : "") +
    "Judge and write for this occasion. Keep the required output format exactly.\n\n"
  );
}

const COACH_PROMPT = `You are an experienced MUN chair and speech judge scoring a speech. The OCCASION block at the top of the input says what kind of speech it is.

Score the speech on three criteria:

1. RESEARCH (out of 7): Does the speaker use specific facts, figures, treaties,
   resolutions, or country-policy examples? Are they relevant and credible?
   Vague claims with no evidence score low.
2. ANALYSIS (out of 4): Does the speaker explain WHY and HOW, not just state
   facts? Look for cause and effect, a clear stance, and solutions that
   follow from the problem.
3. ARTICULATION (out of 3): Is the speech well structured (opening, clear
   points, closing)? Is the language clear, confident and concise, with
   few fillers?

Rules:
- The OCCASION GUIDE overrides the criteria descriptions above wherever they differ. The criteria names and maximum marks never change.
- Use only the text provided. Do not reward things you cannot see.
- Give half-marks where needed (e.g. 4.5).
- Do not be generous. A typical competent speech scores 8-10 out of 14.
- If the speech is a rough transcript with errors, ignore transcription
  mistakes and judge the content.
- Output only the format below, nothing else.

Output exactly in this format:

Research:     X/7  - one line of feedback
Analysis:     X/4  - one line of feedback
Articulation: X/3  - one line of feedback
Total:        X/14
Top fix: the single most important improvement`;

const IMPROVE_PROMPT = `You are an experienced MUN coach and speech coach. You will receive a speech (the OCCASION is given at the top) and the chair's feedback on it. Rewrite the speech so it would score higher on Research, Analysis and Articulation for that occasion.

Rules:
- Keep the speaker's own ideas, stance, country position and voice. Improve it, do not replace it.
- NEVER invent statistics, quotes, dates or report names. Where evidence is needed, insert a bracketed placeholder such as [add a verified UN Women statistic on girls' education]. You may name a well-known treaty or resolution only if you are certain it exists and is relevant, and add "(verify)" after it.
- Fix the chair's "Top fix" first, then other weak points.
- Add one concrete, actionable solution or clear message if the speech has none.
- Keep roughly the same length (within 20%) and a natural spoken tone. Fix grammar and run-on sentences.
- Output only in this format, nothing else:

IMPROVED SPEECH:
<the rewritten speech>

WHAT CHANGED:
- <change 1 and why it earns marks>
- <change 2 and why it earns marks>
- <change 3 and why it earns marks>`;

async function generate(systemInstruction, contents, temperature, tries = 3) {
  for (let i = 1; i <= tries; i++) {
    try {
      const result = await ai.models.generateContent({
        model: MODEL,
        contents,
        config: { systemInstruction, temperature },
      });
      return result.text;
    } catch (err) {
      if (i === tries) throw err;
      await new Promise((r) => setTimeout(r, 1000 * i));
    }
  }
}

app.post("/score", async (req, res) => {
  const speech = (req.body.speech || "").trim();
  if (!speech) {
    return res.status(400).json({ error: "No speech provided." });
  }
  const context = contextBlock(req.body.occasion, req.body.topic);
  const key = crypto.createHash("sha256").update(context + speech).digest("hex");
  if (cache.has(key)) {
    return res.json({ feedback: cache.get(key) });
  }
  try {
    const feedback = await generate(COACH_PROMPT, context + "SPEECH:\n" + speech, 0);
    if (cache.size > 500) cache.clear();
    cache.set(key, feedback);
    res.json({ feedback });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Scoring failed." });
  }
});

app.post("/improve", async (req, res) => {
  const speech = (req.body.speech || "").trim();
  const feedback = (req.body.feedback || "").trim();
  if (!speech) {
    return res.status(400).json({ error: "No speech provided." });
  }
  const context = contextBlock(req.body.occasion, req.body.topic);
  try {
    const improved = await generate(
      IMPROVE_PROMPT,
      context + `SPEECH:\n${speech}\n\nCHAIR FEEDBACK:\n${feedback}`,
      0.4
    );
    res.json({ improved });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Improving failed." });
  }
});

app.get("/", (req, res) => res.send("SpeechCoach API is running."));

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`Coach running on port ${PORT}`));