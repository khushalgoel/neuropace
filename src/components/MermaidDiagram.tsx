"use client";

import { useEffect, useId, useState } from "react";
import { GitBranch } from "lucide-react";

interface MermaidDiagramProps {
  code: string;
}

export function MermaidDiagram({ code }: MermaidDiagramProps) {
  const reactId = useId();
  const safeId = `neuropace-mermaid-${reactId.replace(/[^a-zA-Z0-9_-]/g, "")}`;
  const [svg, setSvg] = useState<string>("");
  const [hasError, setHasError] = useState<boolean>(false);

  useEffect(() => {
    let cancelled = false;

    async function renderDiagram() {
      if (!code.trim()) {
        setHasError(true);
        return;
      }

      try {
        setHasError(false);
        const mermaidModule = await import("mermaid");
        const mermaid = mermaidModule.default;

        mermaid.initialize({
          startOnLoad: false,
          theme: "dark",
          securityLevel: "loose",
          fontFamily: "Montserrat, sans-serif",
          themeVariables: {
            darkMode: true,
            background: "#0B0F17",
            primaryColor: "#1E3A8A",
            primaryTextColor: "#F9FAFB",
            primaryBorderColor: "#3B82F6",
            lineColor: "#60A5FA",
            secondaryColor: "#131A26",
            tertiaryColor: "#1F2937",
            nodeBorder: "#3B82F6",
            clusterBkg: "#131A26",
            edgeLabelBackground: "#131A26",
          },
        });

        const uniqueRenderId = `${safeId}-${Date.now()}`;
        const result = await mermaid.render(uniqueRenderId, code);
        if (!cancelled) {
          setSvg(result.svg);
        }
      } catch (err) {
        console.warn("[NeuroPace] Mermaid render fallback:", err);
        if (!cancelled) {
          setHasError(true);
        }
      }
    }

    void renderDiagram();
    return () => {
      cancelled = true;
    };
  }, [code, safeId]);

  if (hasError) {
    return (
      <div className="rounded-xl border border-[#1F2937] bg-[#0B0F17] p-4">
        <div className="mb-2 flex items-center gap-2 text-xs font-medium text-slate-400">
          <GitBranch className="h-4 w-4 text-[#3B82F6]" />
          <span>Concept Flow Outline</span>
        </div>
        <pre className="overflow-x-auto whitespace-pre-wrap font-mono text-xs leading-relaxed text-slate-300">
          {code}
        </pre>
      </div>
    );
  }

  if (!svg) {
    return (
      <div className="flex h-36 items-center justify-center rounded-xl border border-[#1F2937] bg-[#0B0F17]">
        <div className="h-5 w-5 animate-spin rounded-full border-2 border-[#3B82F6] border-t-transparent" />
      </div>
    );
  }

  return (
    <div
      className="flex w-full items-center justify-center overflow-x-auto rounded-xl border border-[#1F2937] bg-[#0B0F17] p-4 [&_svg]:max-h-56 [&_svg]:w-auto [&_svg]:max-w-full"
      dangerouslySetInnerHTML={{ __html: svg }}
    />
  );
}
