import { NextResponse } from "next/server";
import { GoogleGenAI, Type } from "@google/genai";

export interface InterventionPayload {
  title: string;
  analogy: string;
  keyTakeaway: string;
  mermaidCode: string;
  source?: "gemini" | "fallback";
}

const FALLBACK_BY_CONCEPT: Record<string, InterventionPayload> = {
  "Forward Pass Intuition": {
    title: "Assembly Line Prediction Flow",
    analogy:
      "Think of a forward pass like an assembly line where each station adjusts a car part using its own wrench size (weights) and offset gauge (bias). By the end of the line, raw metal becomes a finished prediction.",
    keyTakeaway:
      "The forward pass transforms inputs layer-by-layer into a single prediction we can grade.",
    mermaidCode: `flowchart LR
  A[Raw Inputs] --> B[Multiply Weights]
  B --> C[Add Bias]
  C --> D[Activation]
  D --> E[Prediction]`,
  },
  "Activation Functions": {
    title: "Why Non-Linear Bends Matter",
    analogy:
      "Stacking linear layers without activations is like using ten magnifying glasses in a row—they only zoom, never curve. An activation function like ReLU adds hinges so the network can fold space around complex shapes.",
    keyTakeaway:
      "Non-linear activations let deep networks bend decision boundaries instead of collapsing into one line.",
    mermaidCode: `flowchart LR
  A[Linear Output] --> B{Value Above Zero}
  B -->|Yes| C[Pass Signal Forward]
  B -->|No| D[Zero Out Signal]
  C --> E[Curved Boundary]`,
  },
  "Loss Function & Error": {
    title: "Loss as Mountain Elevation",
    analogy:
      "Imagine hiking blindfolded in thick fog: your altimeter reading is the loss function. High altitude means huge error, and your goal is simply to reach the lowest valley floor.",
    keyTakeaway:
      "The loss function turns prediction mistakes into a single height score we want to minimize.",
    mermaidCode: `graph TD
  A[Model Prediction] --> C[Compare With Truth]
  B[True Answer] --> C
  C --> D[Loss Score]
  D --> E[Lower Is Better]`,
  },
  "Gradient Descent Basics": {
    title: "Rolling Downhill in Fog",
    analogy:
      "Even without seeing the whole mountain, you can feel the slope under your boots and step downhill. The gradient tells you which way is uphill, so stepping in the opposite direction guarantees lower error locally.",
    keyTakeaway:
      "Gradient descent follows the negative slope of the loss to nudge weights toward lower error.",
    mermaidCode: `flowchart LR
  A[Measure Slope] --> B[Flip Sign Negative]
  B --> C[Take Small Step]
  C --> D[Lower Loss Valley]`,
  },
  "Learning Rate Hyperparameter": {
    title: "Choosing Your Stride Size",
    analogy:
      "Walking down a narrow canyon with giant leaps causes you to bounce wildly from wall to wall and miss the bottom. Tiny baby steps keep you safe, but it takes forever to reach camp.",
    keyTakeaway:
      "The learning rate balances fast progress against overshooting the minimum.",
    mermaidCode: `graph TD
  A[Learning Rate Eta] --> B[Too Small]
  A --> C[Just Right]
  A --> D[Too Large]
  B --> E[Slow Crawl]
  D --> F[Wild Overshoot]`,
  },
  "Computational Graph & Chain Rule": {
    title: "Bucket Brigade of Blame",
    analogy:
      "Imagine a kitchen relay where a burnt dish triggers feedback from waiter to chef to prep cook. Each person only needs to know how their own step affected the next station to pass blame backward.",
    keyTakeaway:
      "Computational graphs break giant derivatives into simple local steps passed backward.",
    mermaidCode: `flowchart LR
  A[Weight Node] -->|Forward Value| B[Middle Gate]
  B -->|Forward Value| C[Loss Score]
  C -->|Local Slope| B
  B -->|Chained Slope| A`,
  },
  "Chain Rule & Jacobians": {
    title: "Gear Ratios Chained Together",
    analogy:
      "If turning gear A spins gear B twice as fast, and gear B spins gear C three times as fast, then gear A spins gear C six times as fast. The chain rule simply multiplies each local sensitivity along the path from loss back to a weight.",
    keyTakeaway:
      "Backpropagation multiplies upstream error sensitivity by each layer's local derivative in one reverse sweep.",
    mermaidCode: `flowchart LR
  A[Upstream Loss Slope] --> B[Multiply Local Slope]
  B --> C[Jacobian Product]
  C --> D[Weight Gradient]
  D --> E[Update Weight]`,
  },
  "Local Gradient Gates": {
    title: "Traffic Cop Logic Gates",
    analogy:
      "An addition gate is an open splitter that hands equal blame to both wires, while a ReLU max gate acts like a one-way valve that blocks blame on the inactive branch. A multiply gate swaps input values to scale each wire's share.",
    keyTakeaway:
      "Every basic math operation acts as a predictable router for backward error signals.",
    mermaidCode: `graph TD
  A[Upstream Gradient] --> B[Add Gate Copies]
  A --> C[Multiply Gate Swaps]
  A --> D[ReLU Gate Routes]
  D --> E[Zero If Inactive]`,
  },
  "Vanishing Gradients": {
    title: "The Whisper-Down-the-Lane Problem",
    analogy:
      "Imagine whispering a message through ten people where each person speaks at a quarter of the volume they heard. By the tenth person, the signal has faded to silence—just like multiplying 0.25 sigmoid slopes across ten layers.",
    keyTakeaway:
      "Repeated small derivatives shrink error signals to near zero unless activations like ReLU preserve slope 1.",
    mermaidCode: `flowchart LR
  A[Layer 10 Error] -->|x 0.25| B[Layer 7 Signal]
  B -->|x 0.25| C[Layer 4 Signal]
  C -->|x 0.25| D[Layer 1 Vanished]`,
  },
  "Stochastic & Mini-Batch SGD": {
    title: "Polling a Crowd Instead of Everyone",
    analogy:
      "Instead of interviewing ten million voters before taking one step, you ask a quick random sample of 64 people and move immediately. The path wobbles slightly, yet you finish thousands of steps sooner.",
    keyTakeaway:
      "Mini-batch SGD trades tiny gradient noise for massive training speed and helps escape flat saddle points.",
    mermaidCode: `flowchart LR
  A[Full Dataset] --> B[Sample 64 Items]
  B --> C[Fast Gradient Estimate]
  C --> D[Rapid Weight Step]`,
  },
  "Momentum & Adam Optimizer": {
    title: "Heavy Bowling Ball Momentum",
    analogy:
      "A heavy bowling ball rolling down a bumpy ravine keeps its forward speed instead of zig-zagging on every pebble. Momentum and Adam remember past gradient direction so updates glide smoothly to the valley.",
    keyTakeaway:
      "Momentum and Adam smooth noisy zig-zags by blending recent gradient history into each step.",
    mermaidCode: `flowchart LR
  A[Current Gradient] --> C[Blend Velocity Buffer]
  B[Past Steps] --> C
  C --> D[Smooth Fast Step]`,
  },
  "Summary & Training Loop": {
    title: "The Four-Beat Learning Loop",
    analogy:
      "Learning in a neural network works like practicing free throws: shoot the ball, measure how far you missed, trace whether your wrist or elbow caused it, and adjust slightly before the next shot.",
    keyTakeaway:
      "Every training step repeats: Forward Pass, Loss, Backward Pass, and Weight Update.",
    mermaidCode: `flowchart LR
  A[Forward Predict] --> B[Compute Loss]
  B --> C[Backprop Gradients]
  C --> D[Optimizer Step]
  D --> A`,
  },
};

