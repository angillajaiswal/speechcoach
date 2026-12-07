const fs = require("fs");

async function run() {
  const speech = fs.readFileSync("speech.txt", "utf8");
  const totals = [];

  for (let i = 1; i <= 5; i++) {
    const res = await fetch("http://localhost:3000/score", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ speech }),
    });
    const data = await res.json();
    if (!data.feedback) {
      console.log(`Run ${i}: failed`, data);
      continue;
    }
    const lines = data.feedback.split("\n");
    const pick = (label) => (lines.find((l) => l.startsWith(label)) || "").replace(/\s+/g, " ");
    console.log(`Run ${i}: ${pick("Research")} | ${pick("Analysis")} | ${pick("Articulation")} | ${pick("Total")}`);
    const m = data.feedback.match(/Total:\s*([\d.]+)/);
    if (m) totals.push(parseFloat(m[1]));
  }

  if (totals.length) {
    console.log("\nTotals:", totals.join(", "));
    console.log("Lowest:", Math.min(...totals), "| Highest:", Math.max(...totals));
  }
}

run();