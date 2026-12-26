export type Model = { id: string; name: string; status: "terverifikasi" | "terdaftar" };
export type Message = { role: "user" | "assistant"; content: string };
export type StepId = "provider" | "auth" | "endpoint" | "models" | "test";
export type ProviderResult = {
  provider: string; providerName: string; baseUrl: string;
  listUrl: string; chatUrl: string; models: Model[]; model: string;
};
export type ValidateEvent =
  | { step: StepId; status: "checking" | "ok" | "fail"; detail?: string }
  | { result: ProviderResult }
  | { error: { code: string; message: string; hint: string } };
