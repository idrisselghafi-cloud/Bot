const express = require("express");
const axios = require("axios");

const app = express();
app.use(express.json());

// ✅ جلب المتغيرات من Vercel
const VERIFY_TOKEN = process.env.VERIFY_TOKEN;
const PAGE_ACCESS_TOKEN = process.env.PAGE_ACCESS_TOKEN;
const UNSPLASH_ACCESS_KEY = process.env.UNSPLASH_ACCESS_KEY;

// ✅ تخزين حالة المستخدم
let userState = {};

// =========================
// 🔹 Webhook Verification
// =========================
app.get("/webhook", (req, res) => {
  const mode = req.query["hub.mode"];
  const token = req.query["hub.verify_token"];
  const challenge = req.query["hub.challenge"];

  if (mode && token === VERIFY_TOKEN) {
    console.log("Webhook Verified!");
    return res.status(200).send(challenge);
  }

  res.sendStatus(403);
});

// =========================
// 🔹 استقبال الرسائل
// =========================
app.post("/webhook", async (req, res) => {
  try {
    const entries = req.body.entry;

    for (const entry of entries) {
      for (const event of entry.messaging) {
        const sender = event.sender.id;

        if (event.message && event.message.text) {
          let text = event.message.text.trim().toLowerCase();

          // 🔹 الرجوع للرئيسية
          if (text === "list") {
            userState[sender] = null;

            await sendText(sender, "📌 أرسل اسم للبحث عن خلفيات");
          }

          // 🔹 المزيد
          else if (text === "مزيد") {
            if (!userState[sender]) {
              return sendText(sender, "⚠️ أرسل اسم أنمي أولاً");
            }

            userState[sender].page++;

            const images = await getImages(
              userState[sender].query,
              userState[sender].page
            );

            if (images.length === 0) {
              return sendText(sender, "❌ لا توجد صور أخرى");
            }

            await sendImages(sender, images);
          }

          // 🔹 بحث جديد
          else {
            userState[sender] = {
              query: text,
              page: 1
            };

            const images = await getImages(text, 1);

            if (images.length === 0) {
              return sendText(sender, "❌ لم يتم العثور على صور");
            }

            await sendImages(sender, images);
          }
        }
      }
    }

    res.sendStatus(200);
  } catch (err) {
    console.error(err);
    res.sendStatus(500);
  }
});

// =========================
// 🔹 جلب الصور من Unsplash
// =========================
async function getImages(query, page) {
  try {
    const res = await axios.get(
      "https://api.unsplash.com/search/photos",
      {
        params: {
          query: query,
          per_page: 5,
          page: page
        },
        headers: {
          Authorization: `Client-ID ${UNSPLASH_ACCESS_KEY}`
        }
      }
    );

    return res.data.results.map(img => img.urls.regular);
  } catch (err) {
    console.error("Error fetching images:", err.message);
    return [];
  }
}

// =========================
// 🔹 إرسال نص
// =========================
async function sendText(id, text) {
  try {
    await axios.post(
      `https://graph.facebook.com/v18.0/me/messages?access_token=${PAGE_ACCESS_TOKEN}`,
      {
        recipient: { id },
        message: { text }
      }
    );
  } catch (err) {
    console.error("Send text error:", err.response?.data || err.message);
  }
}

// =========================
// 🔹 إرسال صور
// =========================
async function sendImages(id, images) {
  for (let img of images) {
    try {
      await axios.post(
        `https://graph.facebook.com/v18.0/me/messages?access_token=${PAGE_ACCESS_TOKEN}`,
        {
          recipient: { id },
          message: {
            attachment: {
              type: "image",
              payload: {
                url: img,
                is_reusable: true
              }
            }
          }
        }
      );
    } catch (err) {
      console.error("Send image error:", err.response?.data || err.message);
    }
  }
}

// =========================
app.listen(3000, () => console.log("🚀 Server running"));
