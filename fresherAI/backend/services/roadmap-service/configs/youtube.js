import dotenv from "dotenv";
dotenv.config();
import axios from "axios";

const BASE_URL = "https://www.googleapis.com/youtube/v3/search";
const RATE_LIMIT_COOLDOWN_MS = 60_000;
let rateLimitedUntil = 0;

const searchVideo = async (topic) => {
  if (Date.now() < rateLimitedUntil) return null;

  const apiKey = process.env.YOUTUBE_API_KEY;
  if (!apiKey) {
    console.warn("YouTube search skipped: YOUTUBE_API_KEY is not configured.");
    return null;
  }

  try {
    const { data } = await axios.get(BASE_URL, {
      params: {
        key: apiKey,
        part: "snippet",
        q: `${topic} tutorial`,
        maxResults: 5,
        type: "video",
      },
    });

    if (Date.now() < rateLimitedUntil) return null;

    const videos = data.items || [];
    const video =
      videos.find((item) =>
        item.snippet.channelTitle.toLowerCase().includes("virtual code")
      ) || videos[0];

    if (!video) return null;

    return {
      title: video.snippet.title,
      channel: video.snippet.channelTitle,
      url: `https://www.youtube.com/watch?v=${video.id.videoId}`,
    };
  } catch (error) {
    const status = error.response?.status;
    const reason = error.response?.data?.error?.errors
      ?.map((item) => item.reason)
      .filter(Boolean)
      .join(", ");
    if (status === 429 || reason?.includes("rateLimitExceeded")) {
      rateLimitedUntil = Date.now() + RATE_LIMIT_COOLDOWN_MS;
      console.warn("YouTube API rate limited; pausing lookups for 60 seconds.", {
        status,
        reason,
      });
      return null;
    }

    console.warn("YouTube search request failed.", { status, reason });
    return null;
  }
};

export default searchVideo;