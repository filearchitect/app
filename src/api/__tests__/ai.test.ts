import { fetch } from "@tauri-apps/plugin-http";
import { beforeEach, expect, it, vi } from "vitest";
import { LicenseService, MachineIdService } from "@/features/auth/services";
import { generateFolderStructure } from "../ai";
import { getStoreValue } from "../store";

vi.mock("@tauri-apps/plugin-http", () => ({ fetch: vi.fn() }));
vi.mock("@/features/auth/services", () => ({
  LicenseService: { getCurrentLicense: vi.fn() },
  MachineIdService: { getOrGenerateMachineId: vi.fn() },
}));
vi.mock("../store", () => ({ getStoreValue: vi.fn() }));

const license = {
  uuid: "test-license",
  type: "once" as const,
  license_key: "FA-TEST-KEY",
  expires_at: null,
  ai_expires_at: "2027-12-01T00:00:00Z",
  updates_expires_at: null,
  last_checked_at: "2027-01-01T00:00:00Z",
};

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(MachineIdService.getOrGenerateMachineId).mockResolvedValue("test-machine");
  vi.mocked(getStoreValue).mockResolvedValue("Example Folder Name");
});

it("uses the File Architect endpoint and sends the paid key only as authorization", async () => {
  vi.mocked(LicenseService.getCurrentLicense).mockResolvedValue(license);
  vi.mocked(fetch).mockResolvedValue(Response.json({ data: "```\nProject\n\tRaw Images\n```" }));

  await expect(generateFolderStructure("Photo project")).resolves.toEqual({
    data: "Project\n\tRaw Images",
  });

  const [url, request] = vi.mocked(fetch).mock.calls[0];
  expect(String(url)).toMatch(/\/ai\/folder-structure$/);
  expect(new Headers(request?.headers).get("Authorization")).toBe("Bearer FA-TEST-KEY");
  expect(request?.maxRedirections).toBe(0);
  expect(JSON.parse(String(request?.body))).toEqual({
    machine_name: "test-machine",
    license_uuid: "test-license",
    prompt: "Photo project",
    naming_style: "Example Folder Name",
  });
});

it("permits trial requests without a bearer token and shows the server's rate-limit message", async () => {
  vi.mocked(LicenseService.getCurrentLicense).mockResolvedValue({
    ...license,
    type: "trial",
    license_key: null,
  });
  const message = "AI generation limit reached. Please try again later.";
  vi.mocked(fetch).mockResolvedValue(Response.json({ message }, { status: 429 }));

  await expect(generateFolderStructure("Photo project")).resolves.toEqual({ error: message });
  expect(new Headers(vi.mocked(fetch).mock.calls[0][1]?.headers).has("Authorization")).toBe(false);
});
