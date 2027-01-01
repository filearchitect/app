import { makeApiRequest, type ApiResponse } from "./http";
import { getStoreValue } from "./store";
import { LicenseService, MachineIdService } from "@/features/auth/services";

function sanitizeStructureOutput(content: string): string {
  const noThinkBlocks = content.replace(/<think>[\s\S]*?<\/think>/gi, "");
  const noMarkdownFences = noThinkBlocks.replace(/^\s*```[^\n]*$/gm, "");
  const lines = noMarkdownFences
    .replace(/\r/g, "")
    .split("\n")
    .map((line) => line.trimEnd())
    .filter((line) => line.trim().length > 0)
    .map((line) => line.replace(/^\s*(?:[-*•]|\d+[.)])\s+/, ""));

  // Accept only tab-indented file/folder lines with simple safe characters.
  const structureLines = lines.filter((line) =>
    /^\t*[A-Za-z0-9][A-Za-z0-9 _.-]*$/.test(line)
  );

  return structureLines.join("\n");
}

const namingStyles = [
  "example-folder-name",
  "example_folder_name",
  "example folder name",
  "Example Folder Name",
  "exampleFolderName",
  "ExampleFolderName",
] as const;

export async function generateFolderStructure(
  prompt: string
): Promise<ApiResponse<string>> {
  try {
    const license = await LicenseService.getCurrentLicense();
    if (!license || (license.type !== "trial" && !license.license_key)) {
      return { error: "Activate your license in Preferences to use AI." };
    }

    const [savedStyle, machineName] = await Promise.all([
      getStoreValue<string>("aiNamingStyle"),
      MachineIdService.getOrGenerateMachineId(),
    ]);
    const namingStyle =
      namingStyles.find((style) => style === savedStyle) ?? namingStyles[0];

    const response = await makeApiRequest<{ data: string }>(
      "/ai/folder-structure",
      {
        machine_name: machineName,
        license_uuid: license.uuid,
        prompt,
        naming_style: namingStyle,
      },
      { bearerToken: license.license_key ?? undefined }
    );

    const structure = sanitizeStructureOutput(response.data);
    return structure
      ? { data: structure }
      : { error: "AI response format was invalid. Please try again with a shorter prompt." };
  } catch (error) {
    return { error: error instanceof Error ? error.message : "AI generation failed." };
  }
}
