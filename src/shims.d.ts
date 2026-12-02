// Optional native dependency, resolved by the consuming Expo app.
declare module "expo-secure-store" {
  export function getItemAsync(key: string): Promise<string | null>;
  export function setItemAsync(key: string, value: string): Promise<void>;
  export function deleteItemAsync(key: string): Promise<void>;
}

// Only the parts of react-native this package uses; the app supplies the real module.
declare module "react-native" {
  import type { ComponentType, ReactNode } from "react";

  type Style = object | null | undefined | ReadonlyArray<Style>;
  type Box = { style?: Style; children?: ReactNode } & Record<string, unknown>;

  export const Linking: { openSettings(): Promise<void>; openURL(url: string): Promise<void> };
  export const AppState: {
    addEventListener(type: "change", listener: (state: string) => void): { remove(): void };
  };
  export const View: ComponentType<Box>;
  export const Text: ComponentType<Box>;
  export const Pressable: ComponentType<Box & { onPress?: () => void }>;
  export const ScrollView: ComponentType<Box & { contentContainerStyle?: Style }>;
  export const Modal: ComponentType<
    { visible: boolean; animationType?: string; statusBarTranslucent?: boolean; onRequestClose?: () => void } & Box
  >;
  export const StyleSheet: { create<T extends Record<string, object>>(styles: T): T };
}
