// scripts/post-social.mjs
// Automatically shares newly synced ABC Opportunities posts (image + link only)
// to any configured social channel: Telegram, Facebook Page, Discord, X (Twitter),
// or Make.com / Zapier / Buffer webhook (SOCIAL_WEBHOOK_URL).

import crypto from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const NEW_POSTS_FILE = join(__dirname, ".new-posts.json");
const POSTS_FILE = join(__dirname, "../src/data/posts.json");
const SITE_URL = process.env.SITE_URL || "https://abcopportunities.com";
const MAX_PER_RUN = 5;
const MAX_MANUAL_BATCH = 25;

function buildPayload(post) {
  const url = `${SITE_URL}/blog/${post.slug}`;
  const caption = `${post.title}\n\n${url}`;
  let image = post.featuredImage || null;
  if (image && image.startsWith("/")) {
    image = `${SITE_URL}${image}`;
  }
  return {
    url,
    caption,
    image,
  };
}

async function postToTelegram(post, payload) {
  const botToken = process.env.TELEGRAM_BOT_TOKEN;
  const chatId = process.env.TELEGRAM_CHAT_ID;
  if (!botToken || !chatId) return;

  const endpoint = payload.image
    ? `https://api.telegram.org/bot${botToken}/sendPhoto`
    : `https://api.telegram.org/bot${botToken}/sendMessage`;

  const body = payload.image
    ? { chat_id: chatId, photo: payload.image, caption: payload.caption }
    : { chat_id: chatId, text: payload.caption };

  const res = await fetch(endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    console.warn(`Telegram failed (${res.status}): ${await res.text()}`);
  } else {
    console.log(`  Telegram posted: ${post.slug}`);
  }
}

async function postToFacebook(post, payload) {
  const pageId = process.env.FB_PAGE_ID;
  const accessToken = process.env.FB_PAGE_ACCESS_TOKEN;
  if (!pageId || !accessToken) return;

  const endpoint = payload.image
    ? `https://graph.facebook.com/v21.0/${pageId}/photos`
    : `https://graph.facebook.com/v21.0/${pageId}/feed`;

  const params = payload.image
    ? new URLSearchParams({
        url: payload.image,
        caption: payload.caption,
        access_token: accessToken,
      })
    : new URLSearchParams({
        message: post.title,
        link: payload.url,
        access_token: accessToken,
      });

  const res = await fetch(endpoint, {
    method: "POST",
    body: params,
  });
  if (!res.ok) {
    console.warn(`Facebook failed (${res.status}): ${await res.text()}`);
  } else {
    console.log(`  Facebook Page posted: ${post.slug}`);
  }
}

async function postToInstagram(post, payload) {
  const accessToken =
    process.env.IG_ACCESS_TOKEN || process.env.FB_PAGE_ACCESS_TOKEN;
  if (!accessToken || !payload.image) return;

  // Support both Instagram Login tokens (IG... -> graph.instagram.com)
  // and Facebook Page tokens (EAA... -> graph.facebook.com)
  const isIgLoginToken = accessToken.startsWith("IG");
  const apiBase = isIgLoginToken
    ? "https://graph.instagram.com/v22.0"
    : "https://graph.facebook.com/v21.0";

  let igUserId = process.env.IG_USER_ID;
  if (!igUserId && isIgLoginToken) {
    const meRes = await fetch(
      `${apiBase}/me?fields=user_id,id&access_token=${encodeURIComponent(
        accessToken
      )}`
    );
    if (meRes.ok) {
      const meData = await meRes.json();
      igUserId = meData.user_id || meData.id;
    }
  }
  if (!igUserId) return;

  // Step 1: Create media container
  const createParams = new URLSearchParams({
    image_url: payload.image,
    caption: payload.caption,
    access_token: accessToken,
  });
  const createRes = await fetch(`${apiBase}/${igUserId}/media`, {
    method: "POST",
    body: createParams,
  });
  if (!createRes.ok) {
    console.warn(`Instagram media failed (${createRes.status}): ${await createRes.text()}`);
    return;
  }
  const { id: creationId } = await createRes.json();
  if (!creationId) return;

  // Brief pause for IG image processing
  await new Promise((r) => setTimeout(r, 3000));

  // Step 2: Publish container
  const pubParams = new URLSearchParams({
    creation_id: creationId,
    access_token: accessToken,
  });
  const pubRes = await fetch(`${apiBase}/${igUserId}/media_publish`, {
    method: "POST",
    body: pubParams,
  });
  if (!pubRes.ok) {
    console.warn(`Instagram publish failed (${pubRes.status}): ${await pubRes.text()}`);
  } else {
    console.log(`  Instagram posted: ${post.slug}`);
  }
}

