import assert from "node:assert/strict";
import test from "node:test";
import axios from "axios";
import searchVideo from "../configs/youtube.js";

const withApiKey = (testFunction) => async (t) => {
  const previousKey = process.env.YOUTUBE_API_KEY;
  process.env.YOUTUBE_API_KEY = "test-youtube-key";
  t.after(() => {
    if (previousKey === undefined) {
      delete process.env.YOUTUBE_API_KEY;
    } else {
      process.env.YOUTUBE_API_KEY = previousKey;
    }
  });
  await testFunction(t);
};

test(
  "searchVideo uses one request and prefers a Virtual Code result",
  withApiKey(async (t) => {
    const originalGet = axios.get;
    let requestCount = 0;
    axios.get = async () => {
      requestCount += 1;
      return {
        data: {
          items: [
            {
              id: { videoId: "general-video" },
              snippet: { title: "General tutorial", channelTitle: "Other" },
            },
            {
              id: { videoId: "virtual-code-video" },
              snippet: {
                title: "Virtual Code tutorial",
                channelTitle: "Virtual Code",
              },
            },
          ],
        },
      };
    };
    t.after(() => {
      axios.get = originalGet;
    });

    const result = await searchVideo("React");

    assert.equal(requestCount, 1);
    assert.deepEqual(result, {
      title: "Virtual Code tutorial",
      channel: "Virtual Code",
      url: "https://www.youtube.com/watch?v=virtual-code-video",
    });
  })
);

test(
  "searchVideo pauses repeated requests after a rate limit without logging the API key",
  withApiKey(async (t) => {
    const originalGet = axios.get;
    const originalWarn = console.warn;
    const logged = [];
    let requestCount = 0;
    axios.get = async () => {
      requestCount += 1;
      throw {
        response: {
          status: 429,
          data: { error: { errors: [{ reason: "rateLimitExceeded" }] } },
        },
      };
    };
    console.warn = (...args) => logged.push(args);
    t.after(() => {
      axios.get = originalGet;
      console.warn = originalWarn;
    });

    assert.equal(await searchVideo("React"), null);
    assert.equal(await searchVideo("Node.js"), null);
    assert.equal(requestCount, 1);
    assert.match(JSON.stringify(logged), /429|rateLimitExceeded/);
    assert.equal(logged.length, 1);
    assert.doesNotMatch(JSON.stringify(logged), /test-youtube-key/);
  })
);
