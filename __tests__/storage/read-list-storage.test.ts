import AsyncStorage from "@react-native-async-storage/async-storage";

import { getReadList, setBookAnalysis, upsertReadListBook } from "@/storage/read-list-storage";

const BOOK = { key: "b1", title: "Dune", author: "Frank Herbert", year: "1965", cover_i: "", status: "want" as const };

beforeEach(async () => {
    await AsyncStorage.clear();
    jest.clearAllMocks();
});

describe("upsertReadListBook", () => {
    afterEach(() => {
        jest.restoreAllMocks();
    });

    it("stamps addedAt on a new book and puts it on top", async () => {
        const now = jest.spyOn(Date, "now").mockReturnValue(1000);
        await upsertReadListBook(BOOK);
        now.mockReturnValue(2000);
        await upsertReadListBook({ ...BOOK, key: "b2" });

        const books = await getReadList();
        expect(books.map((b) => [b.key, b.addedAt])).toEqual([
            ["b2", 2000],
            ["b1", 1000],
        ]);
    });

    it("keeps addedAt when the book is updated", async () => {
        const now = jest.spyOn(Date, "now").mockReturnValue(1000);
        await upsertReadListBook(BOOK);
        now.mockReturnValue(2000);
        await upsertReadListBook({ ...BOOK, status: "read", rating: 4 });

        expect(await getReadList()).toEqual([{ ...BOOK, status: "read", rating: 4, addedAt: 1000 }]);
    });
});

describe("setBookAnalysis", () => {
    const bookReviewAnalysis = { meaning: "Many agree", review: "Loved it", lang: "en", createdAt: 1 };

    it("keeps edits made while the analysis was running", async () => {
        await upsertReadListBook({ ...BOOK, review: "Loved it" });
        await upsertReadListBook({ ...BOOK, review: "Loved it, mostly", rating: 4 });
        await setBookAnalysis(BOOK.key, { bookReviewAnalysis });

        expect(await getReadList()).toMatchObject([{ review: "Loved it, mostly", rating: 4, bookReviewAnalysis }]);
    });

    it("doesn't bring back a removed book", async () => {
        await setBookAnalysis(BOOK.key, { bookReviewAnalysis });
        expect(await getReadList()).toEqual([]);
    });
});

describe("getReadList migrations", () => {
    it("renames the old status and notes field, and saves the result", async () => {
        const old = { ...BOOK, status: "reading", notes: "Great worldbuilding", addedAt: 1 };
        await AsyncStorage.setItem("read_list", JSON.stringify([old]));

        const migrated = { ...BOOK, status: "currently_reading", bookNotes: "Great worldbuilding", addedAt: 1 };
        expect(await getReadList()).toEqual([migrated]);
        expect(JSON.parse((await AsyncStorage.getItem("read_list"))!)).toEqual([migrated]);
    });

    it("doesn't write when there is nothing to migrate", async () => {
        await AsyncStorage.setItem("read_list", JSON.stringify([{ ...BOOK, addedAt: 1 }]));
        jest.mocked(AsyncStorage.setItem).mockClear();

        await getReadList();
        expect(AsyncStorage.setItem).not.toHaveBeenCalled();
    });
});