async function postToThreads(post, payload) {
  const threadsUserId = process.env.THREADS_USER_ID;
  const accessToken = process.env.THREADS_ACCESS_TOKEN;
  if (!threadsUserId || !accessToken) return;

  // Step 1: Create Threads media container
  const createParams = new URLSearchParams({
    media_type: payload.image ? "IMAGE" : "TEXT",
    text: payload.caption,
    access_token: accessToken,
  });
  if (payload.image) {
    createParams.set("image_url", payload.image);
  }

  const createRes = await fetch(
    `https://graph.threads.net/v1.0/${threadsUserId}/threads`,
    { method: "POST", body: createParams }
  );
  if (!createRes.ok) {
    console.warn(`Threads create failed (${createRes.status}): ${await createRes.text()}`);
    return;
  }
  const { id: creationId } = await createRes.json();
  if (!creationId) return;

  await new Promise((r) => setTimeout(r, 3000));

  // Step 2: Publish Threads post
  const pubParams = new URLSearchParams({
    creation_id: creationId,
    access_token: accessToken,
  });
  const pubRes = await fetch(
    `https://graph.threads.net/v1.0/${threadsUserId}/threads_publish`,
    { method: "POST", body: pubParams }
  );
  if (!pubRes.ok) {
    console.warn(`Threads publish failed (${pubRes.status}): ${await pubRes.text()}`);
  } else {
    console.log(`  Threads posted: ${post.slug}`);
  }
}

async function postToDiscord(post, payload) {
  const webhookUrl = process.env.DISCORD_WEBHOOK_URL;
  if (!webhookUrl) return;

  const res = await fetch(webhookUrl, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      content: payload.url,
      embeds: [
        {
          title: post.title,
          url: payload.url,
          ...(payload.image ? { image: { url: payload.image } } : {}),
        },
      ],
    }),
  });
  if (!res.ok) {
    console.warn(`Discord failed (${res.status}): ${await res.text()}`);
  } else {
    console.log(`  Discord posted: ${post.slug}`);
  }
}

function oauthPercentEncode(str) {
  return encodeURIComponent(str).replace(
    /[!'()*]/g,
    (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`
  );
}

async function postToX(post, payload) {
  const apiKey = process.env.X_API_KEY;
  const apiSecret = process.env.X_API_SECRET;
  const accessToken = process.env.X_ACCESS_TOKEN;
  const accessSecret = process.env.X_ACCESS_SECRET;
  if (!apiKey || !apiSecret || !accessToken || !accessSecret) return;

  const endpoint = "https://api.twitter.com/2/tweets";
  const oauthParams = {
    oauth_consumer_key: apiKey,
    oauth_nonce: crypto.randomBytes(16).toString("hex"),
    oauth_signature_method: "HMAC-SHA1",
    oauth_timestamp: Math.floor(Date.now() / 1000).toString(),
    oauth_token: accessToken,
    oauth_version: "1.0",
  };

  const paramString = Object.keys(oauthParams)
    .sort()
    .map((k) => `${oauthPercentEncode(k)}=${oauthPercentEncode(oauthParams[k])}`)
    .join("&");

  const baseString = `POST&${oauthPercentEncode(endpoint)}&${oauthPercentEncode(
    paramString
  )}`;
  const signingKey = `${oauthPercentEncode(apiSecret)}&${oauthPercentEncode(
    accessSecret
  )}`;
  const signature = crypto
    .createHmac("sha1", signingKey)
    .update(baseString)
    .digest("base64");

  const authHeader =
    "OAuth " +
    Object.entries({ ...oauthParams, oauth_signature: signature })
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([k, v]) => `${oauthPercentEncode(k)}="${oauthPercentEncode(v)}"`)
      .join(", ");

  const maxTitleLen = 230;
  const shortTitle =
    post.title.length > maxTitleLen
      ? post.title.slice(0, maxTitleLen - 1) + "…"
      : post.title;
  const tweetText = `${shortTitle}\n\n${payload.url}`.slice(0, 279);

  const res = await fetch(endpoint, {
    method: "POST",
    headers: {
      Authorization: authHeader,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ text: tweetText }),
  });

  if (!res.ok) {
    console.warn(`X/Twitter failed (${res.status}): ${await res.text()}`);
  } else {
    console.log(`  X/Twitter posted: ${post.slug}`);
  }
}

async function postToWhatsAppChannel(post, payload) {
  const whapiToken = process.env.WHAPI_TOKEN;
  const channelId = process.env.WHATSAPP_CHANNEL_ID;
  if (!whapiToken || !channelId) return;

  const to = channelId.endsWith("@newsletter")
    ? channelId
    : `${channelId}@newsletter`;

  const endpoint = payload.image
    ? "https://gate.whapi.cloud/messages/image"
    : "https://gate.whapi.cloud/messages/text";

  const body = payload.image
    ? { to, media: payload.image, caption: payload.caption }
    : { to, body: payload.caption };

  const res = await fetch(endpoint, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${whapiToken}`,
      Accept: "application/json",
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    console.warn(`WhatsApp Channel failed (${res.status}): ${await res.text()}`);
  } else {
    console.log(`  WhatsApp Channel posted: ${post.slug}`);
  }
}

async function postToWebhook(post, payload) {
  const webhookUrl = process.env.SOCIAL_WEBHOOK_URL;
  if (!webhookUrl) return;

  const res = await fetch(webhookUrl, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      title: post.title,
      url: payload.url,
      image: payload.image,
      caption: payload.caption,
      category: post.categoryName,
      date: post.date,
    }),
  });
  if (!res.ok) {
    console.warn(`Social webhook failed (${res.status}): ${await res.text()}`);
  } else {
    console.log(`  Social webhook sent: ${post.slug}`);
  }
}

