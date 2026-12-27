import type { ComponentProps } from 'react';

import FloatingActionButton from '@/components/FloatingActionButton';
import ThemeToggle from '@/components/ThemeToggle';

import { ScrollProvider } from '@/context/scroll-context';
import { useColorScheme } from '@/context/theme-context';

import { useTabBarHeight } from '@/hooks/use-tab-bar-height';

import { Colors } from '@/styles/global';
import { Ionicons } from '@expo/vector-icons';

import { Tabs } from 'expo-router';
import { Platform, Text, View } from 'react-native';

/**
 * Builds the `tabBarIcon` render function for a tab.
 *
 * @remarks
 * On web the color comes from CSS (`currentColor`), because the static export
 * bakes in the build-time color. See docs/web-theming.md.
 *
 * @param name - The Ionicons glyph name.
 * @returns A `tabBarIcon` render function for a `Tabs.Screen`.
 */
function renderTabIcon(name: ComponentProps<typeof Ionicons>['name']) {
    /** The icon itself: colored through a class on web, and through `color` on iOS and Android. */
    function TabIcon({ focused, color, size }: { focused: boolean; color: string; size: number }) {
        if (Platform.OS !== 'web') {
            return <Ionicons name={name} size={size} color={color} />;
        }
        return (
            <View className={focused ? 'text-tab-active' : 'text-tab-inactive'}>
                <Ionicons name={name} size={size} color="currentColor" />
            </View>
        );
    }
    return TabIcon;
}

/**
 * The tab bar and the header shared by all tabs, with the floating action button on top.
 *
 * @remarks
 * Screens with `href: null` can be opened but don't get a tab of their own.
 */
export default function TabLayout() {
    const colorScheme = useColorScheme();
    const C = Colors[colorScheme];
    const tabBar = useTabBarHeight();

    return (
        <ScrollProvider>
            {/* On web the header and tab bar are transparent and this bg-background shows
                through (see docs/web-theming.md). Native keeps C.background: transparent
                would reveal whatever is behind the tab bar. */}
            <View style={{ flex: 1 }} className="bg-background">
                <Tabs
                    screenOptions={{
                        headerShown: true,
                        headerStyle: {
                            backgroundColor: Platform.OS === 'web' ? 'transparent' : C.background,
                        },
                        // A className instead of headerTitleStyle, so the color comes from CSS and
                        // is right on web from the first frame. See docs/web-theming.md.
                        headerTitle: ({ children }: { children: string }) => (
                            <Text className="text-fg" style={{ fontWeight: 'bold', fontVariant: ['small-caps'], fontSize: 20 }}>
                                {children}
                            </Text>
                        ),
                        headerTitleAlign: 'center',
                        headerRight: () => <ThemeToggle />,
                        tabBarStyle: {
                            backgroundColor: Platform.OS === 'web' ? 'transparent' : C.background,
                            borderTopColor: C.border,
                            paddingBottom: tabBar.paddingBottom,
                            height: tabBar.height,
                        },
                        tabBarActiveTintColor: C.tint,
                        tabBarInactiveTintColor: C.tabIconDefault,
                        // Same className-over-literal-color fix as the icons (renderTabIcon)
                        // and headerTitle above — React Navigation's own label styling uses
                        // the literal tabBarActiveTintColor/tabBarInactiveTintColor values,
                        // which have the identical stuck-on-the-wrong-color problem on web.
                        tabBarLabel: ({ focused, children }: { focused: boolean; children: string }) => (
                            <Text className={focused ? 'text-tab-active' : 'text-tab-inactive'} style={{ fontSize: 10 }}>
                                {children}
                            </Text>
                        ),
                        tabBarLabelPosition: 'below-icon', // On every width the icon and text should always be below eachother
                    }}
                >
                    <Tabs.Screen
                        name="index"
                        options={{
                            title: "Search",
                            tabBarIcon: renderTabIcon('search'),
                            tabBarButtonTestID: 'tab-search',
                        }}
                    />
                    <Tabs.Screen
                        name="words-list"
                        options={{
                            title: "Words",
                            tabBarIcon: renderTabIcon('list'),
                            tabBarButtonTestID: 'tab-words',
                        }}
                    />
                    <Tabs.Screen
                        name="read-list"
                        options={{
                            title: "Library",
                            tabBarIcon: renderTabIcon('list-circle'),
                            tabBarButtonTestID: 'tab-library',
                        }}
                    />
                    <Tabs.Screen
                        name="memory-words"
                        options={{
                            title: "Memory",
                            tabBarIcon: renderTabIcon('alarm'),
                            tabBarButtonTestID: 'tab-memory',
                        }}
                    />
                    <Tabs.Screen
                        name="more"
                        options={{
                            title: "More",
                            tabBarIcon: renderTabIcon('ellipsis-horizontal'),
                            tabBarButtonTestID: 'tab-more',
                        }}
                    />
                    <Tabs.Screen
                        name="custom-book"
                        options={{ href: null, title: "Custom Book" }}
                    />
                    <Tabs.Screen
                        name="about"
                        options={{ href: null, title: "About" }}
                    />
                    <Tabs.Screen
                        name="support"
                        options={{ href: null, title: "Support" }}
                    />
                    <Tabs.Screen
                        name="analyze"
                        options={{ href: null, title: "Analyze" }}
                    />
                    <Tabs.Screen
                        name="stats"
                        options={{ href: null, title: "Stats" }}
                    />
                </Tabs>
                <FloatingActionButton />
            </View>
        </ScrollProvider>
    );
}
