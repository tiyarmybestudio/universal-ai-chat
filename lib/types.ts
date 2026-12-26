export type Model = { id: string; name: string; status: "terverifikasi" | "terdaftar" };
export type Binary = { name: string; mime: string; data: string /* base64 */ };
export type Message = { role: "user" | "assistant"; content: string; attachments?: Binary[] };
export type StepId = "provider" | "auth" | "endpoint" | "models" | "test";
export type ProviderResult = {
  provider: string; providerName: string; baseUrl: string;
  listUrl: string; chatUrl: string; models: Model[]; model: string;
};
export type ValidateEvent =
  | { step: StepId; status: "checking" | "ok" | "fail"; detail?: string }
  | { result: ProviderResult }
  | { error: { code: string; message: string; hint: string } };