async function main() {
  const shareDateEnv = (process.env.SHARE_DATE || "").trim();
  const shareSlugsEnv = (process.env.SHARE_SLUGS || "").trim();
  let newPosts = [];
  let limit = MAX_PER_RUN;

  if (shareDateEnv || shareSlugsEnv) {
    if (!existsSync(POSTS_FILE)) {
      console.log("posts.json not found — skipping manual share.");
      return;
    }
    const allPosts = JSON.parse(
      readFileSync(POSTS_FILE, "utf8").replace(/^\uFEFF/, "")
    );
    if (shareSlugsEnv) {
      const slugSet = new Set(
        shareSlugsEnv
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean)
      );
      newPosts = allPosts.filter((p) => slugSet.has(p.slug));
    } else {
      const targetDate =
        shareDateEnv.toLowerCase() === "today"
          ? new Date().toISOString().slice(0, 10)
          : shareDateEnv.slice(0, 10);
      newPosts = allPosts.filter((p) => (p.date || "").startsWith(targetDate));
    }
    limit = MAX_MANUAL_BATCH;
    console.log(
      `Manual batch share matched ${newPosts.length} post(s) (limit ${limit}).`
    );
  } else {
    if (!existsSync(NEW_POSTS_FILE)) {
      console.log("No .new-posts.json file — skipping social posting.");
      return;
    }
    const raw = readFileSync(NEW_POSTS_FILE, "utf8").replace(/^\uFEFF/, "");
    newPosts = JSON.parse(raw);
  }

  if (!Array.isArray(newPosts) || newPosts.length === 0) {
    console.log("No matching posts to share on social media.");
    return;
  }

  const hasAnyChannel = Boolean(
    (process.env.TELEGRAM_BOT_TOKEN && process.env.TELEGRAM_CHAT_ID) ||
      (process.env.FB_PAGE_ID && process.env.FB_PAGE_ACCESS_TOKEN) ||
      (process.env.IG_ACCESS_TOKEN ||
        (process.env.IG_USER_ID && process.env.FB_PAGE_ACCESS_TOKEN)) ||
      (process.env.THREADS_USER_ID && process.env.THREADS_ACCESS_TOKEN) ||
      process.env.DISCORD_WEBHOOK_URL ||
      (process.env.X_API_KEY &&
        process.env.X_API_SECRET &&
        process.env.X_ACCESS_TOKEN &&
        process.env.X_ACCESS_SECRET) ||
      (process.env.WHAPI_TOKEN && process.env.WHATSAPP_CHANNEL_ID) ||
      process.env.SOCIAL_WEBHOOK_URL
  );

  if (!hasAnyChannel) {
    console.log(
      "No social media secrets configured yet — skipping social auto-post."
    );
    return;
  }

  const batch = newPosts.slice(0, limit).reverse();
  console.log(`Sharing ${batch.length} new post(s) (image + link)...`);

  for (const post of batch) {
    const payload = buildPayload(post);
    await Promise.allSettled([
      postToTelegram(post, payload),
      postToFacebook(post, payload),
      postToInstagram(post, payload),
      postToThreads(post, payload),
      postToDiscord(post, payload),
      postToX(post, payload),
      postToWhatsAppChannel(post, payload),
      postToWebhook(post, payload),
    ]);
  }
}

main().catch((err) => {
  console.warn("Social posting error (non-fatal):", err);
});
