// scripts/register-whatsapp-templates.mjs
import "dotenv/config";

const WABA_ID = process.env.WHATSAPP_WABA_ID;
const TOKEN = process.env.WHATSAPP_ACCESS_TOKEN;
const VERSION = process.env.WHATSAPP_GRAPH_VERSION || "v27.0";
const APP_URL = (process.env.NEXT_PUBLIC_APP_URL || "https://example.com").replace(
  /\/+$/,
  ""
);

if (!WABA_ID || !TOKEN) {
  console.error("Missing WHATSAPP_WABA_ID or WHATSAPP_ACCESS_TOKEN");
  process.exit(1);
}

const templates = [
  {
    name: "donation_receipt_80g",
    category: "UTILITY",
    language: "en",
    components: [
      {
        type: "BODY",
        text: "Namaste {{1}}, thank you for your donation of INR {{2}} to Maharana Pratap Gau Upchar Kendra.\nReceipt No: {{3}} | Date: {{4}} | Fund: {{5}}\n80G Status: {{6}}",
        example: {
          body_text: [
            [
              "Krishna",
              "1100",
              "RCP-2026-00042",
              "22-12-2026",
              "Gau Grass Fund",
              "Eligible (PAN recorded)",
            ],
          ],
        },
      },
      {
        type: "BUTTONS",
        buttons: [
          {
            type: "URL",
            text: "View Receipt",
            url: `${APP_URL}/receipts/{{1}}`,
            example: ["RCP-2026-00042?t=sampletoken"],
          },
        ],
      },
      {
        type: "FOOTER",
        text: "Gau Seva · Sanganer, Bhilwara",
      },
    ],
  },
  {
    name: "donation_reminder_due",
    category: "UTILITY",
    language: "en",
    components: [
      {
        type: "BODY",
        text: "Namaste {{1}}, gentle reminder from Maharana Pratap Gau Upchar Kendra for your scheduled seva/pledge of INR {{2}} ({{3}}), due on {{4}}.\nRef: {{5}}",
        example: {
          body_text: [
            ["Krishna", "1100", "Monthly Gau Grass Seva", "31-12-2026", "DNR-00001"],
          ],
        },
      },
      {
        type: "BUTTONS",
        buttons: [
          {
            type: "URL",
            text: "Lookup Receipts",
            url: `${APP_URL}/receipts?q={{1}}`,
            example: ["7023160601"],
          },
        ],
      },
      {
        type: "FOOTER",
        text: "Reply HELP for assistance",
      },
    ],
  },
];

for (const tpl of templates) {
  const res = await fetch(
    `https://graph.facebook.com/${VERSION}/${WABA_ID}/message_templates`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${TOKEN}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(tpl),
    }
  );
  const data = await res.json();
  console.log(tpl.name, res.status, JSON.stringify(data));
}