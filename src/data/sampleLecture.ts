export interface TranscriptSegment {
  start: number; // seconds
  end: number; // seconds
  text: string;
  conceptTag: string;
}

export interface LectureMetadata {
  id: string;
  title: string;
  course: string;
  instructor: string;
  durationSeconds: number;
  /**
   * Default public MP4 stream for immediate out-of-the-box playback.
   * To use your own recorded STEM lecture video:
   * 1. Place your MP4 file at `public/lecture.mp4`
   * 2. Change `videoUrl` below to `"/lecture.mp4"`
   * Note: If the remote MP4 is unreachable offline, AdaptiveVideoPlayer
   * automatically switches to the built-in Synchronized STEM Chalkboard mode.
   */
  videoUrl: string;
  transcript: TranscriptSegment[];
}

export const SAMPLE_LECTURE: LectureMetadata = {
  id: "cs231n-backprop-04",
  title: "How Backpropagation & Gradient Descent Train Neural Networks",
  course: "CS 231: Deep Learning Foundations",
  instructor: "Dr. Elena Vance",
  durationSeconds: 240,
  videoUrl:
    "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/BigBuckBunny.mp4",
  transcript: [
    {
      start: 0,
      end: 10,
      conceptTag: "Forward Pass Intuition",
      text: "Welcome back. Today we pull back the curtain on how a neural network actually learns from mistakes using backpropagation and gradient descent.",
    },
    {
      start: 10,
      end: 20,
      conceptTag: "Forward Pass Intuition",
      text: "First, consider the forward pass: raw inputs flow layer by layer, multiplied by weight matrices and shifted by biases until a prediction emerges.",
    },
    {
      start: 20,
      end: 30,
      conceptTag: "Activation Functions",
      text: "Between each linear layer sits a non-linear activation like ReLU or sigmoid. Without non-linearity, stacking ten layers collapses into one linear equation.",
    },
    {
      start: 30,
      end: 40,
      conceptTag: "Loss Function & Error",
      text: "At the output layer, we measure how wrong the network is using a loss function, such as Mean Squared Error or Cross-Entropy Loss.",
    },
    {
      start: 40,
      end: 50,
      conceptTag: "Loss Function & Error",
      text: "Think of the loss function as an elevation map: high loss means we are stranded on a mountain peak; zero loss is the lowest valley floor.",
    },
    {
      start: 50,
      end: 60,
      conceptTag: "Gradient Descent Basics",
      text: "Our goal is to adjust millions of weights simultaneously so the total loss drops. We do this by computing the gradient of the loss with respect to every weight.",
    },
    {
      start: 60,
      end: 70,
      conceptTag: "Gradient Descent Basics",
      text: "The gradient is simply a vector pointing in the direction of steepest ascent. Step in the opposite direction, and you descend toward lower error.",
    },
    {
      start: 70,
      end: 80,
      conceptTag: "Learning Rate Hyperparameter",
      text: "How big of a step should we take? That is controlled by the learning rate, eta. Each weight updates via w_new equals w_old minus eta times dL over dw.",
    },
    {
      start: 80,
      end: 90,
      conceptTag: "Learning Rate Hyperparameter",
      text: "If eta is too small, training crawls for days. If eta is too large, your parameter updates overshoot the valley and diverge wildly.",
    },
    {
      start: 90,
      end: 100,
      conceptTag: "Computational Graph & Chain Rule",
      text: "Now comes the tricky part: how do we compute dL over dw for weights buried five layers deep? We represent the entire network as a computational graph.",
    },
    {
      start: 100,
      end: 110,
      conceptTag: "Computational Graph & Chain Rule",
      text: "Each node in the graph only knows two things: its local inputs and its local derivative. Backpropagation chains those local derivatives together.",
    },
    {
      start: 110,
      end: 120,
      conceptTag: "Chain Rule & Jacobians",
      text: "By the multivariable chain rule, dL over dw1 equals dL over dy, times dy over dz, times dz over dw1. For vectors, each factor is a Jacobian matrix.",
    },
    {
      start: 120,
      end: 130,
      conceptTag: "Chain Rule & Jacobians",
      text: "Notice what happens when we pass upstream gradient dL over dz backward through a gate: every node multiplies the incoming upstream gradient by its local gradient.",
    },
    {
      start: 130,
      end: 140,
      conceptTag: "Chain Rule & Jacobians",
      text: "Because matrix multiplication in reverse mode reuses shared intermediate derivatives, one backward pass computes gradients for all weights in O(n) time.",
    },
    {
      start: 140,
      end: 150,
      conceptTag: "Local Gradient Gates",
      text: "Let us trace three concrete gates: an addition gate simply copies the upstream gradient equally to both branches.",
    },
    {
      start: 150,
      end: 160,
      conceptTag: "Local Gradient Gates",
      text: "A multiplication gate acts as a gradient switcher: it scales the upstream gradient by the value of the other input branch from the forward pass.",
    },
    {
      start: 160,
      end: 170,
      conceptTag: "Local Gradient Gates",
      text: "And a max gate, like ReLU, acts as a router: it passes the full upstream gradient to the active positive branch and blocks it completely with zero otherwise.",
    },
    {
      start: 170,
      end: 180,
      conceptTag: "Vanishing Gradients",
      text: "This leads directly to the vanishing gradient problem. Recall that sigmoid's derivative peaks at 0.25 and approaches zero at both saturation tails.",
    },
    {
      start: 180,
      end: 190,
      conceptTag: "Vanishing Gradients",
      text: "Multiply ten 0.25 factors during backpropagation across ten layers and the signal shrinks to less than one in a million. Early layers stop learning.",
    },
    {
      start: 190,
      end: 200,
      conceptTag: "Vanishing Gradients",
      text: "ReLU solves much of this by maintaining a constant derivative of 1 for positive activations, allowing error signals to flow cleanly into deep layers.",
    },
    {
      start: 200,
      end: 210,
      conceptTag: "Stochastic & Mini-Batch SGD",
      text: "In practice, computing exact gradients over ten million training examples per step is too slow, so we use mini-batch Stochastic Gradient Descent.",
    },
    {
      start: 210,
      end: 220,
      conceptTag: "Stochastic & Mini-Batch SGD",
      text: "Each mini-batch of 32 or 64 samples estimates the true gradient. The slight noise actually helps parameters escape shallow saddle points.",
    },
    {
      start: 220,
      end: 230,
      conceptTag: "Momentum & Adam Optimizer",
      text: "Modern optimizers like Momentum and Adam add a velocity buffer, smoothing out zig-zagging gradients across steep ravines in the loss landscape.",
    },
    {
      start: 230,
      end: 240,
      conceptTag: "Summary & Training Loop",
      text: "Put it all together: forward pass to predict, compute loss, backward pass to assign blame via the chain rule, and optimizer step to nudge every weight.",
    },
  ],
};

export function getTranscriptSegmentAt(timeSeconds: number): TranscriptSegment {
  const clamped = Math.max(
    0,
    Math.min(SAMPLE_LECTURE.durationSeconds - 0.1, timeSeconds)
  );
  const found = SAMPLE_LECTURE.transcript.find(
    (seg) => clamped >= seg.start && clamped < seg.end
  );
  return found ?? SAMPLE_LECTURE.transcript[0];
}

export function getTranscriptSlice(
  timestamp: number,
  windowBefore = 40,
  windowAfter = 5
): string {
  const minTime = Math.max(0, timestamp - windowBefore);
  const maxTime = timestamp + windowAfter;
  return SAMPLE_LECTURE.transcript
    .filter((seg) => seg.end >= minTime && seg.start <= maxTime)
    .map((seg) => `[${formatTimestamp(seg.start)}] (${seg.conceptTag}): ${seg.text}`)
    .join("\n");
}

export function formatTimestamp(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${mins}:${secs.toString().padStart(2, "0")}`;
}
