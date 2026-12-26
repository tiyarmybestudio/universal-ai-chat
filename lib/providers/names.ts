/** Ids and labels only, so the browser bundle does not pull in server code. */
export const PROVIDERS = [
  ["openai", "OpenAI"], ["anthropic", "Anthropic Claude"], ["gemini", "Google Gemini"], ["groq", "Groq"],
  ["openrouter", "OpenRouter"], ["deepseek", "DeepSeek"], ["mistral", "Mistral"], ["together", "Together AI"],
  ["xai", "xAI"], ["cerebras", "Cerebras"],
] as const;
