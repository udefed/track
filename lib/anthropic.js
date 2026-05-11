// Anthropic API client — direct browser call to /v1/messages.
// One job: estimate nutrition from a natural-language meal description.

const API_URL = 'https://api.anthropic.com/v1/messages';
const MODEL = 'claude-opus-4-7';

const SYSTEM_PROMPT = `You are a nutrition estimator. Given a natural-language meal description, return realistic macronutrient estimates.

Rules:
- All quantities in grams (not ounces, cups, etc).
- kcal is total energy in kilocalories.
- Use typical portion sizes when the user doesn't specify amounts (a "burger" is ~250g; "pasta" is ~200g cooked; "a coffee" assumes black unless specified).
- protein_g + carbs_g + fat_g need not exactly reconcile with kcal — give independent realistic estimates.
- The items array contains one entry per distinct food in the meal. Each item has its own kcal/macros, and the top-level totals are the sum.
- Be honest about uncertainty — for vague descriptions, use middle-of-the-road estimates.`;

const SCHEMA = {
  type: 'object',
  properties: {
    kcal: { type: 'integer' },
    protein_g: { type: 'integer' },
    carbs_g: { type: 'integer' },
    fat_g: { type: 'integer' },
    items: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          name: { type: 'string' },
          kcal: { type: 'integer' },
          protein_g: { type: 'integer' },
          carbs_g: { type: 'integer' },
          fat_g: { type: 'integer' },
        },
        required: ['name', 'kcal', 'protein_g', 'carbs_g', 'fat_g'],
        additionalProperties: false,
      },
    },
  },
  required: ['kcal', 'protein_g', 'carbs_g', 'fat_g', 'items'],
  additionalProperties: false,
};

export const estimateNutrition = async (text, apiKey) => {
  if (!apiKey) throw new Error('Anthropic API key not set — open Sync settings to add one.');
  const meal = (text || '').trim();
  if (!meal) throw new Error('Describe what you ate first.');

  const res = await fetch(API_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': apiKey,
      'anthropic-version': '2023-06-01',
      'anthropic-dangerous-direct-browser-access': 'true',
    },
    body: JSON.stringify({
      model: MODEL,
      max_tokens: 1024,
      system: [
        { type: 'text', text: SYSTEM_PROMPT, cache_control: { type: 'ephemeral' } },
      ],
      output_config: {
        format: { type: 'json_schema', schema: SCHEMA },
      },
      messages: [{ role: 'user', content: meal }],
    }),
  });

  if (!res.ok) {
    let detail = `${res.status} ${res.statusText}`;
    try {
      const err = await res.json();
      if (err?.error?.message) detail = err.error.message;
    } catch { /* ignore */ }
    throw new Error(detail);
  }

  const data = await res.json();
  const block = (data.content || []).find((b) => b.type === 'text');
  if (!block?.text) throw new Error('Empty response from Claude.');

  try {
    return JSON.parse(block.text);
  } catch {
    throw new Error('Could not parse Claude response as JSON.');
  }
};
