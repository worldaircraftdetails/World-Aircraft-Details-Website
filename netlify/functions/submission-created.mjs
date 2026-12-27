// Netlify runs this after each verified form submission and copies it to Notion.
// The secret lives only in Netlify's environment variables (NOTION_TOKEN).
const DATA_SOURCE_ID = "443fc216-df97-8131-b0c9-000b2e2bef94";

// How each plan choice reads in Notion.
const PLANS = {
  "Silver": "Silver (2 lavados)",
  "Gold": "Gold (3 lavados)",
  "Platinum": "Platinum (4 lavados)",
  "One-time": "Un solo servicio",
  "Not sure": "No sabe todavía",
};

const text = (v) => [{ text: { content: String(v ?? "").slice(0, 2000) } }];

export const handler = async (event) => {
  const token = process.env.NOTION_TOKEN;
  if (!token) {
    console.log("NOTION_TOKEN is not set; skipping Notion.");
    return { statusCode: 200 };
  }

  const { payload } = JSON.parse(event.body);
  const d = payload.data || {};
  const enrollment = payload.form_name === "enrollment";

  const properties = {
    "Nombre": { title: text(d.name || "(sin nombre)") },
    "Revisado": { checkbox: false },
    "Tipo": { select: { name: enrollment ? "Inscripción" : "Cotización" } },
    "Teléfono": { phone_number: d.phone || null },
    "Email": { email: d.email || null },
    "Avión": { rich_text: text(enrollment ? [d.model, d.tail].filter(Boolean).join(" · ") : d.aircraft) },
    "Aeropuerto": { rich_text: text(enrollment ? [d.base, d.fbo].filter(Boolean).join(" · ") : d.airport) },
    "Plan": { rich_text: text(PLANS[d.plan] || d.plan) },
    "Mensaje": { rich_text: text(enrollment ? d.care : d.note) },
  };

  // Enrollment has more fields than the table shows: list them all inside the row.
  const skip = new Set(["form-name", "company-site", "ip", "user_agent", "referrer"]);
  const children = enrollment
    ? Object.entries(d)
        .filter(([k, v]) => v && !skip.has(k))
        .map(([k, v]) => ({ object: "block", type: "paragraph", paragraph: { rich_text: text(`${k}: ${v}`) } }))
    : [];

  const res = await fetch("https://api.notion.com/v1/pages", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Notion-Version": "2026-03-11",
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ parent: { type: "data_source_id", data_source_id: DATA_SOURCE_ID }, properties, children }),
  });

  if (!res.ok) console.error("Notion error", res.status, await res.text());
  return { statusCode: res.ok ? 200 : 502 };
};
