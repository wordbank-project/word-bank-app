import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Sharing from "expo-sharing";

import { setReadList } from "@/storage/read-list-storage";
import { alertDialog } from "@/utils/dialogs/alert-dialog";
import { exportData } from "@/utils/data/export-import-flow";

// What is on the fake disk, by uri.
const mockDisk = new Map<string, string>();

// File.write() became async in SDK 58. The fake follows the installed SDK, so after the
// upgrade this test fails until export-import-flow.ts awaits the write.
jest.mock("expo-file-system", () => {
    const sdk = parseInt(jest.requireActual("expo/package.json").version, 10);

    class File {
        uri: string;

        constructor(...parts: string[]) {
            this.uri = parts.join("/");
        }

        create(): void {
            mockDisk.set(this.uri, "");
        }

        write(content: string): void | Promise<void> {
            if (sdk < 58) {
                mockDisk.set(this.uri, content);
                return;
            }
            return new Promise((resolve) =>
                setTimeout(() => {
                    mockDisk.set(this.uri, content);
                    resolve();
                }, 20),
            );
        }
    }

    return { File, Paths: { cache: "file:///cache" } };
});

jest.mock("expo-sharing", () => ({ isAvailableAsync: jest.fn(), shareAsync: jest.fn() }));
jest.mock("expo-document-picker", () => ({ getDocumentAsync: jest.fn() }));
jest.mock("@/utils/dialogs/alert-dialog", () => ({ alertDialog: jest.fn() }));
jest.mock("@/utils/dialogs/show-action-sheet", () => ({ showActionSheet: jest.fn() }));

beforeEach(async () => {
    await AsyncStorage.clear();
    mockDisk.clear();
    jest.clearAllMocks();
    jest.mocked(Sharing.isAvailableAsync).mockResolvedValue(true);
});

describe("exportData", () => {
    it("opens the share sheet only after the backup is written", async () => {
        await setReadList([
            { key: "b1", title: "Dune", author: "", year: "", cover_i: "", status: "want", addedAt: 1 },
        ]);
        let sharedContent: string | undefined;
        jest.mocked(Sharing.shareAsync).mockImplementation(async (uri) => {
            sharedContent = mockDisk.get(uri);
        });

        await exportData();

        expect(Sharing.shareAsync).toHaveBeenCalledTimes(1);
        expect(sharedContent).not.toBe("");
        expect(JSON.parse(sharedContent!).books[0].book.title).toBe("Dune");
    });

    it("shares nothing when there is no data", async () => {
        await exportData();

        expect(Sharing.shareAsync).not.toHaveBeenCalled();
        expect(alertDialog).toHaveBeenCalledWith("Nothing to export yet", expect.any(String));
    });
});
