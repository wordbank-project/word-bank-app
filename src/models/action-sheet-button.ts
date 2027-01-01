// One button in an action sheet shown via utils/dialogs/show-action-sheet.ts.
export type ActionSheetButton = {
    text: string;
    onPress?: () => void;
    style?: "default" | "cancel" | "destructive";
};
