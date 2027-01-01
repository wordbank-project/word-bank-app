import { useCallback, useState } from "react";
import { Platform, Pressable, ScrollView, Switch, Text, View } from "react-native";
import { Link, router, useFocusEffect, type Href } from "expo-router";
import { useColorScheme } from "@/context/theme-context";
import { useScrollViewScroll } from "@/hooks/use-scroll-registration";
import type { SeedSize } from "@/models/seed";
import { clearAllBookData } from "@/storage/read-list-storage";
import { getWordSharing, setWordSharing } from "@/storage/word-sharing-storage";
import { hasStoredWords } from "@/storage/words-storage";
import { ACCENT, Colors } from "@/styles/global";
import { alertDialog } from "@/utils/alert-dialog";
import { exportData, importData } from "@/utils/export-import-flow";
import { seedTestData } from "@/utils/seed-test-data";
import { showActionSheet } from "@/utils/show-action-sheet";
import IconSymbol from "@/components/ui/IconSymbol";

import { license, version } from "../../../package.json";
import { hasExistingData } from "@/storage/export-import";

// The services that power the app. `future` providers are placeholders for a future
type SourceProvider = { name: string; future?: boolean };
type BookSource = {
    category: string;
    description: string;
    active: string; // currently-used provider (free)
    providers: SourceProvider[]; // options shown in the chooser
};

// The apis behind the sources above.
// Information for developers.
type ApiLink = { label: string; href: string };

const SOURCES: BookSource[] = [
    {
        category: "Books:",
        description: "Where Word Bank finds books and their covers.",
        active: "Open Library",
        providers: [{ name: "Open Library" }, { name: "Google Books", future: true }],
    },
    {
        category: "Definitions:",
        description: "Where word meanings and example sentences come from.",
        active: "Wiktionary",
        providers: [{ name: "Wiktionary" }, { name: "Urban Dictionary", future: true }],
    },
    {
        category: "Suggestions:",
        description:
            "Where the app gets word suggestions. Our word lists are made from FrequencyWords (film subtitles) and Wiktionary, both CC BY-SA 4.0.",
        active: "Word Bank",
        providers: [{ name: "Word Bank" }, { name: "Typesense", future: true }],
    },
    {
        category: "Translation:",
        description:
            'The unofficial Google Translate endpoint used for the book screen\'s optional "Translate to" word lookup — free and keyless, but undocumented.',
        active: "Google Translate",
        providers: [{ name: "Google Translate" }, { name: "Google Cloud Translation API", future: true }],
    },
];

// Developer-facing links to the APIs behind the sources above. Google Translate
// has no docs for the endpoint we use, so that one links to the source instead
// (see translate-api.ts).
const API_LINKS: ApiLink[] = [
    { label: "Open Library API (visit documentation)", href: "https://openlibrary.org/developers/api" },
    { label: "Wiktionary API (visit documentation)", href: "https://github.com/wordbank-project/wiktapi.dev" },
    {
        label: "Word lists for suggestions (sources and license)",
        href: "https://github.com/wordbank-project/word-bank-server/tree/main/word-lists",
    },
    {
        label: "Google Translate (unofficial — see source code)",
        href: "https://github.com/wordbank-project/word-bank-app/blob/main/src/utils/api/translate-api.ts",
    },
];

type RowProps = {
    label: string;
    value?: string;
    href?: Href;
    onPress?: () => void;
    chevron?: boolean;
    first?: boolean;
    danger?: boolean;
    /** Leading icon, e.g. an AI-powered feature's "sparkles". */
    icon?: React.ComponentProps<typeof IconSymbol>["name"];
    /** Opens href in a new tab on web; native already opens external URLs in the system browser regardless. */
    external?: boolean;
};

/**
 * A settings-style row: a chevron when it leads somewhere, or a right-aligned value for
 * read-only info. `danger` makes the label red; `icon` adds a leading icon.
 */
function Row({ label, value, href, onPress, chevron, first, danger, icon, external }: RowProps) {
    const colors = Colors[useColorScheme()];
    const iconColor = danger ? colors.error : colors.icon;
    const inner = (
        <View className={`flex-row items-center justify-between p-3.5 ${!first ? "border-t border-border" : ""}`}>
            <View className="flex-row items-center gap-2">
                {icon ? <IconSymbol name={icon} size={17} color={iconColor} /> : null}
                <Text className={`text-[15px] ${danger ? "text-error" : "text-fg"}`}>{label}</Text>
            </View>
            <View className="flex-row items-center gap-1.5">
                {value ? <Text className="text-[15px] text-muted">{value}</Text> : null}
                {chevron ? <Text className="text-lg text-faded">›</Text> : null}
            </View>
        </View>
    );

    if (href) {
        // `target` on <Link asChild> never reaches the DOM: react-native-web only reads it
        // from `hrefAttrs`. So it's passed to the Pressable directly, with a cast because
        // PressableProps doesn't declare it.
        const webLinkProps = external ? ({ hrefAttrs: { target: "_blank" } } as object) : {};
        return (
            <Link href={href} asChild>
                <Pressable {...webLinkProps}>{inner}</Pressable>
            </Link>
        );
    }
    if (onPress) {
        return <Pressable onPress={onPress}>{inner}</Pressable>;
    }
    return inner;
}

