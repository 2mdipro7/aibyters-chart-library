import { useState } from "react";
import { SpecChart } from "@aibyters/renderer";
import { ThemeProvider } from "@aibyters/theme";
import { validateVisualization, type VisualizationRequest } from "@aibyters/agent";
import { createBrowserAdapter } from "@aibyters/agent/browser";
import type { ChartSpec, DataFrame } from "@aibyters/spec";

function frame(rows: DataFrame["rows"]): DataFrame {
  return { rows, fields: Object.keys(rows[0]).map(key => ({ key, label: key, type: typeof rows[0][key] === "number" ? "number" : "string" })) };
}
const flows = frame([{ source: "Request", target: "Policy gate", value: 120, label: "Evaluate" }, { source: "Policy gate", target: "Approved", value: 98, label: "Pass" }, { source: "Policy gate", target: "Review", value: 22, label: "Escalate" }]);
const samples: { name: string; spec: ChartSpec; frame: DataFrame }[] = [
  { name: "Enforcement flow", spec: { kind: "enforcement_flow", title: "PN enforcement flow", encodings: { source: "source", target: "target", label: "label" } }, frame: flows },
  { name: "Policy-gate Sankey", spec: { kind: "policy_gate_sankey", title: "Policy decisions", encodings: { source: "source", target: "target", value: "value" } }, frame: flows },
  { name: "ROI waterfall", spec: { kind: "roi_waterfall", title: "Governance return on investment", encodings: { x: "stage", y: "change" } }, frame: frame([{ stage: "Investment", change: -40000 }, { stage: "Time saved", change: 65000 }, { stage: "Risk avoided", change: 28000 }, { stage: "Operations", change: -12000 }]) },
  { name: "Governance scorecard", spec: { kind: "governance_scorecard", title: "Governance scorecard", encodings: { name: "name", value: "value", target: "target" } }, frame: frame([{ name: "Policy coverage", value: 94, target: 100 }, { name: "Review completion", value: 88, target: 95 }, { name: "Enforcement SLA", value: 98, target: 99 }]) },
  { name: "Renewals calendar", spec: { kind: "renewals_calendar", title: "Renewals calendar", encodings: { date: "date", name: "name", status: "status" }, presentation: { month: "2026-11" } }, frame: frame([{ date: "2026-11-05", name: "Platform agreement", status: "In review" }, { date: "2026-11-18", name: "Data policy", status: "Ready" }, { date: "2026-11-26", name: "Vendor assessment", status: "Pending" }]) },
];

export default function AgentStudio() {
  const [index, setIndex] = useState(0);
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  const selected = samples[index];
  const input: VisualizationRequest = validateVisualization({ spec:selected.spec, frame:selected.frame, width: 1100, height: index === 4 ? 900 : 600, theme: "pn" });
  async function download(format: "svg" | "png" | "docx" | "pdf" | "xlsx" | "pptx") {
    setBusy(true); setStatus("Preparing export…");
    try {
      const adapter = createBrowserAdapter();
      const result = format === "svg" || format === "png" ? await adapter.render(input, format) : await adapter.document!(input, format);
      const url = URL.createObjectURL(new Blob([new Uint8Array(result.bytes)], { type: result.mimeType }));
      const link = document.createElement("a"); link.href = url; link.download = result.filename; link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000); setStatus(`${format.toUpperCase()} ready`);
    } catch (error) { setStatus(error instanceof Error ? error.message : "Export failed"); }
    finally { setBusy(false); }
  }
  return <section style={{ maxWidth: 1200, margin: "0 auto", padding: 24 }}>
    <p style={{ color: "var(--vi-color-text-secondary)", letterSpacing: 2 }}>VISUAL INTELLIGENCE / AGENT STUDIO</p>
    <h1>Create once. Publish everywhere.</h1>
    <p>Explore PN signature visuals, inspect the agent request, and export the chart with its source data.</p>
    <p style={{ color: "var(--vi-color-text-secondary)" }}>PN uses a configurable starter palette. Office documents contain chart images; Excel also contains editable source cells.</p>
    <div style={{ display: "flex", gap: 10, flexWrap: "wrap", margin: "24px 0" }}>
      <select aria-label="Visualization" value={index} onChange={event => { setIndex(Number(event.target.value)); setStatus(""); }} style={{ padding: 10, color: "#17233b", background: "white" }}>{samples.map((sample, i) => <option key={sample.name} value={i}>{sample.name}</option>)}</select>
      {(["svg", "png", "docx", "pdf", "xlsx", "pptx"] as const).map(format => <button disabled={busy} key={format} onClick={() => download(format)} style={{ padding: "10px 16px", border: "1px solid #64748b", borderRadius: 8 }}>{format.toUpperCase()}</button>)}
    </div>
    <p role="status">{status}</p>
    <ThemeProvider theme="pn" style={{ padding: 24, borderRadius: 16 }}>
      <SpecChart spec={selected.spec} frame={selected.frame} chartProps={{ height: 380, animate: false }} />
    </ThemeProvider>
    <details style={{ marginTop: 24 }}><summary>Agent JSON request</summary><pre style={{ overflow: "auto", padding: 16 }}>{JSON.stringify(input, null, 2)}</pre></details>
  </section>;
}
