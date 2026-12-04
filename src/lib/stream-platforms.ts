/** Platforms for "Also stream to". Shared by the dashboard form and the server action. */
export const STREAM_PLATFORMS = {
  youtube: {
    label: "YouTube",
    defaultUrl: "rtmp://a.rtmp.youtube.com/live2",
    help: "YouTube Studio → Create → Go live → Stream. Copy the stream key (the server URL is filled in for you).",
  },
  linkedin: {
    label: "LinkedIn",
    defaultUrl: "",
    help: "LinkedIn → Create a live event → choose \"Custom stream (RTMP)\". Copy both the stream URL and the stream key.",
  },
  facebook: {
    label: "Facebook",
    defaultUrl: "rtmps://live-api-s.facebook.com:443/rtmp/",
    help: "Facebook → Live video → Streaming software. Copy the stream key (the server URL is filled in for you).",
  },
  custom: {
    label: "Other (RTMP)",
    defaultUrl: "",
    help: "Any platform that gives you an RTMP or RTMPS server URL and a stream key.",
  },
} as const;

export type StreamPlatform = keyof typeof STREAM_PLATFORMS;

/** Shows only the last 4 characters of a stream key. */
export function maskKey(key: string) {
  return key.length <= 4 ? "••••" : `••••••${key.slice(-4)}`;
}