/**
 * The switch for sharing saved words on the public word wall. Off until the user agrees, here or
 * when shareWord asks on the book screen.
 */
function WordSharingRow() {
    const colors = Colors[useColorScheme()];
    const [sharing, setSharing] = useState(false);

    // Read on every focus, because the question on the book screen changes it too.
    useFocusEffect(
        useCallback(() => {
            getWordSharing().then((saved) => setSharing(saved === true));
        }, []),
    );

    /**
     * Saves the new choice. Puts the switch back if that fails, so it never shows something
     * that isn't saved.
     *
     * @param next - Whether to share saved words.
     */
    async function handleToggle(next: boolean): Promise<void> {
        setSharing(next);
        try {
            await setWordSharing(next);
        } catch (error) {
            console.error(error);
            setSharing(!next);
            alertDialog("Something went wrong", "Could not save your choice. Please try again.");
        }
    }

    // Web only, where the knob is green by default. Cast because SwitchProps doesn't declare it.
    const webSwitchProps = Platform.OS === "web" ? ({ activeThumbColor: "#fff" } as object) : {};

    return (
        <View className="flex-row items-center justify-between gap-3 border-t border-border p-3.5">
            <View className="flex-1 gap-0.5">
                <Text className="text-[15px] text-fg">Share words on the word wall</Text>
                <Text className="text-[13px] text-muted">
                    Adds the words you save to wordbankapp.com, with their dictionary information. Never your books,
                    sentences or notes.
                </Text>
            </View>
            <Switch
                value={sharing}
                onValueChange={handleToggle}
                accessibilityLabel="Share words on the word wall"
                trackColor={{ false: colors.borderInput, true: ACCENT }}
                thumbColor={Platform.OS === "android" ? colors.background : undefined}
                {...webSwitchProps}
            />
        </View>
    );
}

/** A titled card that groups related rows. */
function Section({ title, children }: { title: string; children: React.ReactNode }) {
    return (
        <View className="gap-2">
            <Text className="ml-1 mb-2 text-[13px] font-semibold uppercase tracking-[0.5px] text-muted">{title}</Text>
            <View className="overflow-hidden rounded-[10px] bg-card">{children}</View>
        </View>
    );
}

/**
 * A tappable source row: shows the area, the provider in use, and a plain-language
 * description. Tapping opens the provider chooser.
 */
function SourceRow({ source, first, onPress }: { source: BookSource; first?: boolean; onPress: () => void }) {
    return (
        <Pressable
            className={`flex-row items-center gap-2 px-3.5 py-3 ${!first ? "border-t border-border" : ""}`}
            onPress={onPress}
        >
            <View className="flex-1 gap-0.5">
                <Text className="text-xs font-semibold uppercase tracking-[0.5px] text-muted">{source.category}</Text>
                <Text className="text-[15px] font-medium text-fg">{source.active}</Text>
                <Text className="text-[13px] leading-[18px] text-muted">{source.description}</Text>
            </View>
            <Text className="text-lg text-faded">›</Text>
        </Pressable>
    );
}

/**
 * Opens a menu with the providers of a source.
 *
 * @remarks
 * The active (free) one is the only working choice for now. Future ones show a
 * "Coming soon" message instead of switching.
 *
 * @param source - The source to pick a provider for.
 */
function handleChooseSource(source: BookSource): void {
    showActionSheet(source.category, "Choose where this comes from", [
        ...source.providers.map((p) => ({
            text: `${p.name === source.active ? "✓ " : ""}${p.name}${p.future ? "  (Coming soon)" : ""}`,
            onPress: () => {
                if (p.future) {
                    alertDialog("Coming soon", `${p.name} will be available in a future version.`);
                }
            },
        })),
        { text: "Cancel", style: "cancel" as const },
    ]);
}

/**
 * Shows a one-time "here's what this does" notice (with a "don't show again"
 * checkbox natively; on web the first OK is remembered), then kicks off the actual export.
 */
function handleExportData(): void {
    alertDialog(
        "Export data",
        "This saves your books, words, and analyses to a JSON file on your device, which you can then share or save anywhere you like.",
        {
            dontShowAgain: { id: "export-data", checkboxLabel: "Don't show this again" },
            onAcknowledge: exportData,
        },
    );
}

/**
 * Shows a one-time "here's what this does" notice (with a "don't show again"
 * checkbox natively; on web the first OK is remembered), then kicks off the import file picker.
 */
function handleImportData(): void {
    alertDialog(
        "Import data",
        "This opens your device's file picker so you can choose a Word Bank backup file (.json) to import.",
        {
            dontShowAgain: { id: "import-data", checkboxLabel: "Don't show this again" },
            onAcknowledge: importData,
        },
    );
}