function getFallbackIntervention(conceptTag: string): InterventionPayload {
  const match = FALLBACK_BY_CONCEPT[conceptTag];
  if (match) {
    return { ...match, source: "fallback" };
  }
  return {
    title: "Visualizing Backpropagation Flow",
    analogy:
      "Think of backpropagation like tracing a recipe mistake backward from taste test to ingredient prep. Each step passes back just enough correction so the next batch tastes noticeably better.",
    keyTakeaway:
      "Break complex derivatives into small local sensitivities chained backward from loss to weights.",
    mermaidCode: `flowchart LR
  A[Input Data] --> B[Forward Prediction]
  B --> C[Loss Error]
  C --> D[Backward Gradients]
  D --> E[Updated Weights]`,
    source: "fallback",
  };
}

function sanitizeMermaid(code: string, fallbackCode: string): string {
  let cleaned = code
    .replace(/^```mermaid\s*/i, "")
    .replace(/^```\s*/i, "")
    .replace(/```\s*$/i, "")
    .replace(/\\n/g, "\n")
    .trim();

  if (
    !cleaned ||
    (!cleaned.startsWith("graph ") && !cleaned.startsWith("flowchart "))
  ) {
    return fallbackCode;
  }

  // Ensure header (e.g. "flowchart LR") is on its own line
  cleaned = cleaned.replace(
    /^((?:graph|flowchart)\s+(?:TD|TB|LR|RL|BT))\s+/i,
    "$1\n  "
  );

  // If edges were packed onto one line without newlines/semicolons, split them cleanly
  if (!cleaned.includes("\n") || cleaned.split("\n").length <= 2) {
    cleaned = cleaned.replace(
      /(\]|\}|\))\s+([A-Za-z0-9_]+\s*--[->])/g,
      "$1\n  $2"
    );
  }

  return cleaned;
}

export async function POST(request: Request) {
  let timestamp = 0;
  let transcriptSlice = "";
  let conceptTag = "Chain Rule & Jacobians";

  try {
    const body = (await request.json()) as {
      timestamp?: number;
      transcriptSlice?: string;
      conceptTag?: string;
    };
    timestamp = typeof body.timestamp === "number" ? body.timestamp : 0;
    transcriptSlice =
      typeof body.transcriptSlice === "string" ? body.transcriptSlice : "";
    conceptTag =
      typeof body.conceptTag === "string" && body.conceptTag.trim()
        ? body.conceptTag.trim()
        : "Chain Rule & Jacobians";
  } catch {
    return NextResponse.json(getFallbackIntervention(conceptTag), {
      status: 200,
    });
  }

  const fallback = getFallbackIntervention(conceptTag);
  const apiKey = process.env.GEMINI_API_KEY?.trim();

  if (!apiKey) {
    return NextResponse.json(fallback, { status: 200 });
  }

  try {
    const ai = new GoogleGenAI({ apiKey });
    const prompt = [
      `A student just showed high cognitive load at ${Math.floor(timestamp)}s of a STEM lecture on "${conceptTag}".`,
      `Recent lecture transcript:`,
      transcriptSlice || `Topic: ${conceptTag}`,
      ``,
      `Generate a ultra-clear 15-second visual analogy card to resolve their confusion immediately:`,
      `- title: short concept title, max 6 words.`,
      `- analogy: crisp 2-sentence everyday analogy explaining the exact concept just covered.`,
      `- keyTakeaway: 1-sentence bottom-line rule.`,
      `- mermaidCode: valid, simple "flowchart LR" or "graph TD" Mermaid.js diagram with at most 6 nodes, with each edge on its own newline. Node labels inside square brackets MUST contain only plain alphanumeric words and spaces (NO parentheses, quotes, colons, math symbols, or slashes inside labels).`,
    ].join("\n");

    const candidateModels = process.env.GEMINI_MODEL?.trim()
      ? [process.env.GEMINI_MODEL.trim()]
      : ["gemini-3.1-flash-lite", "gemini-flash-latest", "gemini-2.5-flash"];

    let rawText: string | undefined;
    let lastErr: unknown;

    for (const model of candidateModels) {
      try {
        const response = await ai.models.generateContent({
          model,
          contents: prompt,
          config: {
            temperature: 0.4,
            responseMimeType: "application/json",
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                title: { type: Type.STRING },
                analogy: { type: Type.STRING },
                keyTakeaway: { type: Type.STRING },
                mermaidCode: { type: Type.STRING },
              },
              required: ["title", "analogy", "keyTakeaway", "mermaidCode"],
            },
          },
        });
        rawText = response.text;
        if (rawText) break;
      } catch (err) {
        lastErr = err;
      }
    }

    if (!rawText) {
      if (lastErr) {
        console.error(
          "[NeuroPace /api/intervene] Gemini fallback triggered:",
          lastErr
        );
      }
      return NextResponse.json(fallback, { status: 200 });
    }

    const parsed = JSON.parse(rawText) as Partial<InterventionPayload>;
    if (!parsed.title || !parsed.analogy || !parsed.keyTakeaway) {
      return NextResponse.json(fallback, { status: 200 });
    }

    return NextResponse.json(
      {
        title: parsed.title.trim(),
        analogy: parsed.analogy.trim(),
        keyTakeaway: parsed.keyTakeaway.trim(),
        mermaidCode: sanitizeMermaid(
          parsed.mermaidCode ?? "",
          fallback.mermaidCode
        ),
        source: "gemini",
      } satisfies InterventionPayload,
      { status: 200 }
    );
  } catch (error) {
    console.error("[NeuroPace /api/intervene] Gemini fallback triggered:", error);
    return NextResponse.json(fallback, { status: 200 });
  }
}
