import { SymbolView, SymbolViewProps, SymbolWeight } from 'expo-symbols';
import { StyleProp, ViewStyle } from 'react-native';

/**
 * The iOS version of the icon component: shows the native SF Symbol. Android and web use
 * IconSymbol.tsx, which maps the same names to Material Icons.
 */
export default function IconSymbol({
    name,
    size = 24,
    color,
    style,
    weight = 'regular',
}: {
    name: SymbolViewProps['name'];
    size?: number;
    color: string;
    style?: StyleProp<ViewStyle>;
    weight?: SymbolWeight;
}) {
    return (
        <SymbolView
            weight={weight}
            tintColor={color}
            resizeMode="scaleAspectFit"
            name={name}
            style={[
                {
                    width: size,
                    height: size,
                },
                style,
            ]}
        />
    );
}
