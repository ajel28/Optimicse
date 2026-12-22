import { type PropsWithChildren } from 'react';
import { Image, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { styles } from '../App';
import brandMark from '../assets/brand-mark.webp';

export default function Section({ title, children }: PropsWithChildren<{title: string}>) {
  return <SafeAreaView edges={['top', 'left', 'right']} style={styles.safeArea}>
    <ScrollView keyboardDismissMode="on-drag" keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>
      <View style={styles.header}>
        <Image source={brandMark} style={styles.mark} accessibilityIgnoresInvertColors />
        <Text style={styles.brand}>OptimiCSe</Text>
      </View>
      <Text accessibilityRole="header" style={styles.heading}>{title}</Text>
      {children}
    </ScrollView>
  </SafeAreaView>;
}