/**
 * Asks for confirmation, then deletes all books, words and analyses and opens the (now
 * empty) Read List. Only shows a message when there is nothing to delete.
 */
async function handleDeleteAll(): Promise<void> {
    // No need to show the action sheet if there is no data to delete
    if (!(await hasExistingData()) && !(await hasStoredWords())) {
        alertDialog(
            "No data to delete",
            "You haven't saved any books or analyzed any sentences yet, so there's nothing to delete.",
        );
        return;
    }

    showActionSheet(
        "Delete all data?",
        "This permanently deletes every book, all your words and all analyzed sentences. This cannot be undone!",
        [
            {
                text: "Delete everything",
                style: "destructive",
                onPress: async () => {
                    // Clear all book data, then navigate to the read list screen (which will be empty).
                    try {
                        await clearAllBookData();
                        router.navigate("/(tabs)/read-list");
                    } catch (error) {
                        console.error(error);
                        alertDialog("Something went wrong", "Could not delete your data. Please try again.");
                    }
                },
            },
            { text: "Cancel", style: "cancel" },
        ],
    );
}

/**
 * Runs the seeder for the chosen size, shows a summary of what was written,
 * then navigates to the (now-repopulated) Read List. On failure, logs the
 * error and shows the user a generic failure alert instead.
 *
 * @param size - Which preset to generate ("small" | "medium" | "large").
 * @returns Resolves once either the summary alert (success) or the failure alert (error) has been shown.
 */
async function runSeed(size: SeedSize): Promise<void> {
    try {
        const result = await seedTestData(size);
        alertDialog(
            "Test data seeded",
            `${result.books} books, ${result.words} words, ${result.analyses} analyses, ${result.wordsWithStats} with practice stats.`,
        );
        router.navigate("/(tabs)/read-list");
    } catch (error) {
        console.error(error);
        alertDialog("Something went wrong", "Could not seed test data. Please try again.");
    }
}

// True in native dev builds, and on the `test` branch's web deploy (set through
// EXPO_PUBLIC_DEPLOY_CONTEXT in netlify.toml). Never true in production.
const SEED_DATA_ENABLED = __DEV__ || process.env.EXPO_PUBLIC_DEPLOY_CONTEXT === "test";

/**
 * Asks for a seed size, then replaces all book data with generated test data.
 * Dev/staging only: its row is hidden unless `SEED_DATA_ENABLED` is true.
 */
function handleSeedTestData(): void {
    showActionSheet(
        "Seed test data",
        "Replaces all books, words, and analyses with generated test data. This cannot be undone!",
        [
            { text: "Small (10 books)", onPress: () => runSeed("small") },
            { text: "Medium (50 books)", onPress: () => runSeed("medium") },
            { text: "Large (200 books)", onPress: () => runSeed("large") },
            { text: "Cancel", style: "cancel" },
        ],
    );
}

/** The More tab: tools, backup and delete, data sources, and info about the app. */
export default function MoreScreen() {
    const { ref: scrollRef, onScroll, scrollEventThrottle } = useScrollViewScroll();

    return (
        <ScrollView
            ref={scrollRef}
            className="flex-1 bg-background"
            contentContainerClassName="p-4 pb-8 gap-6"
            scrollEventThrottle={scrollEventThrottle}
            onScroll={onScroll}
        >
            <Section title="Tools">
                <Row label="Analyze a sentence" icon="sparkles" chevron first href="/analyze" />
                <Row
                    label="Practice history"
                    icon="chart.bar.fill"
                    chevron
                    href={{ pathname: "/stats", params: { from: "more" } }}
                />
            </Section>

            <Section title="Your data">
                <Row label="Export Data" icon="square.and.arrow.up" chevron first onPress={handleExportData} />
                <Row label="Import Data" icon="square.and.arrow.down" chevron onPress={handleImportData} />
                <Row label="Delete all data" icon="trash.fill" danger onPress={handleDeleteAll} />
                <WordSharingRow />
            </Section>

            <Section title="Sources">
                {SOURCES.map((source: BookSource, i: number) => (
                    <SourceRow
                        key={source.category}
                        source={source}
                        first={i === 0}
                        onPress={() => handleChooseSource(source)}
                    />
                ))}
            </Section>

            <Section title="About">
                <Row label="About" href="/about" chevron first />
                <Row label="Support Word Bank" href="/support" chevron />
                <Row label="Website" href="https://wordbankapp.com" chevron external />
                <Row label="Source code" href="https://github.com/wordbank-project/word-bank" chevron external />
                <Row label="Version" value={version} />
                <Row label="License" value={license} />
            </Section>

            <Section title="Developer">
                {API_LINKS.map((link: ApiLink, i: number) => (
                    <Row key={link.href} label={link.label} href={link.href as Href} chevron first={i === 0} external />
                ))}
                {SEED_DATA_ENABLED ? <Row label="Seed test data" chevron onPress={handleSeedTestData} /> : null}
            </Section>
        </ScrollView>
    );
}
