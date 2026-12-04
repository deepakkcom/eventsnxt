/** Stage layouts the host or producer can choose. They drive the stage and the broadcast. */
export const STAGE_LAYOUTS = {
  speaker: { label: "Speaker focus", help: "Whoever is talking is shown large, others in a strip" },
  grid: { label: "Grid", help: "All speakers the same size" },
  spotlight: { label: "Spotlight", help: "Only one chosen person" },
} as const;

export type StageLayout = keyof typeof STAGE_LAYOUTS;
export type LayoutState = { layout: StageLayout; spotlight: string | null };

export function isStageLayout(v: unknown): v is StageLayout {
  return typeof v === "string" && v in STAGE_LAYOUTS;
}

/** The host's choice travels to everyone (and the broadcast page) as LiveKit room metadata. */
export function layoutFromRoomMetadata(metadata: string | undefined | null): LayoutState | null {
  if (!metadata) return null;
  try {
    const m = JSON.parse(metadata) as { layout?: unknown; spotlight?: unknown };
    if (!isStageLayout(m.layout)) return null;
    return { layout: m.layout, spotlight: typeof m.spotlight === "string" ? m.spotlight : null };
  } catch {
    return null;
  }
}
